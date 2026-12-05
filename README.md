<div align="center">

# 🌾 AgroCycle AI (StrawBridge AI)

**Turn post-harvest crop residue into a clear, sellable plan — in English, Telugu, and Hindi.**

Farmers often lack transparent buyer price comparisons after harvest and end up burning residue or accepting unclear middleman quotes. AgroCycle AI (StrawBridge AI) pairs AI crop-residue photo checks with transport-aware net-proceeds buyer matching, a one-page Farmer Quote Slip (PDF + WhatsApp), and two multilingual Gemini assistants.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-14532D?style=for-the-badge" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.11+">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/Google%20Gemini-2.5%20Flash-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="Google Gemini API">
  <img src="https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/UI-Responsive%20SPA-D4A017?style=for-the-badge" alt="Responsive SPA">
  <img src="https://img.shields.io/badge/Tests-17%20Backend%20%7C%2020%20Frontend-22863A?style=for-the-badge" alt="Tests">
  <a href="https://github.com/AngadiAkasha/strawbridge_ai/pulls"><img src="https://img.shields.io/badge/PRs-Welcome-166534?style=for-the-badge" alt="PRs Welcome"></a>
  <a href="https://github.com/AngadiAkasha/strawbridge_ai/commits/main"><img src="https://img.shields.io/github/last-commit/AngadiAkasha/strawbridge_ai?style=for-the-badge&color=14532D" alt="Last Commit"></a>
  <a href="https://github.com/AngadiAkasha/strawbridge_ai/stargazers"><img src="https://img.shields.io/github/stars/AngadiAkasha/strawbridge_ai?style=for-the-badge&color=D4A017" alt="GitHub Stars"></a>
</p>

[Features](#-features) •
[Live Demo](https://agrocycle-ai-frontend.onrender.com) •
[Tech Stack](#-tech-stack) •
[Quick Start](#-getting-started) •
[Architecture](#-architecture) •
[Tests](#-testing) •
[Security](#-security-notes) •
[Roadmap](#-roadmap)

<br>

![AgroCycle AI Hero Screenshot](docs/images/hero-home.png)
*Placeholder: Replace with a screenshot or GIF of the landing page (`docs/images/hero-home.png`).*

</div>

> [!IMPORTANT]
> **Honest Data Policy:** Buyer prices, distances, logistics costs, and sample market rates in this prototype are **sample/demo values**, always labelled as such in the UI. Nothing in this app is a verified buyer offer or a guaranteed payment.

---

## 📑 Table of Contents

- [✨ Features](#-features)
- [🧰 Tech Stack](#-tech-stack)
- [🏗️ Architecture](#️-architecture)
- [🚀 Getting Started](#-getting-started)
- [📖 Usage Guide](#-usage-guide)
- [🔊 Optional: Mithi Tiny On-Device TTS](#-optional-mithi-tiny-on-device-tts)
- [🧪 Testing](#-testing)
- [🔐 Security Notes](#-security-notes)
- [🗺️ Roadmap](#️-roadmap)
- [🤝 Contributing, License & Author](#-contributing-license--author)

---

## ✨ Features

| Feature | Summary |
| :--- | :--- |
| 🎙️ **Multilingual Voice (STT & TTS)** | Browser speech-to-text and read-aloud answers in **English (`en-IN`), Telugu (`te-IN`), and Hindi (`hi-IN`)**, with typing fallback. |
| 🤖 **Gemini-Powered Assistants** | **AgroSaathi** and **StrawBridge AI Assistant** share one FastAPI Gemini service and answer in the farmer's selected language. |
| 📊 **Net-Proceeds Buyer Comparison** | Ranks buyers by estimated **net take-home proceeds** (`gross − transport − collection`) with configurable quantity, transport rate, and distance scenarios; incomplete buyer records are flagged and excluded. |
| 🧾 **Farmer Quote Slip (`#/quote`)** | One-page estimate with reference number, `ESTIMATE ONLY` disclaimer, rasterised PDF download (so Telugu/Hindi render cleanly), print fallback, and editable WhatsApp sharing. |
| 🌾 **Golden Wheat Pointer Trail** | Subtle canvas animation in `js/wheat-trail.js` that dims over content zones and disables automatically for `prefers-reduced-motion`. |
| 🔊 **Optional Mithi Tiny On-Device TTS** | Off by default; can be vendored for offline Indian-language speech synthesis without changing app behaviour. |

<details>
<summary><strong>🔍 Deep Dive: How Each Feature Works</strong></summary>

- **Multilingual UI & Voice (`js/i18n.js`, `js/i18n/*.js`, `js/app.js`):** Every farmer-facing page, form, error, loading state, and Quote Slip translates across `en-IN`, `te-IN`, and `hi-IN` while preserving the active route and chat history. Voice input uses the browser's `SpeechRecognition` / `webkitSpeechRecognition` API and shows a clear typing fallback when unsupported.
- **Shared Gemini Backend (`AgroCycleAI/backend/gemini_service.py`):** Powers `POST /api/residue/identify` (Gemini Vision photo classification), `POST /api/chat` (AgroSaathi), and `POST /api/chat/agrocycle` (StrawBridge AI Assistant). `GET /api/chat/status` verifies connectivity before the UI displays **Connected**. Without a key, assistants fall back to clearly labelled offline answers.
- **Buyer Math & Quote Slip Parity (`js/app.js`, `js/quote.js`):** Both the Buyers comparison page and the Farmer Quote Slip call the exact same pure functions (`calculateBuyerNet`, `calculateLogistics`, `rankBuyers`). PDF export clones `#quoteSlipDoc` and rasterises it via `html2pdf.js` so Telugu and Hindi scripts render reliably across devices. WhatsApp sharing opens an editable preview modal—nothing is sent until the farmer presses Send in WhatsApp.
- **Golden Wheat Trail (`js/wheat-trail.js`):** Uses `pointer-events: none`, respects `prefers-reduced-motion: reduce`, and dims over information cards.

</details>

---

## 🧰 Tech Stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=html,css,js,tailwind,python,fastapi,git,github,vscode" alt="Tech Stack Icons" />
</p>

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JS (ES6+) | Single-page app with hash routing, i18n engine (`en-IN`/`te-IN`/`hi-IN`), buyer math, and Quote Slip |
| **Frontend Libraries** | Tailwind CSS (CDN), Lucide Icons, MapLibre GL `4.7.1`, Leaflet `1.9.4`, `html2pdf.js` `0.10.2` | UI styling, icons, intro/field maps, and rasterised PDF export |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, `python-multipart`, Pydantic | REST API for residue vision, valuation, mandi market context, and Gemini chat |
| **AI / ML** | Google Gemini API (`gemini-2.5-flash`), Web Speech API, scikit-learn / Pandas / NumPy / joblib, Mithi Tiny (optional) | Vision classification, multilingual Q&A, browser STT/TTS, and optional price model |
| **Tools & Hosting** | Git, GitHub, VS Code, Antigravity, Render | Version control and separate Static Site + Web Service hosting |

---

## 🏗️ Architecture

### System & Secret Boundary

```mermaid
flowchart LR
    Farmer["👨‍🌾 Farmer (Browser)"] -->|"HTML / CSS / JS\nVoice STT/TTS • Buyer UI • Quote Slip"| Frontend["🌐 Frontend Static Site\n(index.html + js/config.js)"]
    Frontend -->|"HTTPS JSON / Multipart\n(No API keys in browser)"| Backend["⚡ FastAPI Backend\n(Port 8000 / Render $PORT)"]
    Backend -->|"Reads GEMINI_API_KEY"| Env["🔒 AgroCycleAI/backend/.env\n(or Render Env Vars)"]
    Backend -->|"x-goog-api-key"| Gemini["✨ Google Gemini API\n(gemini-2.5-flash)"]
```

### Buyer-Comparison Net-Proceeds Flow

```mermaid
flowchart TD
    A["Confirmed Residue + Quantity (tonnes) + Transport Rate"] --> B["Filter Buyers"]
    B -->|"Missing price or distance"| C["Flag & Exclude Buyer"]
    B -->|"Valid price_per_tonne & distance_km"| D["Gross = price_per_tonne × quantity"]
    D --> E["Transport = distance_km × rate × quantity"]
    E --> F["Collection = collection_cost_per_tonne × quantity"]
    F --> G["Net Proceeds = Gross − Transport − Collection"]
    G --> H["Rank Buyers by Net Proceeds (desc)"]
    H --> I["Render Buyers Table & Farmer Quote Slip (#/quote)"]
```

### Project Folder Structure

```text
strawbridge_ai/
├── index.html                          # SPA shell (hash routing; pages injected/updated by JS)
├── LICENSE                             # MIT License (Copyright 2026 Angadi Akash)
├── README.md                           # Project documentation
├── PROJECT_REPORT.md                   # Detailed project report
├── .gitignore                          # Excludes .env, js/config.js, .venv/, __pycache__/
├── assets/                             # Field gallery imagery & hero farmer portrait
├── css/
│   └── styles.css                      # Responsive layout, print styles, and accessibility passes
├── js/
│   ├── app.js                          # Routing, analyze -> valuation -> buyers -> result, assistants, voice
│   ├── features.js                     # Machinery/logistics, carbon & smart-pricing modules
│   ├── quote.js                        # Farmer Quote Slip (#/quote), rasterised PDF & WhatsApp preview
│   ├── i18n.js                         # Centralized i18n engine (en-IN / te-IN / hi-IN)
│   ├── i18n/                           # Translation dictionaries (en-IN.js, te-IN.js, hi-IN.js)
│   ├── tts.js                          # TTS wrapper (browser SpeechSynthesis + optional Mithi Tiny)
│   ├── tts/README-MITHI-TINY.md        # Step-by-step vendoring guide for Mithi Tiny TTS
│   ├── wheat-trail.js                  # Golden wheat canvas pointer trail
│   └── config.example.js               # Safe template for local/production backend URL
└── AgroCycleAI/
    ├── data/                           # Sample CSV datasets (mandi_prices.csv, price_ladder.csv)
    └── backend/
        ├── main.py                     # FastAPI app, CORS (localhost + Render), router mounting
        ├── gemini_service.py           # Shared Gemini REST client & key loader
        ├── chat.py                     # /api/chat, /api/chat/agrocycle, /api/chat/status
        ├── residue.py                  # /api/residue/identify (Gemini Vision) & /api/residue/model-info
        ├── valuation.py                # /api/valuation (ML if trained, else rule-based) & /api/model-info
        ├── market.py                   # /api/market-context (mandi CSV lookup)
        ├── train_price_model.py        # Optional scikit-learn RandomForest trainer
        ├── check_mandi_data.py         # CSV validation & safe reader
        ├── column_mapping.json         # Column mapping for mandi CSVs
        ├── requirements.txt            # Backend Python dependencies
        └── .env.example                # Safe environment variable template (placeholders only)
```

---

## 🚀 Getting Started

### Prerequisites

| Requirement | Details |
| :--- | :--- |
| **Python** | Python 3.11+ (tested with 3.11.9) |
| **Browser** | Modern Chrome / Edge / Firefox (Chrome/Edge recommended for Web Speech API STT) |
| **Gemini API Key** | Free key from [Google AI Studio](https://aistudio.google.com) *(optional — app still runs in offline fallback mode without it)* |
| **Git** | For cloning the repository |

### Step 1: Clone the repository

```bash
git clone https://github.com/AngadiAkasha/strawbridge_ai.git
cd strawbridge_ai
```

### Step 2: Create and activate a virtual environment

**Windows (PowerShell):**
```powershell
cd AgroCycleAI\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
cd AgroCycleAI/backend
python3 -m venv .venv
source .venv/bin/activate
```

### Step 3: Install dependencies

```bash
pip install -r requirements.txt
```

### Step 4: Configure environment variables

Copy the template to `.env` inside `AgroCycleAI/backend/`:

```bash
cp .env.example .env
```

Edit `AgroCycleAI/backend/.env`:

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Recommended | Your Google AI Studio key (used by Gemini Vision & both chat assistants) |
| `API_KEY` | Optional | Bearer token if you want to authenticate frontend requests to the backend |
| `FRONTEND_ORIGIN` | Production | Comma-separated allowed CORS origins (e.g. `https://agrocycle-ai-frontend.onrender.com`) |
| `GEMINI_TEXT_MODEL` | Optional | Defaults to `gemini-2.5-flash` |
| `GEMINI_VISION_MODEL` | Optional | Defaults to `gemini-2.5-flash` |

Also copy the frontend config template from the repo root:

```bash
# From the repository root
cp js/config.example.js js/config.js
```

Set `baseUrl: "http://localhost:8000"` in `js/config.js` for local development.

> [!TIP]
> You can skip `GEMINI_API_KEY` to test the UI and buyer math immediately — both assistants will fall back to clearly labelled offline answers.

### Step 5: Run the backend (Terminal 1)

```bash
# Inside AgroCycleAI/backend with .venv activated
uvicorn main:app --reload --port 8000
```

Verify at `http://127.0.0.1:8000/api/health` → `{"status":"ok","service":"AgroCycle AI API"}`.

### Step 6: Run the frontend (Terminal 2)

```bash
# From the repository root (where index.html lives)
python -m http.server 5500
```

### Step 7: Open the app & try the demo flow

1. Open **`http://127.0.0.1:5500/`** (or the [live Render demo](https://agrocycle-ai-frontend.onrender.com)).
2. Go to **Analyze Residue** → upload a crop photo (or pick a residue type) and enter quantity/moisture.
3. Proceed to **Valuation** → **Buyers** to compare buyers ranked by estimated net proceeds.
4. Click **Quote Slip** (`#/quote`) → download the PDF or preview the WhatsApp share message.

<details>
<summary><strong>🛠️ Troubleshooting Common Issues</strong></summary>

- **Assistant shows `Offline mode` or `Setup needed`:** Check that `js/config.js` has `baseUrl: "http://localhost:8000"` (or `BACKEND_URL` on Render) and `GEMINI_API_KEY` is set in `AgroCycleAI/backend/.env`.
- **Port `8000` or `5500` already in use:** Stop the existing process or pass `--port 8001` / `5501` and update `js/config.js` to match.
- **Mic permission denied / STT not supported:** Browser `SpeechRecognition` requires microphone permission and works best in Chrome/Edge over `localhost` or `https://`. On unsupported browsers, the app shows a clear message and lets you type instead.
- **Telugu/Hindi characters look blank in PDF:** Hard-refresh (`Ctrl+F5`) so the latest `js/quote.js` loads; it clones `#quoteSlipDoc` at `(0, 0)` and rasterises it with `html2pdf.js`. Use the browser **Print → Save as PDF** fallback if offline.

</details>

---

## 📖 Usage Guide

1. **Voice & Multilingual Chat (`#/agrosaathi` or floating assistant):** Choose **English**, **Hindi**, or **Telugu**, toggle **Read answers aloud** / **Send after speaking**, and ask questions by voice or text.
   ![AgroSaathi Voice & Chat](docs/images/agrosaathi-voice.png)
2. **Residue Analysis & Buyer Comparison (`#/analyze` → `#/buyers`):** Upload a field photo for Gemini Vision identification, adjust quantity/transport rate/per-buyer distances, and compare net take-home proceeds.
   ![Buyer Comparison Table](docs/images/buyer-comparison.png)
3. **Farmer Quote Slip (`#/quote`):** Review the `ESTIMATE ONLY` slip, download the rasterised PDF, or edit and open the prepared WhatsApp message.
   ![Farmer Quote Slip](docs/images/quote-slip.png)

---

## 🔊 Optional: Mithi Tiny On-Device TTS

The app uses the browser's built-in `SpeechSynthesis` by default and **never depends on Mithi Tiny**.

<details>
<summary><strong>How to enable Mithi Tiny (Apache-2.0, ~45 MB first load)</strong></summary>

1. Read [js/tts/README-MITHI-TINY.md](js/tts/README-MITHI-TINY.md) for verified model details and requirements (~45 MB first-load download; `HTTPS` + `COOP`/`COEP` headers for multithreading).
2. Vendor the Mithi Tiny runtime files into `js/tts/` as documented in that guide.
3. Reload the app — `js/tts.js` will detect the vendored files and offer Mithi Tiny for 11 Indian languages (including Telugu and Hindi) with automatic fallback to browser speech.

</details>

---

## 🧪 Testing

> [!NOTE]
> The previous README documents the two regression suites below (`17` backend checks and `20` frontend checks). Note that the `scripts/` directory is not currently present in this repository.

| Suite | Command | What It Checks | Checks |
| :--- | :--- | :--- | :---: |
| **Backend API Regression** | `python /path/to/scripts/test_backend.py` | Expects backend on port `8000` without a Gemini key; verifies endpoints & offline fallbacks | 17 |
| **Frontend Logic & i18n** | Headless-browser eval of `scripts/test_frontend.js` | Buyer math, ranking, exclusion of malformed buyers, quote-slip parity, i18n | 20 |

**Example expected output (live backend smoke check):**
```text
GET /api/health      -> 200 {"status": "ok", "service": "AgroCycle AI API"}
GET /api/chat/status -> 200 {"status": "connected", "model": "gemini-2.5-flash"}
```

---

## 🔐 Security Notes

> [!WARNING]
> **Never commit `AgroCycleAI/backend/.env` or `js/config.js` to GitHub.** Both are excluded in `.gitignore`.

- [x] **Backend-only Gemini key:** `GEMINI_API_KEY` lives exclusively in `AgroCycleAI/backend/.env` (or Render Environment Variables) — never in frontend HTML/JS or browser requests.
- [x] **Safe templates:** `.env.example` and `js/config.example.js` contain placeholders only. Rotate any key that was ever pasted into a tracked file.
- [x] **Purged legacy browser storage:** Old browser-side key storage was removed and is actively purged on load.
- [x] **Demo auth disclaimer:** Login/register is a local, clearly labelled prototype with no real authentication.

---

## 🗺️ Roadmap

- [x] Gemini Vision residue photo identification + farmer confirmation
- [x] Multilingual UI & voice input/output (`en-IN`, `te-IN`, `hi-IN`)
- [x] Transport-aware buyer comparison ranked by estimated net proceeds
- [x] Farmer Quote Slip (`#/quote`) with rasterised PDF & editable WhatsApp sharing
- [x] Render deployment support (CORS regex + Static Site build config)
- [ ] **Planned:** Live verified mandi & biomass buyer API integration
- [ ] **Planned:** Real farmer authentication & cloud-synced analysis history
- [ ] **Planned:** Add `scripts/test_backend.py` and `scripts/test_frontend.js` into CI

---

## 🤝 Contributing, License & Author

### Contributing
1. Fork the repository (`https://github.com/AngadiAkasha/strawbridge_ai`).
2. Create a feature branch (`git checkout -b feat/your-feature`).
3. Commit your changes (`git commit -m "Add your feature"`).
4. Push to your branch and open a Pull Request.

### License
Licensed under the **MIT License** — see [LICENSE](LICENSE) for details (`Copyright (c) 2026 Angadi Akash`).

### Author & Acknowledgements
- **Author:** Akash — GitHub: [@AngadiAkasha](https://github.com/AngadiAkasha)
- **Acknowledgements:** [Google Gemini API](https://ai.google.dev/), [Mithi Tiny TTS](js/tts/README-MITHI-TINY.md), [FastAPI](https://fastapi.tiangolo.com/), [MapLibre GL JS](https://maplibre.org/), [Leaflet](https://leafletjs.com/), [Lucide Icons](https://lucide.dev/), and [html2pdf.js](https://ekoopmans.github.io/html2pdf.js/).

---

<div align="center">

⭐ **If you find this project helpful, please consider starring the repo!** ⭐

[⬆️ Back to Top](#-agrocycle-ai-strawbridge-ai)

</div>
