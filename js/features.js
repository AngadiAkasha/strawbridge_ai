/* ============================================================
   StrawBridge AI — Day 14 feature modules (drop-in)
   1) Machinery & Logistics booking (CHC/Baler finder + countdown)
   2) Carbon credits + Verified Non-Burning certificate (print/PDF)
   3) Smart pricing & quality grading (In-Situ vs Ex-Situ matrix)
   4) Sample/Demo analysis mode + multilingual toggle + voice input
   Self-contained: injects its own CSS/DOM, wraps renderRoute, and
   augments pages AFTER each render. Reuses existing globals only
   (formatINR, formatQuantity, escapeHtml, asToast, openConfirm,
   getRoute, navigate, renderRoute, residueAnalysis, buildDecisionSnapshot,
   loadHistoryList, saveHistoryList, BUYERS, calculateBuyerNet, rankBuyers,
   asRecCtor, asVoiceSupported, loadRegistration, loadProfile, getActiveFarm).
   ============================================================ */
(function sbDay14(){
  'use strict';
  if (window.__sbDay14) return;          // guard against double-init
  window.__sbDay14 = true;

  /* ---------- injected CSS ---------- */
  var css = `
    .sb-lang-wrap{display:flex;align-items:center;gap:6px;}
    .sb-lang-select{font-family:inherit;font-size:13px;font-weight:500;color:var(--forest);
      background:#fff;border:1px solid var(--border);border-radius:999px;padding:5px 10px;cursor:pointer;}
    .sb-lang-select:focus{outline:2px solid var(--forest-light);}
    .sb-demo-btn{display:flex;align-items:center;gap:8px;}
    .sb-bookings-badge{display:inline-flex;align-items:center;gap:6px;background:rgba(20,83,45,0.08);
      color:var(--forest);font-size:13px;font-weight:600;padding:6px 12px;border-radius:999px;}

    /* Machinery & Logistics page */
    .sb-log-window{display:grid;grid-template-columns:1fr auto 1fr auto;gap:14px;align-items:end;
      background:var(--cream);border:1px solid var(--border);border-radius:16px;padding:18px;flex-wrap:wrap;}
    .sb-log-window .pf-field{display:flex;flex-direction:column;gap:6px;min-width:150px;}
    .sb-log-window label{font-size:12px;font-weight:600;color:var(--charcoal-muted);}
    .sb-log-window input[type=date]{font-family:inherit;font-size:14px;padding:8px 10px;border:1px solid var(--border);
      border-radius:10px;background:#fff;color:var(--charcoal);}
    .sb-countdown{background:var(--forest);color:#fff;border-radius:14px;padding:14px 18px;display:flex;
      align-items:center;gap:12px;flex-wrap:wrap;}
    .sb-countdown .sb-cd-num{font-size:28px;font-weight:800;line-height:1;}
    .sb-strategy{margin-top:14px;padding:12px 16px;border-radius:12px;font-size:14px;font-weight:600;}
    .sb-strategy.ex{background:rgba(212,160,23,0.14);color:#8a6500;border:1px solid rgba(212,160,23,0.4);}
    .sb-strategy.in{background:rgba(34,134,58,0.12);color:var(--forest);border:1px solid rgba(34,134,58,0.4);}
    .sb-mach-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-top:18px;}
    .sb-mach-card{background:#fff;border:1px solid var(--border);border-radius:16px;padding:18px;display:flex;
      flex-direction:column;gap:10px;box-shadow:var(--shadow-sm);}
    .sb-mach-card .sb-mc-head{display:flex;justify-content:space:space-between;align-items:flex-start;gap:10px;}
    .sb-mach-card h3{font-size:16px;color:var(--forest);margin:0;}
    .sb-mach-card .sb-mc-machine{font-size:14px;color:var(--charcoal);font-weight:600;}
    .sb-mach-card .sb-mc-rate{font-size:20px;font-weight:800;color:var(--forest);}
    .sb-mach-card .sb-mc-rate small{font-size:12px;font-weight:500;color:var(--charcoal-muted);}
    .sb-mach-card .sb-mc-meta{font-size:13px;color:var(--charcoal-muted);display:flex;align-items:center;gap:6px;}
    .sb-mach-card .sb-mc-slots{display:flex;flex-wrap:wrap;gap:6px;}
    .sb-slot-pill{font-size:12px;background:var(--cream);border:1px solid var(--border);border-radius:999px;
      padding:5px 10px;cursor:pointer;color:var(--forest);font-weight:600;transition:background .15s,border-color .15s;}
    .sb-slot-pill:hover{background:rgba(20,83,45,0.08);border-color:var(--forest-light);}
    .sb-mach-card.sb-booked{border-color:var(--forest-light);background:rgba(34,134,58,0.05);}
    .sb-booked-tag{font-size:12px;color:var(--forest);font-weight:700;display:inline-flex;align-items:center;gap:4px;}
    .sb-subsidy-note{font-size:12px;color:var(--charcoal-muted);background:var(--cream);border-radius:10px;padding:8px 12px;margin-top:6px;}

    /* Comparison matrix */
    .sb-cmp{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:8px;}
    .sb-cmp-col{border-radius:16px;padding:18px;border:1px solid var(--border);background:#fff;display:flex;flex-direction:column;gap:10px;}
    .sb-cmp-col.ex{border-top:4px solid var(--wheat);}
    .sb-cmp-col.in{border-top:4px solid var(--forest-light);}
    .sb-cmp-col h3{font-size:16px;margin:0;color:var(--forest);display:flex;align-items:center;gap:8px;}
    .sb-cmp-col .sb-cmp-tag{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--charcoal-muted);}
    .sb-cmp-line{display:flex;justify-content:space-between;font-size:13px;gap:8px;}
    .sb-cmp-line .sb-cl-l{color:var(--charcoal-muted);}
    .sb-cmp-line .sb-cl-v{font-weight:600;color:var(--charcoal);text-align:right;}
    .sb-cmp-net{margin-top:auto;padding-top:10px;border-top:1px dashed var(--border);font-size:18px;font-weight:800;}
    .sb-cmp-col.ex .sb-cmp-net{color:#8a6500;}
    .sb-cmp-col.in .sb-cmp-net{color:var(--forest);}
    .sb-cmp-variety{margin:10px 0;display:flex;align-items:center;gap:8px;font-size:13px;color:var(--charcoal-muted);}
    .sb-cmp-variety select{font-family:inherit;font-size:13px;padding:5px 8px;border:1px solid var(--border);border-radius:8px;background:#fff;}
    @media(max-width:640px){.sb-cmp{grid-template-columns:1fr;} .sb-log-window{grid-template-columns:1fr;}}

    /* Carbon card + certificate */
    .sb-carbon-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:10px 0;}
    .sb-carbon-stat{background:var(--cream);border-radius:12px;padding:14px;text-align:center;}
    .sb-carbon-stat .sb-cs-v{font-size:22px;font-weight:800;color:var(--forest);}
    .sb-carbon-stat .sb-cs-l{font-size:12px;color:var(--charcoal-muted);margin-top:2px;}
    @media(max-width:640px){.sb-carbon-grid{grid-template-columns:1fr;}}

    #sbCertOverlay{position:fixed;inset:0;background:rgba(20,41,13,0.55);display:none;align-items:center;
      justify-content:center;z-index:1000;padding:20px;overflow:auto;}
    #sbCertOverlay.show{display:flex;}
    .sb-cert{background:#fff;width:100%;max-width:760px;border-radius:14px;box-shadow:var(--shadow-lg);
      overflow:hidden;font-family:Georgia,'Times New Roman',serif;}
    .sb-cert-bar{background:var(--forest);color:#fff;padding:10px 18px;display:flex;justify-content:space-between;align-items:center;}
    .sb-cert-bar button{background:rgba(255,255,255,0.15);border:none;color:#fff;border-radius:8px;padding:5px 10px;cursor:pointer;font-family:inherit;}
    .sb-cert-body{padding:34px 40px;}
    .sb-cert-seal{width:64px;height:64px;border-radius:50%;background:var(--forest);color:var(--wheat);
      display:flex;align-items:center;justify-content:center;font-size:30px;margin:0 auto 10px;}
    .sb-cert h2{text-align:center;color:var(--forest);font-size:24px;margin:0 0 4px;}
    .sb-cert .sb-cert-sub{text-align:center;color:var(--charcoal-muted);font-size:13px;margin-bottom:20px;}
    .sb-cert-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin:16px 0;font-size:14px;color:var(--charcoal);}
    .sb-cert-grid div{border-bottom:1px dotted var(--border);padding:6px 0;}
    .sb-cert-grid b{color:var(--forest);}
    .sb-cert-foot{margin-top:18px;border-top:2px solid var(--forest);padding-top:12px;display:flex;justify-content:space-between;font-size:12px;color:var(--charcoal-muted);}
    .sb-cert-hash{font-family:monospace;font-weight:700;color:var(--forest);background:var(--cream);padding:2px 8px;border-radius:6px;}
    .sb-cert-actions{display:flex;gap:10px;justify-content:center;margin-top:18px;}
    @media print {
      body.sb-cert-printing > *{visibility:hidden !important;}
      body.sb-cert-printing #sbCertOverlay, body.sb-cert-printing #sbCertOverlay *{visibility:visible !important;}
      #sbCertOverlay{position:absolute !important;left:0;top:0;background:#fff !important;padding:0 !important;display:block !important;}
      .sb-cert-bar, .sb-cert-actions{display:none !important;}
    }

    /* Form mic buttons */
    .sb-field-mic{width:34px;height:34px;border-radius:50%;border:1px solid var(--border);background:#fff;
      color:var(--forest);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;
      transition:background .15s,color .15s,border-color .15s;}
    .sb-field-mic svg{width:16px;height:16px;}
    .sb-field-mic:hover:not(:disabled){background:rgba(20,83,45,0.06);}
    .sb-field-mic:disabled{color:var(--charcoal-muted);opacity:.5;cursor:not-allowed;}
    .sb-field-mic.sb-listening{background:var(--forest);color:#fff;border-color:var(--forest);animation:as-mic-pulse 1.4s ease-in-out infinite;}
    .sb-input-row{display:flex;align-items:center;gap:8px;}
  `;
  var styleEl = document.createElement('style');
  styleEl.id = 'sb-day14-style';
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ---------- safe helpers (reuse globals, guard if missing) ---------- */
  var F = {
    inr: function(n){ return (typeof formatINR === 'function') ? formatINR(n) : '\u20b9' + Math.round(n); },
    qty: function(q){ return (typeof formatQuantity === 'function') ? formatQuantity(q) : String(q); },
    esc: function(s){ return (typeof escapeHtml === 'function') ? escapeHtml(s) : String(s); },
    toast: function(m){ if (typeof asToast === 'function') asToast(m); },
    confirm: function(o){
      if (typeof openConfirm === 'function'){
        openConfirm({ title:o.title, body:o.message, confirmLabel:o.confirmLabel, cancelLabel:o.cancelLabel, onConfirm:o.confirm });
      } else if (window.confirm(o.message||o.title)) { (o.confirm||function(){})(); }
    },
    icon: function(name){ if (window.lucide) lucide.createIcons(); }
  };

  /* ============================================================
     FEATURE 4a — Multilingual support (i18n)
     ============================================================ */
  var SB_LANG_KEY = 'strawbridge_lang';
  var SB_VOICE_LANG = { en:'en-IN', hi:'hi-IN', te:'te-IN', pa:'pa-IN' };
  var sbLang = 'en';
  function sbReadLang(){ try { return localStorage.getItem(SB_LANG_KEY) || 'en'; } catch(e){ return 'en'; } }
  sbLang = sbReadLang();

  // Core chrome + new-feature strings. en/hi full; te/pa cover the most
  // visible chrome (others fall back to English via t()).
  var SB_I18N = {
    en: {
      'nav.dashboard':'Dashboard','nav.analyze':'Analyze Residue','nav.buyers':'Buyers','nav.profile':'Profile',
      'nav.more':'More','nav.logistics':'Machinery & Logistics','nav.start':'Start Analysis',
      'lang.label':'Language',
      'dash.loadSample':'Load Sample Analysis','dash.bookings':'Bookings','dash.welcome':'Welcome back to StrawBridge AI',
      'log.title':'Machinery & Logistics','log.subtitle':'Book Custom Hiring Centre (CHC) balers and seeders, timed to your harvest-to-sowing window.',
      'log.harvest':'Harvest date','log.sowing':'Next sowing date','log.calc':'Calculate window',
      'log.window':'Harvest-to-sowing window','log.days':'days','log.strategy':'Recommended strategy',
      'log.exSitu':'Ex-Situ Baling — straw removed now so the next crop is sown on time.','log.inSitu':'In-Situ Mulching — Happy/Super Seeder or bio-decomposer enriches the soil.',
      'log.rate':'Rate','log.distance':'Distance','log.slots':'Available slots','log.book':'Book slot','log.booked':'Booked',
      'log.subsidy':'Under CRM guidelines, CHCs receive up to 80% project subsidy and paddy straw supply-chain projects 65%, lowering your rental cost.',
      'log.nodata':'Enter your harvest and sowing dates to see the countdown and matching machinery.',
      'cmp.title':'In-Situ vs Ex-Situ — smart pricing & quality grading','cmp.exTitle':'Ex-Situ (Bale & Sell)','cmp.inTitle':'In-Situ (Mulch & Incorporate)',
      'cmp.exTag':'Immediate net cash','cmp.inTag':'Long-term soil & input savings','cmp.variety':'Crop variety','cmp.immediateNet':'Immediate net cash','cmp.longTermNet':'Net long-term benefit',
      'carb.title':'Carbon credits & Verified Non-Burning certificate','carb.tons':'Residue diverted','carb.co2':'CO\u2082e avoided','carb.value':'Estimated credit value',
      'carb.getCert':'Get certificate','carb.note':'Voluntary credit ton priced at \u20b9775 (midpoint of \u20b9650\u2013\u20b9900). Indicative only.',
      'mach.teaser':'Machinery for this window','mach.view':'Find machinery',
      'cert.title':'Verified Non-Burning & Carbon Diversion Certificate','cert.sub':'This certificate records that the listed residue was diverted from open burning.',
      'cert.farmer':'Farmer','cert.acres':'Field acreage','cert.tons':'Residue diverted','cert.co2':'CO\u2082e avoided','cert.value':'Estimated credit value',
      'cert.date':'Issued','cert.gps':'Field GPS','cert.hash':'Verification ID','cert.body':'Diverting crop residue to productive use avoids open-field burning emissions, protects soil health, and earns voluntary carbon credit value. This is a prototype estimate for demonstration; it is not a tradable credit.',
      'cert.print':'Print / Save as PDF','cert.close':'Close'
    },
    hi: {
      'nav.dashboard':'डैशबोर्ड','nav.analyze':'अवशेष विश्लेषण','nav.buyers':'खरीदार','nav.profile':'प्रोफ़ाइल',
      'nav.more':'और','nav.logistics':'मशीनरी और लॉजिस्टिक्स','nav.start':'विश्लेषण शुरू करें',
      'lang.label':'भाषा',
      'dash.loadSample':'नमूना विश्लेषण लोड करें','dash.bookings':'बुकिंग','dash.welcome':'StrawBridge AI में आपका स्वागत है',
      'log.title':'मशीनरी और लॉजिस्टिक्स','log.subtitle':'अपनी कटाई-से-बुवाई अवधि के अनुसार CHC बेलर और सीडर बुक करें।',
      'log.harvest':'कटाई की तारीख','log.sowing':'अगली बुवाई की तारीख','log.calc':'अवधि गणना करें',
      'log.window':'कटाई-से-बुवाई अवधि','log.days':'दिन','log.strategy':'अनुशंसित रणनीति',
      'log.exSitu':'एक्स-सिटू बेलिंग — पुआल अभी हटाई जाए ताकि अगली फसल समय पर बोई जाए।','log.inSitu':'इन-सिटू मल्चिंग — हैपी/सुपर सीडर या बायो-डिकंपोजर मिट्टी को समृद्ध करता है।',
      'log.rate':'दर','log.distance':'दूरी','log.slots':'उपलब्ध स्लॉट','log.book':'स्लॉट बुक करें','log.booked':'बुक हो गया',
      'log.subsidy':'CRM दिशानिर्देशों के तहत CHC को 80% तक परियोजना सब्सिडी और पुआल आपूर्ति-शृंखला परियोजनाओं को 65% सब्सिडी मिलती है।',
      'log.nodata':'काउंटडाउन और मेल खाती मशीनरी देखने के लिए कटाई और बुवाई की तारीखें दर्ज करें।',
      'cmp.title':'इन-सिटू बनाम एक्स-सिटू — स्मार्ट मूल्य और गुणवत्ता','cmp.exTitle':'एक्स-सिटू (बेल और बिक्री)','cmp.inTitle':'इन-सिटू (मल्च और समावेश)',
      'cmp.exTag':'तत्काल नकद','cmp.inTag':'दीर्घकालिक मिट्टी और इनपुट बचत','cmp.variety':'फसल की किस्म','cmp.immediateNet':'तत्काल नकद','cmp.longTermNet':'दीर्घकालिक लाभ',
      'carb.title':'कार्बन क्रेडिट और गैर-जलाने का प्रमाण पत्र','carb.tons':'विचलित अवशेष','carb.co2':'रोका गया CO\u2082e','carb.value':'अनुमानित क्रेडिट मूल्य',
      'carb.getCert':'प्रमाण पत्र लें','carb.note':'स्वैच्छिक क्रेडिट टन मूल्य \u20b9775 (\u20b9650\u2013\u20b9900 का मध्यमान)। केवल संकेतक।',
      'mach.teaser':'इस अवधि के लिए मशीनरी','mach.view':'मशीनरी खोजें',
      'cert.title':'गैर-जलाने और कार्बन विचलन प्रमाण पत्र','cert.sub':'यह प्रमाण पत्र दर्शाता है कि सूचीबद्ध अवशेष खुली जलाने से विचलित किया गया।',
      'cert.farmer':'किसान','cert.acres':'खेत का क्षेत्रफल','cert.tons':'विचलित अवशेष','cert.co2':'रोका गया CO\u2082e','cert.value':'अनुमानित क्रेडिट मूल्य',
      'cert.date':'जारी','cert.gps':'खेत GPS','cert.hash':'सत्यापन आईडी','cert.body':'अवशेष को उपयोगी काम में लेना खुली जलाने के उत्सर्जन से बचाता है, मिट्टी की रक्षा करता है, और स्वैच्छिक कार्बन क्रेडिट अर्जित करता है। यह प्रदर्शन के लिए प्रोटोटाइप अनुमान है; यह व्यापार योग्य क्रेडिट नहीं है।',
      'cert.print':'प्रिंट / PDF रूप में सहेजें','cert.close':'बंद करें'
    },
    te: {
      'nav.dashboard':'డాష్‌బోర్డ్','nav.analyze':'అవశేష విశ్లేషణ','nav.buyers':'కొనుగోలుదారులు','nav.profile':'ప్రొఫైల్',
      'nav.more':'మరిన్ని','nav.logistics':'యంత్రాలు మరియు లాజిస్టిక్స్','nav.start':'విశ్లేషణ ప్రారంభించండి',
      'lang.label':'భాష','dash.loadSample':'నమూనా విశ్లేషణ లోడ్ చేయండి','dash.bookings':'బుకింగ్‌లు',
      'log.title':'యంత్రాలు మరియు లాజిస్టిక్స్','log.harvest':'పంట కోత తేదీ','log.sowing':'తదుపరి విత్తన తేదీ','log.book':'స్లాట్ బుక్ చేయండి','log.booked':'బుక్ అయింది'
    },
    pa: {
      'nav.dashboard':'ਡੈਸ਼ਬੋਰਡ','nav.analyze':'ਅਵਸ਼ੇਸ਼ ਵਿਸ਼ਲੇਸ਼ਣ','nav.buyers':'ਖਰੀਦਦਾਰ','nav.profile':'ਪ੍ਰੋਫਾਈਲ',
      'nav.more':'ਹੋਰ','nav.logistics':'ਮਸ਼ੀਨਰੀ ਅਤੇ ਲੌਜਿਸਟਿਕਸ','nav.start':'ਵਿਸ਼ਲੇਸ਼ਣ ਸ਼ੁਰੂ ਕਰੋ',
      'lang.label':'ਭਾਸ਼ਾ','dash.loadSample':'ਨਮੂਨਾ ਵਿਸ਼ਲੇਸ਼ਣ ਲੋਡ ਕਰੋ','dash.bookings':'ਬੁਕਿੰਗਾਂ',
      'log.title':'ਮਸ਼ੀਨਰੀ ਅਤੇ ਲੌਜਿਸਟਿਕਸ','log.harvest':'ਵਾਢੀ ਮਿਤੀ','log.sowing':'ਅਗਲੀ ਬੀਜਾਈ ਮਿਤੀ','log.book':'ਸਲਾਟ ਬੁੱਕ ਕਰੋ','log.booked':'ਬੁੱਕ ਹੋ ਗਿਆ'
    }
  };
  function t(key){
    /* Centralized i18n (js/i18n.js) takes precedence; the legacy day-14
       dictionary below stays as a fallback for its own keys. */
    if (window.AgroI18n){ var s = window.AgroI18n.t(key); if (s !== key) return s; }
    var dict = SB_I18N[sbLang] || SB_I18N.en;
    return dict[key] || SB_I18N.en[key] || key;
  }
  function sbSetLang(l){
    if (!SB_I18N[l]) l = 'en';
    sbLang = l;
    try { localStorage.setItem(SB_LANG_KEY, l); } catch(e){}
    document.documentElement.lang = l;
  }
  // Apply data-i18n attributes (set on static chrome by sbTagStaticI18n, and
  // baked into new-feature HTML). Also re-renders the current page so t()
  // strings pick up the new language.
  function applyLang(){
    document.documentElement.lang = sbLang;
    document.querySelectorAll('[data-i18n]').forEach(function(el){
      var key = el.getAttribute('data-i18n');
      var s = t(key);
      if (!s || s === key) return;
      // Preserve icons: only replace the element's own text node(s), never
      // wipe innerHTML/children (e.g. the "More ▾" navbar button).
      var hasElementChild = false;
      for (var i = 0; i < el.childNodes.length; i++){ if (el.childNodes[i].nodeType === 1){ hasElementChild = true; break; } }
      if (!hasElementChild){ el.textContent = s; return; }
      for (var j = 0; j < el.childNodes.length; j++){
        var n = el.childNodes[j];
        if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim()){ n.nodeValue = s; return; }
      }
    });
    var sel = document.getElementById('sbLangSelect');
    if (sel && sel.value !== sbLang) sel.value = sbLang;
  }
  // Tag the static nav links + More label + Start Analysis CTA with data-i18n.
  function sbTagStaticI18n(){
    var map = { '/dashboard':'nav.dashboard','/analyze':'nav.analyze','/buyers':'nav.buyers','/profile':'nav.profile' };
    document.querySelectorAll('.nav-links a[data-route-link]').forEach(function(a){
      var r = a.getAttribute('data-route-link');
      if (map[r]) a.setAttribute('data-i18n', map[r]);
    });
    var moreBtn = document.querySelector('.nav-more-btn');
    if (moreBtn && !moreBtn.getAttribute('data-i18n')){
      // The More button has an icon + text node; tag the button and re-render text.
      moreBtn.setAttribute('data-i18n', 'nav.more');
      // keep the chevron icon: rebuild innerHTML
      moreBtn.innerHTML = t('nav.more') + ' <i data-lucide="chevron-down"></i>';
    }
    var cta = document.querySelector('.nav-cta');
    if (cta) cta.setAttribute('data-i18n', 'nav.start');
  }

  /* ============================================================
     FEATURE 1 — Machinery & Logistics booking
     ============================================================ */
  // machine kinds: 'baler' (ex-situ) or 'seeder' (in-situ)
  var MACHINERY = [
    { id:'CHC-101', center:'Amaravati Farmers CHC', machine:'Round Baler (Medium 16\u201325 kg)', kind:'baler', ratePerAcre:1400, distanceKm:4.2, slots:['Tomorrow 7:00 AM','Tomorrow 2:00 PM'], contact:'+91-9876543210' },
    { id:'CHC-103', center:'Krishna FPO Cooperative', machine:'Rectangular Baler', kind:'baler', ratePerAcre:1600, distanceKm:9.0, slots:['Tomorrow 9:00 AM','29 Nov 11:00 AM'], contact:'+91-9000011122' },
    { id:'CHC-102', center:'Guntur Agri-Tech Cooperative', machine:'Super Seeder (In-Situ)', kind:'seeder', ratePerAcre:1800, distanceKm:7.5, slots:['28 Nov 8:00 AM'], contact:'+91-9123456780' },
    { id:'CHC-104', center:'Palemandya CHC', machine:'Happy Seeder (In-Situ)', kind:'seeder', ratePerAcre:1500, distanceKm:5.8, slots:['Tomorrow 6:30 AM','30 Nov 7:00 AM'], contact:'+91-9333344556' },
    { id:'CHC-105', center:'Narmada Bio-Services', machine:'Bio-Decomposer Spray (In-Situ)', kind:'seeder', ratePerAcre:600, distanceKm:12.0, slots:['Tomorrow 10:00 AM'], contact:'+91-9444455667' }
  ];
  var BOOKINGS_KEY = 'strawbridge_bookings';
  function loadBookings(){
    try { var raw = localStorage.getItem(BOOKINGS_KEY); return raw ? JSON.parse(raw) : []; } catch(e){ return []; }
  }
  function saveBookings(b){ try { localStorage.setItem(BOOKINGS_KEY, JSON.stringify(b)); } catch(e){} }
  function addBooking(b){
    var list = loadBookings();
    b.id = 'bk_' + Date.now() + '_' + Math.floor(Math.random()*1e4);
    b.bookedAt = Date.now();
    list.unshift(b);
    saveBookings(list.slice(0, 50));
  }
  function isBooked(machineId, slot){
    return loadBookings().some(function(b){ return b.machineId === machineId && b.slot === slot; });
  }
  function harvestWindowDays(harvestDate, sowingDate){
    if (!harvestDate || !sowingDate) return null;
    var d = Math.ceil((new Date(sowingDate) - new Date(harvestDate)) / 86400000);
    return (isNaN(d)) ? null : d;
  }
  // < 15 days => ex-situ balers; >= 15 => in-situ seeders/decomposers.
  function recommendStrategy(days){
    if (days === null || days === undefined) return null;
    return days < 15 ? 'ex' : 'in';
  }
  function machineryForStrategy(strategy){
    if (!strategy) return MACHINERY.slice();
    return MACHINERY.filter(function(m){ return m.kind === (strategy === 'ex' ? 'baler' : 'seeder'); });
  }
  // live state for the page (persists during the session)
  var logState = { harvest:'', sowing:'', days:null, strategy:null };

  function renderLogisticsPage(){
    var c = document.getElementById('logisticsContent');
    if (!c) return;
    var bookings = loadBookings();
    var strat = logState.strategy;
    var days = logState.days;
    var stratHtml = '';
    if (strat === 'ex'){
      stratHtml = '<div class="sb-strategy ex"><i data-lucide="triangle-alert"></i> ' + t('log.exSitu') + '</div>';
    } else if (strat === 'in'){
      stratHtml = '<div class="sb-strategy in"><i data-lucide="sprout"></i> ' + t('log.inSitu') + '</div>';
    }
    var countdownHtml = (days !== null && days !== undefined)
      ? '<div class="sb-countdown"><i data-lucide="clock"></i><div><div class="sb-cd-num">' + days + '</div><div style="font-size:12px;opacity:.9">' + t('log.days') + '</div></div><div style="font-size:13px">' + t('log.window') + '</div></div>'
      : '';
    var list = machineryForStrategy(strat);
    var cards = list.map(function(m){
      var slots = m.slots.map(function(s){
        var booked = isBooked(m.id, s);
        if (booked) return '<span class="sb-slot-pill" style="opacity:.6;cursor:default"><i data-lucide="check"></i> ' + F.esc(s) + '</span>';
        return '<button class="sb-slot-pill" type="button" data-sb-action="book" data-machine="' + m.id + '" data-slot="' + F.esc(s) + '">' + F.esc(s) + '</button>';
      }).join('');
      return '<div class="sb-mach-card' + (m.slots.every(function(s){return isBooked(m.id,s);}) ? ' sb-booked' : '') + '">' +
        '<div class="sb-mc-head"><div><h3>' + F.esc(m.center) + '</h3><div class="sb-mc-machine">' + F.esc(m.machine) + '</div></div>' +
        '<div style="text-align:right"><div class="sb-mc-rate">' + F.inr(m.ratePerAcre) + '<small>/' + t('log.rate').toLowerCase() + '</small></div></div></div>' +
        '<div class="sb-mc-meta"><i data-lucide="map-pin"></i> ' + m.distanceKm + ' km · <i data-lucide="phone"></i> ' + F.esc(m.contact) + '</div>' +
        '<div style="font-size:12px;color:var(--charcoal-muted)">' + t('log.slots') + '</div><div class="sb-mc-slots">' + slots + '</div>' +
        '<div class="sb-subsidy-note">' + t('log.subsidy') + '</div>' +
      '</div>';
    }).join('');
    if (!list.length) cards = '<p style="color:var(--charcoal-muted)">No machinery listed yet.</p>';

    c.innerHTML =
      '<div class="page-header"><span class="badge"><i data-lucide="tractor"></i> ' + F.esc(t('log.title').toUpperCase()) + '</span>' +
        '<h1 data-i18n="log.title">' + t('log.title') + '</h1><p data-i18n="log.subtitle">' + t('log.subtitle') + '</p></div>' +
      '<div class="sb-log-window">' +
        '<div class="pf-field"><label data-i18n="log.harvest">' + t('log.harvest') + '</label><input type="date" id="sbHarvest" value="' + logState.harvest + '"></div>' +
        '<div class="sb-mc-meta" style="align-self:center"><i data-lucide="arrow-right"></i></div>' +
        '<div class="pf-field"><label data-i18n="log.sowing">' + t('log.sowing') + '</label><input type="date" id="sbSowing" value="' + logState.sowing + '"></div>' +
        '<button class="btn-primary" type="button" id="sbCalcWindow" data-i18n="log.calc">' + t('log.calc') + '</button>' +
      '</div>' +
      (days === null && !logState.harvest ? '<p class="chart-note" style="margin-top:14px" data-i18n="log.nodata">' + t('log.nodata') + '</p>' : (countdownHtml + stratHtml)) +
      '<div class="sb-mach-grid">' + cards + '</div>' +
      (bookings.length ? '<div class="card" style="margin-top:20px"><h2>' + t('dash.bookings') + '</h2><div class="summary-rows">' +
        bookings.map(function(b){ return '<div class="summary-row"><div class="sr-label">' + F.esc(b.center) + ' · ' + F.esc(b.machine) + '</div><div class="sr-value">' + F.esc(b.slot) + '</div></div>'; }).join('') +
      '</div></div>' : '');
    F.icon();
    var calc = c.querySelector('#sbCalcWindow');
    if (calc) calc.addEventListener('click', function(){
      var h = c.querySelector('#sbHarvest').value;
      var s = c.querySelector('#sbSowing').value;
      logState.harvest = h; logState.sowing = s;
      logState.days = harvestWindowDays(h, s);
      logState.strategy = recommendStrategy(logState.days);
      if (logState.days === null){ F.toast('Please pick both dates.'); }
      renderLogisticsPage();
    });
  }

  /* ============================================================
     FEATURE 2 — Carbon credits + Verified Non-Burning certificate
     ============================================================ */
  var CARBON_PRICE_PER_TON = 775;             // midpoint of 650–900
  var CO2_PER_TON_RESIDUE = 1.46;             // LCA: CO2+CH4+N2Oe avoided per ton
  var RESIDUE_FACTOR = { 'Rice Straw':2.5,'Wheat Straw':2.0,'Maize Stover':3.0,'Cotton Stalk':1.8,'Sugarcane Bagasse':3.5,'Other':2.0 };
  function residueTonsToAcres(tons, type){ var f = RESIDUE_FACTOR[type] || 2.0; return tons / f; }
  function calculateCarbonCredits(residueTons){
    var tons = Math.max(0, Number(residueTons) || 0);
    var co2Avoided = tons * CO2_PER_TON_RESIDUE;
    var creditValue = co2Avoided * CARBON_PRICE_PER_TON;
    return { totalTons: tons, co2AvoidedTons: co2Avoided, creditValueINR: creditValue };
  }
  function certHash(){
    // SB-2026-XXXX — stable-ish, derived from time + random
    var n = Date.now().toString(36).toUpperCase().slice(-4);
    var r = Math.floor(Math.random()*46656).toString(36).toUpperCase().padStart(4,'0').slice(0,4);
    return 'SB-2026-' + (n + r).slice(0,4);
  }
  function farmerName(){
    var reg = (typeof loadRegistration === 'function') ? loadRegistration() : null;
    if (reg && reg.name) return reg.name;
    var p = (typeof loadProfile === 'function') ? loadProfile() : null;
    if (p && p.name) return p.name;
    return 'Farmer';
  }
  function openCertificate(opts){
    var ov = document.getElementById('sbCertOverlay');
    if (!ov) return;
    var tons = opts.tons, acres = opts.acres, residueType = opts.residueType;
    var carb = calculateCarbonCredits(tons);
    var hash = certHash();
    var gpsText = 'Not captured';
    function fill(){
      var issued = new Date().toLocaleString();
      ov.querySelector('#certFarmer').textContent = farmerName();
      ov.querySelector('#certAcres').textContent = (acres ? F.qty(acres) : '\u2014') + ' acres';
      ov.querySelector('#certTons').textContent = F.qty(carb.totalTons) + ' t (' + F.esc(residueType || 'Residue') + ')';
      ov.querySelector('#certCO2').textContent = carb.co2AvoidedTons.toFixed(2) + ' t CO\u2082e';
      ov.querySelector('#certValue').textContent = F.inr(carb.creditValueINR);
      ov.querySelector('#certDate').textContent = issued;
      ov.querySelector('#certGPS').textContent = gpsText;
      ov.querySelector('#certHash').textContent = hash;
    }
    ov.innerHTML = '<div class="sb-cert">' +
      '<div class="sb-cert-bar"><strong>StrawBridge AI</strong><button type="button" data-sb-action="close-cert">' + t('cert.close') + '</button></div>' +
      '<div class="sb-cert-body">' +
        '<div class="sb-cert-seal"><i data-lucide="award"></i></div>' +
        '<h2 data-i18n="cert.title">' + t('cert.title') + '</h2>' +
        '<p class="sb-cert-sub" data-i18n="cert.sub">' + t('cert.sub') + '</p>' +
        '<div class="sb-cert-grid">' +
          '<div><b data-i18n="cert.farmer">' + t('cert.farmer') + ':</b> <span id="certFarmer"></span></div>' +
          '<div><b data-i18n="cert.acres">' + t('cert.acres') + ':</b> <span id="certAcres"></span></div>' +
          '<div><b data-i18n="cert.tons">' + t('cert.tons') + ':</b> <span id="certTons"></span></div>' +
          '<div><b data-i18n="cert.co2">' + t('cert.co2') + ':</b> <span id="certCO2"></span></div>' +
          '<div><b data-i18n="cert.value">' + t('cert.value') + ':</b> <span id="certValue"></span></div>' +
          '<div><b data-i18n="cert.date">' + t('cert.date') + ':</b> <span id="certDate"></span></div>' +
          '<div><b data-i18n="cert.gps">' + t('cert.gps') + ':</b> <span id="certGPS"></span></div>' +
          '<div><b data-i18n="cert.hash">' + t('cert.hash') + ':</b> <span class="sb-cert-hash" id="certHash"></span></div>' +
        '</div>' +
        '<p style="font-size:13px;color:var(--charcoal-muted);margin-top:14px" data-i18n="cert.body">' + t('cert.body') + '</p>' +
        '<div class="sb-cert-actions">' +
          '<button class="btn-primary btn-sm" type="button" data-sb-action="print-cert"><i data-lucide="printer"></i> ' + t('cert.print') + '</button>' +
        '</div>' +
      '</div></div>';
    fill();
    F.icon();
    ov.classList.add('show');
    document.body.classList.add('sb-cert-printing');
    // Try GPS (best-effort; user may decline — certificate still issues).
    if (navigator.geolocation){
      navigator.geolocation.getCurrentPosition(function(pos){
        gpsText = pos.coords.latitude.toFixed(4) + '\u00b0 N, ' + pos.coords.longitude.toFixed(4) + '\u00b0 E';
        var el = ov.querySelector('#certGPS'); if (el) el.textContent = gpsText;
      }, function(){ /* leave "Not captured" */ }, { timeout: 6000 });
    }
  }
  function closeCertificate(){
    var ov = document.getElementById('sbCertOverlay');
    if (ov){ ov.classList.remove('show'); ov.innerHTML = ''; }
    document.body.classList.remove('sb-cert-printing');
  }
  function printCertificate(){
    // The @media print rules (scoped to body.sb-cert-printing) show only the cert.
    window.print();
  }

  /* ============================================================
     FEATURE 3 — Smart pricing & quality grading (In-Situ vs Ex-Situ)
     ============================================================ */
  function calculateAdjustedPrice(baseRatePerTon, moisturePercent, cropVariety){
    var mult = 1.0;
    var m = Number(moisturePercent);
    if (!isNaN(m)){
      if (m > 15 && m <= 22){ mult -= (m - 15) * 0.025; }
      else if (m > 22){ mult -= 0.25; }
    }
    if (cropVariety === 'PUSA-44') mult += 0.03;
    if (mult < 0.5) mult = 0.5;
    return Math.round(baseRatePerTon * mult);
  }
  // Build the comparison matrix HTML for a result snapshot.
  function buildComparisonMatrix(snap){
    if (!snap) return '';
    var tons = Number(snap.residue.quantity) || 0;
    var moisture = Number(snap.residue.moisture) || 0;
    var type = snap.residue.type || 'Other';
    var acres = residueTonsToAcres(tons, type);
    var best = (snap.buyers && snap.buyers[0]) || null;
    var baseRate = best ? best.pricePerTonne : (snap.valuation && snap.valuation.pricePerTonne) || 0;
    var transportCost = best ? best.transport : 0;
    // machinery rates (₹/acre) — same data as the CHC listings
    var balerRatePerAcre = 1400, seederRatePerAcre = 1800, npkSavingPerAcre = 2200;
    // default variety; live-updated via the <select>
    var variety = 'Standard';
    var adjusted = calculateAdjustedPrice(baseRate, moisture, variety);
    var exGross = tons * adjusted;
    var balingCost = balerRatePerAcre * acres;
    var exNet = exGross - (balingCost + transportCost);
    var seederCost = seederRatePerAcre * acres;
    var npkSaving = npkSavingPerAcre * acres;
    var inNet = -seederCost + npkSaving;     // SOC gain kept qualitative (line item below)

    function exRows(adj){
      var g = tons * adj;
      var net = g - (balingCost + transportCost);
      return { gross:g, net:net, adj:adj };
    }

    var html =
      '<div class="card" id="sbCmpCard">' +
        '<h2 data-i18n="cmp.title">' + t('cmp.title') + '</h2>' +
        '<p class="card-desc">Adjusted buyer rate accounts for moisture and variety. Values are indicative demo estimates.</p>' +
        '<div class="sb-cmp-variety"><span data-i18n="cmp.variety">' + t('cmp.variety') + '</span>' +
          '<select id="sbCmpVariety">' +
            '<option value="Standard">Standard</option>' +
            '<option value="PUSA-44">PUSA-44 (higher cellulose)</option>' +
          '</select></div>' +
        '<div class="sb-cmp" id="sbCmpGrid">' + cmpCols(exRows(adjusted)) + '</div>' +
        '<p class="estimate-footnote" style="margin-top:10px;">Soil Organic Carbon gain is a long-term, non-monetised benefit of in-situ mulching. Moisture rule: \u226415% accepted; 16\u201322% \u22122.5%/pt; &gt;22% heavy drying penalty; PUSA-44 +3%.</p>' +
      '</div>';

    function cmpCols(r){
      return '<div class="sb-cmp-col ex">' +
          '<h3><i data-lucide="package"></i> <span data-i18n="cmp.exTitle">' + t('cmp.exTitle') + '</span></h3>' +
          '<div class="sb-cmp-tag" data-i18n="cmp.exTag">' + t('cmp.exTag') + '</div>' +
          line('Residue', F.qty(tons) + ' t') +
          line('Adjusted rate', F.inr(r.adj) + '/t') +
          line('Gross revenue', F.inr(r.gross)) +
          line('Baling cost', '\u2212' + F.inr(balingCost)) +
          line('Transport', '\u2212' + F.inr(transportCost)) +
          '<div class="sb-cmp-net">' + t('cmp.immediateNet') + ': ' + F.inr(r.net) + '</div>' +
        '</div>' +
        '<div class="sb-cmp-col in">' +
          '<h3><i data-lucide="sprout"></i> <span data-i18n="cmp.inTitle">' + t('cmp.inTitle') + '</span></h3>' +
          '<div class="sb-cmp-tag" data-i18n="cmp.inTag">' + t('cmp.inTag') + '</div>' +
          line('Area', acres.toFixed(1) + ' acres') +
          line('Super Seeder cost', '\u2212' + F.inr(seederCost)) +
          line('NPK fertiliser saved', '+' + F.inr(npkSaving)) +
          line('Soil Organic Carbon', '+' + 'qualitative gain') +
          '<div class="sb-cmp-net">' + t('cmp.longTermNet') + ': ' + F.inr(inNet) + '</div>' +
        '</div>';
    }
    function line(l, v){ return '<div class="sb-cmp-line"><span class="sb-cl-l">' + F.esc(l) + '</span><span class="sb-cl-v">' + F.esc(v) + '</span></div>'; }

    // return HTML + a binder (called after insertion)
    return { html: html, bind: function(root){
      var sel = root.querySelector('#sbCmpVariety');
      if (sel){
        sel.value = variety;
        sel.addEventListener('change', function(){
          var r = exRows(calculateAdjustedPrice(baseRate, moisture, sel.value));
          var grid = root.querySelector('#sbCmpGrid');
          if (grid) grid.innerHTML = cmpCols(r);
          F.icon();
        });
      }
    }};
  }

  /* Build the carbon card for the result page. Returns {html, bind}. */
  function buildCarbonCard(snap){
    if (!snap) return '';
    var tons = Number(snap.residue.quantity) || 0;
    var type = snap.residue.type || 'Other';
    var acres = residueTonsToAcres(tons, type);
    var carb = calculateCarbonCredits(tons);
    var html =
      '<div class="card" id="sbCarbCard">' +
        '<h2 data-i18n="carb.title">' + t('carb.title') + '</h2>' +
        '<p class="card-desc">Diverting residue from open burning avoids greenhouse-gas emissions and earns voluntary carbon credit value.</p>' +
        '<div class="sb-carbon-grid">' +
          '<div class="sb-carbon-stat"><div class="sb-cs-v">' + F.qty(tons) + ' t</div><div class="sb-cs-l" data-i18n="carb.tons">' + t('carb.tons') + '</div></div>' +
          '<div class="sb-carbon-stat"><div class="sb-cs-v">' + carb.co2AvoidedTons.toFixed(2) + ' t</div><div class="sb-cs-l" data-i18n="carb.co2">' + t('carb.co2') + '</div></div>' +
          '<div class="sb-carbon-stat"><div class="sb-cs-v">' + F.inr(carb.creditValueINR) + '</div><div class="sb-cs-l" data-i18n="carb.value">' + t('carb.value') + '</div></div>' +
        '</div>' +
        '<p class="estimate-footnote" data-i18n="carb.note">' + t('carb.note') + '</p>' +
        '<div style="margin-top:12px"><button class="btn-primary btn-sm" type="button" data-sb-action="get-cert" data-tons="' + tons + '" data-acres="' + acres.toFixed(2) + '" data-type="' + F.esc(type) + '"><i data-lucide="award"></i> ' + t('carb.getCert') + '</button></div>' +
      '</div>';
    return { html: html, bind: function(){} };
  }

  /* Machinery teaser card for the result page (links to /logistics). */
  function buildMachineryTeaser(snap){
    if (!snap) return '';
    var tons = Number(snap.residue.quantity) || 0;
    var type = snap.residue.type || 'Other';
    var acres = residueTonsToAcres(tons, type);
    // No harvest/sowing dates known here; show both baler & seeder options.
    var balerCost = 1400 * acres, seederCost = 1800 * acres;
    var html =
      '<div class="card" id="sbMachTeaser">' +
        '<h2 data-i18n="mach.teaser">' + t('mach.teaser') + '</h2>' +
        '<p class="card-desc">Indicative CHC rental cost for ~' + acres.toFixed(1) + ' acres of ' + F.esc(type) + '.</p>' +
        '<div class="summary-rows">' +
          sr('Round Baler (ex-situ)', '\u2212' + F.inr(balerCost)) +
          sr('Super Seeder (in-situ)', '\u2212' + F.inr(seederCost)) +
        '</div>' +
        '<div class="result-actions" style="margin-top:14px"><button class="btn-secondary btn-sm" type="button" data-route-link="/logistics"><i data-lucide="tractor"></i> ' + t('mach.view') + '</button></div>' +
      '</div>';
    function sr(l, v){ return '<div class="summary-row"><div class="sr-label">' + F.esc(l) + '</div><div class="sr-value">' + F.esc(v) + '</div></div>'; }
    return { html: html, bind: function(){} };
  }

  /* ============================================================
     FEATURE 4b — Sample / Demo analysis mode
     ============================================================ */
  // Injects a pre-built analysis into the live state + history so the
  // dashboard, result, and downstream features populate immediately.
  function loadSampleAnalysis(){
    var type = 'Rice Straw', tons = 12.5, moisture = 14;
    var acres = residueTonsToAcres(tons, type);   // 5 acres
    var pricePerTonne = 1900;                     // => ₹23,750
    var estimatedValue = tons * pricePerTonne;
    // Build 3 ranked buyers from the real BUYERS list (if available),
    // else fall back to inline definitions.
    var src = (typeof BUYERS !== 'undefined' && BUYERS && BUYERS.length) ? BUYERS.slice() : [
      { id:1, name:'Buyer A', price_per_tonne:2500, distance_km:8, collection_cost_per_tonne:30 },
      { id:2, name:'Buyer B', price_per_tonne:2800, distance_km:45, collection_cost_per_tonne:40 },
      { id:3, name:'Buyer C', price_per_tonne:2600, distance_km:5, collection_cost_per_tonne:25 }
    ];
    var ranked;
    if (typeof rankBuyers === 'function'){
      ranked = rankBuyers(src, tons);
    } else {
      ranked = src.map(function(b){
        var rev = b.price_per_tonne * tons;
        var tr = b.distance_km * 10 * tons;
        var col = b.collection_cost_per_tonne * tons;
        var net = rev - tr - col;
        return Object.assign({}, b, { revenue:rev, transport:tr, collection:col, totalCosts:tr+col, netProceeds:net, netMarginPct: rev?net/rev*100:0, rank:1, color:'#14532D', distanceKm:b.distance_km, pricePerTonne:b.price_per_tonne });
      }).sort(function(a,b){ return b.netProceeds - a.netProceeds; }).map(function(b,i){ b.rank=i+1; return b; });
    }
    var best = ranked[0];
    // 1) populate live state so /result and /valuation work
    if (typeof residueAnalysis !== 'undefined'){
      residueAnalysis.identification.confirmedType = type;
      residueAnalysis.identification.source = 'demo';
      residueAnalysis.identification.status = 'confirmed';
      residueAnalysis.quantity.value = tons;
      residueAnalysis.moisture.value = moisture;
      residueAnalysis.valuation = { basePrice:pricePerTonne, adjustment:0, finalPricePerTonne:pricePerTonne, estimatedValue:estimatedValue, currency:'INR', method:'rule-based-v1' };
      residueAnalysis.buyerMatch = { recommendedBuyerId:best.id, rankedBuyers:ranked, transportRate:10, method:'net-proceeds-v1' };
    }
    // 2) also drop a non-sample snapshot into history so the dashboard lists it
    var snap = {
      savedAt: Date.now(),
      id: 'snap_' + Date.now() + '_' + Math.floor(Math.random()*1e6),
      sample: false,
      residue: { type:type, quantity:tons, moisture:moisture, typeSource:'demo' },
      valuation: { pricePerTonne:pricePerTonne, estimatedValue:estimatedValue, method:'rule-based-v1', source:'demo' },
      recommendedBuyer: { id:best.id, name:best.name },
      buyers: ranked.map(function(b){ return { id:b.id, name:b.name, rank:b.rank, pricePerTonne:b.price_per_tonne, distanceKm:b.distance_km, revenue:b.revenue, transport:b.transport, collection:b.collection, totalCosts:b.totalCosts, netProceeds:b.netProceeds, netMarginPct:b.netMarginPct }; }),
      transportRate: 10,
      dataIsDemo: true,
      valuationIsPrototype: true,
      farmId: (typeof getActiveFarmId === 'function') ? getActiveFarmId() : ''
    };
    if (typeof saveHistoryList === 'function' && typeof loadHistoryList === 'function'){
      var list = loadHistoryList().filter(function(e){ return !e.sample; });
      // avoid stacking duplicates of the demo
      list = list.filter(function(e){ return !(e.residue && e.residue.type===type && e.residue.quantity===tons); });
      list.unshift(snap);
      saveHistoryList(list.slice(0, 50));
    }
    F.toast('Sample analysis loaded: 5 acres paddy, 12.5 t, ' + F.inr(estimatedValue) + '.');
    if (typeof renderDashboardPage === 'function') renderDashboardPage();
  }

  /* ============================================================
     FEATURE 4c — Voice input for the Analyze form (quantity/moisture)
     ============================================================ */
  var _formMic = { q:null, m:null, rec:null, activeField:null };
  function injectFormMic(){
    if (!asVoiceSupported || !asVoiceSupported()) return;
    if (_formMic.wired) return; _formMic.wired = true;
    function addMic(inputId, fieldName){
      var input = document.getElementById(inputId);
      if (!input || input.dataset.sbMic) return;
      input.dataset.sbMic = '1';
      var wrap = input.parentElement;
      if (!wrap || wrap.classList.contains('sb-input-row')) return;
      // restructure: input + unit + mic in a row
      var unit = wrap.querySelector('.unit');
      var row = document.createElement('div'); row.className = 'sb-input-row';
      wrap.removeChild(input); if (unit) wrap.removeChild(unit);
      var mic = document.createElement('button'); mic.type = 'button';
      mic.className = 'sb-field-mic'; mic.setAttribute('aria-label', 'Speak ' + fieldName);
      mic.innerHTML = '<i data-lucide="mic"></i>';
      row.appendChild(input); if (unit) row.appendChild(unit); row.appendChild(mic);
      wrap.appendChild(row);
      mic.addEventListener('click', function(){ startFieldVoice(input, mic, fieldName); });
      F.icon();
    }
    function startFieldVoice(input, mic, fieldName){
      var Ctor = asRecCtor && asRecCtor();
      if (!Ctor) { F.toast('Voice input not available in this browser.'); return; }
      if (_formMic.rec){ try { _formMic.rec.stop(); } catch(e){} }
      var rec = new Ctor();
      rec.lang = SB_VOICE_LANG[sbLang] || 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      _formMic.rec = rec; _formMic.activeField = input;
      mic.classList.add('sb-listening');
      rec.onresult = function(e){
        var text = e.results[0][0].transcript || '';
        var num = (text.match(/\d+(?:[.,]\d+)?/) || [''])[0].replace(',', '.');
        if (num !== ''){ input.value = num; input.dispatchEvent(new Event('input', { bubbles:true })); input.dispatchEvent(new Event('change', { bubbles:true })); }
        else F.toast('Could not hear a number. Try saying e.g. "twelve point five".');
      };
      rec.onerror = function(){ F.toast('Voice input error.'); };
      rec.onend = function(){ mic.classList.remove('sb-listening'); if (_formMic.rec === rec) _formMic.rec = null; };
      try { rec.start(); } catch(e){ mic.classList.remove('sb-listening'); }
    }
    // attach once the analyze page is shown; re-run is safe (dataset guard)
    setTimeout(function(){ addMic('quantity', 'quantity'); addMic('moisture', 'moisture'); }, 0);
  }

  /* ============================================================
     Augmentation after each render
     ============================================================ */
  function augmentDashboard(){
    var c = document.getElementById('dashboardContent');
    if (!c) return;
    // Bookings badge: insert near the page header (populated dashboard only)
    var bookings = loadBookings();
    if (bookings.length){
      if (!c.querySelector('#sbBookingsBadge')){
        var head = c.querySelector('.page-header');
        if (head){
          var b = document.createElement('span'); b.id = 'sbBookingsBadge'; b.className = 'sb-bookings-badge';
          b.innerHTML = '<i data-lucide="tractor"></i> ' + bookings.length + ' ' + t('dash.bookings');
          head.appendChild(b); F.icon();
        }
      }
    }
    // Load Sample Analysis button: only in the EMPTY state.
    var emptyCta = c.querySelector('.ui-empty-actions .btn-primary, .empty-state .btn-primary, .empty-cta .btn-primary');
    if (emptyCta && !c.querySelector('#sbLoadSample')){
      var btn = document.createElement('button');
      btn.id = 'sbLoadSample'; btn.type = 'button'; btn.className = 'btn-secondary sb-demo-btn';
      btn.setAttribute('data-i18n', 'dash.loadSample');
      btn.innerHTML = '<i data-lucide="sparkles"></i> ' + t('dash.loadSample');
      emptyCta.parentNode.insertBefore(btn, emptyCta.nextSibling);
      btn.addEventListener('click', loadSampleAnalysis);
      F.icon();
    }
  }

  function augmentResult(){
    var c = document.getElementById('resultContent');
    if (!c) return;
    var grid = c.querySelector('.result-grid');
    if (!grid || grid.querySelector('#sbCmpCard')) return;   // idempotent
    // Build a snapshot to feed the matrix/carbon/machinery cards.
    var snap = (typeof buildDecisionSnapshot === 'function') ? buildDecisionSnapshot() : null;
    if (!snap){
      // No live analysis (e.g. page reloaded). Fall back to the most recent
      // saved (non-sample) history entry so the cards still render.
      try {
        var list = (typeof loadHistoryList === 'function') ? loadHistoryList() : [];
        snap = list.filter(function(e){ return !e.sample; })[0] || null;
      } catch(e){ snap = null; }
    }
    if (!snap) return;
    var parts = [buildComparisonMatrix(snap), buildCarbonCard(snap), buildMachineryTeaser(snap)];
    parts.forEach(function(p){
      if (!p) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = p.html;
      var node = tmp.firstElementChild;
      if (node){ grid.appendChild(node); if (p.bind) p.bind(node); }
    });
    F.icon();
  }

  function sbPostRender(){
    var route = (typeof getRoute === 'function') ? getRoute() : (location.hash.replace(/^#/,'') || '/');
    if (route === '/logistics') renderLogisticsPage();
    if (route === '/analyze') injectFormMic();
    if (route === '/dashboard') augmentDashboard();
    if (route === '/result') augmentResult();
    // "More" active state for the new route
    var moreBtn = document.querySelector('.nav-more-btn');
    if (moreBtn) moreBtn.classList.toggle('active-more', route === '/logistics');
    applyLang();
  }

  /* ============================================================
     Inject static DOM: logistics page, nav item, lang toggle, cert overlay
     ============================================================ */
  function injectStaticDOM(){
    // Logistics page section
    if (!document.getElementById('page-logistics')){
      var main = document.getElementById('main');
      if (main){
        var sec = document.createElement('section');
        sec.className = 'page'; sec.id = 'page-logistics'; sec.setAttribute('data-route', '/logistics');
        sec.hidden = true;
        sec.innerHTML = '<div class="page-container"><div id="logisticsContent"></div></div>';
        main.appendChild(sec);
      }
    }
    // Nav item in the "More" dropdown
    var menu = document.getElementById('navMoreMenu');
    if (menu && !menu.querySelector('[data-route-link="/logistics"]')){
      var a = document.createElement('a');
      a.href = '#/logistics'; a.setAttribute('data-route-link', '/logistics'); a.setAttribute('role', 'menuitem');
      a.setAttribute('data-i18n', 'nav.logistics');
      a.textContent = t('nav.logistics');
      menu.appendChild(a);
    }
    // Language toggle in the navbar (before the Start Analysis CTA).
    // AgroCycle AI ships THREE languages: English, Telugu, Hindi.
    if (!document.getElementById('sbLangSelect')){
      var slot = document.querySelector('.nav-farm-slot') || document.querySelector('.nav-cta');
      var li = document.createElement('li'); li.className = 'sb-lang-wrap';
      li.innerHTML = '<label for="sbLangSelect" class="sr-only" data-i18n="lang.label">' + t('lang.label') + '</label>' +
        '<select id="sbLangSelect" class="sb-lang-select" aria-label="' + t('lang.label') + '">' +
          '<option value="en">EN</option><option value="te">తె</option><option value="hi">हिं</option>' +
        '</select>';
      var navList = document.getElementById('navLinks');
      if (navList){
        // insert before the farm slot / CTA
        var ref = document.querySelector('.nav-farm-slot') || document.querySelector('.nav-cta').parentElement;
        ref.parentNode.insertBefore(li, ref);
      }
      var sel = li.querySelector('#sbLangSelect');
      sel.value = sbLang;
      sel.addEventListener('change', function(){
        // Single entry point: the centralized i18n engine persists the
        // language, syncs AgroSaathi's answer language + voices, and
        // translates the whole interface. Conversation history is kept —
        // only the interface language changes. Then re-render so t()
        // strings update.
        if (window.AgroI18n) AgroI18n.setLang(sel.value);
        else sbSetLang(sel.value);
        sbLang = (window.AgroI18n) ? AgroI18n.getLang() : sbReadLang();
        // re-tag (More label uses t()) then apply + re-render current page
        var moreBtn = document.querySelector('.nav-more-btn');
        if (moreBtn) moreBtn.innerHTML = t('nav.more') + ' <i data-lucide="chevron-down"></i>';
        applyLang();
        if (typeof renderRoute === 'function') renderRoute();
        F.icon();
      });
    }
    // Certificate overlay
    if (!document.getElementById('sbCertOverlay')){
      var ov = document.createElement('div'); ov.id = 'sbCertOverlay'; ov.setAttribute('aria-hidden','true');
      document.body.appendChild(ov);
    }
  }

  /* ============================================================
     Delegated click handling (booking, certificate, etc.)
     ============================================================ */
  document.addEventListener('click', function(e){
    var el = e.target.closest('[data-sb-action]');
    if (!el) return;
    var act = el.getAttribute('data-sb-action');
    if (act === 'book'){
      var machineId = el.getAttribute('data-machine');
      var slot = el.getAttribute('data-slot');
      var m = MACHINERY.find(function(x){ return x.id === machineId; });
      if (!m || !slot) return;
      F.confirm({
        title: 'Confirm booking',
        message: 'Book ' + m.machine + ' at ' + m.center + ' for ' + slot + '? (Demo only — no real booking is made.)',
        confirmLabel: 'Book',
        cancelLabel: 'Cancel',
        confirm: function(){
          addBooking({ machineId:m.id, center:m.center, machine:m.machine, slot:slot, contact:m.contact, ratePerAcre:m.ratePerAcre });
          F.toast('Booked: ' + m.machine + ' — ' + slot);
          renderLogisticsPage();
        }
      });
    } else if (act === 'get-cert'){
      e.preventDefault();
      openCertificate({
        tons: Number(el.getAttribute('data-tons')) || 0,
        acres: Number(el.getAttribute('data-acres')) || 0,
        residueType: el.getAttribute('data-type') || 'Residue'
      });
    } else if (act === 'close-cert'){
      closeCertificate();
    } else if (act === 'print-cert'){
      printCertificate();
    }
  });

  /* ============================================================
     Boot: tag static i18n, inject DOM, wrap renderRoute, first augment
     ============================================================ */
  function boot(){
    // Sync the legacy day-14 language state with the centralized engine
    // (same storage key), and expose the legacy dictionary so AgroI18n.t()
    // can fall back to it.
    window.SB_I18N = SB_I18N;
    if (window.AgroI18n) sbLang = AgroI18n.getLang();
    injectStaticDOM();
    sbTagStaticI18n();
    // Wrap renderRoute so sbPostRender runs after every render, and fix the
    // hashchange listener (the original captured the unwrapped function).
    if (typeof renderRoute === 'function'){
      var _orig = renderRoute;
      try { window.removeEventListener('hashchange', _orig); } catch(e){}
      renderRoute = function sbRoute(){ try { _orig(); } catch(e){ console.error('[Day14] renderRoute orig:', e); } try { sbPostRender(); } catch(e){ console.error('[Day14] sbPostRender:', e); } };
      window.addEventListener('hashchange', renderRoute);
    }
    applyLang();
    sbPostRender();   // augment whatever page the initial render showed
    F.icon();
  }
  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

  
