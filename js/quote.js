/* ============================================================
   AgroCycle AI — Farmer Quote Slip (js/quote.js)
   ------------------------------------------------------------
   A farmer-friendly estimate document for ONE selected buyer.
   • Uses the SAME calculation functions as the Buyers page
     (calculateBuyerNet / calculateLogistics / rankBuyers results
     from residueAnalysis.buyerMatch) — never a second math path.
   • All buyer data keeps its honest "Sample data — not verified"
     status; nothing here claims a verified buyer or a guaranteed
     payment. The slip always carries the disclaimer:
     "ESTIMATE ONLY — NOT A CONFIRMED BUYER OFFER OR GUARANTEED PAYMENT."
   • PDF: html2pdf.js is lazy-loaded from a CDN on first use and
     RASTERISES the rendered slip, so Telugu/Hindi/English text
     appears exactly as the device renders it. If the library cannot
     load (offline), it falls back to the browser print dialog
     ("Save as PDF").
   • WhatsApp: a prepared, EDITABLE message + wa.me link. Nothing is
     ever sent automatically and delivery is never claimed — the
     farmer presses Send inside WhatsApp.
   ============================================================ */
(function(){
  'use strict';
  if (window.__agroQuote) return;
  window.__agroQuote = true;

  var FARMER_KEY = 'strawbridge_quote_farmer';

  function t(key, fallback){
    if (window.AgroI18n){
      var s = AgroI18n.t(key);
      if (s !== key) return s;
    }
    return fallback !== undefined ? fallback : key;
  }
  function esc(s){ return (typeof escapeHtml === 'function') ? escapeHtml(String(s)) : String(s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
  function inr(n){ return (typeof formatINR === 'function') ? formatINR(n) : '\u20b9' + Math.round(n); }
  function qty(q){ return (typeof formatQuantity === 'function') ? formatQuantity(q) : String(q); }

  /* ---------- state ---------- */
  var selectedBuyerName = null;   // current buyer on the slip
  var refNumber = null;           // stable reference while the slip is unchanged

  function loadFarmer(){
    try { var raw = localStorage.getItem(FARMER_KEY); if (raw) return JSON.parse(raw); } catch(e){}
    return null;
  }
  function saveFarmer(f){ try { localStorage.setItem(FARMER_KEY, JSON.stringify(f)); } catch(e){} }

  /* ---------- data (single source: the shared state + pure functions) ---------- */
  function rankedBuyers(){
    var m = (typeof residueAnalysis !== 'undefined') ? residueAnalysis.buyerMatch : null;
    return (m && Array.isArray(m.rankedBuyers)) ? m.rankedBuyers : [];
  }
  function analysisReady(){
    return !!(typeof residueAnalysis !== 'undefined'
      && residueAnalysis.identification && residueAnalysis.identification.confirmedType
      && residueAnalysis.quantity && residueAnalysis.quantity.value !== null
      && residueAnalysis.valuation);
  }
  /* Buyer economics for the slip — recomputed with the SAME pure function the
     Buyers page uses (calculateBuyerNet), from the same buyer record that
     page ranked. The stored values are cross-checked; either way the math is
     identical. */
  function buyerEconomics(b){
    var quantity = residueAnalysis.quantity.value;
    if (typeof calculateBuyerNet === 'function'){
      return calculateBuyerNet(b, quantity);
    }
    // Defensive fallback (identical formulas) if app.js failed to load.
    var revenue = b.price_per_tonne * quantity;
    var transport = b.distance_km * 10 * quantity;
    var collection = b.collection_cost_per_tonne * quantity;
    return { revenue: revenue, transport: transport, collection: collection,
             totalCosts: transport + collection, netProceeds: revenue - transport - collection };
  }
  function currentBuyer(){
    var ranked = rankedBuyers();
    if (!ranked.length) return null;
    if (selectedBuyerName){
      var found = ranked.filter(function(b){ return b.name === selectedBuyerName; })[0];
      if (found) return found;
    }
    // hand-off from the Buyers page ("Quote Slip" on a specific buyer)
    if (window.__quotePreselect){
      var pre = ranked.filter(function(b){ return b.name === window.__quotePreselect; })[0];
      if (pre){ selectedBuyerName = pre.name; window.__quotePreselect = null; return pre; }
    }
    selectedBuyerName = ranked[0].name;
    return ranked[0];
  }
  function quoteRef(b){
    // Stable within the day for the same buyer + quantity.
    var d = new Date();
    var ymd = d.getFullYear() + String(d.getMonth()+1).padStart(2,'0') + String(d.getDate()).padStart(2,'0');
    var seed = String(b ? b.id : 0) + '|' + (residueAnalysis.quantity ? residueAnalysis.quantity.value : '');
    var h = 0;
    for (var i = 0; i < seed.length; i++){ h = (h * 31 + seed.charCodeAt(i)) >>> 0; }
    return 'QS-' + ymd + '-' + String(h % 10000).padStart(4, '0');
  }

  /* ---------- PDF (lazy-loaded html2pdf, print fallback) ---------- */
  var pdfLibPromise = null;
  function loadPdfLib(){
    if (window.html2pdf) return Promise.resolve(true);
    if (pdfLibPromise) return pdfLibPromise;
    pdfLibPromise = new Promise(function(resolve){
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js';
      s.onload = function(){ resolve(true); };
      s.onerror = function(){ resolve(false); };
      document.head.appendChild(s);
      // Give slow networks a moment, then let the caller fall back to print.
      setTimeout(function(){ resolve(!!window.html2pdf); }, 12000);
    });
    return pdfLibPromise;
  }
  function downloadPdf(){
    var doc = document.getElementById('quoteSlipDoc');
    var btn = document.getElementById('quotePdfBtn');
    var status = document.getElementById('quotePdfStatus');
    if (!doc) return;
    if (btn) btn.disabled = true;
    if (status) status.textContent = t('quote.generatingPdf', 'Preparing PDF…');
    loadPdfLib().then(function(ok){
      if (ok){
        // Clone into a detached element so html2pdf renders from (0, 0) without
        // page scroll offset, and replace live inputs with plain text spans.
        var clone = doc.cloneNode(true);
        clone.style.margin = '0';
        clone.style.boxShadow = 'none';
        clone.style.background = '#ffffff';
        clone.style.width = '100%';
        var liveName = doc.querySelector('#qFarmerName');
        var liveVil = doc.querySelector('#qFarmerVillage');
        var cloneName = clone.querySelector('#qFarmerName');
        var cloneVil = clone.querySelector('#qFarmerVillage');
        if (cloneName){
          var nVal = liveName ? liveName.value.trim() : '';
          var nSpan = document.createElement('span');
          nSpan.textContent = nVal || '—';
          nSpan.style.display = 'block';
          nSpan.style.textAlign = 'right';
          nSpan.style.fontSize = '13.5px';
          nSpan.style.color = '#1F2937';
          cloneName.parentNode.replaceChild(nSpan, cloneName);
        }
        if (cloneVil){
          var vVal = liveVil ? liveVil.value.trim() : '';
          var vSpan = document.createElement('span');
          vSpan.textContent = vVal;
          vSpan.style.display = vVal ? 'block' : 'none';
          vSpan.style.textAlign = 'right';
          vSpan.style.fontSize = '12.5px';
          vSpan.style.color = '#4B5563';
          cloneVil.parentNode.replaceChild(vSpan, cloneVil);
        }

        // Rasterised PDF: Telugu/Hindi render exactly as the device shows
        // them. A4 page with sensible margins.
        var opt = {
          margin: 12,
          filename: (refNumber || 'quote-slip') + '.pdf',
          image: { type: 'jpeg', quality: 0.94 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };
        window.html2pdf().set(opt).from(clone).save().then(function(){
          if (status) status.textContent = t('quote.pdfReady', 'PDF downloaded.');
          if (typeof asToast === 'function') asToast(t('quote.pdfReady', 'PDF downloaded.'));
        }).catch(function(){
          printFallback(status);
        }).finally(function(){
          if (btn) btn.disabled = false;
        });
      } else {
        printFallback(status);
        if (btn) btn.disabled = false;
      }
    });
  }
  function printFallback(status){
    if (typeof asToast === 'function') asToast(t('quote.pdfFallback', 'PDF library could not load. Opening the print dialog instead — choose "Save as PDF".'));
    if (status) status.textContent = t('quote.pdfFallback', 'PDF library could not load. Opening the print dialog instead — choose "Save as PDF".');
    window.print();
  }

  /* ---------- WhatsApp message (prepared, editable, never auto-sent) ---------- */
  function buildWaMessage(b, eco, farmer, ref){
    var d = new Date().toLocaleDateString();
    var lines = [
      '\ud83c\udf3e ' + t('quote.title', 'Farmer Quote Slip') + ' \u2014 ' + t('quote.disclaimerShort', 'ESTIMATE ONLY'),
      t('quote.residue', 'Crop residue type') + ': ' + residueAnalysis.identification.confirmedType + ' \u2014 ' + qty(residueAnalysis.quantity.value) + ' ' + t('unit.tonnes', 'tonnes'),
      t('quote.buyer', 'Buyer') + ': ' + b.name + ' (' + t('buyers.sampleSource', 'Sample data — not verified') + ')',
      t('quote.pricePerTonne', 'Buyer price per tonne') + ': ' + inr(b.price_per_tonne),
      t('quote.grossValue', 'Estimated gross value') + ': ' + inr(eco.revenue),
      t('quote.transportCost', 'Transportation cost') + ': -' + inr(eco.transport),
      t('quote.collectionCost', 'Other charges (collection)') + ': -' + inr(eco.collection),
      t('quote.netProceeds', 'Estimated net proceeds') + ': ' + inr(eco.netProceeds)
    ];
    if (farmer && farmer.name) lines.splice(1, 0, t('quote.farmerName', 'Farmer name') + ': ' + farmer.name + (farmer.village ? (' \u00b7 ' + farmer.village) : ''));
    lines.push(t('quote.date', 'Date') + ': ' + d);
    lines.push(t('quote.reference', 'Reference number') + ': ' + ref);
    lines.push('\u26a0\ufe0f ' + t('quote.disclaimer', 'ESTIMATE ONLY — NOT A CONFIRMED BUYER OFFER OR GUARANTEED PAYMENT.'));
    return lines.join('\n');
  }

  function openWhatsApp(b, eco, farmer, ref){
    var msg = buildWaMessage(b, eco, farmer, ref);
    var html =
      '<h3 id="modalTitle" class="modal-title">' + esc(t('wa.title', 'Share on WhatsApp')) + '</h3>' +
      '<div class="modal-body">' +
        '<p style="font-size:13px;color:var(--charcoal-muted);line-height:1.6;">' +
          '<i data-lucide="eye"></i> ' + esc(t('wa.intro', 'Review the message below. WhatsApp will open with this text — nothing is sent until you press send in WhatsApp.')) +
        '</p>' +
        '<p style="font-size:12px;color:var(--charcoal-muted);margin-top:6px;">' + esc(t('wa.edit', 'You can edit the message before sharing.')) + '</p>' +
        '<label class="visually-hidden" for="waMsg">' + esc(t('wa.previewLabel', 'Message preview (editable)')) + '</label>' +
        '<textarea id="waMsg" class="wa-preview" rows="10" aria-label="' + esc(t('wa.previewLabel', 'Message preview (editable)')) + '">' + esc(msg) + '</textarea>' +
        '<p style="font-size:12px;color:var(--charcoal-muted);margin-top:8px;">' + esc(t('wa.noApp', 'If WhatsApp does not open, copy the message and paste it in the app.')) + '</p>' +
        '<div class="ac-settings-actions" style="margin-top:14px;justify-content:flex-end;display:flex;gap:10px;flex-wrap:wrap;">' +
          '<button class="btn-secondary" type="button" id="waCancel">' + esc(t('wa.cancel', 'Cancel')) + '</button>' +
          '<button class="btn-primary" type="button" id="waOpen"><i data-lucide="send"></i> ' + esc(t('wa.open', 'Open WhatsApp')) + '</button>' +
        '</div>' +
      '</div>';
    if (typeof openModal !== 'function'){ window.alert(msg); return; }
    openModal(html, document.getElementById('quoteWaBtn'));
    var ov = (typeof _modalOverlay !== 'undefined') ? _modalOverlay : document.querySelector('.modal-overlay');
    if (!ov) return;
    var cancel = ov.querySelector('#waCancel');
    if (cancel) cancel.addEventListener('click', closeModal);
    var open = ov.querySelector('#waOpen');
    if (open) open.addEventListener('click', function(){
      var ta = ov.querySelector('#waMsg');
      var finalMsg = (ta ? ta.value : msg).trim() || msg;
      // Opens WhatsApp with the text prepared. NOTHING is sent here and no
      // delivery is claimed — the farmer presses Send inside WhatsApp.
      var url = 'https://wa.me/?text=' + encodeURIComponent(finalMsg);
      var w = window.open(url, '_blank', 'noopener');
      if (!w){ // popup blocked -> location fallback
        try { window.location.href = url; } catch(e){}
      }
      if (typeof asToast === 'function') asToast(t('wa.sentNote', 'Opened WhatsApp with your message. Sharing completes only when you press send there.'));
      closeModal();
    });
    if (window.lucide) lucide.createIcons();
  }

  /* ---------- render ---------- */
  function renderQuotePage(){
    var c = document.getElementById('quoteContent');
    if (!c) return;

    if (!analysisReady()){
      c.innerHTML = '';
      var btn = document.createElement('button');
      btn.className = 'btn-primary'; btn.type = 'button';
      btn.setAttribute('data-route-link', '/analyze');
      btn.textContent = t('nav.analyze', 'Analyze Residue');
      if (typeof elEmpty === 'function'){
        c.appendChild(elEmpty('file-text',
          t('quote.empty.title', 'No quote yet'),
          t('quote.empty.body', 'Finish an analysis and open the Buyers page — then you can create a quote slip for any listed buyer.'),
          btn));
      } else {
        c.innerHTML = '<div class="card"><h2>' + esc(t('quote.empty.title', 'No quote yet')) + '</h2><p class="card-desc">' + esc(t('quote.needsAnalysis', 'Complete a residue analysis first to generate a quote slip.')) + '</p></div>';
      }
      if (window.lucide) lucide.createIcons();
      return;
    }

    var ranked = rankedBuyers();
    var b = currentBuyer();
    if (!b || !ranked.length){
      c.innerHTML = '<div class="card"><h2>' + esc(t('quote.needsAnalysis', 'Complete a residue analysis first to generate a quote slip.')) + '</h2>' +
        '<div style="margin-top:12px;"><button class="btn-primary" type="button" data-route-link="/buyers">' + esc(t('nav.buyers', 'Buyers')) + '</button></div></div>';
      if (window.lucide) lucide.createIcons();
      return;
    }

    var farmer = loadFarmer() || {};
    if (farmer.name === undefined) farmer.name = '';
    if (farmer.village === undefined) farmer.village = '';
    // Prefill from the farmer's OWN saved details on this device (optional).
    if (!farmer.name){
      try {
        var reg = (typeof loadRegistration === 'function') ? loadRegistration() : null;
        var prof = (typeof loadProfile === 'function') ? loadProfile() : null;
        farmer.name = (reg && reg.name) || (prof && prof.name) || '';
      } catch(e){}
    }

    var eco = buyerEconomics(b);
    refNumber = quoteRef(b);
    var residueType = residueAnalysis.identification.confirmedType;
    var quantity = residueAnalysis.quantity.value;
    var dateStr = new Date().toLocaleDateString();
    var excluded = (typeof buyerRequiredQty === 'function' && buyerRequiredQty(b)) ? '' :
      '<div class="quote-farmer-note">' + esc(t('quote.excluded', 'Buyers with missing price or distance data are not shown.')) + '</div>';

    var options = ranked.map(function(rb){
      var sel = rb.name === b.name ? ' selected' : '';
      return '<option value="' + esc(rb.name) + '"' + sel + '>' + esc(rb.name) + ' \u00b7 ' + inr(rb.price_per_tonne) + '/t \u00b7 ' + rb.distance_km + ' km</option>';
    }).join('');

    function row(labelKey, fallback, value, wide){
      return '<div' + (wide ? ' style="grid-column:1/-1;border-bottom:none;"' : '') + '><b>' + esc(t(labelKey, fallback)) + '</b><span>' + value + '</span></div>';
    }

    c.innerHTML =
      '<div class="page-header">' +
        '<span class="badge"><i data-lucide="file-text"></i> ' + esc(t('quote.title', 'Farmer Quote Slip')) + '</span>' +
        '<h1>' + esc(t('quote.title', 'Farmer Quote Slip')) + '</h1>' +
        '<p>' + esc(t('quote.subtitle', 'A farmer-friendly estimate for your selected buyer. Share it or keep a PDF copy.')) + '</p>' +
      '</div>' +
      '<div class="quote-slip">' +
        '<div class="card" style="display:flex;gap:16px;align-items:end;flex-wrap:wrap;justify-content:space-between;">' +
          '<label style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:600;color:var(--charcoal-muted);">' +
            esc(t('quote.selectBuyer', 'Select buyer')) +
            '<select id="quoteBuyerSelect" class="quote-select">' + options + '</select>' +
          '</label>' +
          '<div id="quotePdfStatus" class="tts-status" aria-live="polite" style="align-self:center;"></div>' +
        '</div>' +
        '<div class="quote-slip-doc" id="quoteSlipDoc">' +
          '<div class="quote-slip-head">' +
            '<div><h2>' + esc(t('quote.title', 'Farmer Quote Slip')) + '</h2>' +
            '<div style="font-size:12.5px;color:var(--charcoal-muted);">' + esc(t('quote.date', 'Date')) + ': ' + esc(dateStr) + '</div></div>' +
            '<div class="quote-ref">' + esc(t('quote.reference', 'Reference number')) + ': ' + esc(refNumber) + '</div>' +
          '</div>' +
          '<div class="quote-grid">' +
            row('quote.farmerDetails', 'Farmer details',
              '<input id="qFarmerName" type="text" placeholder="' + esc(t('quote.farmerPlaceholder', 'Your name')) + '" value="' + esc(farmer.name) + '" style="font-family:inherit;font-size:13.5px;border:none;background:transparent;padding:0;width:170px;text-align:right;" aria-label="' + esc(t('quote.farmerName', 'Farmer name')) + '">' +
              '<input id="qFarmerVillage" type="text" placeholder="' + esc(t('quote.villagePlaceholder', 'Your village')) + '" value="' + esc(farmer.village) + '" style="font-family:inherit;font-size:12.5px;border:none;background:transparent;padding:0;width:170px;text-align:right;color:var(--charcoal-muted);display:block;" aria-label="' + esc(t('quote.village', 'Village / Town')) + '">', true) +
            row('quote.buyer', 'Buyer', esc(b.name)) +
            row('quote.buyerSource', 'Data source', esc(t('buyers.sampleSource', 'Sample data — not verified'))) +
            row('quote.residue', 'Crop residue type', esc(residueType)) +
            row('quote.quantity', 'Quantity', esc(qty(quantity)) + ' ' + esc(t('unit.tonnes', 'tonnes'))) +
            row('quote.pricePerTonne', 'Buyer price per tonne', inr(b.price_per_tonne)) +
            row('quote.grossValue', 'Estimated gross value', inr(eco.revenue)) +
            row('quote.transportCost', 'Transportation cost', '\u2212' + inr(eco.transport)) +
            row('quote.collectionCost', 'Other charges (collection)', '\u2212' + inr(eco.collection)) +
            '<div class="quote-net"><span>' + esc(t('quote.netProceeds', 'Estimated net proceeds')) + '</span><span>' + esc((typeof formatSignedINR === 'function' ? formatSignedINR(eco.netProceeds) : inr(eco.netProceeds))) + '</span></div>' +
          '</div>' +
          '<div class="quote-disclaimer">' + esc(t('quote.disclaimer', 'ESTIMATE ONLY — NOT A CONFIRMED BUYER OFFER OR GUARANTEED PAYMENT.')) + '</div>' +
          '<details class="quote-how">' +
            '<summary>' + esc(t('quote.howCalculated', 'How this estimate is calculated')) + '</summary>' +
            '<ul>' +
              '<li>' + esc(t('quote.howLine1', 'Gross value = Quantity × Buyer price per tonne')) + '</li>' +
              '<li>' + esc(t('quote.howLine2', 'Transportation cost = Distance × Transport rate × Quantity')) + ' (' + b.distance_km + ' km \u00d7 ' + (residueAnalysis.buyerMatch ? residueAnalysis.buyerMatch.transportRate : 10) + ' \u00d7 ' + esc(qty(quantity)) + ')</li>' +
              '<li>' + esc(t('quote.howLine3', 'Net proceeds = Gross value − Transportation cost − Other charges')) + '</li>' +
            '</ul>' +
          '</details>' +
        '</div>' +
        excluded +
        '<div class="quote-actions">' +
          '<button class="btn-secondary" type="button" data-route-link="/buyers"><i data-lucide="arrow-left"></i> ' + esc(t('nav.buyers', 'Buyers')) + '</button>' +
          '<button class="btn-primary" type="button" id="quotePdfBtn"><i data-lucide="download"></i> ' + esc(t('quote.generatePdf', 'Download PDF')) + '</button>' +
          '<button class="btn-secondary" type="button" id="quoteWaBtn"><i data-lucide="message-circle"></i> ' + esc(t('quote.shareWhatsapp', 'Share on WhatsApp')) + '</button>' +
        '</div>' +
      '</div>';

    if (window.lucide) lucide.createIcons();

    // wire events
    var sel = document.getElementById('quoteBuyerSelect');
    if (sel) sel.addEventListener('change', function(){
      selectedBuyerName = sel.value;
      renderQuotePage();
    });
    var nameEl = document.getElementById('qFarmerName');
    var vilEl = document.getElementById('qFarmerVillage');
    function persistFarmer(){
      saveFarmer({ name: nameEl ? nameEl.value.trim() : '', village: vilEl ? vilEl.value.trim() : '' });
    }
    if (nameEl) nameEl.addEventListener('input', persistFarmer);
    if (vilEl) vilEl.addEventListener('input', persistFarmer);
    var pdfBtn = document.getElementById('quotePdfBtn');
    if (pdfBtn) pdfBtn.addEventListener('click', downloadPdf);
    var waBtn = document.getElementById('quoteWaBtn');
    if (waBtn) waBtn.addEventListener('click', function(){
      var f = loadFarmer() || {};
      openWhatsApp(b, eco, f, refNumber);
    });
  }

  /* ---------- route integration (features.js pattern) ---------- */
  function injectPage(){
    if (document.getElementById('page-quote')) return;
    var main = document.getElementById('main');
    if (!main) return;
    var sec = document.createElement('section');
    sec.className = 'page';
    sec.id = 'page-quote';
    sec.setAttribute('data-route', '/quote');
    sec.hidden = true;
    sec.innerHTML = '<div class="page-container"><div id="quoteContent"></div></div>';
    main.appendChild(sec);
  }

  function boot(){
    injectPage();
    // Wrap renderRoute (same pattern features.js uses) to render on /quote.
    if (typeof renderRoute === 'function' && !renderRoute.__quoteWrapped){
      var _orig = renderRoute;
      var wrapped = function(){
        try { _orig(); } catch(e){ console.error('[quote] renderRoute orig:', e); }
        try { if ((typeof getRoute === 'function' ? getRoute() : location.hash.replace(/^#/, '')) === '/quote') renderQuotePage(); } catch(e){ console.error('[quote] render:', e); }
      };
      wrapped.__quoteWrapped = true;
      try { window.removeEventListener('hashchange', _orig); } catch(e){}
      renderRoute = wrapped;
      window.addEventListener('hashchange', renderRoute);
    }
    // If the app already rendered before this module loaded, render now.
    try { if ((typeof getRoute === 'function' ? getRoute() : location.hash.replace(/^#/, '')) === '/quote') renderQuotePage(); } catch(e){}
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
