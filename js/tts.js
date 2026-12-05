/* ============================================================
   AgroCycle AI — TTS service (js/tts.js)
   ------------------------------------------------------------
   ONE text-to-speech service used by BOTH assistants
   (AgroSaathi page chat + AgroCycle Assistant panel).

   Engines, in priority order:
   1. Mithi Tiny (OPTIONAL, off by default) — a very small Apache-2.0
      TTS model for 11 Indian languages (voices: Satvik male /
      Charvi female) that can run fully in the browser through
      ONNX Runtime Web + Pyodide + espeak-ng WASM. It is a large
      download (~45 MB: ONNX graphs + Pyodide + espeak) and needs
      cross-origin isolation (HTTPS + COOP/COEP headers) for
      multi-threaded WASM, so it is loaded lazily ONLY when all its
      files are vendored locally and the operator enables it:
          window.AGRO_TTS_MITHI = { enabled: true, base: 'js/tts/mithi/' };
      See js/tts/README-MITHI-TINY.md for the exact file list.
      It is NEVER auto-downloaded from the network.
   2. Browser SpeechSynthesis (DEFAULT, always the fallback) — the
      device's built-in voices, clearly labelled "Device voice
      (browser)" so the farmer always knows which engine is speaking.

   CRITICAL ARCHITECTURE RULE ( honoured here): the app works fully
   without TTS. Nothing on this page depends on this module — if it
   fails to load or to synthesise, the text answers stay on screen.

   UI contract (both assistants):
   • One active playback session at a time (starting a new one stops
     the previous one first).
   • play / pause / stop / replay; status text states which engine.
   • Resources are released on stop and on pagehide.
   ============================================================ */
(function(){
  'use strict';
  if (window.AgroTTS) return;

  function t(key, fallback){
    if (window.AgroI18n){ var s = AgroI18n.t(key); if (s !== key) return s; }
    return fallback !== undefined ? fallback : key;
  }

  var cfg = (typeof window.AGRO_TTS_MITHI === 'object' && window.AGRO_TTS_MITHI) || {};
  var MITHI_ENABLED = cfg.enabled === true;
  var MITHI_BASE = cfg.base || 'js/tts/mithi/';

  var state = {
    engine: 'none',          // 'none' | 'browser' | 'mithi'
    status: 'idle',          // idle | loading | playing | paused | error
    currentText: null,
    currentLang: null,
    currentBtn: null
  };
  var mithiLoader = null;    // promise while lazy-loading Mithi
  var mithiSynth = null;     // window.mithi instance when loaded

  /* ---------- status reporting ---------- */
  function statusText(){
    if (state.status === 'loading') return t('tts.loading', 'Loading voice…');
    if (state.status === 'playing') return engineLabel();
    if (state.status === 'paused') return t('tts.paused', 'Paused');
    if (state.status === 'error') return t('tts.error', 'Speech unavailable — text is still shown');
    return t('tts.idle', 'Ready');
  }
  function engineLabel(){
    if (state.engine === 'mithi') return t('tts.engine.mithi', 'Mithi Tiny (on-device)');
    if (state.engine === 'browser') return t('tts.engine.browser', 'Device voice (browser)');
    return t('tts.engine.none', 'No voice');
  }
  function notify(){
    try { document.dispatchEvent(new CustomEvent('agrotts:change', { detail: { status: state.status, engine: state.engine } })); } catch(e){}
    if (state.currentBtn) updateBtn(state.currentBtn, state.status);
  }
  function updateBtn(btn, status){
    if (!btn) return;
    var on = status === 'playing';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var label = btn.querySelector('.tts-btn-label');
    if (label) label.textContent = on ? t('tts.stop', 'Stop') : t('asst.speak', 'Listen');
  }

  /* ---------- Browser SpeechSynthesis engine (fallback, always available) ---------- */
  var browserVoices = [];
  function loadBrowserVoices(){
    if (!window.speechSynthesis) return;
    try { browserVoices = window.speechSynthesis.getVoices() || []; } catch(e){ browserVoices = []; }
  }
  if (window.speechSynthesis){
    loadBrowserVoices();
    try { window.speechSynthesis.onvoiceschanged = loadBrowserVoices; } catch(e){}
  }
  function pickBrowserVoice(lang){
    var want = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' }[lang] || lang || 'en-IN';
    var exact = browserVoices.filter(function(v){ return v.lang && v.lang.toLowerCase().indexOf(want.toLowerCase()) === 0; });
    return exact[0] || null;
  }
  function browserSpeak(text, lang){
    return new Promise(function(resolve, reject){
      if (!window.speechSynthesis){ reject(new Error('speechSynthesis unavailable')); return; }
      // Split into speakable chunks the same way the original AgroSaathi
      // reader did, so long answers play fully.
      var parts = String(text).split(/\n+/).filter(function(p){ return p.trim(); });
      if (!parts.length){ reject(new Error('nothing to speak')); return; }
      var voice = pickBrowserVoice(lang);
      var u = new SpeechSynthesisUtterance(parts[0]);
      if (voice) u.voice = voice;
      u.lang = (voice && voice.lang) || { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' }[lang] || 'en-IN';
      u.rate = 0.98;
      u.onend = function(){
        if (state.status !== 'playing') { resolve(); return; }   // stopped mid-way
        parts.shift();
        if (!parts.length){ resolve(); return; }
        var next = new SpeechSynthesisUtterance(parts.join(' '));
        if (voice) next.voice = voice;
        next.lang = u.lang; next.rate = u.rate;
        next.onend = function(){ resolve(); };
        next.onerror = function(){ resolve(); };
        window.speechSynthesis.speak(next);
      };
      u.onerror = function(){ reject(new Error('speech error')); };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    });
  }
  function browserPause(){ try { window.speechSynthesis.pause(); } catch(e){} }
  function browserResume(){ try { window.speechSynthesis.resume(); } catch(e){} }
  function browserStop(){ try { window.speechSynthesis.cancel(); } catch(e){} }

  /* ---------- Mithi Tiny engine (optional, lazy, locally vendored only) ---------- */
  function mithiAvailable(){
    return MITHI_ENABLED && mithiSynth;
  }
  function loadMithi(){
    // Lazy-load ONCE, only when the operator vendored the demo modules under
    // MITHI_BASE and enabled the flag. This method NEVER downloads model
    // weights from the internet by itself.
    //
    // Contract: MITHI_BASE must contain an `agro-adapter.js` (documented,
    // with a full sample, in js/tts/README-MITHI-TINY.md) that exposes
    //     window.mithi = { synth(text, lang, voice) -> Promise<{take, stats}>, ready }
    // built on the OFFICIAL demo's worker protocol
    // (init/synth/chunk/done/error messages; take.audio() -> Float32Array
    // @ 24 kHz — verified against the published demo source).
    if (mithiLoader) return mithiLoader;
    mithiLoader = new Promise(function(resolve, reject){
      var s = document.createElement('script');
      s.src = MITHI_BASE + 'agro-adapter.js';
      s.onload = function(){
        var waited = 0;
        (function poll(){
          if (window.mithi && typeof window.mithi.synth === 'function'){ resolve(window.mithi); return; }
          if (waited > 20000){ reject(new Error('Mithi Tiny adapter did not initialise')); return; }
          waited += 400;
          setTimeout(poll, 400);
        })();
      };
      s.onerror = function(){ reject(new Error('Mithi Tiny adapter not found (js/tts/mithi/agro-adapter.js)')); };
      document.head.appendChild(s);
    });
    mithiLoader.catch(function(){ mithiLoader = null; });
    return mithiLoader;
  }
  function mithiSpeak(text, lang, voiceId){
    // 24 kHz Float32 PCM from the vendored engine; played through a single
    // shared <audio> element (one session at a time).
    return loadMithi().then(function(m){
      return m.synth(String(text), lang, voiceId || 'charvi');
    }).then(function(take){
      return take.audio();  // Float32Array @ 24 kHz
    }).then(function(pcm){
      return playPCM(pcm, 24000);
    });
  }

  /* single shared <audio> for Mithi playback */
  var audioEl = null;
  function getAudio(){
    if (!audioEl){
      audioEl = document.createElement('audio');
      audioEl.preload = 'auto';
      audioEl.addEventListener('ended', function(){ state.status = 'idle'; notify(); });
      audioEl.addEventListener('pause', function(){ if (!audioEl.ended) state.status = 'paused'; notify(); });
      audioEl.addEventListener('play', function(){ state.status = 'playing'; notify(); });
    }
    return audioEl;
  }
  function playPCM(pcm, sampleRate){
    return new Promise(function(resolve, reject){
      try {
        var audio = getAudio();
        var wav = pcmToWav(pcm, sampleRate);
        audio.src = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
        audio.onended = function(){ resolve(); };
        audio.onerror = function(){ reject(new Error('audio error')); };
        audio.play().catch(reject);
      } catch (e){ reject(e); }
    });
  }
  function pcmToWav(pcm, sampleRate){
    var buf = new ArrayBuffer(44 + pcm.length * 2);
    var v = new DataView(buf);
    var ws = function(off, s){ for (var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); ws(8, 'WAVE');
    ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    ws(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    var off = 44;
    for (var i = 0; i < pcm.length; i++, off += 2){
      var s = Math.max(-1, Math.min(1, pcm[i]));
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return buf;
  }

  /* ---------- public API ---------- */
  var AgroTTS = {
    /* speak(text, lang, btn?) — one session at a time. Resolves when done. */
    speak: function(text, lang, btn){
      text = String(text || '').trim();
      if (!text) return Promise.resolve();
      // Stop any current session first (never two playbacks at once).
      AgroTTS.stop(true);
      state.currentText = text;
      state.currentLang = lang || (window.AgroI18n ? AgroI18n.getLang() : 'en');
      state.currentBtn = btn || null;

      var useMithi = MITHI_ENABLED && !!(cfg.voices && cfg.voices[state.currentLang]);
      var run;
      if (useMithi){
        state.status = 'loading'; state.engine = 'mithi'; notify();
        run = mithiSpeak(text, state.currentLang, cfg.voices[state.currentLang]);
      } else {
        state.engine = 'browser';
        state.status = 'playing'; notify();
        run = browserSpeak(text, state.currentLang);
      }
      return run.then(function(){
        if (state.status !== 'error'){ state.status = 'idle'; notify(); }
      }).catch(function(err){
        // Mithi failed -> honest fallback to the device voice.
        if (state.engine === 'mithi'){
          state.engine = 'browser';
          state.status = 'playing'; notify();
          return browserSpeak(text, state.currentLang).then(function(){
            state.status = 'idle'; notify();
          }).catch(function(){
            state.status = 'error'; notify();
            throw err;
          });
        }
        state.status = 'error'; notify();
        throw err;
      });
    },
    pause: function(){
      if (state.engine === 'mithi'){ try { getAudio().pause(); } catch(e){} }
      else browserPause();
      state.status = 'paused'; notify();
    },
    resume: function(){
      if (state.engine === 'mithi'){ try { getAudio().play(); } catch(e){} }
      else browserResume();
      state.status = 'playing'; notify();
    },
    stop: function(silent){
      browserStop();
      if (audioEl){ try { audioEl.pause(); audioEl.src = ''; } catch(e){} }
      state.status = 'idle';
      if (!silent) notify();
    },
    /* replay the last text */
    replay: function(){
      if (state.currentText) return AgroTTS.speak(state.currentText, state.currentLang, state.currentBtn);
      return Promise.resolve();
    },
    isPlaying: function(){ return state.status === 'playing'; },
    getStatus: function(){ return state.status; },
    getEngine: function(){ return state.engine; },
    engineLabel: engineLabel,
    statusText: statusText,
    /* voice availability for the UI (per language) */
    hasVoice: function(lang){
      if (MITHI_ENABLED && cfg.voices && cfg.voices[lang]) return true;
      return !!(pickBrowserVoice(lang) || (window.speechSynthesis && browserVoices.length === 0));
    },
    mithiConfigured: function(){ return MITHI_ENABLED; },
    release: function(){
      AgroTTS.stop(true);
      if (audioEl){ try { audioEl.src = ''; } catch(e){} }
      // Note: a loaded Mithi worker keeps its cached model files in the
      // browser Cache API so a later session starts instantly; the worker
      // itself is terminated by the demo page unload.
    }
  };
  window.AgroTTS = AgroTTS;

  // Cleanup on page hide — release the shared audio element.
  window.addEventListener('pagehide', function(){ try { AgroTTS.release(); } catch(e){} });
})();
