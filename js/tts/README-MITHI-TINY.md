# Mithi Tiny (optional on-device TTS) — how to enable it in AgroCycle AI

**Status in this project: RESEARCHED, SUPPORTED, BUT OFF BY DEFAULT.**
The app works fully without it; the default speech engine is the browser's
built-in SpeechSynthesis ("Device voice"). Nothing depends on Mithi Tiny.

## What we verified (2026-12-03, from the official sources)

| Fact | Verified value | Source |
| --- | --- | --- |
| Model | `Oomni/mithi-tiny` — very small TTS for 11 Indian languages | official model page + demo |
| Languages | Hindi, English, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, **Telugu** (covers this app's en-IN / te-IN / hi-IN) | model card |
| Voices | 2 — Satvik (male), Charvi (female) | model card + demo UI |
| License | **Apache-2.0** | model page footer + demo page |
| Browser inference | **Genuinely supported** — the official demo is a *static* HF Space running fully client-side (`oomni-mithi-tiny-demo.static.hf.space`) | demo source |
| Runtime stack | ONNX Runtime Web 1.20.1 (WASM SIMD) + **Pyodide v0.26.4** (Python-in-WASM for the text pipeline) + **espeak-ng WASM** (grapheme→phoneme) + AudioWorklet player; output 24 kHz mono | demo `worker.mjs` |
| Downloads (browser bundle) | ONNX graphs ~34 MB gzipped (bert ~10.5, decoder ~17.8, writer_kv ~2.8, writer_mem ~0.4, reader ~2.5 + depth.bin.gz, spiece.model.gz, old2new.npy.gz) **plus** Pyodide + espeak WASM — roughly 45 MB total on first use (then cached via the Cache API) | demo `worker.mjs` |
| Threading | Multi-thread WASM requires `crossOriginIsolated` (serve over **HTTPS with COOP/COEP headers**). Without it, synthesis runs on 1 thread and is considerably slower | demo code + its own UI text |
| Hosted API | None. No npm package. | registry.npmjs.org → not found |
| Memory | Runs on phones per the authors; the demo adapts thread count to `navigator.hardwareConcurrency`. Exact RAM figures are not published — test on your lowest-end target device. | demo UI |

**Honest limitations found:** the "runs in a browser" claim is real, but the
published browser integration is a *demo app*, not a library — you reuse its
module files. The weights are hosted on Hugging Face (rate-limits can block
entire networks — we hit HTTP 429 ourselves during research). First-load is
~45 MB. Without HTTPS + COOP/COEP the demo itself says it can only use
1 thread. For those reasons it ships disabled here.

## How to enable it

1. **Vendor the demo files.** From the public static demo
   `https://oomni-mithi-tiny-demo.static.hf.space/` copy into
   `js/tts/mithi/`: `worker.mjs`, `engine.mjs`, `espeak_g2p.mjs`,
   `decoder_worker.mjs`, `player-worklet.js`, `examples.js`,
   `vendor/ort/*` (the ONNX Runtime Web 1.20.1 WASM files),
   `vendor/espeak/*` (espeak-ng WASM), `mithi_py.zip`, `mithi_en.zip`,
   and `models/` (or point `BASE` at the HF repo, see step 2's
   `modelBase`). All of it is Apache-2.0.
2. **Add the adapter** `js/tts/mithi/agro-adapter.js`. It must expose
   `window.mithi = { synth(text, lang, voice) -> Promise<{take, stats}>, ready }`
   where `take.audio()` returns a `Float32Array` at 24 kHz. Minimal sample
   (this mirrors the official demo's own client logic — init the worker,
   post `synth`, collect the streamed chunks, resolve on `done`):

   ```js
   // js/tts/mithi/agro-adapter.js — sample adapter (Apache-2.0, from the demo's protocol)
   (function () {
     var BASE = new URL('./', location.href).href;           // vendored files
     var MODEL_BASE = BASE;                                   // or 'https://huggingface.co/Oomni/mithi-tiny/resolve/main/'
     var worker = null, nextId = 0, pending = {};
     function start(threads) {
       worker = new Worker(new URL('./worker.mjs', BASE), { type: 'module' });
       worker.onmessage = function (e) {
         var m = e.data;
         if (m.type === 'done') { var p = pending[m.id]; delete pending[m.id]; p.resolve({ take: p.take, stats: m.stats }); }
         else if (m.type === 'chunk') { pending[m.id].take.chunk(m); }
         else if (m.type === 'error') { var q = pending[m.id]; delete pending[m.id]; q.reject(new Error(m.message)); }
       };
       worker.postMessage({ type: 'init', base: MODEL_BASE, threads: threads || 2, frontend: true });
     }
     window.mithi = {
       get ready() { return !!worker; },
       synth: function (text, lang, voice) {
         if (!worker) start(2);
         return new Promise(function (resolve, reject) {
           var id = ++nextId;
           var parts = [], samples = 0;
           pending[id] = {
             reject: reject, take: {
               chunk: function (m) { parts.push(m.audio); samples += m.audio.length; },
               audio: function () {
                 var out = new Float32Array(samples), o = 0;
                 for (var i = 0; i < parts.length; i++) { out.set(parts[i], o); o += parts[i].length; }
                 return out;
               }
             }
           };
           worker.postMessage({ type: 'synth', id: id, text: String(text), lang: lang, voice: voice || 'charvi', opts: {}, pieces: null });
         });
       }
     };
   })();
   ```
   (Field names verified against the demo's worker protocol:
   `init {base, threads, frontend}` / `synth {id, text, lang, voice, opts, pieces}`
   / `chunk {id, audio…}` / `done {id, stats}`. If the demo's protocol
   changes, update this adapter accordingly.)
3. **Enable the flag** in `index.html` (before `js/app.js` loads):

   ```html
   <script>window.AGRO_TTS_MITHI = { enabled: true, base: 'js/tts/mithi/', voices: { en: 'charvi', hi: 'satvik', te: 'charvi' } };</script>
   ```
4. **Serve the site over HTTPS with cross-origin isolation** (recommended):
   send `Cross-Origin-Opener-Policy: same-origin` and
   `Cross-Origin-Embedder-Policy: require-corp` so the WASM runtime can use
   several threads. Without them speech still works — on one thread.

When enabled, assistant answers use Mithi Tiny and the Listen button is
labelled **"Mithi Tiny (on-device)"**. If it fails to load (missing files,
no memory, unsupported browser), AgroTTS falls back automatically to the
browser SpeechSynthesis and says so — the text answer always stays visible.
