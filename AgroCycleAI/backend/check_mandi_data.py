"""check_mandi_data.py — inspect the real CSVs in ../data/ without assuming any column names.

This script NEVER hard-codes CSV column names. It reads the file names from
column_mapping.json, loads whatever columns actually exist, and prints a full
profile so you can fill in column_mapping.json by hand.

Run from anywhere:
    python check_mandi_data.py

It inspects every file referenced in column_mapping.json (price_ladder.csv and
mandi_prices.csv by default). Missing files are reported with a friendly message.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

import pandas as pd

# --- Paths are resolved from this file's location, so the script works from any CWD.
BACKEND_DIR: Path = Path(__file__).resolve().parent
DATA_DIR: Path = BACKEND_DIR.parent / "data"
MAPPING_PATH: Path = BACKEND_DIR / "column_mapping.json"

# Encodings tried in order. utf-8-sig transparently strips a UTF-8 BOM (the BMP
# export starts with one); latin-1 is the lossless last resort (never raises).
_ENCODINGS = ("utf-8-sig", "utf-8", "latin-1")

# Keyword → suggested mapping role. These are HINTS only; the script never acts
# on them. Verify each suggestion against the actual data before editing the JSON.
_KEYWORD_SUGGESTIONS = {
    "price": "a price column (target_price_column / modal_price_column)",
    "state": "state_column",
    "district": "a regional column (could be state_column or an extra feature)",
    "market": "a market/mandi column",
    "commodity": "commodity_column (mandi) or residue_type_column (price_ladder)",
    "substrate": "residue_type_column (price_ladder)",
    "date": "date_column (mandi)",
    "arrival": "date_column (mandi)",
    "moisture": "moisture_column (price_ladder)",
    "stage": "a residue/process stage feature",
    "regime": "a categorical feature (price_ladder)",
    "pretreatment": "a categorical feature (price_ladder)",
    "temperature": "a numeric feature (price_ladder)",
}


def load_mapping() -> dict:
    """Load column_mapping.json. Return {} with a message if it is missing/invalid."""
    if not MAPPING_PATH.exists():
        print(f"[!] column_mapping.json not found at {MAPPING_PATH}")
        print("    Creating it from the default template is fine; rerun afterwards.")
        return {}
    try:
        return json.loads(MAPPING_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"[!] column_mapping.json is not valid JSON: {exc}")
        return {}


def read_csv_safe(path: Path) -> Optional[pd.DataFrame]:
    """Read a CSV trying several encodings. Return None and print a friendly
    message if the file is missing or unreadable. Never raises."""
    if not path.exists():
        print(f"[!] File not found: {path}")
        print("    Place the real CSV there (do not fabricate one) and rerun.")
        return None
    last_err: Optional[Exception] = None
    for enc in _ENCODINGS:
        try:
            df = pd.read_csv(path, encoding=enc, low_memory=False)
            print(f"[i] Loaded {path.name} with encoding '{enc}' "
                  f"({len(df)} rows x {df.shape[1]} columns)")
            return df
        except UnicodeDecodeError as exc:
            last_err = exc
            continue
        except Exception as exc:  # malformed CSV, wrong delimiter, etc.
            last_err = exc
            # Try the next encoding only makes sense for decode errors; for other
            # errors re-trying won't help, so stop here.
            break
    print(f"[!] Could not read {path.name}: {last_err}")
    return None


def _print_separator(title: str) -> None:
    line = "=" * 78
    print(f"\n{line}\n{title}\n{line}")


def suggest_columns(df: pd.DataFrame, label: str) -> None:
    """Print keyword-based suggestions. Clearly labeled; never auto-applied."""
    print("\n--- SUGGESTIONS (verify manually, never auto-applied) ---")
    found = False
    for col in df.columns:
        low = col.lower()
        for keyword, role in _KEYWORD_SUGGESTIONS.items():
            if keyword in low:
                print(f"  • column '{col}' contains '{keyword}' -> maybe {role}")
                found = True
    if not found:
        print("  (no keyword matches; map the columns yourself from the report above)")
    print(f"  [reminder] edit the '{label}' section of column_mapping.json by hand.")


def inspect_dataframe(df: pd.DataFrame, name: str) -> None:
    """Print the full profile of one DataFrame: shape, dtypes, head, nulls,
    unique counts, top values for low-cardinality text columns, numeric describe."""
    _print_separator(f"INSPECTION: {name}")

    print(f"\nShape: {df.shape[0]} rows x {df.shape[1]} columns\n")

    print("--- Columns & dtypes ---")
    dtype_info = pd.DataFrame({
        "dtype": df.dtypes.astype(str),
        "non_null": df.notna().sum(),
        "nulls": df.isna().sum(),
        "unique": df.nunique(dropna=True),
    })
    print(dtype_info.to_string())

    print("\n--- First 5 rows ---")
    with pd.option_context("display.max_columns", None, "display.width", 200,
                           "display.max_colwidth", 40):
        print(df.head(5).to_string())

    print("\n--- Null count per column ---")
    nulls = df.isna().sum()
    print(nulls.to_string())

    print("\n--- Unique value count per column ---")
    print(df.nunique(dropna=True).to_string())

    print("\n--- Top 10 values for low-cardinality text columns (<= 20 unique) ---")
    any_shown = False
    for col in df.columns:
        if df[col].dtype == object or str(df[col].dtype).startswith("category"):
            n_unique = df[col].nunique(dropna=True)
            if 0 < n_unique <= 20:
                any_shown = True
                print(f"\n  '{col}' ({n_unique} unique):")
                print(df[col].value_counts(dropna=True).head(10).to_string().replace("\n", "\n    "))
    if not any_shown:
        print("  (no low-cardinality text columns found)")

    print("\n--- Numeric describe() ---")
    numeric = df.select_dtypes(include="number")
    if numeric.empty:
        print("  (no numeric columns)")
    else:
        with pd.option_context("display.max_columns", None, "display.width", 200):
            print(numeric.describe().to_string())


def inspect_file(filename: str) -> None:
    """Load and inspect a single CSV referenced by the mapping."""
    path = DATA_DIR / filename
    df = read_csv_safe(path)
    if df is None:
        return
    inspect_dataframe(df, filename)


def main() -> None:
    print(f"Data directory: {DATA_DIR}")
    mapping = load_mapping()
    if not mapping:
        return

    # Collect every file referenced in the mapping (price_ladder + mandi).
    filenames: list[str] = []
    for section in ("price_ladder", "mandi"):
        if section in mapping and isinstance(mapping[section], dict):
            fn = mapping[section].get("file")
            if isinstance(fn, str) and fn:
                filenames.append(fn)

    if not filenames:
        print("[!] No 'file' entries found in column_mapping.json.")
        return

    for fn in filenames:
        inspect_file(fn)
        # Re-read for suggestions (cheap) to keep functions pure.
        df = read_csv_safe(DATA_DIR / fn)
        if df is not None:
            section = "price_ladder" if "price" in fn or "ladder" in fn else "mandi"
            suggest_columns(df, section)

    print("\nDone. Now fill in column_mapping.json by hand, then run "
          "'python train_price_model.py --train'.\n")


if __name__ == "__main__":
    main()
