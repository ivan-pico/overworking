/* OVERWORKING — CORE: calidad gráfica automática (pensada para móviles modestos).
 *
 * Niveles (OW.Quality.level): 2 = ALTA (la de siempre), 1 = MEDIA, 0 = BAJA.
 * Modo (OW.Quality.mode): 'auto' (por defecto) | 'high' | 'medium' | 'low'; se elige en Opciones y se guarda.
 *
 * Palancas (las consultan main.js, js/art/art.js, js/art/fx.js y js/art/ui.js):
 *   resScale()   resolución interna del lienzo. ALTA en táctil: nítido en pantallas de alta densidad
 *                (devicePixelRatio limitado a 2); en PC siempre 1 → idéntico a antes. MEDIA 1, BAJA 0.75.
 *   lightScale   resolución del mapa de iluminación (ALTA 1/4, MEDIA y BAJA 1/8; BAJA sin halos de color).
 *   fxCap/fxMul  límite de partículas vivas y multiplicador de cuántas nacen por efecto.
 *   decor        animaciones decorativas de fondo (menú y escenarios): 2 completas, 1 reducidas, 0 mínimas.
 *
 * AUTO: mide el tiempo medio por fotograma (intervalo de requestAnimationFrame y trabajo de CPU) en ventanas
 * de ~2 s; si dos ventanas seguidas van lentas baja UN nivel. Dentro de una sesión nunca sube (así no oscila
 * en bucle); la siguiente visita empieza un nivel por encima del alcanzado. Elegir AUTO en Opciones reinicia la medida.
 * Los umbrales van aquí (no en tuning.js, que es de equilibrio de juego). */
(function () {
  'use strict';
  var OW = window.OW;
  var KEY = 'overworking_quality_v1';

  // --- parámetros del modo automático ---
  var WINDOW_S = 2;          // duración de cada ventana de medida (s)
  var WARMUP_S = 1.5;        // tras cambiar de pantalla o de nivel, se ignora este tiempo (cachés, GC)
  var SLOW_FRAME_MS = 22;    // intervalo medio > 22 ms (< ~45 fps) → lento...
  var CAP30_MS = [30.5, 36.5]; // ...salvo que parezca un límite de 30 Hz del sistema (ahorro de batería en iOS/Android):
  var CAP30_JITTER_MS = 4.5;  //    intervalos casi constantes (tolera ±3 ms de jitter; desviación típica) de ~33 ms con poco trabajo de CPU (bajar calidad no ayudaría)
  var CAP30_WORK_MS = 8;
  var VERY_SLOW_WORK_MS = 16; // el trabajo de CPU por sí solo no cabe en 60 Hz → lento
  // Nota: en Chrome/Safari el lienzo se rasteriza en la GPU fuera de JS, así que el "trabajo" medido es sobre todo
  // JS; cuando la GPU es el cuello de botella solo se nota en el intervalo entre fotogramas.
  var SLOW_WINDOWS = 2;      // ventanas lentas seguidas para bajar un nivel
  var PAUSE_DT_MS = 1000;    // intervalos más largos (pestaña oculta, pausas del sistema) no cuentan
  var MAX_DT_MS = 400;       // los fotogramas lentos (120 ms..1 s) sí cuentan, acotados a este valor

  var LEVELS = [
    { name: 'BAJA', res: 0.75, lightScale: 0.125, lightGlow: false, fxCap: 220, fxMul: 0.4, decor: 0 },
    { name: 'MEDIA', res: 1, lightScale: 0.125, lightGlow: true, fxCap: 600, fxMul: 0.65, decor: 1 },
    { name: 'ALTA', res: 0, lightScale: 0.25, lightGlow: true, fxCap: 1500, fxMul: 1, decor: 2 } // res 0 = según densidad
  ];
  var MODES = ['auto', 'high', 'medium', 'low'];
  var MODE_LEVEL = { high: 2, medium: 1, low: 0 };
  var MODE_NAMES = { auto: 'AUTO', high: 'ALTA', medium: 'MEDIA', low: 'BAJA' };

  var Q = (OW.Quality = {
    LEVELS: LEVELS, MODES: MODES,
    mode: 'auto', autoLevel: 2, level: 2,
    onChange: null, // lo fija main.js para recalcular el tamaño del lienzo
    cfg: function () { return LEVELS[this.level]; },
    get lightScale() { return LEVELS[this.level].lightScale; },
    get lightGlow() { return LEVELS[this.level].lightGlow; },
    get fxCap() { return LEVELS[this.level].fxCap; },
    get fxMul() { return LEVELS[this.level].fxMul; },
    get decor() { return LEVELS[this.level].decor; },
    /* Escala de la resolución interna respecto a 1280×720 para un lienzo de cssW×cssH px CSS. */
    resScale: function (cssW, cssH) {
      var r = LEVELS[this.level].res;
      if (r) return r;
      if (!OW.isTouch) return 1; // PC: exactamente como siempre
      var dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      var k = Math.max((cssW || 0) * dpr / OW.C.W, (cssH || 0) * dpr / OW.C.H);
      return Math.max(1, Math.min(2, Math.round(k * 8) / 8)); // en pasos de 1/8 para no reasignar el lienzo por nada
    },
    label: function () {
      return this.mode === 'auto' ? 'AUTO · ' + LEVELS[this.level].name : MODE_NAMES[this.mode];
    },
    setMode: function (m) {
      if (MODES.indexOf(m) < 0) m = 'auto';
      this.mode = m;
      if (m === 'auto') this.autoLevel = 2; // volver a AUTO reinicia la medida desde ALTA
      resetMeter();
      this.apply(); this.save();
    },
    cycle: function (d) {
      var i = MODES.indexOf(this.mode);
      this.setMode(MODES[(i + (d < 0 ? -1 : 1) + MODES.length) % MODES.length]);
    },
    apply: function () {
      var lv = this.mode === 'auto' ? this.autoLevel : MODE_LEVEL[this.mode];
      lv = Math.max(0, Math.min(2, lv | 0));
      var changed = lv !== this.level;
      this.level = lv;
      if (changed && this.onChange) { try { this.onChange(lv); } catch (e) { /* nada */ } }
    },
    load: function () {
      try {
        var d = JSON.parse(window.localStorage.getItem(KEY) || 'null');
        if (d && typeof d === 'object') {
          if (MODES.indexOf(d.mode) >= 0) this.mode = d.mode;
          // el nivel que alcanzó AUTO la última vez es solo una pista: se empieza uno por encima, por si aquella
          // vez el equipo iba cargado (dentro de una misma sesión nunca sube)
          if (typeof d.auto === 'number') this.autoLevel = Math.max(0, Math.min(2, (d.auto | 0) + 1));
        }
      } catch (e) { /* nada */ }
      // ?quality=high|medium|low|auto (pruebas); no se guarda
      var m = /[?&]quality=(\w+)/.exec(location.search || '');
      if (m && MODES.indexOf(m[1]) >= 0) { this.mode = m[1]; this.noSave = true; }
      this.apply();
    },
    save: function () {
      if (this.noSave) return;
      try { window.localStorage.setItem(KEY, JSON.stringify({ mode: this.mode, auto: this.autoLevel })); } catch (e) { /* nada */ }
    },

    /* Llamado por main.js en cada fotograma: dtMs = intervalo entre rAF, workMs = coste de CPU de ese fotograma. */
    sample: function (dtMs, workMs, screenName) {
      if (this.mode !== 'auto' || this.autoLevel <= 0) return;
      if (screenName !== meter.screen) { meter.screen = screenName; resetMeter(); }
      if (!(dtMs > 0) || dtMs > PAUSE_DT_MS || document.hidden) return;
      if (dtMs > MAX_DT_MS) dtMs = MAX_DT_MS;
      meter.warm += dtMs / 1000;
      if (meter.warm < WARMUP_S) return;
      meter.n++; meter.dt += dtMs; meter.dt2 += dtMs * dtMs; meter.work += workMs; meter.time += dtMs / 1000;
      if (meter.time < WINDOW_S) return;
      var avgDt = meter.dt / meter.n, avgWork = meter.work / meter.n;
      var jitter = Math.sqrt(Math.max(0, meter.dt2 / meter.n - avgDt * avgDt));
      var capped = avgDt >= CAP30_MS[0] && avgDt <= CAP30_MS[1] && jitter < CAP30_JITTER_MS && avgWork < CAP30_WORK_MS;
      var slow = (avgDt > SLOW_FRAME_MS && !capped) || avgWork > VERY_SLOW_WORK_MS;
      this.lastWindow = { dt: +avgDt.toFixed(2), jitter: +jitter.toFixed(2), work: +avgWork.toFixed(2), n: meter.n, slow: slow };
      meter.slow = slow ? meter.slow + 1 : 0;
      meter.n = 0; meter.dt = 0; meter.dt2 = 0; meter.work = 0; meter.time = 0;
      if (meter.slow >= SLOW_WINDOWS) {
        meter.slow = 0;
        this.autoLevel--; // sólo baja: nunca vuelve a subir sola
        this.apply(); this.save();
        meter.warm = 0;
      }
    }
  });
  var meter = { screen: null, warm: 0, n: 0, dt: 0, dt2: 0, work: 0, time: 0, slow: 0 };
  function resetMeter() { meter.warm = 0; meter.n = 0; meter.dt = 0; meter.dt2 = 0; meter.work = 0; meter.time = 0; meter.slow = 0; }
  void Q;
})();
