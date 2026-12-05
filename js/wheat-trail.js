/* ============================================================
   AgroCycle AI — Golden Wheat Pointer Trail (js/wheat-trail.js)
   ------------------------------------------------------------
   A subtle golden wheat-stalk trail follows the mouse or a finger.
   Technical notes (all requirements from the brief):
   • HTML5 Canvas overlay, position:fixed, pointer-events:none — it can
     never block buttons or hide the native cursor.
   • Particles are created ONLY on pointer movement (pointerdown /
     pointermove); nothing is generated while idle.
   • A single requestAnimationFrame loop runs ONLY while particles
     exist, then stops.
   • Hard particle cap (70) — a fast swipe can never flood memory.
   • Window resize handled; animation pauses when the page is hidden
     (visibilitychange) and resumes on demand.
   • prefers-reduced-motion disables the effect entirely.
   • When the pointer is over information zones (forms, tables, chat,
     modals, cards) the trail's visibility is reduced so reading is
     never disturbed.
   • Event listeners are removed on pagehide for clean teardown.
   ============================================================ */
(function(){
  'use strict';
  if (window.__agroWheat) return;
  window.__agroWheat = true;

  var GOLD = '#F59E0B';
  var AMBER = '#EA580C';
  var MAX_PARTICLES = 70;
  var MAX_AGE_MS = 900;        // soft fade-out window

  var reduceMotion = false;
  try {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch(e){ reduceMotion = false; }

  // Respect the reduced-motion preference: the trail never starts.
  if (reduceMotion) return;

  var canvas = document.createElement('canvas');
  canvas.id = 'wheatCanvas';
  canvas.setAttribute('aria-hidden', 'true');
  var ctx = canvas.getContext('2d');

  var particles = [];
  var rafId = null;
  var dimmed = false;          // true while the pointer is over an info zone

  /* ---------- info zones: reduce the trail's visibility over them ---------- */
  var DIM_SELECTOR = 'input, textarea, select, table, .comparison-table, .as-messages, ' +
    '.as-input-block, .ac-messages, .ac-input-block, .modal, .modal-overlay, ' +
    '.quote-slip-doc, .card, .sb-cert, form, [role="dialog"], [role="log"]';

  function resize(){
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------- wheat particle ----------
     Each particle is a small stalk: a curved stem with 5–7 grains, drawn
     rotated along its velocity. Golden stem (#EA580C tint) + golden grains
     (#F59E0B), agricultural and warm — never neon. */
  function spawn(x, y, vx, vy){
    if (particles.length >= MAX_PARTICLES){
      particles.shift();      // cap: drop the oldest, never grow unbounded
    }
    var speed = Math.sqrt(vx*vx + vy*vy);
    particles.push({
      x: x, y: y,
      vx: vx * 0.16 + (Math.random() - 0.5) * 0.4,
      vy: vy * 0.16 - Math.random() * 0.5,
      rot: Math.atan2(vy, vx) + Math.PI / 2 + (Math.random() - 0.5) * 0.6,
      spin: (Math.random() - 0.5) * 0.05,
      len: 14 + Math.random() * 10,
      grains: 4 + Math.floor(Math.random() * 3),
      born: performance.now(),
      life: MAX_AGE_MS * (0.7 + Math.random() * 0.5),
      seed: Math.random(),
      speed: speed
    });
  }

  function drawParticle(p, now){
    var age = now - p.born;
    var k = age / p.life;
    if (k >= 1) return false;
    var alpha = (1 - k) * (dimmed ? 0.18 : 0.85);   // dimmed over info zones
    if (alpha <= 0.01) return false;

    // physics: light gravity + drift
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.035;
    p.vx *= 0.985;
    p.rot += p.spin;

    var sway = Math.sin((now + p.seed * 1000) / 160) * 2.5;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = alpha;

    // stem — thin curved line, amber-tinted gold
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway, -p.len * 0.55, sway * 1.4, -p.len);
    ctx.stroke();

    // grains along the upper stem, alternating sides
    ctx.fillStyle = GOLD;
    var top = -p.len;
    for (var g = 0; g < p.grains; g++){
      var gy = top + g * 5;
      var side = (g % 2 === 0) ? 1 : -1;
      var gx = sway * (g / p.grains) + side * 2.6;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 1.9, 3.4, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // tip grain slightly deeper gold for depth
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.ellipse(sway * 1.4, top - 2, 1.6, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return true;
  }

  function frame(now){
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles = particles.filter(function(p){ return drawParticle(p, now); });
    if (particles.length){
      rafId = requestAnimationFrame(frame);
    } else {
      rafId = null;
    }
  }

  function ensureLoop(){
    if (rafId === null && particles.length){
      rafId = requestAnimationFrame(frame);
    }
  }

  /* ---------- pointer handling (mouse + touch via Pointer Events) ---------- */
  var lastX = null, lastY = null, lastT = 0;

  function onPointerMove(e){
    // No continuous generation while idle: this only fires on real movement.
    var now = performance.now();
    if (lastX !== null){
      var dt = Math.max(8, now - lastT);
      var vx = (e.clientX - lastX) / dt * 16;
      var vy = (e.clientY - lastY) / dt * 16;
      // Only spawn while actually moving; spacing keeps it subtle.
      var dist = Math.sqrt((e.clientX-lastX)*(e.clientX-lastX) + (e.clientY-lastY)*(e.clientY-lastY));
      if (dist > 4){
        spawn(e.clientX, e.clientY, vx, vy);
        ensureLoop();
      }
    }
    lastX = e.clientX; lastY = e.clientY; lastT = now;
    // visibility reduction over information zones
    try {
      dimmed = !!(e.target && e.target.closest && e.target.closest(DIM_SELECTOR));
    } catch(err){ dimmed = false; }
  }

  function onPointerDown(e){
    // A small burst on tap/touch so mobile users see it too.
    for (var i = 0; i < 6; i++){
      spawn(e.clientX + (Math.random()-0.5)*14, e.clientY + (Math.random()-0.5)*14, (Math.random()-0.5)*2, -Math.random()*1.5);
    }
    ensureLoop();
  }

  function onVisibility(){
    if (document.hidden){
      // Pause: stop the loop and drop particles so no CPU is used while hidden.
      if (rafId !== null){ cancelAnimationFrame(rafId); rafId = null; }
      particles = [];
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function onResize(){
    resize();
    // particles survive; the canvas is simply re-scaled
  }

  function cleanup(){
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', onPointerMove, { passive: true });
    window.removeEventListener('pointerdown', onPointerDown, { passive: true });
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', onResize);
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }

  function boot(){
    resize();
    document.body.appendChild(canvas);
    // passive listeners: scrolling/pointing performance is never hurt
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize);
    window.addEventListener('pagehide', cleanup, { once: true });
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
