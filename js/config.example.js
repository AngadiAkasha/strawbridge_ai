/**
 * Template for js/config.js.
 * Copy this file to js/config.js and fill in your values.
 */
window.APP_CONFIG = {
  baseUrl: "",        // e.g. "http://localhost:8000" — the FastAPI backend that
                      // serves BOTH the valuation API and the shared Gemini chat
                      // service. "" = demo mode (offline answers, DEMO badges).
  timeoutMs: 8000,
  apiKey: "",         // Backend API key (sent as Authorization: Bearer <key>)
  geminiProxyUrl: ""  // Legacy — unused since the shared backend chat service
                      // (POST /api/chat/agrocycle) replaced direct Gemini calls.
                      // The Gemini API key lives ONLY in
                      // AgroCycleAI/backend/.env (GEMINI_API_KEY), never here.
};
