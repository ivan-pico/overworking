/* OVERWORKING — CORE: base para móvil (no son los controles: eso es js/core/touch.js).
 *  - Aviso "Gira el móvil" en vertical (CSS en style.css) y pausa automática si estás en partida.
 *  - Pantalla completa: botón en los menús (Fullscreen API + screen.orientation.lock('landscape')) y
 *    intento automático tras el toque que empieza a jugar (título y selector de niveles).
 *    En iPhone (sin Fullscreen API) el botón explica cómo "Añadir a pantalla de inicio".
 *  - Marca <html class="ow-touch"> y OW.isTouch al primer toque; OW.keyboardSeen al usar un teclado físico. */
(function () {
  'use strict';
  var OW = window.OW;
  var html = document.documentElement, wrap = document.getElementById('juego'), canvas = document.getElementById('game');
  if (!OW || !wrap || !canvas) return;

  function markTouch() {
    if (!OW.isTouch) { OW.isTouch = true; if (OW.resize) OW.resize(); }
    html.classList.add('ow-touch');
  }
  if (OW.isTouch) html.classList.add('ow-touch');
  window.addEventListener('touchstart', markTouch, { capture: true, passive: true });
  window.addEventListener('keydown', function (e) {
    if (e.isTrusted !== false && !/^(F\d+|Unidentified)$/.test(e.code || '')) OW.keyboardSeen = true;
  }, true);

  /* ---------- Pantalla completa ---------- */
  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function canFS() {
    var el = html;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) && (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function standalone() {
    try {
      if (window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) { /* nada */ }
    return navigator.standalone === true;
  }
  var declined = false, requesting = false; // si el jugador sale a mano de pantalla completa, no insistimos solos
  function lockLandscape() {
    try {
      var so = window.screen && window.screen.orientation;
      if (so && so.lock) { var p = so.lock('landscape'); if (p && p.catch) p.catch(function () { /* no soportado */ }); }
    } catch (e) { /* nada */ }
  }
  function enterFS() {
    if (fsElement() || !canFS()) return false;
    requesting = true;
    try {
      var r = html.requestFullscreen ? html.requestFullscreen({ navigationUI: 'hide' }) : html.webkitRequestFullscreen();
      if (r && r.then) r.then(lockLandscape, function () { requesting = false; });
      else lockLandscape();
    } catch (e) { requesting = false; return false; }
    return true;
  }
  function exitFS() {
    try { if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen(); } catch (e) { /* nada */ }
  }
  function onFSChange() {
    if (fsElement()) {
      requesting = false; declined = false;
      try { window.scrollTo(0, 0); } catch (e) { /* nada */ }
    } else if (!requesting) declined = true;
    update();
    if (OW.resize) setTimeout(OW.resize, 60);
  }
  document.addEventListener('fullscreenchange', onFSChange);
  document.addEventListener('webkitfullscreenchange', onFSChange);

  // Gesto del usuario que empieza a jugar → intentar pantalla completa (solo en táctil)
  var AUTO_SCREENS = { title: 1, levels: 1 };
  canvas.addEventListener('touchend', function () {
    var App = OW.App;
    if (!OW.isTouch || declined || !App || !AUTO_SCREENS[App.name] || standalone()) return;
    enterFS();
  }, { passive: true });

  /* ---------- DOM: botón de pantalla completa, aviso de iOS y aviso de girar ---------- */
  var PHONE_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="6" width="24" height="44" rx="5" fill="#1d1538" stroke="#ffd23f" stroke-width="3.5"/>' +
    '<rect x="24" y="12" width="16" height="30" rx="2" fill="#4da3ff" opacity=".55"/><circle cx="32" cy="45.5" r="2" fill="#ffd23f"/></svg>';
  var FS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/></svg>';

  var rot = document.createElement('div');
  rot.id = 'ow-rotate';
  rot.setAttribute('role', 'dialog');
  rot.setAttribute('aria-label', 'Gira el móvil para jugar en horizontal');
  rot.innerHTML = '<div class="owm-rot-icon">' + PHONE_SVG + '<span class="owm-rot-arrow" aria-hidden="true">↺</span></div>' +
    '<p class="owm-rot-title"><span class="owm-t">Gira el móvil</span><span class="owm-d">Ensancha la ventana</span></p>' +
    '<p class="owm-rot-sub"><span class="owm-t">OVERWORKING se juega en horizontal</span>' +
    '<span class="owm-d">OVERWORKING necesita una ventana más ancha que alta para jugar</span></p>' +
    '<button type="button" class="owm-rot-fs">' + FS_SVG + '<span>Pantalla completa</span></button>' +
    '<a class="owm-rot-read" href="#acerca">o baja para leer cómo se juega ↓</a>';
  wrap.appendChild(rot);
  if (!canFS()) rot.querySelector('.owm-rot-fs').hidden = true;

  var fsBtn = document.createElement('button');
  fsBtn.type = 'button';
  fsBtn.id = 'ow-fs';
  fsBtn.className = 'owm-fs';
  fsBtn.hidden = true;
  fsBtn.setAttribute('aria-label', 'Jugar a pantalla completa');
  fsBtn.title = 'Pantalla completa';
  fsBtn.innerHTML = FS_SVG;
  wrap.appendChild(fsBtn);

  var ios = document.createElement('div');
  ios.id = 'ow-ios';
  ios.className = 'owm-ios';
  ios.hidden = true;
  ios.setAttribute('role', 'dialog');
  ios.setAttribute('aria-label', 'Jugar a pantalla completa en iPhone');
  ios.innerHTML = '<p><strong>Pantalla completa en iPhone</strong></p>' +
    '<p>Toca <span class="owm-share" aria-label="Compartir">⬆︎</span> <em>Compartir</em> en Safari y elige ' +
    '<strong>«Añadir a pantalla de inicio»</strong>. Abre OVERWORKING desde ese icono: se juega sin barras.</p>' +
    '<button type="button" class="owm-ios-ok">Entendido</button>';
  wrap.appendChild(ios);

  function fsAction(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (fsElement()) { exitFS(); return; }
    if (canFS()) { declined = false; enterFS(); }
    else { ios.hidden = false; }
  }
  fsBtn.addEventListener('click', fsAction);
  rot.querySelector('.owm-rot-fs').addEventListener('click', fsAction);
  ios.querySelector('.owm-ios-ok').addEventListener('click', function () { ios.hidden = true; try { canvas.focus({ preventScroll: true }); } catch (e) { /* nada */ } });
  // que los toques en estos controles no lleguen al lienzo ni hagan scroll raro
  [fsBtn, ios].forEach(function (el) { el.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true }); });

  /* Pista bajo "Toca para empezar" en el título */
  function titleHint() {
    if (standalone() || fsElement()) return '';
    if (canFS()) return declined ? '' : 'Se abrirá a pantalla completa';
    if (isIOS) return 'Consejo: Compartir → «Añadir a pantalla de inicio» para jugar sin barras';
    return '';
  }

  /* ---------- Bucle ligero: visibilidad del botón, colocación y pausa en vertical ---------- */
  var MENU_SCREENS = { title: 1, menu: 1, options: 1, controls: 1, credits: 1, levels: 1, pause: 1, results: 1 };
  var lastKey = '';
  function rotateShown() {
    try { return window.getComputedStyle(rot).display !== 'none'; } catch (e) { return false; }
  }
  function placeFS() {
    var r = canvas.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    var d = Math.round(Math.max(38, Math.min(48, Math.min(W, H) * 0.11)));
    var st = fsBtn.style;
    st.width = st.height = d + 'px';
    var right = W - r.right, top = r.top;
    if (right >= d + 10) {                       // banda negra a la derecha (móviles alargados)
      st.left = (r.right + (right - d) / 2) + 'px'; st.top = 'calc(env(safe-area-inset-top, 0px) + 10px)';
    } else if (top >= d + 10) {                  // banda superior (tabletas 4:3)
      st.left = (r.right - d - 10) + 'px'; st.top = ((top - d) / 2) + 'px';
    } else {                                     // sin bandas: esquina del lienzo
      st.left = (r.right - d - 8) + 'px'; st.top = (r.top + 8) + 'px';
    }
  }
  function update() {
    var App = OW.App;
    var show = !!(OW.isTouch && App && MENU_SCREENS[App.name] && !standalone() && (canFS() || isIOS) && !rotateShown());
    if (show && fsElement()) show = false; // ya a pantalla completa: se sale con el gesto del sistema
    if (show && (window.scrollY || window.pageYOffset || 0) > 40) show = false; // leyendo la página
    var key = show + '|' + window.innerWidth + 'x' + window.innerHeight + '|' + (App && App.name);
    if (key !== lastKey) {
      lastKey = key;
      fsBtn.hidden = !show;
      if (show) placeFS();
    }
  }
  function tick() {
    var App = OW.App;
    if (App && (App.name === 'play' || App.name === 'intro') && !App.frozen && rotateShown()) {
      try { App.go('pause'); } catch (e) { /* nada */ }
    }
    update();
  }
  setInterval(tick, 250);
  window.addEventListener('resize', function () { lastKey = ''; tick(); });
  window.addEventListener('scroll', function () { update(); }, { passive: true });
  window.addEventListener('orientationchange', function () { lastKey = ''; setTimeout(tick, 150); });
  tick();

  OW.Mobile = {
    isIOS: isIOS, canFullscreen: canFS, isFullscreen: function () { return !!fsElement(); }, standalone: standalone,
    enterFullscreen: enterFS, exitFullscreen: exitFS, titleHint: titleHint, rotateShown: rotateShown
  };
})();
