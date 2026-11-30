/* OVERWORKING — CORE: entrada (teclado por event.code, Gamepad API, ratón para menús). */
(function () {
  'use strict';
  var OW = window.OW;

  var SCHEMES = [
    { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], pick: ['KeyE'], act: ['KeyF'], dash: ['ShiftLeft'] },
    { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], pick: ['Period', 'NumpadDecimal'],
      act: ['Comma', 'Numpad0'], dash: ['Slash', 'Minus', 'NumpadSubtract', 'ShiftRight'] }
  ];
  var PREVENT = { Tab: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1, Slash: 1, Quote: 1, Backspace: 1 };

  var down = {}, pressed = {};
  var pads = [], prevPads = [];
  var anyPressed = false;
  var mouse = { x: 0, y: 0, moved: false, clicked: false };
  /* Mando táctil (js/core/touch.js): eje analógico + botones; pick/dash/actPressed/sw/pause son pulsaciones de un paso. */
  var touch = { mx: 0, my: 0, act: false, actPressed: false, pick: false, dash: false, sw: false, pause: false };
  var lastTouchT = -1e9; // para ignorar el mousemove/mousedown emulados que el navegador lanza tras un toque
  function touched() { lastTouchT = Date.now(); }
  function recentTouch() { return Date.now() - lastTouchT < 800; }

  function setKey(code, isDown) {
    if (isDown) {
      if (!down[code]) pressed[code] = true;
      down[code] = true;
      anyPressed = true;
    } else {
      down[code] = false;
    }
  }

  var Input = (OW.Input = {
    SCHEMES: SCHEMES,
    mouse: mouse,
    touch: touch,
    setKey: setKey,
    /* Pulsación de un botón táctil ('pick', 'dash', 'actPressed', 'sw', 'pause'): vale hasta el final del paso. */
    touchPress: function (k) { touch[k] = true; anyPressed = true; if (Input.onAnyKey) Input.onAnyKey(); },
    /* Suelta todas las teclas (p. ej. al abrir el panel de ajustes, para que nadie siga andando). */
    releaseAll: function () { down = {}; pressed = {}; touch.mx = touch.my = 0; touch.act = false; },
    attach: function (canvas) {
      window.addEventListener('keydown', function (e) {
        // Con el panel de ajustes (F9) abierto, las teclas son de sus campos, no del juego.
        if (Input.blockKeys && Input.blockKeys(e)) return;
        // Con el juego fuera de la vista (leyendo "Acerca del juego") las teclas vuelven a ser de la página.
        if ((window.scrollY || window.pageYOffset || 0) > window.innerHeight * 0.5) return;
        if (PREVENT[e.code]) e.preventDefault();
        if (e.repeat) return;
        setKey(e.code, true);
        if (Input.onAnyKey) Input.onAnyKey();
      });
      window.addEventListener('keyup', function (e) { setKey(e.code, false); });
      window.addEventListener('blur', function () { down = {}; });
      function toLogical(e) {
        var r = canvas.getBoundingClientRect();
        mouse.x = (e.clientX - r.left) / r.width * OW.C.W;
        mouse.y = (e.clientY - r.top) / r.height * OW.C.H;
      }
      // cualquier toque (también en el mando táctil o fuera del lienzo) marca el tiempo, y al soltar otra vez:
      // los eventos de ratón emulados llegan justo después del touchend
      window.addEventListener('touchstart', touched, { capture: true, passive: true });
      window.addEventListener('touchend', touched, { capture: true, passive: true });
      canvas.addEventListener('mousemove', function (e) {
        if (recentTouch()) return; // ratón emulado tras un toque: no debe mover el foco ni el hover de los menús
        toLogical(e); mouse.moved = true;
      });
      canvas.addEventListener('mousedown', function (e) {
        if (recentTouch()) return; // ya contado en touchstart
        toLogical(e); mouse.clicked = true; anyPressed = true;
        if (Input.onAnyKey) Input.onAnyKey();
      });
      // un toque en el lienzo es un clic inmediato en su posición (menús, pausa, resultados)
      canvas.addEventListener('touchstart', function (e) {
        var t = e.changedTouches && e.changedTouches[0];
        touched();
        if (t) { toLogical(t); mouse.clicked = true; mouse.moved = true; }
        anyPressed = true; if (Input.onAnyKey) Input.onAnyKey();
      }, { passive: true });
    },
    /* Llamar al inicio de cada paso de simulación. */
    poll: function () {
      prevPads = pads;
      pads = [];
      var gp = [];
      try { gp = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { gp = []; }
      for (var i = 0; i < (gp ? gp.length : 0); i++) {
        var g = gp[i];
        if (!g || !g.connected) continue;
        var b = function (n) { return !!(g.buttons[n] && g.buttons[n].pressed); };
        var ax = g.axes[0] || 0, ay = g.axes[1] || 0;
        if (Math.abs(ax) < 0.25) ax = 0;
        if (Math.abs(ay) < 0.25) ay = 0;
        if (b(14)) ax = -1; if (b(15)) ax = 1; if (b(12)) ay = -1; if (b(13)) ay = 1;
        pads.push({ ax: ax, ay: ay, a: b(0), b: b(1), x: b(2), y: b(3), start: b(9) || b(8),
          up: ay < -0.5, down: ay > 0.5, left: ax < -0.5, right: ax > 0.5 });
      }
      for (var j = 0; j < pads.length; j++) {
        var p = pads[j], q = prevPads[j] || {};
        p.pressed = {};
        ['a', 'b', 'x', 'y', 'start', 'up', 'down', 'left', 'right'].forEach(function (k) { p.pressed[k] = p[k] && !q[k]; });
        if (p.pressed.a || p.pressed.start) anyPressed = true;
      }
    },
    /* Llamar al final de cada paso de simulación. */
    endStep: function () {
      pressed = {}; anyPressed = false; mouse.clicked = false; mouse.moved = false;
      touch.pick = touch.dash = touch.actPressed = touch.sw = touch.pause = false;
    },
    isDown: function (code) { return !!down[code]; },
    wasPressed: function (code) { return !!pressed[code]; },
    anyPressed: function () { return anyPressed; },
    padCount: function () { return pads.length; },
    pad: function (i) { return pads[i] || null; },
    downAny: function (codes) { for (var i = 0; i < codes.length; i++) if (down[codes[i]]) return true; return false; },
    pressedAny: function (codes) { for (var i = 0; i < codes.length; i++) if (pressed[codes[i]]) return true; return false; },

    /* Estado de control de un personaje combinando esquemas de teclado y mandos. */
    controls: function (schemeIdx, padIdx) {
      var c = { mx: 0, my: 0, pick: false, act: false, dash: false };
      for (var s = 0; s < schemeIdx.length; s++) {
        var k = SCHEMES[schemeIdx[s]];
        if (this.downAny(k.left)) c.mx -= 1;
        if (this.downAny(k.right)) c.mx += 1;
        if (this.downAny(k.up)) c.my -= 1;
        if (this.downAny(k.down)) c.my += 1;
        if (this.pressedAny(k.pick)) c.pick = true;
        if (this.downAny(k.act)) c.act = true;
        if (this.pressedAny(k.dash)) c.dash = true;
        if (this.pressedAny(k.act)) c.actPressed = true;
      }
      for (var i = 0; i < padIdx.length; i++) {
        var p = pads[padIdx[i]];
        if (!p) continue;
        c.mx += p.ax; c.my += p.ay;
        if (p.pressed.a) c.pick = true;
        if (p.x) c.act = true;
        if (p.pressed.x) c.actPressed = true;
        if (p.pressed.b) c.dash = true;
      }
      if (schemeIdx.indexOf(0) >= 0) { // el mando táctil maneja al jugador 1 / dev seleccionado
        c.mx += touch.mx; c.my += touch.my;
        if (touch.pick) c.pick = true;
        if (touch.act) c.act = true;
        if (touch.actPressed) c.actPressed = true;
        if (touch.dash) c.dash = true;
      }
      var len = Math.sqrt(c.mx * c.mx + c.my * c.my);
      if (len > 1) { c.mx /= len; c.my /= len; }
      return c;
    },
    switchPressed: function () {
      if (pressed.Tab || touch.sw) return true;
      for (var i = 0; i < pads.length; i++) if (pads[i].pressed.y) return true;
      return false;
    },
    pausePressed: function () {
      if (pressed.Escape || pressed.KeyP || touch.pause) return true;
      for (var i = 0; i < pads.length; i++) if (pads[i].pressed.start) return true;
      return false;
    },

    /* Navegación de menús. */
    menu: function () {
      var m = {
        up: this.pressedAny(['KeyW', 'ArrowUp']),
        down: this.pressedAny(['KeyS', 'ArrowDown']),
        left: this.pressedAny(['KeyA', 'ArrowLeft']),
        right: this.pressedAny(['KeyD', 'ArrowRight']),
        confirm: this.pressedAny(['Enter', 'NumpadEnter', 'Space', 'KeyE', 'Period']),
        back: this.pressedAny(['Escape', 'Backspace'])
      };
      for (var i = 0; i < pads.length; i++) {
        var p = pads[i].pressed;
        m.up = m.up || p.up; m.down = m.down || p.down; m.left = m.left || p.left; m.right = m.right || p.right;
        m.confirm = m.confirm || p.a || p.start; m.back = m.back || p.b;
      }
      return m;
    }
  });
})();
