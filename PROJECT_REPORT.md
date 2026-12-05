# AgroCycle AI — Enhancement Project Report

Date: 2026-12-03 · Scope: Parts 1–14 of the enhancement prompt, executed against the uploaded `AgroCycleAI_modular.zip` codebase.

---

## 1. Project architecture (unchanged shape, strengthened core)

- **Frontend:** plain static SPA — `index.html` (hash routing) + `js/app.js` (~7.6k lines, shared top-level scope) + `js/features.js` (Day-14 modules) + `css/styles.css`. No build step; served by any static server. CDNs already in use: Tailwind, Lucide, MapLibre (intro), Leaflet (buyers map).
- **Backend:** FastAPI (`AgroCycleAI/backend/`): `main.py`, `valuation.py` (rule-based + optional ML), `market.py` (mandi context), `residue.py` (Gemini Vision), and **new** `gemini_service.py` + `chat.py`.
- **New module layer (all optional, isolated):** `js/i18n.js` + `js/i18n/*.js` (centralized i18n), `js/quote.js` (Quote Slip + PDF + WhatsApp), `js/wheat-trail.js` (canvas trail), `js/tts.js` (TTS service).

```
Browser ──► static pages (no secrets)
   │
   ├─ POST /api/chat            ─ AgroSaathi (language-aware answers)
   ├─ POST /api/chat/agrocycle  ─ AgroCycle Assistant (actions whitelist)
   ├─ GET  /api/chat/status     ─ VERIFIED connection state
   ├─ POST /api/valuation, /api/market-context, /api/residue/identify
   ▼
gemini_service.py  (ONE shared Gemini client; key from backend .env only)
```

## 2. Features implemented (status)

| Feature | Status | Evidence |
| --- | --- | --- |
| Gemini — centralized backend service, both assistants | **Completed** | E2E in headless Chrome: status pill/strip show verified states; chat falls back with honest warnings |
| Gemini — key security (backend-only) | **Completed** | Browser key store removed + legacy keys purged from devices; 17/17 backend tests assert no key material in responses |
| Multilingual UI (en-IN / te-IN / hi-IN) | **Completed** | 564-entry Telugu + 565-entry Hindi dictionaries; verified live on home, dashboard, buyers, quote, agrosaathi pages |
| Voice input (STT) | **Preserved + verified** | `?nospeech=1` fallback message + disabled mic verified; language map en/hi/te intact |
| Buyer comparison + logistics | **Completed** | New: quantity selector, transport-rate config, per-buyer distance overrides, accepted-types / required-qty / data-source chips, exclusion notice; math verified against hand calculations |
| Farmer Quote Slip | **Completed** | `#/quote`; values match buyers page exactly (asserted by test); reference number, date, disclaimer, data-source status |
| Quote Slip PDF | **Completed** | html2pdf (lazy CDN) → real A4 PDF downloaded and validated in tests; print fallback path |
| WhatsApp sharing | **Completed** | Editable preview modal; `wa.me` link verified; nothing auto-sent, no delivery claims |
| Golden wheat trail | **Completed** | Canvas overlay verified rendering (1,817 painted px); reduced-motion disables it; pointer-events:none |
| Responsive + accessibility | **Completed** | 0 px horizontal overflow on 10 pages at 375×812; 3px amber `:focus-visible` outline; touch-target bumps |
| Security fixes | **Completed** | `.env.example`/`.env` sanitized; exposed key flagged for rotation (see §16) |
| Mithi Tiny TTS | **Researched; integration code + docs shipped; model files NOT bundled** | Stage C facts verified from official sources; module + adapter docs + fallback active (see §14) |

## 3. Existing features preserved

All original flows were kept and re-verified rather than replaced: intro/skip, upload → identify (incl. honest DEMO/MANUAL/AI badges), details form + form voice input, valuation (what-if moisture chips), buyer matching/map/details modals, result page, history + samples, requirements board, report, profile/farms, demo auth, machinery/logistics + carbon certificate (features.js), AgroSaathi chat + offline KB answers, AgroCycle panel (actions, figure-check, cooldown, demo sell-interest). The only deliberate behavioural change: the AgroCycle Assistant's Gemini path now goes through the backend (browser-stored keys are no longer supported, by design — Part 2 requirement).

## 4. Files modified

| File | Change |
| --- | --- |
| `AgroCycleAI/backend/main.py` | Mount chat router; CORS +localhost:8080; docs |
| `AgroCycleAI/backend/residue.py` | Uses shared `gemini_service` (key/model/error mapping); safe mapped errors |
| `AgroCycleAI/backend/.env`, `.env.example` | Real-looking key **removed** (rotate it!); template placeholders + env docs |
| `js/app.js` | Assistant rewire (backend chat, verified statuses, key purging); buyers-page settings (quantity/rate/distances), meta chips, new table columns; quote hand-off; AgroSaathi status strip states; TTS routing + Listen buttons; `#/quote` route + active-more |
| `js/features.js` | Language switch delegates to `AgroI18n`; 3 languages (pa removed); `SB_I18N` exposed; icon-safe `applyLang` fix |
| `js/config.example.js` | Docs for shared backend; geminiProxyUrl marked legacy |
| `index.html` | Script tags (i18n, quote, wheat, tts), `#/quote` page section + nav entry |
| `css/styles.css` | +~130 lines: buyers settings/chips, quote slip, WhatsApp preview, wheat canvas, TTS buttons, focus-visible + touch targets, print styles |
| `AgroCycleAI/backend/README.md` | Chat endpoints, env vars, updated layout/run order |

## 5. New files created

`AgroCycleAI/backend/gemini_service.py`, `AgroCycleAI/backend/chat.py`, `js/i18n.js`, `js/i18n/en-IN.js`, `js/i18n/te-IN.js`, `js/i18n/hi-IN.js`, `js/quote.js`, `js/wheat-trail.js`, `js/tts.js`, `js/tts/README-MITHI-TINY.md`, `README.md` (root), `PROJECT_REPORT.md` (this file).

## 6. Dependencies installed

**None new.** No `npm install`, no new pip packages: `gemini_service.py` uses the stdlib `urllib` (consistent with `residue.py`'s original approach); the frontend continues to use CDNs already referenced, plus `html2pdf.js` **loaded lazily at click-time** (not a page-weight dependency). Backend requirements unchanged (fastapi, uvicorn, pandas, numpy, scikit-learn, joblib, pydantic).

## 7. Environment variables required (names only)

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI chat + photo identification | Gemini key (backend `.env`) |
| `GEMINI_TEXT_MODEL` | No (default `gemini-2.5-flash`) | Chat model override |
| `GEMINI_VISION_MODEL` | No (default `gemini-2.5-flash`) | Vision model override |
| `API_KEY` | No | Optional bearer auth for backend calls |

Frontend config (git-ignored `js/config.js`): `baseUrl` (e.g. `http://localhost:8000`; `""` = demo mode), `timeoutMs`, `apiKey`, legacy `geminiProxyUrl`.

## 8. Gemini setup instructions

1. `cd AgroCycleAI/backend && pip install -r requirements.txt`
2. `cp .env.example .env` and paste your key from [Google AI Studio](https://aistudio.google.com) into `GEMINI_API_KEY=…`
3. `uvicorn main:app --port 8000`
4. Serve the root folder (`python -m http.server 5500`) with `js/config.js` → `baseUrl: "http://localhost:8000"`.
5. Verify via `GET /api/chat/status` — `status: "connected"` means the key was really verified against Google. The UI shows "Connected" **only** after this; `invalid_key`/`unreachable` are shown as "Connection failed"/"Service unavailable", and the assistants fall back to clearly-labelled offline answers.

## 9. Language configuration

Three languages: **en-IN, te-IN, hi-IN** (`AgroI18n.SUPPORTED`). The navbar selector (EN / తె / हिं) is the single entry point: it persists the choice, updates `<html lang>`, syncs the AgroSaathi answer language, re-translates the whole interface (including dynamically rendered pages via a MutationObserver-driven DOM pass), and preserves the current page and all chat history. Switching back to English restores original text nodes from an undo log. Dictionaries live in `js/i18n/{en,te,hi}-IN.js` (plain script files mirroring the suggested `.json` layout, so the app also works from `file://` without fetch/CORS). Assistant answers follow the language via the `language` field sent to the backend.

## 10. STT support and limitations

Preserved unchanged: browser `SpeechRecognition` (webkit prefix) with interim results + a 4-second silence timeout, mic buttons on the AgroSaathi chat and the quantity/moisture fields, recognized text placed in the editable input, error mapping, and the `?nospeech=1` unsupported-browser path (verified: mic disabled + "Voice input isn't supported in this browser. Please type your question."). Language support depends on the browser/device speech service (en-IN/hi-IN/te-IN mapped; unsupported languages produce an explicit message — the page keeps the honest warning). **Not testable headlessly:** real microphone capture (no audio input in the sandbox) and vendor-specific language availability — flagged as "Not tested (no microphone)" below.

## 11. Buyer and logistics calculation explanation

All buyer math stays in the app's pure functions — one path for the comparison page **and** the Quote Slip:

- `Gross (Revenue) = Quantity (t) × Buyer price per tonne`
- `Transportation cost = Distance (km) × Transport rate (₹/t·km) × Quantity`
- `Other charges (Collection) = Collection ₹/t × Quantity`
- `Estimated net proceeds = Gross − Transportation − Other charges`
- `rankBuyers()` sorts by net proceeds (recommended = ranked[0]); buyers with missing price/distance/quantity are excluded and an exclusion notice is shown; negative nets are kept and labelled "Not financially favourable". Units are consistent (tonnes, km, ₹). The comparison-settings card lets the farmer change quantity (which re-runs `calculateValuation`, the same function the valuation page uses) and the transport rate, and override individual buyer distances — every change re-ranks through the same functions. Every buyer row carries an honest **"Sample data — not verified"** source chip joined from the existing requirements board (accepted types, required quantity range).

## 12. PDF and WhatsApp functionality

- **PDF:** "Download PDF" lazy-loads `html2pdf.js@0.10.2` (jsDelivr) only on first click, rasterises the slip DOM to a single A4 page — Telugu/Hindi text renders exactly as the device shows it — and saves `<reference>.pdf`. If the library cannot load (offline), the browser print dialog opens with "Save as PDF" guidance (print CSS hides app chrome). Verified: real 10 KB and 195 KB single-page PDFs downloaded during tests, header/EOF validated.
- **WhatsApp:** "Share on WhatsApp" opens a modal with the full prepared message in an **editable** textarea. "Open WhatsApp" opens `https://wa.me/?text=…` (new tab; location fallback if popups are blocked). Nothing is ever sent automatically, and the toast explicitly says sharing completes only when the farmer presses Send in WhatsApp.

## 13. Wheat animation implementation

`js/wheat-trail.js`: fixed full-viewport canvas (`#wheatCanvas`, `pointer-events: none`, z-index 60 — never blocks clicks and never hides the cursor). Wheat stalk particles (curved stem + 4–7 alternating grains, `#F59E0B` / `#EA580C`) spawn **only** on pointer movement (plus a small tap burst); a single `requestAnimationFrame` loop runs only while particles exist; hard cap 70 particles; DPR-aware resize handler; `visibilitychange` pauses and clears; `prefers-reduced-motion: reduce` disables the effect entirely; `pagehide` removes all listeners. Over information zones (inputs, tables, chat, cards, modals) the trail's alpha drops to ~0.18 so reading is never disturbed.

## 14. Mithi Tiny feasibility and implementation status

**Status: feasibility RESEARCHED and verified; integration code + operator guide shipped; model files deliberately NOT bundled; active engine = browser SpeechSynthesis fallback.**

Verified facts (2026-12-03, from the official model page/demo and the demo's own source code): Apache-2.0; 11 Indian languages including Telugu, Hindi, English; 2 voices (Satvik, Charvi); browser inference genuinely supported — the official demo is a fully client-side static page running ONNX Runtime Web 1.20.1 (WASM) + **Pyodide 0.26.4** + espeak-ng WASM; ~34 MB of gzipped ONNX graphs + Pyodide ≈ **~45 MB first load** (then browser-cached); multi-thread WASM needs cross-origin isolation (HTTPS + COOP/COEP), otherwise 1 thread; no hosted API and no npm package — the only browser integration is the demo's own module files.

Why not bundled: Hugging Face rate-limited this entire network (HTTP 429 on every endpoint — verified repeatedly), so the weights could not be downloaded here; and per the architecture rule, the app must never depend on it. What shipped instead: `js/tts.js` (shared TTS service with play/pause/stop/replay, one session at a time, resource release, automatic fallback with clear engine labels) used by **both** assistants; and `js/tts/README-MITHI-TINY.md` with the verified fact table, exact vendoring file list, a complete `agro-adapter.js` sample matching the demo's verified worker protocol (`init`/`synth`/`chunk`/`done`, `take.audio()` → Float32Array @ 24 kHz), the enable flag, and the HTTPS/COOP-COEP requirement. Enabling is a two-file operation for the operator; until then the browser SpeechSynthesis speaks with the label "Device voice (browser)", and if speech fails entirely the text answers remain (verified).

## 15. Test results (executed, not assumed)

**Backend API (`scripts/test_backend.py`, run 2026-12-03): 17/17 PASS**
health; chat-status not_configured + model name + no key material; blank/over-long question 422; unknown language graceful; no-key chat 503 `LLM_NOT_CONFIGURED` (both assistants, no key material); valuation 12.5 t Rice Straw 14% → ₹33,125 @ ₹2,650 and 8 t Wheat Straw 16% → ₹18,400 @ ₹2,300; negative quantity 422; market-context Paddy; model-info 404; residue model-info 503 `MODEL_NOT_TRAINED`; CORS preflight for the frontend origin.

**Frontend, in-browser (`scripts/test_frontend.js`, headless Chrome): 20/20 PASS**
`calculateBuyerNet` 4 value checks; `rankBuyers` ordering/sequential-ranks/descending; malformed-buyer exclusion (missing price/distance, NaN price); negative-net buyer kept; `calculateLogistics` 3 checks; net identity; **quote-slip net == buyers-page net**; distance-override helpers; i18n supported-languages, missing-key fallback, Telugu string.

**E2E flows (headless Chrome, real backend on :8000):**
- Upload → identify → backend 503 (no key) → **honest MANUAL SELECTION fallback** (no fake AI result) ✓
- Full farmer flow ×3 crops (Rice 12.5 t, Wheat 8 t, Sugarcane Bagasse 25 t): valuation + all 9 buyer net-proceeds figures match hand computation ✓
- Comparison settings: quantity 20 t + rate ₹15 + Buyer-B distance 5 km override → re-ranking matches hand calculation (B ₹53,700 > C ₹50,000 > A ₹47,000) ✓
- Quote slip values == buyers page; reference number; disclaimer; data-source label ✓
- WhatsApp: message content, editable preview, `wa.me/?text=` link (window.open captured) ✓
- PDF: library lazy-loads, two real A4 PDFs saved and validated ✓
- Language switching: EN→TE→HI→EN round-trip; nav/hero/dashboard/buyers/quote/agrosaathi translated; chat history preserved; answer-language select synced; `<html lang>` updated ✓
- STT: `?nospeech=1` → mic disabled + explicit message; text input remains ✓
- Invalid backend key (`?api=` to a bogus-key instance): status pill "Connection failed", AgroSaathi strip "Gemini key invalid on backend — offline answers", chat falls back with honest warning — **"Connected" never shown unverified** ✓
- Wheat trail: canvas active, particles render (1,817 painted px), CSS `pointer-events:none` ✓
- TTS: Listen buttons render on assistant messages; with no voices available the state resets and "Speech unavailable — text is still shown" — text stays visible ✓
- Responsive: 0 px horizontal overflow across 10 routes at 375×812 ✓
- Page errors during the whole session: none ✓

**Not tested:** real microphone STT (no audio device in the sandbox); Gemini with a valid key (none available — all key-dependent paths verified via their no-key and invalid-key code paths); Mithi Tiny actual audio output (not bundled — see §14); real WhatsApp delivery (out of scope by design — user-controlled).

## 16. Known issues

1. **Rotate the previously committed key.** The uploaded `.env` **and** `.env.example` contained the same real-looking 53-char key (format `AQ.A…`, not a Google `AIza…` key). Both files are now sanitized; the key was likely never a valid Gemini key, but treat it as compromised and rotate it. No secret values are printed in this report.
2. Gemini answers require a valid operator key; until then both assistants honestly run in offline/keyword mode (by design).
3. Backend error message strings are English-only (UI chrome and status pills are translated; deep backend messages are not).
4. Buyer names/prices are sample data; the map uses illustrative demo coordinates (pre-existing, labelled).
5. First PDF click needs the html2pdf CDN; offline it falls back to the print dialog.
6. The browser SpeechSynthesis voice availability for Telugu/Hindi varies by device — the UI says so explicitly when no voice is installed.

## 17. Remaining tasks (not blocking)

- Provide a real Gemini key and confirm a live "Connected" → Gemini-answer E2E (all other states already verified).
- Optional: vendor the Mithi Tiny files (`js/tts/README-MITHI-TINY.md`) and flip the enable flag; serve over HTTPS + COOP/COEP for multithreaded WASM.
- Optional: replace the sample BUYERS/requirements with real verified data via a backend `/api/buyers` endpoint (the functions are already data-source-agnostic).
- Real-device STT/TTS testing on low-end Android phones.
