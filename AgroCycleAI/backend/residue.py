"""residue.py — Real AI crop residue image identification via Gemini Vision.

Endpoints (mounted under /api):
    POST /api/residue/identify    — classify uploaded residue photo
    GET  /api/residue/model-info  — report vision model status/metadata

The Gemini key, model config, HTTP call and error mapping now come from the
ONE shared service (gemini_service.py) so vision and both chat assistants
share a single integration and a single key location.
"""

from __future__ import annotations

import base64
import json
from typing import Any

from fastapi import APIRouter, File, HTTPException, UploadFile

from gemini_service import GeminiError, gemini_generate, get_gemini_key, get_vision_model

router = APIRouter()

MODEL_VERSION = "gemini-vision-v1"
MAX_IMAGE_BYTES = 10 * 1024 * 1024

CLASSES = [
    "rice_straw",
    "wheat_straw",
    "corn_residue",
    "sugarcane_residue",
    "other",
]

CLASS_LABELS = {
    "rice_straw": "Rice Straw",
    "wheat_straw": "Wheat Straw",
    "corn_residue": "Corn Residue",
    "sugarcane_residue": "Sugarcane Residue",
    "other": "Other",
}

ALLOWED_MIMES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}


def _get_gemini_key() -> str:
    """Kept as a thin alias: shared key loading lives in gemini_service."""
    return get_gemini_key()


def _confidence_level(conf: float, low_flag: bool) -> str:
    if low_flag or conf < 60:
        return "Low"
    if conf >= 80:
        return "High"
    return "Medium"


@router.get("/residue/model-info")
def residue_model_info() -> dict[str, Any]:
    """Return vision model metadata, or 503 if GEMINI_API_KEY is not set."""
    if not _get_gemini_key():
        raise HTTPException(
            status_code=503,
            detail={
                "code": "MODEL_NOT_TRAINED",
                "message": "GEMINI_API_KEY is not set in AgroCycleAI/backend/.env.",
            },
        )
    return {
        "model": get_vision_model(),
        "model_version": MODEL_VERSION,
        "classes": CLASSES,
        "provider": "Google Gemini Vision",
    }


@router.post("/residue/identify")
async def identify_residue(image: UploadFile = File(...)) -> dict[str, Any]:
    """Identify crop residue from an uploaded photo using Gemini Vision."""
    api_key = _get_gemini_key()
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "MODEL_NOT_TRAINED",
                "message": "Set GEMINI_API_KEY in AgroCycleAI/backend/.env to enable real AI identification.",
            },
        )

    mime = (image.content_type or "image/jpeg").lower()
    if mime == "image/jpg":
        mime = "image/jpeg"
    if mime not in ALLOWED_MIMES:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_IMAGE", "message": "Upload a JPG, PNG, or WebP image."},
        )

    raw_bytes = await image.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail={"code": "EMPTY_IMAGE", "message": "Uploaded image is empty."},
        )
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=400,
            detail={"code": "IMAGE_TOO_LARGE", "message": "Image must be under 10 MB."},
        )

    prompt = (
        "You are an agricultural crop-residue vision classifier for Indian farms. "
        "Classify the crop residue shown in this image into EXACTLY ONE of these class_id values: "
        "rice_straw, wheat_straw, corn_residue, sugarcane_residue, other. "
        "If the image is not crop residue or is unclear, choose 'other' with low confidence (<50). "
        "Return JSON with: class_id (string), confidence (number 0-100), "
        "and top_predictions (array of up to 3 objects with class_id and confidence)."
    )

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": prompt},
                    {
                        "inline_data": {
                            "mime_type": mime,
                            "data": base64.b64encode(raw_bytes).decode("ascii"),
                        }
                    },
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 512,
            "thinkingConfig": {"thinkingBudget": 0},
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "class_id": {"type": "STRING", "enum": CLASSES},
                    "confidence": {"type": "NUMBER"},
                    "top_predictions": {
                        "type": "ARRAY",
                        "items": {
                            "type": "OBJECT",
                            "properties": {
                                "class_id": {"type": "STRING", "enum": CLASSES},
                                "confidence": {"type": "NUMBER"},
                            },
                            "required": ["class_id", "confidence"],
                        },
                    },
                },
                "required": ["class_id", "confidence"],
            },
        },
    }

    try:
        body = gemini_generate(payload, model=get_vision_model())
    except GeminiError as exc:
        if exc.code == "LLM_NOT_CONFIGURED":
            raise HTTPException(
                status_code=503,
                detail={"code": "MODEL_NOT_TRAINED", "message": exc.message},
            ) from exc
        raise HTTPException(
            status_code=502,
            detail={"code": "UPSTREAM_ERROR", "message": exc.message},
        ) from exc

    try:
        parts = body["candidates"][0]["content"]["parts"]
        text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
        if text.startswith("```"):
            text = text.strip("`").lstrip("json").strip()
        parsed = json.loads(text)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={"code": "PARSE_ERROR", "message": f"Could not parse AI vision response: {exc}"},
        ) from exc

    class_id = parsed.get("class_id", "other")
    if class_id not in CLASS_LABELS:
        class_id = "other"

    conf = float(parsed.get("confidence", 50.0))
    conf = max(0.0, min(100.0, round(conf, 2)))
    low_conf = conf < 60.0

    preds = []
    for p in parsed.get("top_predictions") or []:
        cid = p.get("class_id", "other")
        if cid not in CLASS_LABELS:
            cid = "other"
        preds.append({
            "class_id": cid,
            "label": CLASS_LABELS[cid],
            "confidence": max(0.0, min(100.0, round(float(p.get("confidence", 0.0)), 2))),
        })
    if not preds:
        preds = [{"class_id": class_id, "label": CLASS_LABELS[class_id], "confidence": conf}]

    return {
        "model": get_vision_model(),
        "model_version": MODEL_VERSION,
        "class_id": class_id,
        "residue_type": CLASS_LABELS[class_id],
        "confidence": conf,
        "confidence_level": _confidence_level(conf, low_conf),
        "low_confidence": low_conf,
        "top_predictions": preds[:3],
        "warnings": [],
    }
