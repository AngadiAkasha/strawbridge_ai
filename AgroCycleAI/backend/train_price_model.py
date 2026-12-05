"""train_price_model.py — inspect data or train a price model.

Two modes:
    python train_price_model.py              # default = --inspect (same as check_mandi_data.py)
    python train_price_model.py --inspect    # explicit inspect
    python train_price_model.py --train      # train RandomForest price model

CRITICAL: no CSV column name is ever hard-coded. Every column the trainer reads
comes from column_mapping.json, which YOU fill in after running --inspect. --train
REFUSES to run until the required mapping fields are non-null and every mapped
column actually exists in the CSV.

The trained model is only as good as your dataset. This script reports metrics
(MAE, RMSE, R^2) and a naive baseline; it never claims the model is "accurate".
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

# Reuse the inspector from check_mandi_data.py (same folder).
from check_mandi_data import (
    BACKEND_DIR,
    DATA_DIR,
    MAPPING_PATH,
    load_mapping,
    read_csv_safe,
)

MODELS_DIR: Path = BACKEND_DIR.parent / "models"
MODEL_PATH: Path = MODELS_DIR / "price_model.pkl"
META_PATH: Path = MODELS_DIR / "price_model_meta.json"

TARGET_UNIT_PLACEHOLDER = "state the unit here, e.g. INR per tonne"
RANDOM_STATE = 42


def _make_one_hot_encoder() -> OneHotEncoder:
    """OneHotEncoder that ignores unseen categories at predict time.
    Works across sklearn versions (sparse_output vs sparse)."""
    try:
        return OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    except TypeError:  # older sklearn
        return OneHotEncoder(handle_unknown="ignore", sparse=False)


def _validate_mapping(mapping: dict, df: pd.DataFrame) -> list[str]:
    """Return a list of human-readable problems. Empty list == OK to train.
    Prints exactly which mapping fields are null/invalid and which columns are
    missing from the CSV. Never trains if the list is non-empty."""
    problems: list[str] = []
    pl = mapping.get("price_ladder", {})

    target_col = pl.get("target_price_column")
    if not target_col:
        problems.append("price_ladder.target_price_column is null (set the target column).")
    elif target_col not in df.columns:
        problems.append(f"price_ladder.target_price_column '{target_col}' not found in CSV columns.")

    unit_note = pl.get("target_unit_note")
    if not unit_note or unit_note.strip() == TARGET_UNIT_PLACEHOLDER:
        problems.append("price_ladder.target_unit_note is not set (still the placeholder). "
                        "State the real unit of the target, e.g. 'INR per tonne'.")

    cat_cols = pl.get("categorical_feature_columns") or []
    num_cols = pl.get("numeric_feature_columns") or []
    if not cat_cols and not num_cols:
        problems.append("No feature columns listed: both categorical_feature_columns and "
                        "numeric_feature_columns are empty.")

    # Every mapped feature must exist in the CSV.
    for c in cat_cols:
        if c not in df.columns:
            problems.append(f"categorical_feature_columns '{c}' not found in CSV columns.")
    for c in num_cols:
        if c not in df.columns:
            problems.append(f"numeric_feature_columns '{c}' not found in CSV columns.")

    # Optional-but-recommended fields: warn (not block) if null.
    residue_col = pl.get("residue_type_column")
    if not residue_col:
        problems.append("NOTE (not blocking): price_ladder.residue_type_column is null; "
                        "valuation will not be able to map residue type to a feature.")
    elif residue_col not in df.columns:
        problems.append(f"price_ladder.residue_type_column '{residue_col}' not found in CSV columns.")
    elif residue_col not in cat_cols:
        problems.append(f"NOTE: residue_type_column '{residue_col}' is not listed in "
                        "categorical_feature_columns, so residue type will NOT be a model feature. "
                        "Add it there if you want the model to use residue type.")

    moisture_col = pl.get("moisture_column")
    if moisture_col and moisture_col not in df.columns:
        problems.append(f"price_ladder.moisture_column '{moisture_col}' not found in CSV columns.")
    elif moisture_col and moisture_col not in num_cols:
        problems.append(f"NOTE: moisture_column '{moisture_col}' is not listed in "
                        "numeric_feature_columns, so moisture will NOT be a model feature.")

    # Quantity must never sneak in as a feature unless explicitly listed.
    # (We only use explicitly-listed features, so this is automatically true; this
    # check just makes the intent visible if someone lists a quantity-like column.)
    return problems


def _clean(df: pd.DataFrame, target_col: str, cat_cols: list[str],
           num_cols: list[str]) -> tuple[pd.DataFrame, pd.Series, dict]:
    """Drop rows with missing target, coerce numeric features, drop rows with
    missing feature values. Return (X, y, cleaning_report)."""
    report: dict[str, Any] = {"initial_rows": len(df)}

    y = pd.to_numeric(df[target_col], errors="coerce")
    mask_target = y.notna()
    dropped_target = int((~mask_target).sum())
    df = df.loc[mask_target].copy()
    y = y.loc[mask_target]

    # Coerce numeric features to numeric.
    for c in num_cols:
        df[c] = pd.to_numeric(df[c], errors="coerce")

    # Drop rows with NaN in any feature (encoder/RF cannot use them).
    feature_cols = cat_cols + num_cols
    mask_feat = df[feature_cols].notna().all(axis=1)
    dropped_features = int((~mask_feat).sum())
    df = df.loc[mask_feat].copy()
    y = y.loc[mask_feat]

    report["dropped_missing_target"] = dropped_target
    report["dropped_missing_features"] = dropped_features
    report["final_rows"] = len(df)
    return df, y, report


def train() -> int:
    mapping = load_mapping()
    if not mapping:
        return 1
    pl = mapping.get("price_ladder", {})
    filename = pl.get("file", "price_ladder.csv")

    df = read_csv_safe(DATA_DIR / filename)
    if df is None:
        return 1

    problems = _validate_mapping(mapping, df)
    if problems:
        print("\n[REFUSE] --train cannot run. Fix these first:\n")
        for p in problems:
            print(f"  - {p}")
        print("\nEdit column_mapping.json, then rerun 'python train_price_model.py --train'.\n")
        return 1

    target_col = pl["target_price_column"]
    cat_cols: list[str] = list(pl.get("categorical_feature_columns") or [])
    num_cols: list[str] = list(pl.get("numeric_feature_columns") or [])
    residue_col = pl.get("residue_type_column")
    moisture_col = pl.get("moisture_column")

    # --- Clean
    df_clean, y, clean_report = _clean(df, target_col, cat_cols, num_cols)
    print("\n--- Cleaning report ---")
    for k, v in clean_report.items():
        print(f"  {k}: {v}")

    feature_cols = cat_cols + num_cols
    X = df_clean[feature_cols].copy()
    n_rows = len(X)

    # --- Honest dataset-size warning
    if n_rows < 200:
        print(f"\n[WARNING] Only {n_rows} rows available after cleaning. "
              "A few hundred rows is the practical floor for a useful RandomForest; "
              "treat the metrics below with caution.")

    if n_rows == 0:
        print("\n[REFUSE] No rows left after cleaning. Cannot train.")
        return 1

    # --- Train/test split (80/20, fixed seed)
    if n_rows >= 4:  # need enough rows to split
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.2, random_state=RANDOM_STATE)
    else:
        print("\n[WARNING] Too few rows to split; training on all rows, no held-out test.")
        X_train, X_test, y_train, y_test = X, X, y, y

    # --- Pipeline: preprocessor (encoder saved WITH the model) + RandomForest
    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", _make_one_hot_encoder(), cat_cols),
            ("num", "passthrough", num_cols),
        ],
        remainder="drop",
    )
    pipeline = Pipeline([
        ("preprocessor", preprocessor),
        ("model", RandomForestRegressor(
            n_estimators=300, random_state=RANDOM_STATE, n_jobs=-1)),
    ])

    print(f"\nTraining RandomForestRegressor(n_estimators=300) on {len(X_train)} rows "
          f"({len(feature_cols)} features: {len(cat_cols)} categorical, {len(num_cols)} numeric)...")
    pipeline.fit(X_train, y_train)

    # --- Evaluate
    preds = pipeline.predict(X_test)
    mae = float(mean_absolute_error(y_test, preds))
    rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
    r2 = float(r2_score(y_test, preds)) if len(y_test) > 1 else float("nan")

    # --- Naive baseline: predict the training mean
    train_mean = float(y_train.mean())
    baseline_mae = float(mean_absolute_error(y_test, np.full_like(y_test, train_mean, dtype=float)))

    print("\n--- Evaluation (test set, 20% holdout) ---")
    print(f"  MAE : {mae:.4f}")
    print(f"  RMSE: {rmse:.4f}")
    print(f"  R^2 : {r2:.4f}")
    print(f"  Baseline MAE (predict training mean={train_mean:.4f}): {baseline_mae:.4f}")
    if mae >= baseline_mae:
        print("  [WARNING] Model MAE >= baseline MAE: the model does NOT beat simply "
              "predicting the mean. Do not trust its predictions; improve the data/features.")
    else:
        print(f"  Model beats baseline by {baseline_mae - mae:.4f} MAE.")
    print(f"  target unit note: {pl.get('target_unit_note')}")

    # --- Build meta
    fitted_ohe = preprocessor.named_transformers_["cat"]
    cat_levels: dict[str, list] = {}
    if cat_cols:
        for col, cats in zip(cat_cols, fitted_ohe.categories_):
            cat_levels[col] = [str(c) for c in cats]

    # Defaults for features the farmer will not provide at predict time.
    categorical_defaults: dict[str, Any] = {}
    for c in cat_cols:
        mode_val = df_clean[c].mode(dropna=True)
        categorical_defaults[c] = str(mode_val.iloc[0]) if not mode_val.empty else None
    numeric_defaults: dict[str, float] = {}
    for c in num_cols:
        numeric_defaults[c] = float(df_clean[c].median())

    meta = {
        "model_version": f"rf-v1-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "trained_at": datetime.now().isoformat(timespec="seconds"),
        "n_training_rows": n_rows,  # total cleaned rows; 80% fit / 20% held out
        "train_rows": len(X_train),
        "test_rows": len(X_test),
        "features": feature_cols,
        "residue_type_column": residue_col,
        "moisture_column": moisture_col,
        "categorical_levels": cat_levels,
        "categorical_defaults": categorical_defaults,
        "numeric_defaults": numeric_defaults,
        "metrics": {"mae": mae, "rmse": rmse, "r2": r2},
        "baseline_mae": baseline_mae,
        "target_unit_note": pl.get("target_unit_note"),
    }

    # --- Save
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, MODEL_PATH)
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(f"\nSaved model : {MODEL_PATH}")
    print(f"Saved meta  : {META_PATH}")
    print("\nDone. Metrics only — no accuracy claims. Inspect meta before trusting predictions.\n")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Inspect data or train the AgroCycle price model.")
    parser.add_argument("--inspect", action="store_true",
                        help="Inspect the CSVs (default mode).")
    parser.add_argument("--train", action="store_true",
                        help="Train the RandomForest price model. Refuses if mapping is incomplete.")
    args = parser.parse_args()

    if args.train:
        return train()

    # Default / --inspect: delegate to check_mandi_data.py's inspector.
    from check_mandi_data import main as inspect_main
    inspect_main()
    return 0


if __name__ == "__main__":
    sys.exit(main())
