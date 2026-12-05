/**
 * Local website API configuration (ignored by git).
 * Copy from js/config.example.js and fill in your values.
 *
 * baseUrl points at the FastAPI backend that serves BOTH the valuation
 * API and the shared Gemini chat service (/api/chat, /api/chat/agrocycle,
 * /api/chat/status). "" = demo mode (offline answers, DEMO RESULT badge).
 */
window.APP_CONFIG = {
  baseUrl: "http://localhost:8000",        // e.g. "http://localhost:8000" ("" = demo mode)
  timeoutMs: 8000,
  apiKey: "",         // Backend API key (sent as Authorization: Bearer <key>)
  geminiProxyUrl: ""  // Legacy: unused since the shared backend chat service
};
