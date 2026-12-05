/* ============================================================
   AgroCycle AI — centralized i18n engine (en-IN / te-IN / hi-IN)
   ------------------------------------------------------------
   Design:
   • Dictionary files js/i18n/en-IN.js, te-IN.js, hi-IN.js register
     into window.I18N_MESSAGES (mirrors the suggested *.json layout,
     but as plain <script> files so the app also works from file://
     without a local server or CORS/fetch problems).
   • Each dictionary maps:
       – dotted keys ('nav.dashboard') used by NEW components via
         AgroI18n.t() and by [data-i18n] elements;
       – EXACT English UI strings ('Find the Best Buyer') used by the
         automatic DOM translation pass, so every existing page renders
         in English first and is then translated — no rewrites of
         app.js render functions needed, existing behaviour preserved.
   • Switching language: current page and conversation history are
     preserved (no reload); the page is re-rendered by the existing
     features.js language handler and translated again automatically.
   • Switching back to English restores the original text nodes from
     an undo log, so nothing is lost.
   ============================================================ */
(function(){
  'use strict';

  window.I18N_MESSAGES = window.I18N_MESSAGES || {};

  var LANG_KEY = 'strawbridge_lang';           // same key features.js reads
  var SUPPORTED = ['en', 'hi', 'te'];
  var LOCALE = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };

  var current = (function(){
    try { var v = localStorage.getItem(LANG_KEY); return SUPPORTED.indexOf(v) !== -1 ? v : 'en'; } catch (e) { return 'en'; }
  })();

  /* undo log: nodes we translated, so English can be restored exactly */
  var translated = [];
  function remember(node, attr, original){
    translated.push({ node: node, attr: attr, original: original });
  }
  function restoreAll(){
    translated.forEach(function(rec){
      try {
        if (!rec.node) return;
        if (rec.attr) rec.node.setAttribute(rec.attr, rec.original);
        else rec.node.nodeValue = rec.original;
      } catch (e) { /* detached node — ignore */ }
    });
    translated = [];
  }

  function dictFor(lang){
    return window.I18N_MESSAGES[LOCALE[lang] || 'en-IN'] || {};
  }

  /* ---------- t(): key-based lookup with graceful fallbacks ---------- */
  function t(key){
    if (current !== 'en'){
      var m = dictFor(current);
      if (m[key] !== undefined) return m[key];
    }
    var sb = window.SB_I18N;                    // day-14 legacy dictionary (features.js)
    if (sb && sb[current] && sb[current][key] !== undefined) return sb[current][key];
    var en = dictFor('en');
    if (en[key] !== undefined) return en[key];
    if (sb && sb.en && sb.en[key] !== undefined) return sb.en[key];
    return key;
  }

  /* ---------- exact-string + unit-rule translation of one text value ---------- */
  function translateValue(raw){
    if (current === 'en') return null;          // nothing to do
    var key = raw.replace(/\s+/g, ' ').trim();
    if (!key || key.length < 2) return null;
    var m = dictFor(current);
    if (m[key] !== undefined) return m[key];

    /* unit rules keep numbers universal: "12.5 tonnes · 14% moisture" */
    var units = unitWords();
    if (units){
      var out = raw, changed = false;
      if (units.tonnes){ out = out.replace(/(\d[\d.,]*)\s*tonnes\b/g, function(_, n){ changed = true; return n + ' ' + units.tonnes; }); }
      if (units.km){ out = out.replace(/(\d[\d.,]*)\s*km\b/g, function(_, n){ changed = true; return n + ' ' + units.km; }); }
      if (units.moisture){ out = out.replace(/(\d[\d.,]*)%\s*moisture\b/g, function(_, n){ changed = true; return n + '% ' + units.moisture; }); }
      if (out !== raw && changed) return out;
    }
    return null;
  }

  function unitWords(){
    if (current === 'en') return null;
    var m = dictFor(current);
    if (m['unit.tonnes'] || m['unit.km'] || m['unit.moisture']){
      return { tonnes: m['unit.tonnes'], km: m['unit.km'], moisture: m['unit.moisture'] };
    }
    return null;
  }

  /* ---------- dynamic-pattern rules (registered per language) ---------- */
  function applyRules(raw){
    if (current === 'en') return null;
    var m = dictFor(current);
    var rules = m.__rules;
    if (!rules) return null;
    var s = raw.replace(/\s+/g, ' ').trim();
    for (var i = 0; i < rules.length; i++){
      var match = rules[i].re.exec(s);
      if (match){ try { return rules[i].fn(match, t); } catch (e) { return null; } }
    }
    return null;
  }

  /* ---------- DOM translation pass ---------- */
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, CODE: 1, PRE: 1, TEXTAREA: 1 };
  var SKIP_CLASSES = 'as-bubble ac-bubble';    // AI answers arrive already-localized

  function inSkip(el){
    if (!el) return false;
    if (SKIP_TAGS[el.nodeName]) return true;
    if (el.closest && el.closest('.as-bubble, .ac-bubble')) return true;
    return false;
  }

  function translateTextNode(node){
    if (current === 'en') return;
    var raw = node.nodeValue;
    if (!raw || !raw.trim()) return;
    if (inSkip(node.parentElement)) return;
    var val = translateValue(raw) || applyRules(raw);
    if (val === null || val === raw) return;
    remember(node, null, raw);
    /* preserve original leading/trailing whitespace */
    var lead = (raw.match(/^\s*/) || [''])[0];
    var trail = (raw.match(/\s*$/) || [''])[0];
    node.nodeValue = lead + val + trail;
  }

  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  function translateAttributes(root){
    if (current === 'en') return;
    var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[aria-label],[title],[alt]') : [];
    Array.prototype.forEach.call(els, function(el){
      ATTRS.forEach(function(a){
        if (!el.hasAttribute || !el.hasAttribute(a)) return;
        var raw = el.getAttribute(a);
        if (!raw || !raw.trim()) return;
        var val = translateValue(raw);
        if (val === null || val === raw) return;
        remember(el, a, raw);
        el.setAttribute(a, val);
      });
    });
  }

  /* [data-i18n]: key-based. Only the first non-empty DIRECT text node is
     replaced so icons inside the element are preserved. */
  function translateTagged(root){
    var els = root.querySelectorAll ? root.querySelectorAll('[data-i18n]') : [];
    Array.prototype.forEach.call(els, function(el){
      var key = el.getAttribute('data-i18n');
      var val = t(key);
      if (val === key) return;
      var textNode = null;
      for (var i = 0; i < el.childNodes.length; i++){
        var n = el.childNodes[i];
        if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim()){ textNode = n; break; }
      }
      if (!textNode){
        textNode = document.createTextNode('');
        el.appendChild(textNode);
      }
      if (textNode.nodeValue !== val){
        remember(textNode, null, textNode.nodeValue);
        textNode.nodeValue = val;
      }
    });
  }

  var _applying = false;
  function translateDocument(root){
    root = root || document.body;
    if (!root) return;
    if (current === 'en') { translateTagged(root); return; }  // keys still resolve (en dict)
    _applying = true;
    try {
      translateTagged(root);
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      var nodes = [], n;
      while ((n = walker.nextNode())) nodes.push(n);
      nodes.forEach(translateTextNode);
      translateAttributes(root);
    } finally {
      _applying = false;
    }
  }

  /* ---------- auto-translate dynamically rendered content ---------- */
  var _moTimer = null;
  function scheduleAutoTranslate(){
    if (current === 'en') return;
    if (_moTimer) clearTimeout(_moTimer);
    _moTimer = setTimeout(function(){ translateDocument(); }, 120);
  }

  /* ---------- public API ---------- */
  var lastLang = current;
  var AgroI18n = {
    SUPPORTED: SUPPORTED,
    getLang: function(){ return current; },
    getLocale: function(){ return LOCALE[current]; },
    t: t,
    translateDocument: translateDocument,
    /* Change language. Preserves the current page and all conversation
       history; only the interface language changes. */
    setLang: function(code, opts){
      if (SUPPORTED.indexOf(code) === -1) code = 'en';
      var restore = code === 'en' && lastLang !== 'en';
      current = code;
      lastLang = code;
      try { localStorage.setItem(LANG_KEY, code); } catch (e) {}
      document.documentElement.lang = LOCALE[code];
      /* keep the AgroSaathi voice/answer language in sync (app.js) */
      if (typeof asSetLang === 'function'){ try { asSetLang(code); } catch (e) {} }
      if (restore) restoreAll();
      if (code !== 'en') translateDocument();
      else translateTagged(document);
      /* sync every visible language selector */
      var sel = document.getElementById('sbLangSelect');
      if (sel && sel.value !== code) sel.value = code;
      var asSel = document.getElementById('asLang');
      if (asSel && asSel.value !== code) asSel.value = code;
      try { document.dispatchEvent(new CustomEvent('agroi18n:change', { detail: { lang: code } })); } catch (e) {}
      if (!(opts && opts.noRerender)) scheduleAutoTranslate();
    },
    /* helpers for other modules */
    translateValue: translateValue,
    isRTL: function(){ return false; }
  };
  window.AgroI18n = AgroI18n;

  /* ---------- auto-translate dynamic content (renders, modals, toasts) ---------- */
  function installObserver(){
    if (!document.body || typeof MutationObserver === 'undefined') return;
    var mo = new MutationObserver(function(muts){
      if (_applying || current === 'en') return;
      for (var i = 0; i < muts.length; i++){
        if (muts[i].addedNodes && muts[i].addedNodes.length){ scheduleAutoTranslate(); return; }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', function(){
      installObserver();
      if (current !== 'en') translateDocument();
    });
  } else {
    installObserver();
    if (current !== 'en') translateDocument();
  }
})();
