/* OVERWORKING — CORE: controles táctiles (móvil en horizontal), un "mando dibujado en pantalla".
 *
 *  - Joystick flotante en la mitad izquierda: aparece donde apoyas el pulgar; analógico con zona muerta.
 *  - Botones en arco a la derecha: Coger/Dejar (toque), Acción (mantener, con anillo de progreso),
 *    Dash (toque, con anillo de recarga) y Cambiar dev (Tab, solo en 1 jugador). Botón ⏸ arriba.
 *  - Multitouch con Touch Events; el overlay se come los toques (sin scroll, zoom ni selección).
 *  - Es una fuente de entrada más: escribe en OW.Input.touch, que OW.Input.controls() suma al
 *    jugador 1 / dev seleccionado. Solo se ve durante la partida y en dispositivos táctiles.
 *  - Vibración en eventos del juego (envolviendo OW.sfx) y "ayuda a apuntar" (game.js lee OW.Touch.on).
 *  - Parámetros en OW.TUNING.touch (js/core/tuning.js, pestaña Jugador del panel F9).
 */
(function () {
  'use strict';
  var OW = window.OW;
  if (!OW || !OW.Input || !document.body) return;
  var I = OW.Input, TS = I.touch;

  var DEF = { buttonSize: 84, stickRadius: 62, deadZone: 0.16, opacity: 0.7, vibrate: true, aimAssist: true };
  function cfg() { return (OW.TUNING && OW.TUNING.touch) || DEF; }

  var Touch = (OW.Touch = { on: false, visible: false });

  /* ---------- Detección: puntero grueso al cargar, o primer toque real ---------- */
  var coarse = false;
  try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) { /* nada */ }
  Touch.on = coarse || !!OW.isTouch; // OW.isTouch (config.js) también admite ?touch=1 para pruebas
  window.addEventListener('touchstart', function () { Touch.on = true; }, { capture: true, passive: true });
  // en un PC táctil, volver al teclado esconde el mando (en móvil se queda)
  window.addEventListener('keydown', function (e) {
    if (!coarse && Touch.on && !/^(Shift|Control|Alt|Meta)/.test(e.code)) Touch.on = false;
  }, true);

  /* ---------- DOM ---------- */
  var ICONS = {
    pick: '<path d="M6 13l6-6 6 6" /><path d="M12 7v11" /><path d="M5 20h14" />',
    drop: '<path d="M6 11l6 6 6-6" /><path d="M12 4v13" /><path d="M5 20h14" />',
    act: '<path d="M8 7l-5 5 5 5" /><path d="M16 7l5 5-5 5" /><path d="M13.5 4l-3 16" />',
    dash: '<path d="M5 6l6 6-6 6" /><path d="M12 6l6 6-6 6" />',
    sw: '<path d="M4 9h13l-3.5-3.5" /><path d="M20 15H7l3.5 3.5" />',
    pause: '<path d="M9 6v12" /><path d="M15 6v12" />'
  };
  function icon(name) {
    return '<svg class="owt-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
  }
  function ring() {
    return '<svg class="owt-ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="owt-ring-bg" cx="50" cy="50" r="46" />' +
      '<circle class="owt-ring-fg" cx="50" cy="50" r="46" pathLength="100" /></svg>';
  }

  var root = document.createElement('div');
  root.id = 'ow-touch';
  root.className = 'owt';
  root.hidden = true;
  root.setAttribute('aria-hidden', 'true'); // es un mando para el pulgar; el lector de pantalla tiene el teclado
  root.innerHTML =
    '<div class="owt-stick owt-ghost"><div class="owt-base"></div><div class="owt-knob"></div></div>' +
    '<div class="owt-btn owt-act" data-btn="act">' + ring() + icon('act') + '<span class="owt-lbl">Acción</span></div>' +
    '<div class="owt-btn owt-pick" data-btn="pick">' + icon('pick') + '<span class="owt-lbl">Coger</span></div>' +
    '<div class="owt-btn owt-dash" data-btn="dash">' + ring() + icon('dash') + '<span class="owt-lbl">Dash</span></div>' +
    '<div class="owt-btn owt-sw" data-btn="sw">' + icon('sw') + '<span class="owt-lbl">Dev</span></div>' +
    '<div class="owt-btn owt-pause" data-btn="pause">' + icon('pause') + '</div>';
  document.body.appendChild(root);

  var $ = function (s) { return root.querySelector(s); };
  var stickEl = $('.owt-stick'), baseEl = $('.owt-base'), knobEl = $('.owt-knob');
  var B = {
    pick: $('.owt-pick'), act: $('.owt-act'), dash: $('.owt-dash'), sw: $('.owt-sw'), pause: $('.owt-pause')
  };
  var pickLbl = B.pick.querySelector('.owt-lbl'), pickIco = B.pick.querySelector('.owt-ico');
  var actLbl = B.act.querySelector('.owt-lbl'), swLbl = B.sw.querySelector('.owt-lbl');
  var actRing = B.act.querySelector('.owt-ring-fg'), dashRing = B.dash.querySelector('.owt-ring-fg');

  /* ---------- Geometría (escala con la pantalla, respeta safe-area vía CSS) ---------- */
  var geo = { s: 1, b: 84, r: 62 };
  // centros respecto a la esquina inferior derecha, en unidades del botón grande; tamaño relativo
  var ARC = { pick: [0.72, 0.72, 1], act: [1.82, 0.86, 0.86], dash: [1.26, 1.62, 0.78], sw: [0.47, 1.72, 0.58] };
  function layout() {
    var W = window.innerWidth, H = window.innerHeight, c = cfg();
    var m = Math.min(W, H), s = m >= 700 ? 1.15 : Math.max(1, Math.min(1.5, m / 390)); // tablets: más compactos
    var b = (c.buttonSize || 84) * s, r = (c.stickRadius || 62) * s;
    geo.s = s; geo.b = b; geo.r = r;
    root.style.setProperty('--owt-op', String(c.opacity == null ? 0.7 : c.opacity));
    root.style.setProperty('--owt-r', r + 'px');
    for (var k in ARC) {
      var a = ARC[k], el = B[k], d = b * a[2];
      el.style.width = el.style.height = d + 'px';
      el.style.setProperty('--owt-x', (b * a[0] - d / 2) + 'px');
      el.style.setProperty('--owt-y', (b * a[1] - d / 2) + 'px');
      el.style.fontSize = Math.max(11, b * 0.15 * (a[2] < 0.7 ? 0.85 : 1)) + 'px';
    }
    placePause(W, H, s);
    if (!stick.id && stick.id !== 0) placeGhost(H);
  }
  /* ⏸: en una banda negra del letterbox si la hay; si no, bajo el panel de energía (arriba-derecha),
   * en la franja libre entre el HUD y el mapa. */
  function placePause(W, H, s) {
    var d = 42 * s, cv = document.getElementById('game'), r = cv ? cv.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H };
    var el = B.pause, st = el.style;
    el.style.width = el.style.height = d + 'px';
    st.left = st.top = st.right = st.bottom = '';
    if (r.top >= d + 12) {                          // banda superior (pantallas 4:3)
      st.left = (r.left + r.width / 2 - d / 2) + 'px';
      st.top = 'calc(env(safe-area-inset-top, 0px) + ' + Math.max(6, (r.top - d) / 2) + 'px)';
    } else if (r.left >= d + 6) {                   // banda izquierda (móviles alargados)
      st.left = 'calc(' + (r.left / 2 - d / 2) + 'px + env(safe-area-inset-left, 0px) / 2)';
      st.top = 'calc(env(safe-area-inset-top, 0px) + 10px)';
    } else {                                        // sin bandas: justo bajo el panel de energía (HUD ya escalado)
      var k = r.width / 1280, m = hudMetrics();
      st.left = Math.min(W - d - 8, r.left + 1272 * k - d) + 'px';
      st.top = Math.max(r.top + (m.rightBottom + 6) * k, 6) + 'px';
    }
  }

  /* Geometría del HUD superior en coordenadas lógicas (hud.js; crece en pantallas pequeñas). */
  function hudMetrics() {
    try { if (OW.HUD && OW.HUD.metrics) return OW.HUD.metrics(); } catch (e) { /* nada */ }
    return { scale: 1, rightLeft: 902, rightBottom: 70, cardsBottom: 112 };
  }

  /* ---------- Joystick flotante ---------- */
  var stick = { id: null, bx: 0, by: 0, x: 0, y: 0 };
  function placeGhost(H) {
    var r = geo.r;
    stick.bx = r + 28 + safe('left'); stick.by = H - r - 26 - safe('bottom');
    drawStick(stick.bx, stick.by);
  }
  var safeProbe = document.createElement('div');
  safeProbe.className = 'owt-safe';
  root.appendChild(safeProbe);
  function safe(side) {
    try { return parseFloat(getComputedStyle(safeProbe)['padding' + side.charAt(0).toUpperCase() + side.slice(1)]) || 0; } catch (e) { return 0; }
  }
  function drawStick(kx, ky) {
    stickEl.style.transform = 'translate(' + stick.bx + 'px,' + stick.by + 'px)';
    knobEl.style.transform = 'translate(' + (kx - stick.bx) + 'px,' + (ky - stick.by) + 'px)';
  }
  function stickStart(t) {
    var r = geo.r, H = window.innerHeight;
    stick.id = t.identifier; lastTouchEv = Date.now();
    stick.bx = Math.max(r + 6 + safe('left'), Math.min(window.innerWidth * 0.5, t.clientX));
    stick.by = Math.max(r + 6, Math.min(H - r - 6 - safe('bottom'), t.clientY));
    stickEl.classList.remove('owt-ghost'); stickEl.classList.add('on');
    stickMove(t);
  }
  function stickMove(t) {
    var r = geo.r, dx = t.clientX - stick.bx, dy = t.clientY - stick.by, d = Math.sqrt(dx * dx + dy * dy);
    // si el pulgar se pasa mucho del borde, la base le sigue (no hace falta volver al centro)
    var follow = r * 1.25;
    if (d > follow) { stick.bx += dx / d * (d - follow); stick.by += dy / d * (d - follow); dx = t.clientX - stick.bx; dy = t.clientY - stick.by; d = follow; }
    var k = d > r ? r / d : 1;
    drawStick(stick.bx + dx * k, stick.by + dy * k);
    var dz = Math.max(0, Math.min(0.9, cfg().deadZone || 0)), m = Math.min(1, d / r);
    if (m <= dz || d < 1) { TS.mx = TS.my = 0; return; }
    var mag = Math.max(0.18, (m - dz) / (1 - dz));
    TS.mx = dx / d * mag; TS.my = dy / d * mag;
  }
  function stickEnd() {
    stick.id = null; TS.mx = TS.my = 0;
    stickEl.classList.remove('on'); stickEl.classList.add('owt-ghost');
    placeGhost(window.innerHeight);
  }

  /* ---------- Botones ---------- */
  var held = {}; // identifier → nombre del botón
  function press(name) {
    var el = B[name];
    if (!el) return;
    el.classList.add('on');
    if (name === 'act') { TS.act = true; I.touchPress('actPressed'); }
    else I.touchPress(name);
  }
  function release(name) {
    var el = B[name];
    if (el) el.classList.remove('on');
    if (name === 'act') TS.act = false;
  }
  function releaseAll() {
    for (var id in held) release(held[id]);
    held = {};
    if (stick.id !== null) stickEnd();
    TS.mx = TS.my = 0; TS.act = false;
  }
  Touch.releaseAll = releaseAll;

  /* Si un dedo se pierde sin su touchend (sale por el borde de la pantalla, gesto del sistema...), al siguiente
   * evento ya no estará en e.touches: se suelta lo que tuviera pulsado para que nada se quede enganchado. */
  function prune(e) {
    var all = e.touches;
    if (!all) return;
    var alive = {};
    for (var i = 0; i < all.length; i++) alive[all[i].identifier] = true;
    if (stick.id !== null && !alive[stick.id]) stickEnd();
    for (var id in held) if (!alive[id]) { release(held[id]); delete held[id]; }
  }
  function onStart(e) {
    if (e.cancelable) e.preventDefault();
    Touch.on = true;
    prune(e);
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      var tg = t.target && t.target.closest ? t.target.closest('[data-btn]') : null;
      if (tg && !tg.hidden) { held[t.identifier] = tg.getAttribute('data-btn'); press(held[t.identifier]); }
      else if (stick.id === null && t.clientX < window.innerWidth * 0.5) stickStart(t);
    }
  }
  function onMove(e) {
    if (e.cancelable) e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === stick.id) stickMove(e.changedTouches[i]);
  }
  function onEnd(e) {
    if (e.cancelable) e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var id = e.changedTouches[i].identifier;
      if (id === stick.id) stickEnd();
      if (held[id] != null) { release(held[id]); delete held[id]; }
    }
    prune(e);
  }
  root.addEventListener('touchstart', onStart, { passive: false });
  root.addEventListener('touchmove', onMove, { passive: false });
  root.addEventListener('touchend', onEnd, { passive: false });
  root.addEventListener('touchcancel', onEnd, { passive: false });
  root.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('blur', releaseAll);
  window.addEventListener('pagehide', releaseAll);
  /* Vigilancia: cualquier evento táctil (también fuera del mando) revalida los toques vivos, y si el joystick
   * lleva ~1,5 s sin ningún evento táctil se suelta (un dedo real casi nunca está perfectamente quieto). */
  var lastTouchEv = 0, STICK_IDLE_MS = 1500;
  function anyTouch(e) { lastTouchEv = Date.now(); if (Touch.visible) prune(e); }
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (n) {
    window.addEventListener(n, anyTouch, { capture: true, passive: true });
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) releaseAll(); });

  /* ---------- Estado del juego → botones (etiqueta contextual, anillos) ---------- */
  var ACT_NAMES = { typing: 'Programar', testing: 'Testear', reviewing: 'Revisar', drinking: 'Café', spraying: 'Apagar' };
  function actionHint(g, p) {
    if (p.held && p.held.kind === 'extinguisher') return 'Apagar';
    var st = p.target;
    if (!st || st.bug || st.fire > 0) return null;
    if (p.held) return null;
    var it = st.item;
    if (st.type === 'desk' && it && it.kind === 'spec') return 'Programar';
    if (st.type === 'testbench' && it && it.kind === 'build') return 'Testear';
    if (st.type === 'review' && st.dirty > 0) return 'Revisar';
    if (st.type === 'coffee') return 'Café';
    return null;
  }
  var last = {};
  function setText(el, key, v) { if (last[key] !== v) { last[key] = v; el.textContent = v; el.classList.toggle('long', v.length > 6); } }
  function setRing(el, key, v) { // v en 0..1 (o null = oculto)
    var s = v == null ? 'x' : (Math.round(v * 100) / 100).toFixed(2);
    if (last[key] === s) return;
    last[key] = s;
    el.style.strokeDashoffset = v == null ? '100' : String(100 - v * 100);
    el.parentNode.classList.toggle('show', v != null);
  }
  function toggle(el, cls, on) { if (el.classList.contains(cls) !== !!on) el.classList.toggle(cls, !!on); }

  function syncButtons(App) {
    var g = App.game;
    if (!g || !g.players) return;
    var p = g.solo ? g.players[g.active] : g.players[0];
    if (!p) return;
    // Coger / Dejar
    var dropping = !!p.held;
    setText(pickLbl, 'pick', dropping ? 'Dejar' : 'Coger');
    if (last.pickIco !== dropping) { last.pickIco = dropping; pickIco.innerHTML = ICONS[dropping ? 'drop' : 'pick']; }
    // Acción: nombre contextual, brillo si hay algo que hacer y anillo con el progreso real
    var acting = ACT_NAMES[p.action], hint = actionHint(g, p);
    setText(actLbl, 'act', acting || hint || 'Acción');
    toggle(B.act, 'ready', !!hint && !acting);
    var prog = null;
    if (acting && p.target && p.action !== 'spraying') {
      try { prog = g.stationView(p.target).progress; } catch (e) { prog = null; }
      if (p.action === 'drinking') prog = p.drinkT;
    }
    if (prog == null && TS.act) prog = acting ? (App.renderT * 1.5) % 1 : 1; // sin progreso que mostrar: anillo de "pulsado"
    setRing(actRing, 'actR', prog);
    toggle(B.act, 'busy', !!acting);
    // Dash: anillo de recarga
    var cdMax = (OW.TUNING.player && OW.TUNING.player.dashCooldown) || 0.75;
    setRing(dashRing, 'dashR', p.dashCd > 0 ? 1 - Math.max(0, p.dashCd) / cdMax : null);
    toggle(B.dash, 'cool', p.dashCd > 0);
    // Cambiar dev (solo 1 jugador)
    B.sw.hidden = !g.solo;
    if (g.solo) { var o = g.players[1 - g.active]; setText(swLbl, 'sw', o ? o.name : 'Dev'); }
    toggle(root, 'stunned', p.stun > 0);
  }

  /* ---------- Visibilidad: solo en partida, en táctil, sin panel F9 ni scroll ---------- */
  var lastW = 0, lastH = 0, lastTune = '';
  function tick() {
    var App = OW.App;
    var scrolled = (window.scrollY || window.pageYOffset || 0) > window.innerHeight * 0.5;
    var vis = !!(Touch.on && App && App.name === 'play' && !App.frozen && !scrolled);
    if (vis !== Touch.visible) {
      Touch.visible = vis;
      root.hidden = !vis;
      if (!vis) releaseAll();
      else { lastW = 0; }
    }
    if (vis && stick.id !== null && Date.now() - lastTouchEv > STICK_IDLE_MS) stickEnd();
    if (vis) {
      var c = cfg(), tune = c.buttonSize + '|' + c.stickRadius + '|' + c.opacity + '|' + hudMetrics().scale;
      if (window.innerWidth !== lastW || window.innerHeight !== lastH || tune !== lastTune) {
        lastW = window.innerWidth; lastH = window.innerHeight; lastTune = tune; layout();
      }
      try { syncButtons(App); } catch (e) { /* nada */ }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  window.addEventListener('resize', function () { lastW = 0; });

  /* ---------- Vibración en eventos del juego (envolviendo OW.sfx) ---------- */
  var VIB = { pickup: 12, drop: 12, trash: 12, deliver: [35, 60, 35], fire: 260, stun: 320, order_fail: 260 };
  var vibT = 0;
  if (typeof OW.sfx === 'function') {
    var sfx = OW.sfx;
    OW.sfx = function (name) {
      var r = sfx.apply(this, arguments);
      var v = VIB[name];
      if (v && Touch.on && OW.App && OW.App.name === 'play' && cfg().vibrate) {
        var now = Date.now();
        // las largas mandan: una corta no corta una larga en curso
        if (typeof v === 'number' && v < 100 && now < vibT) return r;
        try { if (navigator.vibrate) { navigator.vibrate(v); vibT = now + (typeof v === 'number' ? v : 200); } } catch (e) { /* nada */ }
      }
      return r;
    };
  }

  /* Para QA: estado del mando. */
  Touch.state = function () {
    return { on: Touch.on, visible: Touch.visible, mx: +TS.mx.toFixed(3), my: +TS.my.toFixed(3), act: TS.act,
      stick: stick.id !== null, held: Object.keys(held).map(function (k) { return held[k]; }) };
  };
})();
