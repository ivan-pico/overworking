/* OVERWORKING — CORE: HUD de partida (pedidos, reloj de sprint, puntuación, energía, tutorial, avisos). */
(function () {
  'use strict';
  var OW = window.OW, C = OW.C, U = OW.U;
  var CARD_W = 168, CARD_H = 104, CARD_GAP = 8;
  var RIGHT_W = 370; // ancho del bloque reloj + puntos + energía (x 902..1272)
  var HUD_MAX_FULL = 1.12; // con 5 pedidos las tarjetas no deben invadir monitores/impresoras
  var HUD_MAX = 1.3; // más grande taparía la primera fila del mapa

  /* Escala del HUD superior en pantallas pequeñas (OW.uiScale, calculado en main.js con el tamaño real del
   * lienzo). Se limita para que las tarjetas del máximo de pedidos del nivel y el bloque derecho quepan
   * sin solaparse: 16 + n·(168·s + 8) + 6 ≤ 1272 − 370·s. En PC vale 1 y todo se dibuja como siempre. */
  function hudScale(g) {
    var k = OW.uiScale || 1;
    if (k <= 1) return 1;
    var n = Math.max(1, (g.level && g.level.maxOrders) || 1, g.orders.length);
    var fit = (1250 - CARD_GAP * n) / (CARD_W * n + RIGHT_W);
    return Math.max(1, Math.min(k, n >= 5 ? HUD_MAX_FULL : HUD_MAX, fit));
  }
  function touchUI() { return OW.Touch ? !!OW.Touch.on : !!OW.isTouch; }

  function drawOrders(ctx, g, t, dt, hs) {
    var A = OW.Art;
    for (var i = 0; i < g.orders.length; i++) {
      var o = g.orders[i];
      var tx = 16 + i * (CARD_W * hs + CARD_GAP);
      if (o.drawX == null) o.drawX = tx + 40;
      o.drawX = U.lerp(o.drawX, tx, Math.min(1, dt * 10));
      var enter = o.done ? U.clamp(o.removing / 0.5, 0, 1) : U.easeOutBack(U.clamp(o.entering, 0, 1));
      var y = 8;
      ctx.save();
      if (o.done && o.delivered) { y -= (1 - enter) * 30; }
      if (o.done && o.failed) { ctx.translate(Math.sin(t * 60) * 4 * enter, 0); }
      var view = {
        id: o.id, name: o.name, lanes: o.lanes, timeLeft: o.timeLeft, timeTotal: o.timeTotal, flash: o.flash, entering: enter,
        delivered: !!o.delivered, failed: !!o.failed
      };
      if (hs !== 1) { ctx.translate(o.drawX, y); ctx.scale(hs, hs); A.drawOrderCard(ctx, view, 0, 0, CARD_W, CARD_H, t); }
      else A.drawOrderCard(ctx, view, o.drawX, y, CARD_W, CARD_H, t);
      ctx.restore();
    }
  }

  function drawRight(ctx, g, t, hs) {
    var A = OW.Art;
    if (hs !== 1) { ctx.save(); ctx.translate(1272, 8); ctx.scale(hs, hs); ctx.translate(-1272, -8); }
    // reloj de sprint
    var low = g.timeLeft < 30;
    A.drawPanel(ctx, 902, 8, 128, 62, { color: low ? '#ffe1e1' : '#fff8ec', alpha: 0.96, radius: 14 });
    var pulse = low ? 1 + Math.max(0, Math.sin(t * 8)) * 0.12 : 1;
    A.drawIcon(ctx, 'clock', 926, 40, 28);
    ctx.save(); ctx.translate(986, 52); ctx.scale(pulse, pulse);
    U.text(ctx, U.fmtTime(g.timeLeft), 0, 0, { size: 28, color: low ? '#d62828' : '#2b1b4a', font: C.MONO });
    ctx.restore();
    U.text(ctx, 'SPRINT', 986, 24, { size: 11, color: '#7a6a90' });

    // puntuación + estrellas conseguidas
    A.drawPanel(ctx, 1038, 8, 150, 62, { color: '#fff8ec', alpha: 0.96, radius: 14 });
    var bump = 1 + g.scoreBump * 0.25;
    A.drawIcon(ctx, 'coin', 1062, 44, 26 * bump);
    ctx.save(); ctx.translate(1128, 56); ctx.scale(bump, bump);
    U.text(ctx, g.score + '€', 0, 0, { size: 26, color: '#2b1b4a' });
    ctx.restore();
    var stars = g.starsEarned();
    for (var s = 0; s < 3; s++) A.drawIcon(ctx, s < stars ? 'star' : 'star_empty', 1106 + s * 22, 22, 17);

    // energía (café) de cada dev
    A.drawPanel(ctx, 1196, 8, 76, 62, { color: '#2a2152', alpha: 0.92, radius: 14 });
    for (var i = 0; i < g.players.length; i++) {
      var p = g.players[i], x = 1204, y = 14 + i * 28;
      var sel = g.solo && i === g.active;
      var col = A.PLAYER_COLORS[p.colorIndex % A.PLAYER_COLORS.length];
      if (sel) { ctx.fillStyle = 'rgba(255,210,63,0.28)'; U.roundRect(ctx, x - 4, y - 1, 68, 24, 8); ctx.fill(); }
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + 9, y + 11, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23f' : '#fff'; ctx.lineWidth = 2; ctx.stroke();
      U.text(ctx, g.solo ? p.name.charAt(0) : String(i + 1), x + 9, y + 16, { size: 12, color: '#fff', stroke: 'rgba(0,0,0,0.45)', strokeWidth: 3 });
      var e = p.energy, ec = e < 0.1 ? '#ff4d4d' : e < 0.3 ? '#ffb02e' : '#5cff8a';
      var blink = e < 0.1 && Math.sin(t * 10) > 0;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; U.roundRect(ctx, x + 22, y + 6, 40, 10, 5); ctx.fill();
      ctx.fillStyle = blink ? '#fff' : ec; U.roundRect(ctx, x + 22, y + 6, Math.max(6, 40 * e), 10, 5); ctx.fill();
      A.drawIcon(ctx, 'coffee', x + 58, y + 5, 12);
    }
    if (hs !== 1) ctx.restore();
    // en táctil ya está el botón "Dev" del mando en pantalla (y esa esquina la tapan los botones)
    if (g.solo && !touchUI()) U.text(ctx, 'TAB / (Y): cambiar de dev', 1087, 718 - 2, { size: 12, color: 'rgba(255,255,255,0.8)', stroke: 'rgba(0,0,0,0.6)', strokeWidth: 3 });
  }

  /* Parte el texto en líneas de como mucho maxW px (con la fuente ya puesta en ctx). */
  function wrap(ctx, txt, maxW) {
    var words = String(txt).split(' '), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var tryS = cur ? cur + ' ' + words[i] : words[i];
      if (cur && ctx.measureText(tryS).width > maxW) { lines.push(cur); cur = words[i]; } else cur = tryS;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  /* Hueco libre (x lógicas) entre el joystick y los botones del mando táctil (js/core/touch.js), para que
   * no tapen el tutorial. Se mide en el DOM al cambiar el tamaño de la ventana o el de los controles
   * (OW.TUNING.touch, panel F9), cuando el mando está visible. */
  var gap = { key: '', l: 210, r: 1040 };
  function touchGap() {
    var tc = OW.TUNING && OW.TUNING.touch, key = window.innerWidth + 'x' + window.innerHeight + (tc ? '|' + tc.buttonSize + '|' + tc.stickRadius : '');
    if (gap.key === key) return gap;
    try {
      var cv = document.getElementById('game').getBoundingClientRect();
      var act = document.querySelector('#ow-touch .owt-act'), base = document.querySelector('#ow-touch .owt-stick.owt-ghost .owt-base');
      var ra = act && act.getBoundingClientRect(), rb = base && base.getBoundingClientRect();
      if (ra && ra.width > 0 && rb && rb.width > 0 && cv.width > 0) {
        var k = C.W / cv.width;
        gap.l = U.clamp((rb.right - cv.left) * k + 12, 30, 500);
        gap.r = U.clamp((ra.left - cv.left) * k - 12, 780, 1250);
        gap.key = key;
      }
    } catch (e) { /* valores por defecto */ }
    return gap;
  }

  function drawTutorial(ctx, g, t) {
    var txt = g.tutorialText();
    lastTut = null;
    if (!txt) return;
    var w = 940, x = 640 - w / 2, y = 584, h = 50, BOTTOM = 634, cx = 640;
    // pantallas pequeñas: la caja crece hacia arriba desde su borde inferior (634), sin salirse de los lados
    var ts = Math.max(1, Math.min(OW.uiScale || 1, 1240 / w, 1.35));
    var lines = null, tch = touchUI();
    if (tch) {
      // táctil: caja más estrecha entre el joystick (izquierda) y los botones (derecha), texto en 1–2 líneas
      ts = Math.max(1, Math.min(OW.uiScale || 1, 1.35));
      var gp = touchGap();
      w = Math.round((gp.r - gp.l) / ts); cx = (gp.l + gp.r) / 2; x = cx - w / 2;
      ctx.font = 'bold 17px ' + C.FONT;
      lines = wrap(ctx, txt, w - 32);
      h = 30 + lines.length * 21; y = BOTTOM - h;
    }
    lastTut = { x: cx + (x - cx) * ts, y: BOTTOM + (y - BOTTOM) * ts, w: w * ts, h: h * ts }; // para QA (metrics)
    var a = U.clamp(g.tutorial.t * 3, 0, 1);
    var top = BOTTOM - h * ts;
    for (var i = 0; i < g.players.length; i++) if (g.players[i].y > top - 10 && g.players[i].y < top + 60 * ts + 50) a = Math.min(a, 0.35);
    ctx.save(); ctx.globalAlpha = a;
    if (ts !== 1) { ctx.translate(cx, BOTTOM); ctx.scale(ts, ts); ctx.translate(-cx, -BOTTOM); }
    ctx.fillStyle = 'rgba(20,12,40,0.88)'; U.roundRect(ctx, x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.stroke();
    U.text(ctx, 'TUTORIAL ' + (g.tutorial.step + 1) + '/' + OW.Game.TUTORIAL.length, x + 16, y + 20, { size: 12, align: 'left', color: '#ffd23f' });
    if (lines) for (var l = 0; l < lines.length; l++) U.text(ctx, lines[l], x + 16, y + 40 + l * 21, { size: 17, align: 'left', color: '#fff' });
    else U.text(ctx, txt, x + 16, y + 40, { size: 17, align: 'left', color: '#fff' });
    if (g.solo && g.tutorial.step === 0) U.text(ctx, tch ? 'Botón Dev: cambia de dev' : 'Tab: cambiar de dev', x + w - 16, y + 20, { size: 12, align: 'right', color: '#9fe8ff' });
    ctx.restore();
  }

  function drawBanner(ctx, g) {
    var b = g.banner;
    if (!b) return;
    var k = b.t < 0.3 ? U.easeOutBack(b.t / 0.3) : b.t > b.dur - 0.3 ? U.clamp((b.dur - b.t) / 0.3, 0, 1) : 1;
    ctx.save(); ctx.globalAlpha = U.clamp(k, 0, 1);
    var bs = Math.min(OW.uiScale || 1, 1.3);
    ctx.translate(640, 380); ctx.scale(k * bs, k * bs);
    U.text(ctx, b.text, 0, 0, { size: 64, color: '#ffd23f', stroke: '#2b1b4a', strokeWidth: 10 });
    if (b.sub) U.text(ctx, b.sub, 0, 40, { size: 22, color: '#fff', stroke: '#2b1b4a', strokeWidth: 6 });
    ctx.restore();
  }

  var lastScale = 1, lastTut = null;
  OW.HUD = {
    /* Geometría del HUD superior en coordenadas lógicas (para colocar cosas encima sin taparlo, p. ej. el ⏸ táctil). */
    metrics: function () {
      return { scale: lastScale, rightLeft: 1272 - RIGHT_W * lastScale, rightBottom: 8 + 62 * lastScale, cardsBottom: 8 + CARD_H * lastScale,
        tutorial: lastTut };
    },
    draw: function (ctx, g, t, dt) {
      ctx.save();
      var band = ctx.createLinearGradient(0, 0, 0, 112);
      band.addColorStop(0, 'rgba(15,10,30,0.45)'); band.addColorStop(1, 'rgba(15,10,30,0)');
      ctx.fillStyle = band; ctx.fillRect(0, 0, C.W, 112);
      var hs = hudScale(g);
      lastScale = hs;
      if (hs !== 1) { // banda oscura algo más alta para que el HUD grande se lea sobre el escenario
        var band2 = ctx.createLinearGradient(0, 112, 0, 112 * hs + 8);
        band2.addColorStop(0, 'rgba(15,10,30,0.18)'); band2.addColorStop(1, 'rgba(15,10,30,0)');
        ctx.fillStyle = band2; ctx.fillRect(0, 112, C.W, 112 * (hs - 1) + 8);
      }
      drawOrders(ctx, g, t, dt || 1 / 60, hs);
      drawRight(ctx, g, t, hs);
      drawTutorial(ctx, g, t);
      drawBanner(ctx, g);
      ctx.restore();
    }
  };
})();
