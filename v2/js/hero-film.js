/*!
 * hero-film.js — the hero "film" of the Poltin-Gronberg home page.
 * One building comes into being: drawing (planning) -> construction -> dusk handover -> back to drawing.
 * Single IIFE, ES2019, no dependencies, no external assets.
 * Contract: _source/dom-contract.md, section "js/hero-film.js".
 *
 * Every frame is a pure function of film time t (0..DURATION): all randomness is seeded and
 * generated once per layout, so renderAt(t) is reproducible and scrubbing works both ways.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  /* ------------------------------------------------------------------ constants */

  var DURATION = 28;
  var STILL_TIME = 25.0;                 // reduced motion: the finished, lit building (lit hold is ~23.8-26.25 s)
  /* Art direction (design review): no numbers, axis bubbles, horizontal dimension chain or sheet title
     on the drawing (spec §4.1 "no fake text or numbers"; §4.3 the strip under the ground line belongs
     to the phase rail). Set to true only to see the developer's annotated drawing again. */
  var ANNOTATE = false;
  var PHASES = [[0, 6], [6, 18], [18, 28]];
  var STRINGS = {
    pause: 'השהיית האנימציה',
    play: 'הפעלת האנימציה',
    sheet: 'חזית ראשית  ·  1:100'
  };
  var FONT_FAMILY = '"Heebo","Assistant","Rubik",system-ui,-apple-system,"Segoe UI",Arial,sans-serif';

  /* All colours live here. CSS custom properties on the canvas override the first six
     (--film-bg, --film-line, --film-accent, --film-light, --film-sky-top, --film-sky-bottom). */
  var PALETTE = {
    ink: '#1C2335',          // --film-bg      blueprint ground (= spec §4.1 / --night, so no seam without CSS)
    line: '#B9C6DD',         // --film-line    pale blue-grey drawing lines
    accent: '#C8374F',       // --film-accent  burgundy lifted for dark ground (pen tip + crane only)
    light: '#F2C46D',        // --film-light   window light, tungsten
    skyTop: '#161C2E',       // --film-sky-top    dusk zenith
    skyBottom: '#4B3B57',    // --film-sky-bottom dusk horizon, muted plum
    daySkyTop: '#18212F',    // construction sky (late afternoon, muted)
    daySkyMid: '#2E3A50',
    daySkyBottom: '#5A6274',
    haze: '#B9787A',         // warm horizon haze at dusk
    city: '#070A12',         // distant silhouettes (alpha per layer)
    ground: '#0A0E17',
    concrete: '#737B8E',     // raw structure
    slab: '#8D95A7',
    stone: '#6E6F7A',        // finished facade stone (a hint of warmth)
    stoneLight: '#878791',
    recess: '#363A48',
    glassTop: '#36405A',
    glassBottom: '#161B28',
    frame: '#10141F',
    slabEdge: '#9EA6B7',
    rail: '#C3CBDB',
    panel: '#27314A',        // solar collectors
    shade: '#080B16',        // dusk shading of the facade
    warmWhite: '#FCEACB',
    aviation: '#E0485A',
    vignette: '#05070D'
  };

  /* Building geometry, metres. Ground at y = 0, centre line at x = 0. */
  var LV = [0, 4.5, 7.5, 10.5, 13.5, 16.5, 19.5, 22.5, 25.5, 28.5]; // level k bottom = LV[k]
  var AX = [-11, -5.5, 0, 5.5, 11];                                   // structural axes
  var PX0 = -6.5, PX1 = 8.5;                                          // penthouse extents
  var BLD_TOP = 33;                                                   // highest roof detail (+ margin)
  var CRANE = { x: -15.5, jibY: 36, apex: 5.6, lj: 30, lc: 9.5, hw: 0.8, panel: 1.6 };

  /* Construction schedule (seconds). Cycle k delivers floor k (k = 9: the roof plant). */
  var C0 = 6.75, CY = 1.02, NCYC = 10, F_AWAY = 0.7, D_PICK = 10.5, D_REST = 6.5;  // F_AWAY was .46: the jib pumped to half length every second
  var DROPS = [-6.2, 2.6, -2.8, 6.2, -4.6, 4.2, -0.8, 5.8, -3.0, -3.6];
  var FD = 0.95;                                                      // facade band reveal length
  function S_(k) { return C0 + k * CY + 0.1; }                        // structure start of floor k
  function F_(k) { return S_(k) + 2 * CY; }                           // facade start, two floors behind

  /* Distant skyline layers (far -> near). amp: drift amplitude in CSS px. */
  var SKY = [
    { scale: 0.13, fillA: 0.34, outA: 0.08, amp: 5, phase: 0.0, minF: 4, maxF: 10, calm: 0.8, lit: 0.30, litA: 0.5, seed: 11, cranes: [0.115, 0.71] },
    { scale: 0.19, fillA: 0.58, outA: 0.10, amp: 10, phase: 0.9, minF: 4, maxF: 9, calm: 0.7, lit: 0.28, litA: 0.62, seed: 23, cranes: [0.9] },
    { scale: 0.27, fillA: 0.86, outA: 0.12, amp: 17, phase: 1.7, minF: 3, maxF: 8, calm: 0.6, lit: 0.22, litA: 0.72, seed: 37, cranes: [], street: true }
  ];

  /* ------------------------------------------------------------------ helpers */

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ramp(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function smooth(x) { return x * x * (3 - 2 * x); }
  function sramp(t, a, b) { return smooth(ramp(t, a, b)); }
  function easeIO(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }
  function lerp(a, b, x) { return a + (b - a) * x; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  var probe = null;
  function toRGB(str) {
    str = String(str || '').trim();
    if (!str) return null;
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(str);
    if (m) {
      var h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    if (!probe) probe = makeCanvas(1, 1).getContext('2d');
    probe.fillStyle = '#010203';
    probe.fillStyle = str;
    var v = probe.fillStyle;
    if (v === '#010203') return null;
    if (v.charAt(0) === '#') return toRGB(v);
    m = /rgba?\(([^)]+)\)/.exec(v);
    if (m) { var p = m[1].split(','); return [+p[0], +p[1], +p[2]]; }
    return null;
  }
  function css(c, a) {
    var r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]);
    return (a === undefined || a >= 1) ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + (+a).toFixed(3) + ')';
  }
  function mix(a, b, x) { return [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x, a[2] + (b[2] - a[2]) * x]; }
  function rgbToHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    if (s === 0) return [l * 255, l * 255, l * 255];
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255];
  }
  function cssNum(cs, name, def) {
    var v = parseFloat(cs.getPropertyValue(name));
    return isFinite(v) ? v : def;
  }

  /* ------------------------------------------------------------------ the film */

  var registry = typeof WeakMap === 'function' ? new WeakMap() : null;

  function createFilm(canvas, options) {
    options = options || {};
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var root = canvas.closest ? canvas.closest('[data-film-root]') : null;
    var phaseEls = root ? Array.prototype.slice.call(root.querySelectorAll('[data-film-phase]')) : [];
    var toggleBtn = root ? root.querySelector('[data-film-toggle]') : null;
    var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduce = !!(mqReduce && mqReduce.matches);

    var P = null;      // resolved palette (rgb arrays) + strings
    var L = null;      // layout (device pixels)
    var G = null;      // geometry: ops, windows, bands
    var C = null;      // caches
    var layoutKey = '';

    var time = reduce ? STILL_TIME : clamp(+options.startAt || 0, 0, DURATION);
    var userPlaying = !reduce && options.autoplay !== false;
    var inView = true;
    var pageVisible = !document.hidden;
    var destroyed = false;
    var raf = 0, lastNow = 0, resizeRaf = 0;

    /* ---------------- layout */

    function measure() {
      var r = canvas.getBoundingClientRect();
      var cw = Math.max(2, r.width), ch = Math.max(2, r.height);
      var dpr = clamp(window.devicePixelRatio || 1, 1, 2);
      var cs = window.getComputedStyle(canvas);
      var narrow = cw < 760;
      var fx = clamp(cssNum(cs, '--film-focus-x', narrow ? 0.5 : 0.3), 0, 1);
      var fy = clamp(cssNum(cs, '--film-ground-y', narrow ? 0.9 : 0.86), 0.3, 1);
      var sc = clamp(cssNum(cs, '--film-scale', 1), 0.2, 3);
      // share of the canvas width the drawing may take; set by the page's CSS next to the other layout
      // variables, so a scrollbar (753 vs 768 px) cannot flip the drawing between two sizes
      var wk = clamp(cssNum(cs, '--film-width-k', narrow ? 0.46 : 0.30), 0.1, 1);
      var cols =['--film-bg', '--film-line', '--film-accent', '--film-light', '--film-sky-top', '--film-sky-bottom']
        .map(function (n) { return cs.getPropertyValue(n).trim(); });
      var key = [cw, ch, dpr, fx, fy, sc, wk].join('|') + '|' + cols.join('|');
      return { cw: cw, ch: ch, dpr: dpr, narrow: narrow, fx: fx, fy: fy, sc: sc, wk: wk, cols: cols, key: key };
    }

    function rebuild(force) {
      var me = measure();
      if (!force && me.key === layoutKey && C) return false;
      layoutKey = me.key;
      var dpr = me.dpr;
      var w = Math.round(me.cw * dpr), h = Math.round(me.ch * dpr);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      // metres -> CSS px: crane top (41.6 m) sits at ~20% of the space above the ground line
      var mCss = Math.min(me.ch * me.fy * 0.6 / 31, me.cw * me.wk / 22) * me.sc;
      L = {
        w: w, h: h, dpr: dpr, narrow: me.narrow,
        m: mCss * dpr,
        bx: Math.round(w * me.fx),
        gy: Math.round(h * me.fy),
        hair: 1,
        thin: dpr >= 1.5 ? 2 : 1,
        main: dpr >= 1.5 ? 3 : 2,
        fs: Math.round(clamp(mCss * 0.66, 8.5, 11.5) * dpr)
      };
      P = resolvePalette(me.cols);
      G = buildGeometry();
      C = buildCaches();
      return true;
    }

    function X(xm) { return L.bx + xm * L.m; }
    function Y(ym) { return L.gy - ym * L.m; }
    function RX(xm) { return Math.round(X(xm)); }
    function RY(ym) { return Math.round(Y(ym)); }
    function snap(v, w) { return (w % 2 === 1) ? Math.round(v - 0.5) + 0.5 : Math.round(v); }

    function resolvePalette(cols) {
      var p = {};
      Object.keys(PALETTE).forEach(function (k) { p[k] = toRGB(PALETTE[k]); });
      var map = ['ink', 'line', 'accent', 'light', 'skyTop', 'skyBottom'];
      for (var i = 0; i < map.length; i++) {
        if (cols[i]) { var c = toRGB(cols[i]); if (c) p[map[i]] = c; }
      }
      var hsl = rgbToHsl(p.accent);
      p.accentLit = hslToRgb(hsl[0], Math.min(hsl[1], 0.62), Math.max(hsl[2], 0.6));  // dimension marks
      p.crane = hslToRgb(hsl[0], Math.min(hsl[1], 0.42), Math.max(hsl[2], 0.43));     // crane steel
      p.craneDark = mix(p.crane, p.ink, 0.45);
      p.s = {
        line: css(p.line), accent: css(p.accent), accentLit: css(p.accentLit), crane: css(p.crane), craneDark: css(p.craneDark),
        concrete: css(p.concrete), slab: css(p.slab), ink: css(p.ink)
      };
      return p;
    }

    /* ---------------- geometry: the drawing (ops) and the facade spec */

    function buildGeometry() {
      var ops = [];
      var buckets = { main: [], thin: [], open: [], hair: [], axis: [], dim: [], tick: [] };
      var texts = [], tris = [];

      function segPx(x1, y1, x2, y2, t0, d, s, live) {
        var o = { k: 0, x1: x1, y1: y1, x2: x2, y2: y2, t0: t0, d: d, s: s, live: !!live };
        ops.push(o); buckets[s].push(o);
      }
      function seg(x1, y1, x2, y2, t0, d, s) { segPx(X(x1), Y(y1), X(x2), Y(y2), t0, d, s, false); }
      function rect(x0, y0, x1, y1, t0, d, s) {
        var q = d / 4;
        seg(x0, y0, x1, y0, t0, q, s); seg(x1, y0, x1, y1, t0 + q, q, s);
        seg(x1, y1, x0, y1, t0 + 2 * q, q, s); seg(x0, y1, x0, y0, t0 + 3 * q, q, s);
      }
      function poly(pts, t0, d, s) {
        var tot = 0, i;
        for (i = 1; i < pts.length; i++) tot += Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]);
        var tt = t0;
        for (i = 1; i < pts.length; i++) {
          var len = Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]);
          var dd = d * len / tot;
          seg(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], tt, dd, s);
          tt += dd;
        }
      }
      function circle(x, y, r, t0, d) {
        if (!ANNOTATE) return;                       // axis bubbles: empty circles read as stray dots
        var o = { k: 2, x: X(x), y: Y(y), r: r, t0: t0, d: d, s: 'hair', live: false };
        ops.push(o); buckets.hair.push(o);
      }
      function text(xp, yp, str, t0, d, o) {
        if (!ANNOTATE) return;                       // no text or numbers in the canvas
        texts.push({ x: xp, y: yp, str: str, t0: t0, d: d, align: o.align || 'left', dir: o.dir || 'ltr', c: o.c || 'line', a: o.a || 0.8, size: o.size || 1, base: o.base || 'alphabetic' });
      }
      var dp = L.dpr;

      /* 1. ground line: building footprint first, then out to the edges */
      seg(-0.01, 0, -14, 0, 0.15, 0.6, 'main');
      seg(0.01, 0, 14, 0, 0.15, 0.6, 'main');
      segPx(X(-14), L.gy, 0, L.gy, 0.65, 1.0, 'thin', true);
      segPx(X(14), L.gy, L.w, L.gy, 0.65, 1.2, 'thin', true);
      /* earth hatch under the footprint */
      for (var hx = -12.6; hx <= 12.61; hx += 0.7) {
        seg(hx, 0, hx - 0.65, -0.65, 0.55 + (hx + 12.6) / 25.2 * 0.7, 0.14, 'hair');
      }

      /* 2. envelope */
      poly([[-11, 0], [-11, 26.6], [PX0, 26.6], [PX0, 28.6], [PX1, 28.6], [PX1, 26.6], [11, 26.6], [11, 0]], 0.85, 1.5, 'main');

      /* 3. floor lines, bottom-up */
      for (var k = 1; k <= 8; k++) seg(-11, LV[k], 11, LV[k], 1.75 + (k - 1) * 0.12, 0.45, 'thin');
      seg(PX0, 28.3, PX1, 28.3, 2.75, 0.3, 'thin');
      seg(-11, 25.8, PX0, 25.8, 2.8, 0.2, 'hair');
      seg(PX1, 25.8, 11, 25.8, 2.8, 0.2, 'hair');

      /* 4. structural axes (dash-dot) with bubbles */
      var bubR = Math.max(6.5 * dp, 0.85 * L.m);
      var bubY = 33.6 + bubR / L.m + 0.2;
      for (var i = 0; i < AX.length; i++) {
        seg(AX[i], ANNOTATE ? 33.6 : 32.2, AX[i], ANNOTATE ? -1.2 : -0.5, 2.05 + i * 0.08, 0.75, 'axis');
        circle(AX[i], bubY, bubR, 2.65 + i * 0.08, 0.3);
        text(X(AX[i]), Y(bubY), String(i + 1), 2.85 + i * 0.08, 0.35, { align: 'center', base: 'middle', a: 0.7, size: 0.9 });
      }

      /* 5. openings, floor by floor */
      var spec = facadeSpec();
      var wins = spec.windows;
      for (var w = 0; w < wins.length; w++) {
        var wn = wins[w];
        var tb = 2.7 + wn.k * 0.2 + (wn.x0 + 11) / 22 * 0.12;
        rect(wn.x0, wn.y0, wn.x1, wn.y1, tb, 0.26, wn.type === 'lobby' ? 'hair' : 'open');
        if (wn.div) seg((wn.x0 + wn.x1) / 2, wn.y0, (wn.x0 + wn.x1) / 2, wn.y1, tb + 0.2, 0.12, 'hair');
      }
      for (k = 1; k <= 7; k++) {
        var b = LV[k], tk = 2.75 + k * 0.2;
        seg(-5.8, b + 0.25, 5.8, b + 0.25, tk + 0.1, 0.2, 'hair');           // balcony slab edge
        seg(-5.45, b + 1.3, 5.45, b + 1.3, tk + 0.18, 0.2, 'hair');          // rail
      }
      seg(-5.8, 4.5, -5.8, 25.5, 3.1, 0.9, 'hair');                          // balcony frame fins
      seg(5.8, 4.5, 5.8, 25.5, 3.1, 0.9, 'hair');
      seg(-11, 4.05, 11, 4.05, 2.75, 0.35, 'hair');                          // lobby transfer beam
      for (i = 0; i < AX.length; i++) {
        var px0 = clamp(AX[i] - 0.4, -11, 10.3), px1 = px0 + 0.7;
        seg(px0, 0, px0, 4.05, 2.7 + i * 0.03, 0.2, 'hair'); seg(px1, 0, px1, 4.05, 2.72 + i * 0.03, 0.2, 'hair');
      }
      rect(1.7, 0, 3.8, 2.7, 2.95, 0.3, 'open');                              // entrance
      rect(0.9, 3.15, 4.6, 3.35, 3.05, 0.25, 'hair');                         // canopy
      seg(-11, 26.85, PX0, 26.85, 4.4, 0.2, 'hair');                         // roof terrace rails
      seg(PX1, 26.85, 11, 26.85, 4.4, 0.2, 'hair');

      /* 6. roof: pergola, plant room, solar collectors, antenna */
      seg(-11, 28.1, PX0, 28.1, 4.45, 0.25, 'hair');
      seg(-10.85, 25.8, -10.85, 28.1, 4.5, 0.15, 'hair');
      rect(2.4, 28.6, 5.4, 30.6, 4.55, 0.3, 'hair');
      [-4.6, -2.2].forEach(function (cx, j) {
        rect(cx - 0.95, 28.75, cx + 0.95, 29.65, 4.6 + j * 0.08, 0.22, 'hair');
        rect(cx - 0.95, 29.8, cx + 0.95, 30.25, 4.66 + j * 0.08, 0.2, 'hair');
      });
      seg(7.2, 28.6, 7.2, 32.4, 4.75, 0.2, 'hair');      // antenna mast (no crossbar: it read as a cross)

      /* 7. dimensions (line colour: the accent is reserved for the pen tip and the crane) */
      var dimX = 12.4, tick = Math.max(3 * dp, 0.4 * L.m);
      seg(dimX, 0, dimX, 28.5, 3.55, 0.9, 'dim');
      for (k = 0; k < LV.length; k++) {
        var lv = LV[k], tl = 3.65 + k * 0.07;
        seg(11.35, lv, 12.95, lv, tl, 0.2, 'dim');
        segPx(X(dimX) - tick, Y(lv) + tick, X(dimX) + tick, Y(lv) - tick, tl + 0.18, 0.08, 'tick');
        // level mark: leader, triangle, value
        seg(13.0, lv, ANNOTATE ? 16.3 : 14.5, lv, 3.95 + k * 0.07, 0.3, 'dim');
        tris.push({ x: X(13.75), y: Y(lv), s: Math.max(4 * dp, 0.36 * L.m), t0: 4.15 + k * 0.07, d: 0.3 });
        var label = k === 0 ? '\u00B10.00' : '+' + lv.toFixed(2);
        text(X(14.25), Y(lv) - 3 * dp, label, 4.25 + k * 0.07, 0.4, { c: 'accentLit', a: 0.95 });
      }
      // horizontal chain under the ground line (off by default: the phase rail sits there)
      var hy1 = -2.2, hy2 = -3.7;
      if (ANNOTATE) {
        seg(-11, hy1, 11, hy1, 3.85, 0.8, 'dim');
        seg(-11, hy2, 11, hy2, 4.15, 0.7, 'dim');
        for (i = 0; i < AX.length; i++) {
          seg(AX[i], -0.45, AX[i], (i === 0 || i === AX.length - 1) ? hy2 - 0.35 : hy1 - 0.35, 3.8 + i * 0.04, 0.2, 'dim');
          segPx(X(AX[i]) - tick, Y(hy1) + tick, X(AX[i]) + tick, Y(hy1) - tick, 4.3 + i * 0.05, 0.08, 'tick');
          if (i < AX.length - 1) text(X((AX[i] + AX[i + 1]) / 2), Y(hy1) - 3 * dp, '5.50', 4.5 + i * 0.06, 0.4, { align: 'center', c: 'accentLit', a: 0.9 });
        }
        segPx(X(-11) - tick, Y(hy2) + tick, X(-11) + tick, Y(hy2) - tick, 4.7, 0.08, 'tick');
        segPx(X(11) - tick, Y(hy2) + tick, X(11) + tick, Y(hy2) - tick, 4.75, 0.08, 'tick');
        text(X(0), Y(hy2) - 3 * dp, '22.00', 4.85, 0.4, { align: 'center', c: 'accentLit', a: 0.95 });
        // sheet title
        text(X(0), Y(-5.3), STRINGS.sheet, 5.1, 0.6, { align: 'center', dir: 'rtl', a: 0.55, size: 0.95 });
      }

      var end = 0;
      ops.forEach(function (o) { end = Math.max(end, o.t0 + o.d); });
      texts.forEach(function (o) { end = Math.max(end, o.t0 + o.d); });
      tris.forEach(function (o) { end = Math.max(end, o.t0 + o.d); });

      /* windows: light order and character (seeded) */
      var rnd = mulberry32(97);
      var lightable = wins.filter(function (x) { return x.type !== 'lobby'; });
      var order = lightable.slice();
      for (i = order.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
      var n = order.length;
      order.forEach(function (wn2, idx) {
        wn2.tOn = 19.2 + 3.6 * Math.pow(idx / (n - 1), 0.85) + (rnd() - 0.5) * 0.1;   // all lit by ~23.8 s
        wn2.on = rnd() > 0.3;                                     // ~30% of homes stay dark (spec §4.1)
        wn2.bright = (0.62 + rnd() * 0.33) * (wn2.type === 'door' ? 0.85 : 1);
        var r = rnd();
        wn2.tint = r < 0.12 ? 2 : r < 0.55 ? 1 : 0;
        wn2.split = wn2.type !== 'slot' && rnd() < 0.4 ? (rnd() < 0.5 ? 1 : 2) : 0;  // a drawn curtain on one leaf
        wn2.splitA = 0.25 + rnd() * 0.3;
      });

      /* facade reveal bands (cache rows) */
      var bands = [];
      for (k = 0; k <= 8; k++) {
        var yb = k === 0 ? -0.6 : LV[k], yt = k === 8 ? BLD_TOP : LV[k + 1];
        bands.push({ top: yt, bot: yb });
      }

      return { ops: ops, buckets: buckets, texts: texts, tris: tris, end: end, windows: wins, lobby: spec.lobby, bands: bands };
    }

    function facadeSpec() {
      var wins = [];
      for (var k = 1; k <= 7; k++) {
        var b = LV[k];
        wins.push({ x0: -10.2, x1: -9.0, y0: b + 0.55, y1: b + 2.6, k: k, type: 'slot' });
        wins.push({ x0: -8.4, x1: -6.2, y0: b + 0.9, y1: b + 2.45, k: k, type: 'win', div: 1 });
        wins.push({ x0: -4.9, x1: -0.45, y0: b + 0.25, y1: b + 2.62, k: k, type: 'door', div: 1 });
        wins.push({ x0: 0.45, x1: 4.9, y0: b + 0.25, y1: b + 2.62, k: k, type: 'door', div: 1 });
        wins.push({ x0: 6.2, x1: 8.4, y0: b + 0.9, y1: b + 2.45, k: k, type: 'win', div: 1 });
        wins.push({ x0: 9.0, x1: 10.2, y0: b + 0.55, y1: b + 2.6, k: k, type: 'slot' });
      }
      wins.push({ x0: -5.8, x1: -0.5, y0: 25.75, y1: 28.0, k: 8, type: 'door', div: 1 });
      wins.push({ x0: 0.5, x1: 4.4, y0: 25.75, y1: 28.0, k: 8, type: 'door', div: 1 });
      wins.push({ x0: 5.4, x1: 7.6, y0: 26.4, y1: 27.9, k: 8, type: 'win', div: 1 });
      var lobby = [
        { x0: -10.3, x1: -5.9, y0: 0, y1: 4.05, k: 0, type: 'lobby' },
        { x0: -5.1, x1: -0.4, y0: 0, y1: 4.05, k: 0, type: 'lobby' },
        { x0: 0.4, x1: 5.1, y0: 0, y1: 4.05, k: 0, type: 'lobby' },
        { x0: 5.9, x1: 10.3, y0: 0, y1: 4.05, k: 0, type: 'lobby' }
      ];
      return { windows: wins.concat(lobby), lobby: lobby };
    }

    /* ---------------- caches */

    function buildCaches() {
      var c = {};
      var w = L.w, h = L.h, gy = L.gy;

      // skies: 1px wide strips stretched horizontally
      c.skyDay = makeCanvas(1, h);
      var g = c.skyDay.getContext('2d');
      var gr = g.createLinearGradient(0, 0, 0, h);
      var gyf = clamp(gy / h, 0.05, 1);
      gr.addColorStop(0, css(P.daySkyTop));
      gr.addColorStop(gyf * 0.62, css(P.daySkyMid));
      gr.addColorStop(gyf, css(P.daySkyBottom));
      gr.addColorStop(1, css(P.daySkyBottom));
      g.fillStyle = gr; g.fillRect(0, 0, 1, h);

      c.skyDusk = makeCanvas(1, h);
      g = c.skyDusk.getContext('2d');
      gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, css(P.skyTop));
      gr.addColorStop(gyf * 0.45, css(mix(P.skyTop, P.skyBottom, 0.22)));
      gr.addColorStop(gyf * 0.78, css(mix(P.skyTop, P.skyBottom, 0.58)));
      gr.addColorStop(gyf, css(P.skyBottom));
      gr.addColorStop(1, css(P.skyBottom));
      g.fillStyle = gr; g.fillRect(0, 0, 1, h);

      // warm horizon haze (dusk), radial, stretched
      c.haze = makeCanvas(256, 128);
      g = c.haze.getContext('2d');
      gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, css(P.haze, 0.30));
      gr.addColorStop(0.45, css(P.haze, 0.12));
      gr.addColorStop(1, css(P.haze, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 256, 128);

      // ground
      c.ground = makeCanvas(1, Math.max(1, h - gy));
      g = c.ground.getContext('2d');
      gr = g.createLinearGradient(0, 0, 0, Math.max(1, h - gy));
      gr.addColorStop(0, css(mix(P.ground, P.line, 0.07)));
      gr.addColorStop(0.08, css(P.ground));
      gr.addColorStop(1, css(mix(P.ground, [0, 0, 0], 0.4)));
      g.fillStyle = gr; g.fillRect(0, 0, 1, Math.max(1, h - gy));

      // vignette
      c.vig = makeCanvas(256, 256);
      g = c.vig.getContext('2d');
      gr = g.createRadialGradient(128, 118, 30, 128, 128, 182);
      gr.addColorStop(0, css(P.vignette, 0));
      gr.addColorStop(0.62, css(P.vignette, 0.06));
      gr.addColorStop(1, css(P.vignette, 0.36));     // was .55: kept the canvas edge from reading as a lens
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);

      // light sprites
      c.glow = makeCanvas(64, 64);
      g = c.glow.getContext('2d');
      gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, css(P.light, 0.9));
      gr.addColorStop(0.3, css(P.light, 0.32));
      gr.addColorStop(1, css(P.light, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);

      c.win = [];
      var tints = [
        [mix(P.light, [255, 240, 210], 0.06), mix(P.light, [165, 92, 40], 0.42)],
        [mix(P.light, [255, 245, 225], 0.18), mix(P.light, [185, 112, 52], 0.3)],
        [mix(P.warmWhite, P.light, 0.3), mix(P.light, [195, 135, 78], 0.22)]
      ];
      for (var ti = 0; ti < tints.length; ti++) {
        var sp = makeCanvas(8, 64);
        g = sp.getContext('2d');
        gr = g.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, css(mix(tints[ti][1], [40, 30, 30], 0.35)));
        gr.addColorStop(0.1, css(tints[ti][0]));
        gr.addColorStop(0.55, css(mix(tints[ti][0], tints[ti][1], 0.5)));
        gr.addColorStop(1, css(tints[ti][1]));
        g.fillStyle = gr; g.fillRect(0, 0, 8, 64);
        c.win.push(sp);
      }

      // building caches (aligned to device pixels)
      c.ox = RX(-12); c.oy = RY(BLD_TOP);
      c.bw = RX(12) - c.ox; c.bh = RY(-0.6) - c.oy;
      c.back = makeCanvas(c.bw, c.bh);
      c.front = makeCanvas(c.bw, c.bh);
      c.over = makeCanvas(c.bw, c.bh);
      c.shade = makeCanvas(c.bw, c.bh);
      paintBuilding(c);
      c.bandRows = G.bands.map(function (b) {
        var y0 = RY(b.top) - c.oy, y1 = RY(b.bot) - c.oy;
        y0 = clamp(y0, 0, c.bh); y1 = clamp(y1, 0, c.bh);
        return { y: y0, h: Math.max(0, y1 - y0) };
      });

      // the finished drawing (everything except the full-width ground line)
      c.bpx = Math.floor(X(-14.5)); c.bpy = Math.floor(Y(37.5));
      c.bp = makeCanvas(Math.ceil(X(20)) - c.bpx, Math.ceil(Y(-6.6)) - c.bpy);
      drawOps(c.bp.getContext('2d'), null, c.bpx, c.bpy, 1, 0);

      // skyline layers
      c.sky = SKY.map(function (cfg) { return buildSkyLayer(cfg); });

      return c;
    }

    function rectM(g, x0, y0, x1, y1, ox, oy) {
      var a = RX(x0), b = RY(y1), cc = RX(x1), d = RY(y0);
      if (cc - a < 1) cc = a + 1;
      if (d - b < 1) d = b + 1;
      g.fillRect(a - ox, b - oy, cc - a, d - b);
    }
    function hLine(g, x0, x1, y, ox, oy, w) {
      var yy = snap(Y(y), w) - oy;
      g.moveTo(RX(x0) - ox, yy); g.lineTo(RX(x1) - ox, yy);
    }
    function vLine(g, x, y0, y1, ox, oy, w) {
      var xx = snap(X(x), w) - ox;
      g.moveTo(xx, RY(y0) - oy); g.lineTo(xx, RY(y1) - oy);
    }

    function paintBuilding(c) {
      var ox = c.ox, oy = c.oy, k, b, i;
      var gb = c.back.getContext('2d'), gf = c.front.getContext('2d'), go = c.over.getContext('2d');
      var glassGrad = gb.createLinearGradient(0, RY(30) - oy, 0, RY(0) - oy);
      glassGrad.addColorStop(0, css(P.glassTop));
      glassGrad.addColorStop(1, css(P.glassBottom));

      /* back: lobby */
      gb.fillStyle = css(mix(P.glassBottom, P.ink, 0.3));
      rectM(gb, -11, 0, 11, 4.05, ox, oy);
      gb.fillStyle = css(P.stoneLight);
      for (i = 0; i < AX.length; i++) { var px0 = clamp(AX[i] - 0.4, -11, 10.3); rectM(gb, px0, 0, px0 + 0.7, 4.05, ox, oy); }
      rectM(gb, -11, 4.05, 11, 4.5, ox, oy);
      /* back: typical floors */
      gb.fillStyle = css(P.stone);
      rectM(gb, -11, 4.5, 11, 25.5, ox, oy);
      gb.fillStyle = css(P.recess);
      rectM(gb, -5.45, 4.5, 5.45, 25.5, ox, oy);
      /* penthouse + roof */
      gb.fillStyle = css(P.stone);
      rectM(gb, PX0, 25.5, PX1, 28.3, ox, oy);
      rectM(gb, 2.4, 28.6, 5.4, 30.6, ox, oy);
      gb.fillStyle = css(P.stoneLight);
      rectM(gb, -6.8, 28.3, 8.8, 28.6, ox, oy);
      rectM(gb, -11, 25.5, PX0, 25.8, ox, oy);
      rectM(gb, PX1, 25.5, 11, 25.8, ox, oy);
      rectM(gb, 2.3, 30.6, 5.5, 30.8, ox, oy);
      /* solar collectors */
      [-4.6, -2.2].forEach(function (cx) {
        gb.fillStyle = css(P.panel); rectM(gb, cx - 0.95, 28.75, cx + 0.95, 29.65, ox, oy);
        gb.fillStyle = css(P.stoneLight); rectM(gb, cx - 0.95, 29.8, cx + 0.95, 30.25, ox, oy);
      });
      /* glazing */
      gb.fillStyle = glassGrad;
      G.windows.forEach(function (wn) { if (wn.type !== 'lobby') rectM(gb, wn.x0, wn.y0, wn.x1, wn.y1, ox, oy); });
      /* daylight modelling on the mass: lighter crown, heavier base, warm from the west */
      gb.save();
      gb.globalCompositeOperation = 'source-atop';
      var mg = gb.createLinearGradient(0, RY(32) - oy, 0, RY(0) - oy);
      mg.addColorStop(0, 'rgba(255,255,255,0.07)');
      mg.addColorStop(0.55, 'rgba(255,255,255,0)');
      mg.addColorStop(1, 'rgba(0,0,0,0.16)');
      gb.fillStyle = mg; gb.fillRect(0, 0, c.bw, c.bh);
      var hg = gb.createLinearGradient(0, 0, c.bw, 0);
      hg.addColorStop(0, 'rgba(255,214,180,0.05)');
      hg.addColorStop(1, 'rgba(0,0,10,0.08)');
      gb.fillStyle = hg; gb.fillRect(0, 0, c.bw, c.bh);
      gb.restore();
      /* floor reveals in the stone bays */
      gb.beginPath();
      for (k = 2; k <= 8; k++) { hLine(gb, -11, -5.8, LV[k], ox, oy, 1); hLine(gb, 5.8, 11, LV[k], ox, oy, 1); }
      gb.lineWidth = 1; gb.strokeStyle = css(P.recess, 0.7); gb.stroke();

      /* front: balcony slab edges, fins, canopy, pergola */
      gf.fillStyle = css(P.slabEdge);
      for (k = 1; k <= 7; k++) { b = LV[k]; rectM(gf, -5.8, b, 5.8, b + 0.25, ox, oy); }
      gf.fillStyle = css(P.stoneLight);
      rectM(gf, -5.8, 4.5, -5.45, 25.5, ox, oy);
      rectM(gf, 5.45, 4.5, 5.8, 25.5, ox, oy);
      gf.fillStyle = css(P.slabEdge);
      rectM(gf, 0.9, 3.15, 4.6, 3.35, ox, oy);
      rectM(gf, -11, 27.9, PX0, 28.1, ox, oy);
      rectM(gf, -10.95, 25.8, -10.78, 27.9, ox, oy);

      /* overlay (drawn after window light): mullions, rails, antenna */
      go.beginPath();
      G.windows.forEach(function (wn) {
        if (wn.div) vLine(go, (wn.x0 + wn.x1) / 2, wn.y0, wn.y1, ox, oy, L.thin);
        if (wn.type === 'door') vLine(go, (wn.x0 + wn.x1) / 2 + 0.12, wn.y0, wn.y1, ox, oy, L.thin);
        if (wn.type !== 'lobby') {
          // frame
          hLine(go, wn.x0, wn.x1, wn.y1, ox, oy, L.thin);
        }
      });
      G.lobby.forEach(function (wn) {
        var n = Math.max(2, Math.round((wn.x1 - wn.x0) / 1.5));
        for (var j = 1; j < n; j++) {
          var xx = wn.x0 + (wn.x1 - wn.x0) * j / n;
          if (xx > 1.6 && xx < 3.9) continue;
          vLine(go, xx, 0, 4.05, ox, oy, L.thin);
        }
        hLine(go, wn.x0, wn.x1, 3.0, ox, oy, L.thin);
      });
      go.lineWidth = L.thin; go.strokeStyle = css(P.frame, 0.95); go.stroke();
      // entrance door frame
      go.beginPath();
      vLine(go, 1.7, 0, 2.7, ox, oy, L.thin); vLine(go, 3.8, 0, 2.7, ox, oy, L.thin); hLine(go, 1.7, 3.8, 2.7, ox, oy, L.thin);
      vLine(go, 2.75, 0, 2.7, ox, oy, 1);
      go.lineWidth = L.thin; go.strokeStyle = css(P.slabEdge, 0.9); go.stroke();
      // glass balustrades
      go.fillStyle = css(P.rail, 0.08);
      for (k = 1; k <= 7; k++) { b = LV[k]; rectM(go, -5.45, b + 0.25, 5.45, b + 1.3, ox, oy); }
      rectM(go, -11, 25.8, PX0, 26.85, ox, oy);
      rectM(go, PX1, 25.8, 11, 26.85, ox, oy);
      go.beginPath();
      for (k = 1; k <= 7; k++) { b = LV[k]; hLine(go, -5.45, 5.45, b + 1.3, ox, oy, L.thin); }
      hLine(go, -11, PX0, 26.85, ox, oy, L.thin);
      hLine(go, PX1, 11, 26.85, ox, oy, L.thin);
      vLine(go, 7.2, 28.6, 32.4, ox, oy, 1);             // antenna mast, no crossbar (read as a cross)
      go.lineWidth = L.thin; go.strokeStyle = css(P.rail, 0.75); go.stroke();
      // collector frames
      go.beginPath();
      [-4.6, -2.2].forEach(function (cx) {
        vLine(go, cx - 0.7, 29.65, 29.8, ox, oy, 1); vLine(go, cx + 0.7, 29.65, 29.8, ox, oy, 1);
        hLine(go, cx - 0.95, cx + 0.95, 29.2, ox, oy, 1);
      });
      go.lineWidth = 1; go.strokeStyle = css(P.slabEdge, 0.6); go.stroke();

      /* shade = silhouette of back + front */
      var gs = c.shade.getContext('2d');
      gs.drawImage(c.back, 0, 0); gs.drawImage(c.front, 0, 0);
      gs.globalCompositeOperation = 'source-in';
      gs.fillStyle = css(P.shade); gs.fillRect(0, 0, c.bw, c.bh);
      gs.globalCompositeOperation = 'source-over';
    }

    function buildSkyLayer(cfg) {
      var rnd = mulberry32(cfg.seed + Math.round(L.w / 97));
      var mm = L.m * cfg.scale;
      var pad = Math.ceil(cfg.amp * L.dpr) + 4;
      var cw = L.w + pad * 2;
      var ch = Math.ceil(Math.max((cfg.maxF * 3 + 7) * mm, cfg.cranes.length ? 50 * mm : 0)) + 4;
      var fill = makeCanvas(cw, ch), out = makeCanvas(cw, ch), la = makeCanvas(cw, ch), lb = makeCanvas(cw, ch);
      var gf = fill.getContext('2d'), go = out.getContext('2d'), ga = la.getContext('2d'), gb = lb.getContext('2d');
      var base = ch;
      gf.fillStyle = css(P.city, cfg.fillA);
      go.strokeStyle = css(P.line, cfg.outA); go.lineWidth = 1;
      go.beginPath();
      var amber = [P.light, mix(P.light, P.warmWhite, 0.5), mix(P.light, [230, 150, 80], 0.25)];

      function rr(x, y, ww, hh) {
        var x0 = Math.round(x), y0 = Math.round(y), x1 = Math.round(x + ww), y1 = Math.round(y + hh);
        if (x1 <= x0) x1 = x0 + 1; if (y1 <= y0) y1 = y0 + 1;
        gf.fillRect(x0, y0, x1 - x0, y1 - y0);
        go.moveTo(x0 + 0.5, y1); go.lineTo(x0 + 0.5, y0 + 0.5); go.lineTo(x1 - 0.5, y0 + 0.5); go.lineTo(x1 - 0.5, y1);
        return [x0, y0, x1, y1];
      }

      var x = -rnd() * 14 * mm;
      while (x < cw) {
        var bw = (7 + rnd() * 15) * mm;
        var rel = (x - pad + bw / 2) / L.w;
        var maxF = cfg.maxF;
        if (rel > 0.52) maxF = Math.max(cfg.minF, Math.round(cfg.maxF * cfg.calm));
        var floors = cfg.minF + Math.floor(rnd() * (maxF - cfg.minF + 1));
        var bh = floors * 3 * mm + 1.1 * mm;
        var bx = rr(x, base - bh, bw, bh + 2);
        var x0 = bx[0], x1 = bx[2], top = bx[1];
        var wpx = x1 - x0;
        // rooftop: stair/lift box, solar water heaters, antennas
        if (rnd() < 0.55 && wpx > 6 * mm) rr(x0 + (0.12 + rnd() * 0.6) * (wpx - 2.8 * mm), top - 2.4 * mm, 2.8 * mm, 2.4 * mm + 1);
        var nh = rnd() < 0.75 ? 1 + Math.floor(rnd() * 3) : 0;
        for (var j = 0; j < nh; j++) {
          var hx = x0 + (0.08 + rnd() * 0.78) * wpx;
          if (rnd() < 0.6) {
            // side view: tilted collector + tank
            gf.beginPath();
            gf.moveTo(Math.round(hx), top); gf.lineTo(Math.round(hx + 1.9 * mm), top);
            gf.lineTo(Math.round(hx + 1.9 * mm), Math.round(top - 1.15 * mm)); gf.closePath(); gf.fill();
            gf.fillRect(Math.round(hx + 1.0 * mm), Math.round(top - 1.75 * mm), Math.max(1, Math.round(1.1 * mm)), Math.max(1, Math.round(0.5 * mm)));
            go.moveTo(Math.round(hx), top - 0.5); go.lineTo(Math.round(hx + 1.9 * mm), Math.round(top - 1.15 * mm));
          } else {
            rr(hx, top - 1.0 * mm, 1.8 * mm, 1.0 * mm);
            rr(hx, top - 1.6 * mm, 1.8 * mm, 0.45 * mm);
          }
        }
        if (rnd() < 0.38) {
          var ax = Math.round(x0 + (0.15 + rnd() * 0.7) * wpx) + 0.5, ah = (2.5 + rnd() * 3.5) * mm;
          gf.fillRect(ax - 0.5, Math.round(top - ah), 1, Math.round(ah));
          rnd();   // keeps the seeded sequence; the antenna crossbar is gone (at 80% height it drew a cross)
          go.moveTo(ax, top); go.lineTo(ax, Math.round(top - ah));
        }
        // windows (lit at dusk)
        var cols = Math.max(1, Math.floor((bw / mm - 1.4) / 3.1));
        var sp = wpx / cols;
        var dw = Math.max(1, Math.round(1.15 * mm)), dh = Math.max(1, Math.round(0.95 * mm));
        for (var r = 0; r < floors; r++) {
          for (var ci = 0; ci < cols; ci++) {
            if (rnd() < cfg.lit) {
              var wx = Math.round(x0 + sp * (ci + 0.5) - dw / 2), wy = Math.round(base - (r * 3 + 1.1 + 0.95) * mm);
              var gg = rnd() < 0.55 ? ga : gb;
              gg.fillStyle = css(amber[Math.floor(rnd() * 3)], cfg.litA * (0.55 + rnd() * 0.45));
              gg.fillRect(wx, wy, dw, dh);
            }
          }
        }
        x = x1 + (rnd() < 0.22 ? 0 : (0.8 + rnd() * 6) * mm);
      }
      // far tower cranes
      cfg.cranes.forEach(function (fxr, ci) {
        var cx = Math.round(pad + fxr * L.w) + 0.5;
        var ht = (36 + rnd() * 8) * mm, jl = (22 + rnd() * 8) * mm, cl = 7 * mm;
        var dir = ci % 2 === 0 ? 1 : -1;
        var mw = Math.max(1, Math.round(0.4 * mm));
        var yTop = Math.round(base - ht);
        gf.fillRect(Math.round(cx - mw / 2), yTop, mw, base - yTop);
        gf.fillRect(Math.round(Math.min(cx, cx + dir * jl)), yTop, Math.round(jl), Math.max(1, Math.round(0.35 * mm)));
        gf.fillRect(Math.round(Math.min(cx, cx - dir * cl)), yTop, Math.round(cl), Math.max(1, Math.round(0.45 * mm)));
        gf.fillRect(Math.round(cx - dir * cl * 0.85 - mm), yTop, Math.round(1.6 * mm), Math.round(1.3 * mm));
        gf.beginPath();
        gf.moveTo(cx - mw, yTop); gf.lineTo(cx, Math.round(yTop - 4 * mm)); gf.lineTo(cx + mw, yTop); gf.closePath(); gf.fill();
        gf.save(); gf.strokeStyle = css(P.city, cfg.fillA); gf.lineWidth = 1;
        gf.beginPath(); gf.moveTo(cx, Math.round(yTop - 4 * mm)); gf.lineTo(cx + dir * jl * 0.6, yTop); gf.moveTo(cx, Math.round(yTop - 4 * mm)); gf.lineTo(cx - dir * cl, yTop); gf.stroke(); gf.restore();
        go.moveTo(cx, base); go.lineTo(cx, Math.round(yTop - 4 * mm)); go.moveTo(cx - dir * cl, yTop + 0.5); go.lineTo(cx + dir * jl, yTop + 0.5);
        // (aviation lights removed: red points outside the palette, read as sparkles)
      });
      // street lights along the horizon (near layer)
      if (cfg.street) {
        var sx = rnd() * 20 * L.dpr;
        var ss = Math.max(2, Math.round(0.45 * L.dpr * 2));
        while (sx < cw) {
          gb.fillStyle = css(mix(P.light, P.warmWhite, rnd() * 0.6), 0.55 + rnd() * 0.35);
          gb.fillRect(Math.round(sx), Math.round(base - 5.2 * mm), ss, ss);
          sx += (18 + rnd() * 26) * L.dpr;
        }
      }
      go.stroke();
      return { fill: fill, out: out, la: la, lb: lb, pad: pad, h: ch, amp: cfg.amp * L.dpr, phase: cfg.phase };
    }

    /* ---------------- drawing ops (the blueprint) */

    function styleOf(name) {
      switch (name) {
        case 'main': return { w: L.main, c: P.s.line, a: 0.9 };
        case 'thin': return { w: L.thin, c: P.s.line, a: 0.72 };
        case 'open': return { w: L.thin, c: P.s.line, a: 0.58 };
        case 'hair': return { w: L.hair, c: P.s.line, a: 0.5 };
        case 'axis': return { w: L.hair, c: P.s.line, a: 0.3, dash: [10 * L.dpr, 3 * L.dpr, 1.5 * L.dpr, 3 * L.dpr] };
        case 'dim': return { w: L.hair, c: P.s.line, a: 0.42 };     // was accent .85: accent is pen + crane only
        case 'tick': return { w: L.thin, c: P.s.line, a: 0.6 };
      }
      return { w: 1, c: P.s.line, a: 0.5 };
    }
    var STY_ORDER = ['axis', 'hair', 'open', 'thin', 'main', 'dim', 'tick'];

    // which: 0 = cached part only, 1 = live (full-width ground) only, 2 = both
    function drawOps(g, t, ox, oy, aMul, which) {
      var full = t == null;
      for (var si = 0; si < STY_ORDER.length; si++) {
        var name = STY_ORDER[si], list = G.buckets[name];
        if (!list.length) continue;
        var st = styleOf(name);
        var any = false;
        g.beginPath();
        for (var i = 0; i < list.length; i++) {
          var o = list[i];
          if (which === 0 && o.live) continue;
          if (which === 1 && !o.live) continue;
          var p = full ? 1 : ramp(t, o.t0, o.t0 + o.d);
          if (p <= 0) continue;
          if (p < 1) p = smooth(p);
          if (o.k === 0) {
            var x1 = o.x1, y1 = o.y1, x2 = o.x1 + (o.x2 - o.x1) * p, y2 = o.y1 + (o.y2 - o.y1) * p;
            if (o.y1 === o.y2) { y1 = y2 = snap(o.y1, st.w); }
            else if (o.x1 === o.x2) { x1 = x2 = snap(o.x1, st.w); }
            g.moveTo(x1 - ox, y1 - oy); g.lineTo(x2 - ox, y2 - oy);
          } else if (o.k === 2) {
            g.moveTo(o.x - ox, o.y - oy - o.r);
            g.arc(o.x - ox, o.y - oy, o.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
          }
          any = true;
        }
        if (any) {
          g.lineWidth = st.w; g.strokeStyle = st.c; g.globalAlpha = st.a * aMul;
          g.setLineDash(st.dash || []);
          g.stroke();
        }
      }
      g.setLineDash([]);
      if (which === 1) { g.globalAlpha = 1; return; }
      // level-mark triangles
      g.fillStyle = P.s.line;
      for (var ti = 0; ti < G.tris.length; ti++) {
        var tr = G.tris[ti];
        var ta = full ? 1 : ramp(t, tr.t0, tr.t0 + tr.d);
        if (ta <= 0) continue;
        g.globalAlpha = 0.5 * ta * aMul;
        g.beginPath();
        g.moveTo(tr.x - ox, tr.y - oy);
        g.lineTo(tr.x - ox - tr.s * 0.62, tr.y - oy - tr.s);
        g.lineTo(tr.x - ox + tr.s * 0.62, tr.y - oy - tr.s);
        g.closePath(); g.fill();
      }
      // texts
      for (var xi = 0; xi < G.texts.length; xi++) {
        var tx = G.texts[xi];
        var xa = full ? 1 : ramp(t, tx.t0, tx.t0 + tx.d);
        if (xa <= 0) continue;
        g.font = '500 ' + Math.round(L.fs * tx.size) + 'px ' + FONT_FAMILY;
        g.textAlign = tx.align; g.textBaseline = tx.base;
        try { g.direction = tx.dir; } catch (e) { /* older engines */ }
        g.fillStyle = tx.c === 'accentLit' ? P.s.accentLit : P.s.line;
        g.globalAlpha = tx.a * smooth(xa) * aMul;
        g.fillText(tx.str, tx.x - ox, tx.y - oy);
      }
      g.globalAlpha = 1;
    }

    function drawPens(g, t) {
      var r = 1.5 * L.dpr;                 // a 3 px pen tip in --film-accent (spec §4.1), no halo
      g.fillStyle = P.s.accent;
      for (var i = 0; i < G.ops.length; i++) {
        var o = G.ops[i];
        if (o.k !== 0 || (o.s !== 'main' && o.s !== 'thin' && o.s !== 'dim')) continue;
        var p = ramp(t, o.t0, o.t0 + o.d);
        if (p <= 0 || p >= 1) continue;
        p = smooth(p);
        var x = o.x1 + (o.x2 - o.x1) * p, y = o.y1 + (o.y2 - o.y1) * p;
        g.globalAlpha = 0.95;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    }

    /* ---------------- per-frame curves */

    function curves(t) {
      var s = {};
      // design review: the fully lit frame now holds ~2.5 s (23.8 -> 26.25) before the return to the drawing
      s.back = sramp(t, 26.25, 27.75);
      s.sky = sramp(t, 6.0, 8.6) * (1 - s.back);
      s.dusk = sramp(t, 18.2, 23.6);
      s.grid = Math.max(1 - sramp(t, 6.0, 8.2), sramp(t, 26.45, 27.9));
      s.outline = Math.max(1 - sramp(t, 6.2, 8.8), sramp(t, 26.25, 27.75));
      var off = 1 - sramp(t, 26.05, 27.05);
      s.cityA = sramp(t, 19.0, 21.6) * off;
      s.cityB = sramp(t, 20.4, 23.4) * off;
      s.bld = 1 - sramp(t, 26.25, 27.3);
      var la;
      if (t < 6) la = 1;
      else if (t < 18) la = lerp(1, 0.3, sramp(t, 6.0, 9.0));
      else if (t < 26.15) la = lerp(0.3, 0.06, sramp(t, 18.4, 22.0));
      else la = lerp(0.06, 1, sramp(t, 26.15, 27.1)) * lerp(1, 0.1, sramp(t, 27.2, 28.0));
      s.lines = la;
      s.ghost = t < 1.8 ? 0.1 * (1 - sramp(t, 0, 1.8)) : 0;
      return s;
    }

    /* ---------------- crane */

    function hookLand(k) {
      // hook height when the load sits where it belongs
      if (k >= 9) return 28.6 + 1.4 + 1.5;
      return LV[k + 1] - 0.3 + 0.35 + 1.7;
    }
    function hookHigh(k) { return Math.min(hookLand(k) + 5.2, CRANE.jibY - 2.4); }

    function craneState(t) {
      if (t < 6.0 || t >= 19.75) return null;
      var st = { reveal: sramp(t, 6.0, 6.7) * (1 - sramp(t, 18.75, 19.7)), f: 0, d: D_PICK, hook: hookHigh(0), load: 0, loadA: 1, k: 0 };
      var CEND = C0 + NCYC * CY;
      if (t < C0) {
        st.f = F_AWAY * sramp(t, 6.35, C0);
        st.load = 1; st.loadA = sramp(t, 6.4, C0);
        return st;
      }
      if (t >= CEND) {
        var e = sramp(t, CEND, CEND + 0.9);
        st.f = 1 - sramp(t, 18.0, 18.8);
        st.d = lerp(DROPS[NCYC - 1] - CRANE.x, D_REST, e);
        st.hook = lerp(hookHigh(9), CRANE.jibY - 2.4, e);
        return st;
      }
      var k = Math.min(NCYC - 1, Math.floor((t - C0) / CY));
      var u = (t - C0) / CY - k;
      var dk = DROPS[k] - CRANE.x;
      var land = hookLand(k), high = hookHigh(k);
      var nextHigh = k < NCYC - 1 ? hookHigh(k + 1) : hookHigh(9);
      st.k = k;
      if (u < 0.36) {
        var a = easeIO(u / 0.36);
        st.f = lerp(F_AWAY, 1, a); st.d = lerp(D_PICK, dk, a); st.hook = high;
        st.load = k < 9 ? 1 : 2; st.loadA = ramp(u, 0, 0.06);
      } else if (u < 0.7) {
        st.f = 1; st.d = dk;
        st.hook = lerp(high, land, easeIO((u - 0.36) / 0.34));
        st.load = k < 9 ? 1 : 2;
      } else if (u < 0.8) {
        st.f = 1; st.d = dk; st.hook = land + 0.15 * smooth(ramp(u, 0.72, 0.8));
        st.load = u < 0.73 ? (k < 9 ? 1 : 2) : 0;
      } else {
        var b = sramp(u, 0.8, 1);
        st.hook = lerp(land + 0.15, nextHigh, b);
        if (k < NCYC - 1) {
          var c2 = sramp(u, 0.84, 1);
          st.f = lerp(1, F_AWAY, c2); st.d = lerp(dk, D_PICK, c2);
        } else { st.f = 1; st.d = dk; }
      }
      return st;
    }

    function drawCrane(g, t) {
      var cs = craneState(t);
      if (!cs || cs.reveal <= 0.001) return;
      var m = L.m, f = cs.f, dp = L.dpr;
      var top = CRANE.jibY * cs.reveal;
      var mx = X(CRANE.x), hw = CRANE.hw * m;
      var xl = snap(mx - hw, L.thin), xr = snap(mx + hw, L.thin);
      var yBot = L.gy, yTop = Y(top);
      g.save();
      g.globalAlpha = 0.9 * clamp(cs.reveal * 4, 0, 1);
      g.lineCap = 'butt';
      // footing
      g.fillStyle = P.s.concrete;
      g.fillRect(RX(CRANE.x - 2.2), RY(0.45), RX(CRANE.x + 2.2) - RX(CRANE.x - 2.2), RY(0) - RY(0.45));
      // mast chords
      g.strokeStyle = P.s.crane;
      g.lineWidth = L.thin;
      g.beginPath();
      g.moveTo(xl, yBot); g.lineTo(xl, yTop);
      g.moveTo(xr, yBot); g.lineTo(xr, yTop);
      g.stroke();
      // mast lattice
      g.lineWidth = L.hair;
      g.beginPath();
      var flip = false;
      for (var yy = 0.45; yy < top - 0.05; yy += CRANE.panel) {
        var y0 = Y(yy), y1 = Y(Math.min(yy + CRANE.panel, top));
        var sy = snap(y0, 1);
        g.moveTo(xl, sy); g.lineTo(xr, sy);
        if (flip) { g.moveTo(xl, y0); g.lineTo(xr, y1); } else { g.moveTo(xr, y0); g.lineTo(xl, y1); }
        flip = !flip;
      }
      g.stroke();
      // slewing unit + tower head
      var jy = snap(yTop, L.thin);
      var apY = Y(top + CRANE.apex);
      g.fillStyle = P.s.crane;
      g.fillRect(Math.round(mx - hw * 1.25), Math.round(Y(top + 0.15)), Math.round(hw * 2.5), Math.max(2, Math.round(0.5 * m)));
      g.lineWidth = L.thin;
      g.beginPath();
      g.moveTo(xl, jy); g.lineTo(mx, apY); g.lineTo(xr, jy);
      g.stroke();
      if (f > 0.003) {
        var tipX = mx + CRANE.lj * m * f, cjX = mx - CRANE.lc * m * f;
        var topRoot = Y(top + 1.7), topTip = Y(top + 0.55);
        // jib chords
        g.lineWidth = L.thin;
        g.beginPath();
        g.moveTo(mx, jy); g.lineTo(tipX, jy);
        g.moveTo(mx, topRoot); g.lineTo(tipX, topTip); g.lineTo(tipX, jy);
        // counter-jib
        g.moveTo(mx, jy); g.lineTo(cjX, jy);
        g.moveTo(mx, Y(top + 0.75)); g.lineTo(cjX, Y(top + 0.75)); g.lineTo(cjX, jy);
        g.stroke();
        // jib lattice
        g.lineWidth = L.hair;
        g.beginPath();
        var n = 20;
        for (var i = 0; i < n; i++) {
          var a0 = i / n, a1 = (i + 1) / n;
          var xa0 = mx + (tipX - mx) * a0, xa1 = mx + (tipX - mx) * a1;
          var ya1 = topRoot + (topTip - topRoot) * a1, ya0 = topRoot + (topTip - topRoot) * a0;
          if (i % 2 === 0) { g.moveTo(xa0, jy); g.lineTo(xa1, ya1); }
          else { g.moveTo(xa0, ya0); g.lineTo(xa1, jy); }
        }
        var nc = 6;
        for (i = 0; i < nc; i++) {
          var cx0 = mx + (cjX - mx) * i / nc, cx1 = mx + (cjX - mx) * (i + 1) / nc;
          if (i % 2 === 0) { g.moveTo(cx0, jy); g.lineTo(cx1, Y(top + 0.75)); } else { g.moveTo(cx0, Y(top + 0.75)); g.lineTo(cx1, jy); }
        }
        // pendants
        var pj = 0.62;
        g.moveTo(mx, apY); g.lineTo(mx + (tipX - mx) * pj, topRoot + (topTip - topRoot) * pj);
        g.moveTo(mx, apY); g.lineTo(cjX, Y(top + 0.75));
        g.stroke();
        // counterweights
        g.fillStyle = P.s.craneDark;
        var cwa = mx - 7.0 * m * f, cwb = mx - 9.1 * m * f;
        var cwx = Math.round(Math.min(cwa, cwb)), cww = Math.max(1, Math.round(Math.abs(cwa - cwb)));
        var cwy = Math.round(Y(top + 0.5)), cwh = Math.round(1.7 * m);
        g.fillRect(cwx, cwy, cww, cwh);
        g.strokeStyle = P.s.crane; g.lineWidth = 1;
        g.beginPath();
        for (var cq = 1; cq < 3; cq++) { var cyq = cwy + Math.round(cwh * cq / 3) + 0.5; g.moveTo(cwx, cyq); g.lineTo(cwx + cww, cyq); }
        g.stroke();
        // trolley, ropes, hook, load
        var trX = mx + cs.d * m * f;
        var hookTop = Y(cs.hook + 0.9);
        g.fillStyle = P.s.crane;
        g.fillRect(Math.round(trX - 0.55 * m), jy, Math.round(1.1 * m), Math.max(2, Math.round(0.35 * m)));
        g.strokeStyle = css(P.line, 0.55);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(snap(trX - 0.18 * m, 1), jy); g.lineTo(snap(trX - 0.18 * m, 1), hookTop);
        g.moveTo(snap(trX + 0.18 * m, 1), jy); g.lineTo(snap(trX + 0.18 * m, 1), hookTop);
        g.stroke();
        g.fillStyle = P.s.crane;
        g.fillRect(Math.round(trX - 0.38 * m), Math.round(hookTop), Math.max(3, Math.round(0.76 * m)), Math.max(3, Math.round(0.75 * m)));
        var hy = Y(cs.hook);
        g.strokeStyle = P.s.crane; g.lineWidth = L.thin;
        g.beginPath();
        g.moveTo(trX, Y(cs.hook + 0.15)); g.lineTo(trX, hy - 0.1 * m);
        g.arc(trX - 0.18 * m, hy - 0.1 * m, 0.18 * m, 0, Math.PI * 0.9);
        g.stroke();
        if (cs.load && cs.loadA > 0) {
          var la = cs.loadA * g.globalAlpha;
          var lw = cs.load === 1 ? 4.2 * f + 1.2 * Math.sqrt(Math.max(0, 1 - f * f)) : 1.9 * f + 1.2 * Math.sqrt(Math.max(0, 1 - f * f));
          var lh = cs.load === 1 ? 0.35 : 1.4;
          var lt = cs.hook - 1.7 + (cs.load === 1 ? 0 : 0.2);
          var lx0 = trX - lw * m / 2, lx1 = trX + lw * m / 2;
          var ga = g.globalAlpha;
          g.globalAlpha = la;
          g.strokeStyle = css(P.line, 0.5); g.lineWidth = 1;
          g.beginPath();
          g.moveTo(trX, hy); g.lineTo(lx0 + 0.2 * m, Y(lt));
          g.moveTo(trX, hy); g.lineTo(lx1 - 0.2 * m, Y(lt));
          g.stroke();
          g.fillStyle = cs.load === 1 ? P.s.slab : css(P.panel);
          g.fillRect(Math.round(lx0), Math.round(Y(lt)), Math.max(2, Math.round(lx1 - lx0)), Math.max(2, Math.round(lh * m)));
          g.globalAlpha = ga;
        }
      }
      // operator cab (on the slewing unit)
      var cabC = mx + (hw + 0.65 * m) * f;
      g.fillStyle = P.s.crane;
      g.fillRect(Math.round(cabC - 0.65 * m), Math.round(Y(top - 0.15)), Math.round(1.3 * m), Math.round(1.3 * m));
      g.fillStyle = css(P.line, 0.35);
      g.fillRect(Math.round(cabC - 0.45 * m), Math.round(Y(top - 0.4)), Math.max(1, Math.round(0.9 * m)), Math.max(1, Math.round(0.45 * m)));
      g.restore();
    }

    /* ---------------- building */

    function colSpan(x, x0, x1) {
      var a = clamp(x - 0.25, x0, x1 - 0.5);
      return [a, a + 0.5];
    }

    function drawStructure(g, t, alpha) {
      if (t < 6.4 || alpha <= 0) return;
      g.globalAlpha = alpha;
      var gs = sramp(t, 6.4, 6.95);
      if (gs > 0) {
        g.fillStyle = css(mix(P.slab, P.shade, 0.6 * sramp(t, 18.2, 23.8)));
        rectM(g, -11.6 * gs, -0.35, 11.6 * gs, 0, 0, 0);
      }
      var done = t >= F_(8) + FD;     // fully clad: the structure is hidden
      if (done) { g.globalAlpha = 1; return; }
      for (var k = 0; k <= 8; k++) {
        var Sk = S_(k);
        if (t < Sk - 0.1) break;
        var x0 = k < 8 ? -11 : PX0, x1 = k < 8 ? 11 : PX1;
        var cols = k < 8 ? AX : [PX0, 0, PX1];
        var pc = sramp(t, Sk - 0.1, Sk + 0.45);
        var y0 = LV[k], yt = LV[k + 1] - 0.3, yc = y0 + (yt - y0) * pc;
        // shoring props under the new slab
        if (pc > 0.55) {
          g.globalAlpha = alpha * 0.5 * ramp(pc, 0.55, 1);
          g.beginPath();
          for (var i = 0; i < cols.length - 1; i++) {
            for (var q = 1; q <= 3; q++) {
              var px = cols[i] + (cols[i + 1] - cols[i]) * q / 4;
              vLine(g, px, y0, yt, 0, 0, 1);
            }
          }
          g.lineWidth = 1; g.strokeStyle = P.s.concrete; g.stroke();
          g.globalAlpha = alpha;
        }
        g.fillStyle = P.s.concrete;
        for (i = 0; i < cols.length; i++) {
          var cspan = colSpan(cols[i], x0, x1);
          if (yc > y0 + 0.02) rectM(g, cspan[0], y0, cspan[1], yc, 0, 0);
        }
        var ps = sramp(t, Sk + 0.62, Sk + 0.98);
        if (ps > 0) {
          var dx = clamp(DROPS[k], x0, x1);
          g.fillStyle = P.s.slab;
          rectM(g, dx - (dx - x0) * ps, yt, dx + (x1 - dx) * ps, LV[k + 1], 0, 0);
        }
      }
      // roof plant room, delivered by the last cycle
      var pr = sramp(t, S_(9) + 0.5, S_(9) + 0.95);
      if (pr > 0) { g.fillStyle = P.s.concrete; rectM(g, 2.4, 28.6, 5.4, 28.6 + 2.0 * pr, 0, 0); }
      g.globalAlpha = 1;
    }

    function drawFacade(g, t, alpha, s) {
      if (t < F_(0) || alpha <= 0) return;
      var c = C;
      var done = t >= F_(8) + FD;
      if (done) {
        g.globalAlpha = alpha;
        g.drawImage(c.back, c.ox, c.oy);
        g.drawImage(c.front, c.ox, c.oy);
        if (s.dusk > 0) { g.globalAlpha = alpha * 0.6 * s.dusk; g.drawImage(c.shade, c.ox, c.oy); }
        drawLights(g, t, alpha, s);
        g.globalAlpha = alpha * (1 - 0.3 * s.dusk);
        g.drawImage(c.over, c.ox, c.oy);
        g.globalAlpha = 1;
        return;
      }
      for (var k = 0; k <= 8; k++) {
        var p = ramp(t, F_(k), F_(k) + FD);
        if (p <= 0) break;
        var band = c.bandRows[k];
        if (band.h <= 0) continue;
        var ww = p >= 1 ? c.bw : Math.max(1, Math.round(easeIO(p) * c.bw));
        g.globalAlpha = alpha * Math.min(1, p * 2.2);
        g.drawImage(c.back, 0, band.y, ww, band.h, c.ox, c.oy + band.y, ww, band.h);
        g.drawImage(c.front, 0, band.y, ww, band.h, c.ox, c.oy + band.y, ww, band.h);
        g.drawImage(c.over, 0, band.y, ww, band.h, c.ox, c.oy + band.y, ww, band.h);
      }
      g.globalAlpha = 1;
    }

    function drawLights(g, t, alpha, s) {
      if (t < 19 || alpha <= 0) return;
      var wins = G.windows, i, wn, lv;
      var rects = [];
      for (i = 0; i < wins.length; i++) {
        wn = wins[i];
        if (wn.type === 'lobby' || !wn.on) continue;
        lv = smooth(ramp(t, wn.tOn, wn.tOn + 0.9)) * wn.bright * alpha;
        if (lv <= 0.002) continue;
        var x0 = RX(wn.x0), y0 = RY(wn.y1), x1 = RX(wn.x1), y1 = RY(wn.y0);
        if (wn.split) {
          var xm = RX((wn.x0 + wn.x1) / 2);
          g.globalAlpha = wn.split === 1 ? lv : lv * wn.splitA;
          g.drawImage(C.win[wn.tint], x0, y0, xm - x0, y1 - y0);
          g.globalAlpha = wn.split === 2 ? lv : lv * wn.splitA;
          g.drawImage(C.win[wn.tint], xm, y0, x1 - xm, y1 - y0);
          rects.push(x0, y0, x1, y1, lv * (1 + wn.splitA) / 2);
        } else {
          g.globalAlpha = lv;
          g.drawImage(C.win[wn.tint], x0, y0, x1 - x0, y1 - y0);
          rects.push(x0, y0, x1, y1, lv);
        }
      }
      // lobby and entrance
      var e = sramp(t, 20.0, 20.9) * alpha;
      for (i = 0; i < G.lobby.length; i++) {
        wn = G.lobby[i];
        lv = sramp(t, 20.3 + i * 0.14, 21.2 + i * 0.14) * alpha * 0.58;
        if (lv <= 0.002) continue;
        var lx0 = RX(wn.x0), ly0 = RY(wn.y1), lx1 = RX(wn.x1), ly1 = RY(wn.y0);
        g.globalAlpha = lv;
        g.drawImage(C.win[1], lx0, ly0, lx1 - lx0, ly1 - ly0);
        rects.push(lx0, ly0, lx1, ly1, lv * 0.7);
      }
      // soft spill, additive
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < rects.length; i += 5) {
        var cx = (rects[i] + rects[i + 2]) / 2, cy = (rects[i + 1] + rects[i + 3]) / 2;
        var gw = (rects[i + 2] - rects[i]) * 1.9 + 6 * L.dpr, gh = (rects[i + 3] - rects[i + 1]) * 1.7 + 6 * L.dpr;
        g.globalAlpha = rects[i + 4] * 0.12;   // was .2: spill, not bloom (spec §4.4)
        g.drawImage(C.glow, cx - gw / 2, cy - gh / 2, gw, gh);
      }
      if (e > 0.002) {
        var ex = X(2.75), ew = 5.5 * L.m, eh = 1.6 * L.m;
        g.globalAlpha = e * 0.4;
        g.drawImage(C.glow, ex - ew, L.gy - eh * 0.55, ew * 2, eh * 1.1);
        g.globalAlpha = e * 0.36;
        g.drawImage(C.glow, ex - 2.2 * L.m, Y(3.25) - 0.9 * L.m, 4.4 * L.m, 3.2 * L.m);
      }
      g.globalCompositeOperation = 'source-over';
      if (e > 0.002) {
        g.globalAlpha = e;
        g.fillStyle = css(P.warmWhite);
        var dsz = Math.max(2, Math.round(0.18 * L.m));
        [1.5, 2.75, 4.0].forEach(function (xm) { g.fillRect(RX(xm) - dsz / 2, RY(3.15), dsz, Math.max(1, Math.round(dsz / 2))); });
      }
      g.globalAlpha = 1;
    }

    function drawGrid(g, a) {
      var step = L.m * 1.5;
      if (step < 13 * L.dpr) step *= 2;
      var x0 = L.bx % step, y0 = L.gy % step;
      var iBx = Math.round((L.bx - x0) / step), iGy = Math.round((L.gy - y0) / step);
      g.lineWidth = 1;
      for (var pass = 0; pass < 2; pass++) {
        g.beginPath();
        var i = 0, x, y;
        for (x = x0; x < L.w; x += step, i++) {
          if (((i - iBx) % 5 === 0) !== (pass === 1)) continue;
          var sx = snap(x, 1); g.moveTo(sx, 0); g.lineTo(sx, L.h);
        }
        i = 0;
        for (y = y0; y < L.h; y += step, i++) {
          if (((i - iGy) % 5 === 0) !== (pass === 1)) continue;
          var sy = snap(y, 1); g.moveTo(0, sy); g.lineTo(L.w, sy);
        }
        g.strokeStyle = P.s.line;
        g.globalAlpha = a * (pass === 1 ? 0.085 : 0.04);
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    /* ---------------- frame */

    function draw(t) {
      if (!L) return;
      t = ((t % DURATION) + DURATION) % DURATION;
      var s = curves(t);
      var g = ctx, w = L.w, h = L.h;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = P.s.ink;
      g.fillRect(0, 0, w, h);

      // sky
      if (s.sky > 0.002) {
        g.globalAlpha = s.sky;
        g.drawImage(C.skyDay, 0, 0, w, h);
        if (s.dusk > 0.002) {
          g.globalAlpha = s.sky * s.dusk;
          g.drawImage(C.skyDusk, 0, 0, w, h);
          var hz = Math.max(w * 0.9, 900 * L.dpr);
          g.globalAlpha = s.sky * s.dusk;
          g.drawImage(C.haze, L.bx - hz * 0.55, L.gy - h * 0.5, hz * 1.1, h * 0.5);
        }
      }
      if (s.grid > 0.002) drawGrid(g, s.grid);

      // distant city, far to near, drifting very slowly (periodic in the loop)
      var ph = Math.PI * 2 * t / DURATION;
      var fillMul = lerp(0.42, 1, Math.max(s.sky, 1 - s.outline));
      for (var li = 0; li < C.sky.length; li++) {
        var ly = C.sky[li];
        var dx = -ly.pad + Math.sin(ph + ly.phase) * ly.amp;
        var yy = L.gy - ly.h + 2;
        g.globalAlpha = fillMul;
        g.drawImage(ly.fill, dx, yy);
        if (s.outline > 0.002) { g.globalAlpha = s.outline; g.drawImage(ly.out, dx, yy); }
        if (s.cityA > 0.002) { g.globalAlpha = s.cityA; g.drawImage(ly.la, dx, yy); }
        if (s.cityB > 0.002) { g.globalAlpha = s.cityB; g.drawImage(ly.lb, dx, yy); }
      }
      g.globalAlpha = 1;

      // ground plane
      if (s.sky > 0.002) {
        g.globalAlpha = s.sky;
        g.drawImage(C.ground, 0, L.gy, w, h - L.gy);
        g.globalAlpha = 1;
      }

      // the drawing
      if (t < G.end) {
        if (s.ghost > 0.002) {
          g.globalAlpha = s.ghost;
          g.drawImage(C.bp, C.bpx, C.bpy);
          drawOps(g, null, 0, 0, s.ghost, 1);
        }
        drawOps(g, t, 0, 0, 1, 2);
      } else if (s.lines > 0.002) {
        g.globalAlpha = s.lines;
        g.drawImage(C.bp, C.bpx, C.bpy);
        drawOps(g, null, 0, 0, Math.max(s.lines, 0.35 * s.sky), 1);
      }
      g.globalAlpha = 1;

      // the building
      if (s.bld > 0.002) {
        drawStructure(g, t, s.bld);
        drawFacade(g, t, s.bld, s);
      }
      drawCrane(g, t);
      if (t < G.end) drawPens(g, t);

      // vignette
      g.globalAlpha = 1;
      g.drawImage(C.vig, 0, 0, w, h);
    }

    /* ---------------- UI: phases, toggle, events */

    var uiIdx = -1, uiP = -1, lastEmit = 0;
    function updateUI(t, force) {
      var idx = t < PHASES[1][0] ? 0 : t < PHASES[2][0] ? 1 : 2;
      var ph = PHASES[idx];
      var p = clamp((t - ph[0]) / (ph[1] - ph[0]), 0, 1);
      var pr = Math.round(p * 1000) / 1000;
      if (idx !== uiIdx || force) {
        phaseEls.forEach(function (el) {
          var i = parseInt(el.getAttribute('data-film-phase'), 10);
          el.classList.toggle('is-active', i === idx);
          el.classList.toggle('is-done', i < idx);
          if (i !== idx) el.style.setProperty('--p', i < idx ? '1' : '0');
        });
      }
      if (pr !== uiP || idx !== uiIdx || force) {
        phaseEls.forEach(function (el) {
          if (parseInt(el.getAttribute('data-film-phase'), 10) === idx) el.style.setProperty('--p', String(pr));
        });
      }
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      if (idx !== uiIdx || force || now - lastEmit >= 100) {
        lastEmit = now;
        var ev;
        try { ev = new CustomEvent('film:phase', { detail: { index: idx, progress: p }, bubbles: true }); }
        catch (e) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('film:phase', true, false, { index: idx, progress: p }); }
        canvas.dispatchEvent(ev);
      }
      uiIdx = idx; uiP = pr;
    }

    function updateToggle() {
      if (!toggleBtn) return;
      toggleBtn.setAttribute('aria-pressed', userPlaying ? 'false' : 'true');
      toggleBtn.setAttribute('data-state', userPlaying ? 'playing' : 'paused');
      // One pattern only: a constant name ("השהיית האנימציה") and aria-pressed for the state.
      if (!toggleBtn.getAttribute('aria-label')) toggleBtn.setAttribute('aria-label', STRINGS.pause);
    }

    function render(force) {
      draw(time);
      updateUI(time, force);
    }

    /* ---------------- clock */

    function running() { return userPlaying && inView && pageVisible && !destroyed; }
    function tick(now) {
      raf = 0;
      if (!running()) return;
      var dt = lastNow ? (now - lastNow) / 1000 : 0;
      lastNow = now;
      if (dt > 0.25) dt = 0.25;           // after a stall, do not jump
      time = (time + dt) % DURATION;
      render(false);
      raf = window.requestAnimationFrame(tick);
    }
    function sync() {
      if (running()) {
        if (!raf) { lastNow = 0; raf = window.requestAnimationFrame(tick); }
      } else if (raf) {
        window.cancelAnimationFrame(raf); raf = 0;
      }
    }

    /* ---------------- observers */

    function scheduleResize() {
      if (resizeRaf || destroyed) return;
      resizeRaf = window.requestAnimationFrame(function () {
        resizeRaf = 0;
        if (rebuild(false)) render(true);
      });
    }
    var ro = null, io = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(scheduleResize); ro.observe(canvas); }
    window.addEventListener('resize', scheduleResize);
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) inView = entries[i].isIntersecting;
        sync();
      }, { threshold: 0 });
      io.observe(canvas);
    }
    function onVis() { pageVisible = !document.hidden; sync(); }
    document.addEventListener('visibilitychange', onVis);
    function onToggle() { controller.toggle(); }
    if (toggleBtn) toggleBtn.addEventListener('click', onToggle);
    // Optional phase buttons ([data-film-seek="0|1|2"]): jump to the start of that phase.
    var seekEls = root ? Array.prototype.slice.call(root.querySelectorAll('[data-film-seek]')) : [];
    function onSeek(e) {
      var i = parseInt(e.currentTarget.getAttribute('data-film-seek'), 10);
      if (!PHASES[i] || destroyed) return;
      time = PHASES[i][0];
      lastNow = 0;
      render(true);
    }
    seekEls.forEach(function (el) { el.addEventListener('click', onSeek); });
    // "Reduce motion" switched on while the page is open: stop on the finished building.
    function onReduce() {
      if (destroyed || !mqReduce.matches) return;
      userPlaying = false;
      time = STILL_TIME;
      updateToggle(); sync(); render(true);
    }
    if (mqReduce) {
      if (mqReduce.addEventListener) mqReduce.addEventListener('change', onReduce);
      else if (mqReduce.addListener) mqReduce.addListener(onReduce);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { if (!destroyed && L) { rebuild(true); render(true); } });
    }

    /* ---------------- controller */

    var controller = {
      duration: DURATION,
      play: function () { userPlaying = true; updateToggle(); sync(); return controller; },
      pause: function () { userPlaying = false; updateToggle(); sync(); return controller; },
      toggle: function () { return userPlaying ? controller.pause() : controller.play(); },
      isPlaying: function () { return userPlaying; },
      renderAt: function (seconds) {
        var v = +seconds;
        if (!isFinite(v)) v = 0;
        time = ((v % DURATION) + DURATION) % DURATION;
        if (!L) rebuild(true);
        render(true);
        return controller;
      },
      destroy: function () {
        destroyed = true;
        if (raf) window.cancelAnimationFrame(raf);
        if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
        raf = resizeRaf = 0;
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        window.removeEventListener('resize', scheduleResize);
        document.removeEventListener('visibilitychange', onVis);
        if (toggleBtn) toggleBtn.removeEventListener('click', onToggle);
        seekEls.forEach(function (el) { el.removeEventListener('click', onSeek); });
        if (mqReduce) {
          if (mqReduce.removeEventListener) mqReduce.removeEventListener('change', onReduce);
          else if (mqReduce.removeListener) mqReduce.removeListener(onReduce);
        }
        if (registry) registry.delete(canvas);
        C = null;
      }
    };
    Object.defineProperty(controller, 'currentTime', { get: function () { return time; } });

    rebuild(true);
    updateToggle();
    render(true);
    sync();
    return controller;
  }

  function init(canvas, options) {
    if (!canvas || !canvas.getContext) return null;
    if (registry && registry.has(canvas)) return registry.get(canvas);
    var c = createFilm(canvas, options);
    if (c && registry) registry.set(canvas, c);
    return c;
  }

  window.HeroFilm = { init: init, duration: DURATION };

  function autoInit() {
    var list = document.querySelectorAll('canvas[data-film]');
    for (var i = 0; i < list.length; i++) init(list[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoInit);
  else autoInit();
})();
