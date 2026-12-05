# AgroCycle AI — Backend

A FastAPI backend that values post-harvest crop residue (per tonne and total),
serves mandi (AGMARKNET-style) grain prices as **market context only**, and runs
the **ONE shared Gemini chat service** used by both assistants.

There are several operating modes:

1. **Rule-based fallback** — always available. Uses PROTOTYPE sample base prices
   (demo values, **not** market prices). Identical logic to the frontend prototype.
2. **ML model** — optional. A RandomForestRegressor trained on your own
   `price_ladder.csv`. Only as good as your dataset; the API reports its metrics,
   never an "accuracy" claim.
3. **Gemini chat (both assistants)** — `chat.py` + `gemini_service.py` provide the
   single Gemini integration used by the AgroSaathi page chat
   (`POST /api/chat`) and the AgroCycle Assistant panel
   (`POST /api/chat/agrocycle`). The API key is read from `GEMINI_API_KEY`
   (environment or `backend/.env`) by `gemini_service.py` — the **one** shared
   service also used by residue photo identification. Without a key the
   endpoints return honest 503s and the frontend falls back to its local
   offline answers, clearly labelled.

No CSV column name is hard-coded anywhere. Every column the code reads comes from
`column_mapping.json`, which **you** fill in after inspecting the real data.

---

## Chat endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET  /api/chat/status` | **Actually verifies** the key by listing models. Returns `status`: `connected` \| `not_configured` \| `invalid_key` \| `unreachable` (+ `model`, `latency_ms`). The UI may show "Connected" ONLY when this really succeeded. |
| `POST /api/chat` | AgroSaathi. Body: `{question, history[], language, app_context}`. Answer in the farmer's language (en/hi/te); refuses to invent prices/schemes/buyers. |
| `POST /api/chat/agrocycle` | AgroCycle Assistant. Same shared service; returns `{answer, actions[], follow_ups[]}` with actions limited to a safe whitelist that the frontend re-validates. |

Errors are mapped to safe, farmer-friendly messages (`API_KEY_INVALID`,
`MODEL_NOT_FOUND`, `RATE_LIMITED` + `retry_after`, `TIMEOUT`, …) — no key
material is ever logged, echoed, or returned.

---

## Environment variables (names only)

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key (Google AI Studio). **Required** for chat + photo identification. |
| `GEMINI_TEXT_MODEL` | Optional. Default `gemini-2.5-flash`. |
| `GEMINI_VISION_MODEL` | Optional. Default `gemini-2.5-flash`. |
| `API_KEY` | Optional bearer token if you want to authenticate frontend calls. |

Set them in `backend/.env` (git-ignored) — never in the frontend or
`.env.example` (which stays a template with placeholders).

---

## Layout

```
AgroCycleAI/
├── data/                 # YOU place mandi_prices.csv and price_ladder.csv here
├── models/               # created automatically; price_model.pkl + meta land here
└── backend/
    ├── main.py           # FastAPI app (CORS, routers, /api/health)
    ├── gemini_service.py # ONE shared Gemini client: key loading, error mapping,
    │                    # connection verification, prompts for BOTH assistants
    ├── chat.py           # GET /api/chat/status, POST /api/chat, POST /api/chat/agrocycle
    ├── valuation.py      # POST /api/valuation, GET /api/model-info
    ├── market.py         # GET /api/market-context
    ├── residue.py        # POST /api/residue/identify (Gemini Vision), GET /api/residue/model-info
    ├── check_mandi_data.py   # inspect the CSVs (columns, dtypes, stats, suggestions)
    ├── train_price_model.py  # --inspect (default) or --train
    ├── column_mapping.json   # YOU edit this after inspecting
    ├── requirements.txt
    └── README.md
```

---

## Setup

```bash
cd AgroCycleAI/backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then paste YOUR GEMINI_API_KEY into .env
```

Place your two real CSVs in `../data/`:

- `data/mandi_prices.csv`  — AGMARKNET-style mandi prices
- `data/price_ladder.csv`  — the dataset you will train the price model on

**Do not generate fake versions of these files.** The whole design assumes you
bring real data and map its columns by hand.

---

## Run order

```bash
# 0) Start the API (no key needed to start; chat/photo AI return honest 503s):
uvicorn main:app --reload --port 8000

# 1) Inspect both CSVs. Prints columns, dtypes, shape, head, nulls, unique
#    counts, top values for low-cardinality text columns, numeric describe(),
#    and keyword SUGGESTIONS (verify manually — never auto-applied).
python check_mandi_data.py

# 2) Same inspection via the trainer (default mode == --inspect):
python train_price_model.py --inspect

# 3) Edit backend/column_mapping.json by hand, using the report above.
#    Fill the null fields and the residue_name_aliases.

# 4) Train the model. It REFUSES to run until the mapping is complete and every
#    mapped column exists in the CSV. Reports MAE, RMSE, R^2 and a naive
#    baseline; warns if the model doesn't beat the baseline or the dataset is
#    small (< ~200 rows). Saves models/price_model.pkl + models/price_model_meta.json.
python train_price_model.py --train
```

While the mapping is unfilled, the API still works: `/api/valuation` returns the
rule-based result with `method: "rule-based-v1"` and a warning, and
`/api/market-context` returns an empty series with `source: null`.

The frontend (the repository root — `index.html` + `js/`) talks to this backend
through `js/config.js` (`baseUrl: "http://localhost:8000"`). Serve the root with
any static server (e.g. `python -m http.server 5500`) — the backend's CORS list
covers common local dev ports and `file://`.

---

## column_mapping.json

```json
{
  "price_ladder": {
    "file": "price_ladder.csv",
    "target_price_column": null,
    "target_unit_note": "state the unit here, e.g. INR per tonne",
    "residue_type_column": null,
    "moisture_column": null,
    "categorical_feature_columns": [],
    "numeric_feature_columns": [],
    "residue_name_aliases": {
      "Rice Straw": [], "Wheat Straw": [], "Maize Stover": [],
      "Cotton Stalk": [], "Sugarcane Bagasse": []
    }
  },
  "mandi": {
    "file": "mandi_prices.csv",
    "commodity_column": null,
    "date_column": null,
    "modal_price_column": null,
    "state_column": null,
    "commodity_filter_regex": "Paddy|Rice"
  }
}
```

Notes:

- `residue_type_column` should also be listed in `categorical_feature_columns`
  if you want residue type to be a model feature (you almost certainly do).
- `moisture_column` should also be listed in `numeric_feature_columns` if you
  want moisture to be a model feature.
- `residue_name_aliases` maps each canonical residue name to the strings that
  actually appear for it in your CSV (e.g. `"Rice Straw": ["rice straw",
  "paddy straw"]`). Used at predict time so a farmer's "Rice Straw" request
  matches the value the model was trained on.
- A column whose name suggests a quantity is **not** used as a feature unless
  you explicitly list it in `numeric_feature_columns`.

---

## Example calls

```bash
# Health
curl http://localhost:8000/api/health

# Valuation (rule-based if no model is trained)
curl -X POST http://localhost:8000/api/valuation \
  -H "Content-Type: application/json" \
  -d '{"residue_type":"Rice Straw","quantity_tonnes":12.5,"moisture_percent":18}'

# Model info (404 if no model trained)
curl http://localhost:8000/api/model-info

# Mandi market context (last 14 days of mean modal price)
curl "http://localhost:8000/api/market-context?commodity=Paddy"
```

### Valuation response shape

```json
{
  "residue_type": "Rice Straw",
  "quantity_tonnes": 12.5,
  "moisture_percent": 18,
  "final_price_per_tonne": 2550.0,
  "estimated_value": 31875,
  "currency": "INR",
  "method": "rule-based-v1",
  "model_version": null,
  "price_range_per_tonne": null,
  "market_context": {
    "commodity": "Paddy",
    "latest_modal_price_per_quintal": 2850.0,
    "as_of": "2026-11-21"
  },
  "warnings": [
    "ML model not trained; using prototype rule-based estimate. Sample base prices are demo values, not market prices."
  ]
}
```

With a trained model, `method` becomes `"random-forest-v1"`, `model_version` is
set, `price_range_per_tonne` is `{low, high}` (10th–90th percentile of the
trees' predictions), and `warnings` lists any features filled from training
defaults.

---

## Limitations

- **The prototype model is only as good as the dataset.** A RandomForest trained
  on a small or unrepresentative `price_ladder.csv` will not generalise. The
  trainer prints MAE/RMSE/R² and a naive baseline; if the model does not beat the
  baseline, do not trust its predictions. No part of this code claims the model
  is "accurate".
- **Paddy mandi prices are context, not straw prices.** `/api/market-context`
  returns grain (paddy) modal prices from the mandi file. These describe the
  grain market. They are **never** converted into a straw/residue price anywhere
  in this codebase. They are shown alongside the valuation for human context only.
- **Sample prices in the fallback are demo values.** The rule-based base prices
  (Rice Straw 2550, Wheat Straw 2300, … INR/tonne) and the moisture adjustments
  are PROTOTYPE sample numbers matching the frontend demo. They are not sourced
  from any market and must not be quoted as market rates.
- **No fabricated data.** If a CSV, column, or the trained model is missing, the
  relevant endpoint returns a graceful fallback (rule-based valuation, empty
  market series, or 404) rather than inventing numbers.
