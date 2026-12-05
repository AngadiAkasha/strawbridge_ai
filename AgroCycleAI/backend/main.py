"""main.py — AgroCycle AI FastAPI application.

Run from the backend folder:
    uvicorn main:app --reload --port 8000

Endpoints (all under /api):
    GET  /api/health          — liveness probe
    POST /api/valuation       — value a residue batch (ML if trained, else rule-based)
    GET  /api/model-info      — trained model metadata (404 if none)
    GET  /api/market-context  — last 14 days of mandi modal price for a commodity
    POST /api/residue/identify    — classify a residue photo (Gemini Vision)
    GET  /api/residue/model-info  — vision model metadata
    GET  /api/chat                — verified Gemini connection status
    POST /api/chat               — AgroSaathi chat (Gemini, shared service)
    POST /api/chat/agrocycle     — AgroCycle Assistant chat (same Gemini service)

The Gemini API key is read from GEMINI_API_KEY (environment or backend/.env)
by gemini_service.py — the ONE shared integration used by all assistants.
"""

from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from chat import router as chat_router
from market import router as market_router
from residue import router as residue_router
from valuation import router as valuation_router

app = FastAPI(
    title="AgroCycle AI API",
    description="Crop residue valuation and mandi market context. "
                "Rule-based fallback uses PROTOTYPE sample prices (demo values), "
                "not market prices.",
    version="0.2.0",
)

# CORS: allow local dev frontends plus any deployed FRONTEND_ORIGIN(s)
# (comma-separated, e.g. "https://agrocycle-ai-frontend.onrender.com").
_allowed_origins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5500",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "null",
]
_extra_origins = os.getenv("FRONTEND_ORIGIN", "")
for _origin in _extra_origins.split(","):
    _clean = _origin.strip().rstrip("/")
    if _clean and _clean not in _allowed_origins:
        _allowed_origins.append(_clean)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=r"^https://[a-zA-Z0-9-]+\.onrender\.com$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers are mounted under /api.
app.include_router(valuation_router, prefix="/api")
app.include_router(market_router, prefix="/api")
app.include_router(residue_router, prefix="/api")
app.include_router(chat_router, prefix="/api")


@app.get("/api/health")
def health():
    """Liveness probe. Does not depend on the model or CSVs."""
    return {"status": "ok", "service": "AgroCycle AI API"}


if __name__ == "__main__":
    # Convenience: `python main.py` also starts the server.
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
