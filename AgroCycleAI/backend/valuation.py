"""valuation.py — residue valuation API for AgroCycle AI.

POST /api/valuation   — value a residue batch (ML model if trained, else rule-based).
GET  /api/model-info   — return the trained model's metadata, or 404.

Rule-based fallback uses PROTOTYPE SAMPLE base prices (demo values, NOT market
prices). When a trained model exists, the endpoint predicts price-per-tonne with
the RandomForest pipeline and derives a price range from the spread of the
individual trees' predictions. On any model error it falls back to the rule-based
result with a warning — it never returns HTTP 500.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Literal, Optional

import joblib
import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from check_mandi_data import BACKEND_DIR, load_mapping
from market import get_latest_market_context

logger = logging.getLogger("agrocycle.valuation")

router = APIRouter()

# --- Paths (resolved from this file so the API works from any CWD) -------------
MODELS_DIR: Path = BACKEND_DIR.parent / "models"
MODEL_PATH: Path = MODELS_DIR / "price_model.pkl"
META_PATH: Path = MODELS_DIR / "price_model_meta.json"

# Allowed residue types.
ResidueType = Literal[
    "Rice Straw", "Wheat Straw", "Maize Stover",
    "Cotton Stalk", "Sugarcane Bagasse", "Other",
]

# Map a residue type to the mandi commodity used for market CONTEXT only.
# (Mandi prices are grain market context; they are never converted to straw prices.)
_RESIDUE_TO_MARKET_COMMODITY = {
    "Rice Straw": "Paddy",
    "Wheat Straw": "Wheat",
    "Maize Stover": "Maize",
    "Cotton Stalk": "Cotton",
    "Sugarcane Bagasse": "Sugarcane",
}


# --------------------------------------------------------------------------- #
#  Request model
# --------------------------------------------------------------------------- #
class ValuationRequest(BaseModel):
    residue_type: ResidueType = Field(
        ..., description="One of: Rice Straw, Wheat Straw, Maize Stover, "
                         "Cotton Stalk, Sugarcane Bagasse, Other.")
    quantity_tonnes: float = Field(
        ..., gt=0, description="Quantity in tonnes; must be greater than 0.")
    moisture_percent: float = Field(
        ..., ge=0, le=100, description="Moisture content as a percentage, 0–100.")


# --------------------------------------------------------------------------- #
#  Rule-based valuation (PROTOTYPE sample values — NOT market prices)
# --------------------------------------------------------------------------- #
# These base prices are demo/prototype values matching the frontend prototype.
# They are NOT derived from any market or mandi data.
_SAMPLE_BASE_PRICES_PER_TONNE: dict[str, int] = {
    "Rice Straw": 2550,
    "Wheat Straw": 2300,
    "Maize Stover": 2800,
    "Cotton Stalk": 2100,
    "Sugarcane Bagasse": 3000,
    "Other": 2000,
}


def rule_based_valuation(
    residue_type: str,
    quantity_tonnes: float,
    moisture_percent: float,
) -> tuple[float, int]:
    """Pure prototype valuation. Returns (price_per_tonne, estimated_value).

    Moisture adjustment (sample logic, same as the frontend prototype):
      moisture < 15  -> +100 INR/tonne
      moisture > 20  -> -200 INR/tonne
      15..20         -> no change
    """
    base = _SAMPLE_BASE_PRICES_PER_TONNE[residue_type]
    if moisture_percent < 15:
        adjustment = 100
    elif moisture_percent > 20:
        adjustment = -200
    else:
        adjustment = 0
    price_per_tonne = float(base + adjustment)
    estimated_value = int(round(price_per_tonne * quantity_tonnes))
    return price_per_tonne, estimated_value


# --------------------------------------------------------------------------- #
#  ML valuation
# --------------------------------------------------------------------------- #
def _resolve_residue_value(
    residue_type: str,
    aliases: list[str],
    training_levels: list[str],
) -> tuple[Optional[str], bool, Optional[str]]:
    """Pick a value for the residue feature column.

    Returns (value, matched, warning). Tries the canonical name then each alias;
    picks the first value that exists in the model's training categories. If none
    match, returns the canonical name (the OneHotEncoder will zero it out) and a
    warning that the prediction will rely on the other features.
    """
    candidates = [residue_type] + list(aliases or [])
    levels = set(str(x) for x in (training_levels or []))
    for cand in candidates:
        if str(cand) in levels:
            return cand, True, None
    return residue_type, False, (
        f"Residue type '{residue_type}' was not found among the trained residue "
        f"categories; the model will rely on the other features for this prediction."
    )


def _try_ml_valuation(req: ValuationRequest) -> Optional[dict]:
    """Attempt an ML prediction. Returns a partial result dict on success, or
    None if no model is available. Raises are caught by the caller and turned
    into a rule-based fallback."""
    if not (MODEL_PATH.exists() and META_PATH.exists()):
        return None

    meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    pipeline = joblib.load(MODEL_PATH)

    mapping = load_mapping()
    pl = mapping.get("price_ladder", {}) if mapping else {}
    aliases_map = pl.get("residue_name_aliases", {}) or {}

    features: list[str] = list(meta.get("features", []))
    residue_col = meta.get("residue_type_column")
    moisture_col = meta.get("moisture_column")
    cat_defaults = meta.get("categorical_defaults", {}) or {}
    num_defaults = meta.get("numeric_defaults", {}) or {}
    cat_levels = meta.get("categorical_levels", {}) or {}

    warnings: list[str] = []
    defaulted_features: list[str] = []

    row: dict[str, object] = {}
    for feat in features:
        if feat == residue_col and residue_col is not None:
            aliases = aliases_map.get(req.residue_type, [])
            value, matched, warn = _resolve_residue_value(
                req.residue_type, aliases, cat_levels.get(feat, []))
            row[feat] = value
            if warn:
                warnings.append(warn)
        elif feat == moisture_col and moisture_col is not None:
            row[feat] = req.moisture_percent
        else:
            # Feature the farmer did not provide -> use the training default.
            if feat in cat_defaults:
                row[feat] = cat_defaults[feat]
            elif feat in num_defaults:
                row[feat] = num_defaults[feat]
            else:
                row[feat] = None
            defaulted_features.append(feat)

    if defaulted_features:
        warnings.append(
            "Features not provided by the farmer, using training defaults: "
            + ", ".join(defaulted_features) + ".")

    X = pd.DataFrame([row], columns=features)

    predicted = float(pipeline.predict(X)[0])
    if not np.isfinite(predicted):
        raise ValueError("model returned a non-finite prediction")
    predicted = max(0.0, predicted)  # clamp to a sane minimum

    # Price range from the spread of individual tree predictions (10th–90th pct).
    rf = pipeline.named_steps["model"]
    pre = pipeline.named_steps["preprocessor"]
    X_transformed = pre.transform(X)
    if hasattr(X_transformed, "toarray"):
        X_transformed = X_transformed.toarray()
    tree_preds = np.array([float(t.predict(X_transformed)[0]) for t in rf.estimators_])
    low = max(0.0, float(np.percentile(tree_preds, 10)))
    high = max(0.0, float(np.percentile(tree_preds, 90)))
    if high < low:
        low, high = high, low

    estimated_value = int(round(predicted * req.quantity_tonnes))

    return {
        "final_price_per_tonne": round(predicted, 2),
        "estimated_value": estimated_value,
        "method": "random-forest-v1",
        "model_version": meta.get("model_version"),
        "price_range_per_tonne": {"low": round(low, 2), "high": round(high, 2)},
        "warnings": warnings,
    }


# --------------------------------------------------------------------------- #
#  Endpoints
# --------------------------------------------------------------------------- #
@router.post("/valuation")
def valuation(req: ValuationRequest):
    """Value a residue batch. ML model if trained and healthy, else rule-based."""
    # Market context (grain market CONTEXT only — never converted to a straw price).
    commodity = _RESIDUE_TO_MARKET_COMMODITY.get(req.residue_type)
    market_context = None
    if commodity:
        try:
            market_context = get_latest_market_context(commodity)
        except Exception as exc:  # never let market issues break valuation
            logger.warning("market context lookup failed for %s: %s", commodity, exc)

    ml_result: Optional[dict] = None
    try:
        ml_result = _try_ml_valuation(req)
    except Exception as exc:
        logger.exception("ML valuation failed; falling back to rule-based: %s", exc)
        ml_result = None

    if ml_result is not None:
        result = ml_result
        if not MODEL_PATH.exists():
            # safety net: shouldn't happen, but keep the contract honest
            price, est = rule_based_valuation(req.residue_type, req.quantity_tonnes,
                                              req.moisture_percent)
            result = {
                "final_price_per_tonne": round(price, 2),
                "estimated_value": est,
                "method": "rule-based-v1",
                "model_version": None,
                "price_range_per_tonne": None,
                "warnings": ["ML model not trained; using prototype rule-based estimate. "
                             "Sample base prices are demo values, not market prices."],
            }
    else:
        price, est = rule_based_valuation(req.residue_type, req.quantity_tonnes,
                                          req.moisture_percent)
        result = {
            "final_price_per_tonne": round(price, 2),
            "estimated_value": est,
            "method": "rule-based-v1",
            "model_version": None,
            "price_range_per_tonne": None,
            "warnings": ["ML model not trained; using prototype rule-based estimate. "
                         "Sample base prices are demo values, not market prices."],
        }

    return {
        "residue_type": req.residue_type,
        "quantity_tonnes": req.quantity_tonnes,
        "moisture_percent": req.moisture_percent,
        "final_price_per_tonne": result["final_price_per_tonne"],
        "estimated_value": result["estimated_value"],
        "currency": "INR",
        "method": result["method"],
        "model_version": result["model_version"],
        "price_range_per_tonne": result["price_range_per_tonne"],
        "market_context": market_context,
        "warnings": result["warnings"],
    }


@router.get("/model-info")
def model_info():
    """Return the trained model's metadata JSON, or a friendly 404."""
    if not META_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="No trained model found. Run 'python train_price_model.py --train' "
                   "after filling column_mapping.json.")
    return json.loads(META_PATH.read_text(encoding="utf-8"))
