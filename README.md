# AgroCycle AI (StrawBridge AI frontend)

A farmer-focused web app that turns post-harvest crop residue into a measurable,
sellable plan: AI photo identification (farmer-confirmed), smart valuation,
net-profit buyer matching, a Farmer Quote Slip with PDF + WhatsApp sharing, and
two AI assistants — all in **English, Telugu and Hindi**.

> **Honest data policy.** Prices, buyers, distances and costs in this prototype
> are **sample/demo values**, always labelled as such. Nothing here is a
> verified buyer offer or a guaranteed payment.

---

## Quick start (two terminals)

```bash
# 1) Backend — FastAPI + the ONE shared Gemini service
cd AgroCycleAI/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # paste YOUR GEMINI_API_KEY into .env
uvicorn main:app --reload --port 8000

# 2) Frontend — plain static files, no build step
python -m http.server 5500    # from THIS directory
# open http://127.0.0.1:5500/
```

`js/config.js` (git-ignored, copy from `js/config.example.js`) points the
frontend at the backend (`baseUrl: "http://localhost:8000"`).

**Gemini setup:** get a free key at [Google AI Studio](https://aistudio.google.com)
and paste it into `AgroCycleAI/backend/.env` as `GEMINI_API_KEY=…`. The key
lives ONLY on the backend — it is never in frontend code or browser requests.
`GET /api/chat/status` is what really verifies the connection; the UI shows
"Connected" only after that check succeeds. Without a key the whole app still
works — assistants fall back to clearly-labelled offline answers.

---

## What's inside

```
index.html              SPA shell (hash routing; pages injected/marked up by JS)
js/app.js               Core app: routing, analyze → valuation → buyers → result,
                        both assistants, voice input, buyer math (pure functions)
js/features.js          Day-14 features (machinery/logistics, carbon, smart pricing)
js/i18n.js              Centralized i18n engine (en-IN / te-IN / hi-IN)
js/i18n/*.js            Translation dictionaries (per-language files)
js/quote.js             Farmer Quote Slip (view + PDF + WhatsApp sharing)
js/wheat-trail.js       Golden wheat pointer trail (canvas, reduced-motion aware)
js/tts.js               TTS service: optional Mithi Tiny + browser fallback
js/tts/                 Mithi Tiny vendoring docs (README-MITHI-TINY.md)
css/styles.css           All styles (incl. print + a11y passes)
AgroCycleAI/            FastAPI backend (see AgroCycleAI/backend/README.md)
assets/                 Field imagery
```

### Key features

- **Gemini assistants (AgroSaathi + AgroCycle Assistant)** — one shared backend
  service; answers follow the farmer's selected language; honest failures.
- **Full multilingual UI** — English (en-IN), Telugu (te-IN), Hindi (hi-IN):
  every farmer-facing page, form, notification, error, loading state and the
  Quote Slip. Switching language keeps the current page and chat history.
- **Voice input (STT)** — browser speech recognition for en/hi/te where the
  device supports it, with a clear message + typing fallback where it doesn't.
- **Buyer comparison** — ranked by estimated **net proceeds** with configurable
  quantity, transport rate and per-buyer distance scenarios; missing data is
  flagged, never invented. Buyer records carry an honest
  "Sample data — not verified" source label.
- **Farmer Quote Slip** — `#/quote`; one-page estimate (reference number,
  disclaimer: *ESTIMATE ONLY — NOT A CONFIRMED BUYER OFFER OR GUARANTEED
  PAYMENT*), PDF download (rasterised so Telugu/Hindi render on any device),
  print fallback, and **WhatsApp sharing with an editable preview** — nothing
  is sent until the farmer presses Send in WhatsApp.
- **Golden wheat trail** — subtle canvas animation; disabled by
  `prefers-reduced-motion`, dimmed over information zones, pointer-events none.

### Optional: Mithi Tiny on-device TTS

Off by default; the default voice is the browser's built-in SpeechSynthesis.
Mithi Tiny (Apache-2.0, 11 Indian languages incl. Telugu/Hindi) can be enabled
by vendoring its files — see `js/tts/README-MITHI-TINY.md` for verified facts,
requirements (≈45 MB first load, HTTPS + COOP/COEP for multithreading) and a
step-by-step guide. **The app never depends on it.**

---

## Tests

- Backend API regression: `python /path/to/scripts/test_backend.py`
  (expects the backend on port 8000 without a key; 17 checks).
- Frontend calculation/i18n checks: a headless-browser eval of
  `scripts/test_frontend.js` (20 checks: buyer math, ranking, exclusion of
  malformed buyers, quote-slip parity, i18n).

## Security notes

- The Gemini key stays in `AgroCycleAI/backend/.env` (git-ignored). The old
  browser-side key storage was removed and is actively purged from devices.
- `.env.example` is a template with placeholders only — **rotate** any key that
  was ever pasted into this project.
- Demo auth (login/register) is a local, clearly-labelled prototype — no real
  authentication.
