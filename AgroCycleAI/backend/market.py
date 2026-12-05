"""market.py — mandi (AGMARKNET-style) market context for the AgroCycle AI API.

GET /api/market-context?commodity=Paddy

Reads mandi_prices.csv using ONLY the columns named in column_mapping.json
("mandi" section). Filters rows by the configured regex, parses the date column,
groups by date to the mean modal price, and returns the last 14 days.

IMPORTANT: paddy (rice) mandi prices are agricultural MARKET CONTEXT ONLY. They
describe the grain market. They are NOT converted into a straw price anywhere in
this codebase. Do not treat them as residue valuations.

If the mapping is not filled in or the file/columns are missing, the endpoint
returns HTTP 200 with an empty series so the frontend can show its own fallback.
No data is ever fabricated.
"""

from __future__ import annotations

import re
from typing import Optional

import pandas as pd
from fastapi import APIRouter, Query

from check_mandi_data import DATA_DIR, load_mapping, read_csv_safe

router = APIRouter()

_SOURCE = "AGMARKNET"
_UNIT = "INR/quintal"
_LAST_N_DAYS = 14


def _mandi_config() -> Optional[dict]:
    """Return the 'mandi' section of the mapping, or None if it is incomplete."""
    mapping = load_mapping()
    mandi = mapping.get("mandi") if mapping else None
    if not isinstance(mandi, dict):
        return None
    needed = [mandi.get("commodity_column"), mandi.get("date_column"),
              mandi.get("modal_price_column")]
    if any(v is None for v in needed):
        return None
    return mandi


def load_mandi_series(commodity: str) -> Optional[list[dict]]:
    """Return the last 14-day mean-modal-price series for a commodity.

    Returns:
      None  -> mandi mapping incomplete or file/columns missing (unconfigured).
      []    -> configured but no rows matched the commodity filter.
      [{date, modal_price}, ...] -> sorted ascending, last 14 days, if data found.

    Never raises; never invents data.
    """
    mandi = _mandi_config()
    if mandi is None:
        return None

    filename = mandi.get("file", "mandi_prices.csv")
    df = read_csv_safe(DATA_DIR / filename)
    if df is None:
        return None

    commodity_col = mandi["commodity_column"]
    date_col = mandi["date_column"]
    modal_col = mandi["modal_price_column"]
    regex = mandi.get("commodity_filter_regex") or "Paddy|Rice"

    # Every mapped column must exist; if not, treat as unconfigured.
    for c in (commodity_col, date_col, modal_col):
        if c not in df.columns:
            return None

    # Filter by commodity regex (case-insensitive contains).
    try:
        mask = df[commodity_col].astype(str).str.contains(regex, case=False, na=False, regex=True)
    except re.error:
        mask = df[commodity_col].astype(str).str.contains("Paddy|Rice", case=False, na=False, regex=True)
    sub = df.loc[mask].copy()
    if sub.empty:
        return []

    # The regex is the configured filter (per spec). Guard against mislabelling:
    # only return data if the REQUESTED commodity actually appears among the
    # regex-matched rows. Otherwise a paddy-focused regex would return Paddy
    # prices labelled as "Wheat"/"Maize" etc. for other residues.
    if not sub[commodity_col].astype(str).str.contains(
            commodity, case=False, na=False, regex=False).any():
        return []

    # Parse date (AGMARKNET exports use DD/MM/YYYY) and modal price.
    sub["_date"] = pd.to_datetime(sub[date_col], dayfirst=True, errors="coerce")
    sub["_modal"] = pd.to_numeric(sub[modal_col], errors="coerce")
    sub = sub.dropna(subset=["_date", "_modal"])
    if sub.empty:
        return []

    # Group by date -> mean modal price, then take the last 14 distinct dates.
    grouped = (sub.groupby("_date")["_modal"].mean()
               .sort_index().tail(_LAST_N_DAYS))

    series = [
        {"date": d.strftime("%Y-%m-%d"), "modal_price": round(float(v), 2)}
        for d, v in grouped.items()
    ]
    return series


def get_latest_market_context(commodity: str) -> Optional[dict]:
    """Return {commodity, latest_modal_price_per_quintal, as_of} for the latest
    available day, or None if unconfigured / no matching data. Used by valuation."""
    series = load_mandi_series(commodity)
    if not series:  # None or []
        return None
    latest = series[-1]
    return {
        "commodity": commodity,
        "latest_modal_price_per_quintal": latest["modal_price"],
        "as_of": latest["date"],
    }


@router.get("/market-context")
def market_context(commodity: str = Query("Paddy", description="Commodity name, e.g. Paddy")):
    """Last 14 days of mean modal price for the requested commodity.

    200 with {series:[], source:null, message:"Market data not configured"} when
    the mandi mapping is incomplete; otherwise the real series (possibly empty).
    """
    series = load_mandi_series(commodity)
    if series is None:
        return {
            "commodity": commodity,
            "unit": _UNIT,
            "series": [],
            "source": None,
            "message": "Market data not configured",
        }
    return {
        "commodity": commodity,
        "unit": _UNIT,
        "series": series,
        "source": _SOURCE,
    }
