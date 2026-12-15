// Fig. 01 — a classifier trained live on points sampled from his name.
// Model: logistic regression on a cubic B-spline basis (a smooth 2-D field), Adam, no libraries.
// The 0.5 contour of p(maheswara | x) converges into the letterforms. Visitor points are extra
// training data with a heavier weight: they bend the field, and the decoded name changes.
export function startField(app) {
  var D = app.data.hero, S = app.data.site.status, fill = app.fill;
  var root = document.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cv = document.getElementById('field');
  if (!cv) return;
  var wrap = document.getElementById('field-wrap');
  var hero = app.section;
  var ctx = cv.getContext('2d');
  var off = document.createElement('canvas'), octx = off.getContext('2d');
  var el = {
    step: document.getElementById('f-step'), loss: document.getElementById('f-loss'), acc: document.getElementById('f-acc'),
    decode: document.getElementById('decode'), identity: document.getElementById('identity'), nuser: document.getElementById('nuser'),
    verdict: document.getElementById('verdict'), undo: document.getElementById('f-undo'), reset: document.getElementById('f-reset'),
    hint: document.getElementById('fw-hint'), draw: document.getElementById('draw-toggle')
  };
  var live = document.createElement('p'); live.className = 'sr-only'; live.setAttribute('aria-live', 'polite'); wrap.parentNode.insertBefore(live, wrap.nextSibling);

  var NAME = D.name;
  var W = 0, H = 0, DPR = 1;
  var KS, GX, GY, CW, CH, NC, C, Gc, Mm, Vv, bias = 0, gbias = 0, mb = 0, vb = 0, tAdam = 0;
  var OFF16 = new Int32Array(16);
  var sN = 0, sBase, sW, sY, sWt, sumW1 = 0;
  var dots = [];                    // visible data points {x,y,c}
  var user = [];                    // visitor points {x,y,c,base,w}  (x,y normalised 0..1)
  var history = [];
  var letters = [];                 // {x0,y0,x1,y1,ch}
  var RC, RX, RY, Z, T, tgt, cellL, img;
  var wxC, ixC, wyR, iyR;
  var steps = 0, budget = 0, training = false, raf = 0, visible = true, started = false, firstDone = false;
  var lossNow = NaN, accNow = NaN, identity = 0, baseId = 0, letterIoU = [];
  var tool = '1', kb = { on: false, x: .5, y: .5 };
  var COL = {};
  var UW;   // weight of one visitor point
  var CMAX = 5;

  /* ---------------- helpers ---------------- */
  function sig(z) { return 1 / (1 + Math.exp(-z)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hexRgb(s) { s = (s || '').trim(); var m = /^#?([0-9a-f]{6})$/i.exec(s); if (!m) return [0, 0, 0]; var v = parseInt(m[1], 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
  function readColors() {
    var cs = getComputedStyle(root), dark = root.dataset.theme === 'dark';
    COL.dark = dark;
    COL.bg = hexRgb(cs.getPropertyValue('--bg')); COL.ink = hexRgb(cs.getPropertyValue('--ink'));
    COL.acc = dark ? [74, 104, 255] : hexRgb(cs.getPropertyValue('--acc'));   // field fill: deeper cobalt in dark
    COL.accS = cs.getPropertyValue('--acc').trim(); COL.inkS = cs.getPropertyValue('--ink').trim(); COL.bgS = cs.getPropertyValue('--bg').trim();
    COL.ink3S = cs.getPropertyValue('--ink-3').trim();
  }
  // uniform cubic B-spline weights; returns integer cell
  var _w = new Float64Array(4);
  function bsp(u, out) {
    var i = Math.floor(u), t = u - i, t2 = t * t, t3 = t2 * t, it = 1 - t;
    out[0] = it * it * it / 6; out[1] = (3 * t3 - 6 * t2 + 4) / 6; out[2] = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6; out[3] = t3 / 6;
    return i;
  }
  function basis(px, py, wOut) {   // px,py in css px → base index, fills 16 weights
    var ux = clamp(px / KS, 0, GX - 1e-6), uy = clamp(py / KS, 0, GY - 1e-6);
    var wx = [0, 0, 0, 0], wy = [0, 0, 0, 0];
    var ix = bsp(ux, _w); wx[0] = _w[0]; wx[1] = _w[1]; wx[2] = _w[2]; wx[3] = _w[3];
    var iy = bsp(uy, _w); wy[0] = _w[0]; wy[1] = _w[1]; wy[2] = _w[2]; wy[3] = _w[3];
    for (var b = 0; b < 4; b++) for (var a = 0; a < 4; a++) wOut[b * 4 + a] = wy[b] * wx[a];
    return iy * CW + ix;
  }

  /* ---------------- build: layout of the name, mask, samples ---------------- */
  function fontReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.race([
      document.fonts.load('800 extra-condensed 100px Archivo'),
      new Promise(function (r) { setTimeout(r, 1800); })
    ]).catch(function () {});
  }

  function layoutName(mctx) {
    var lines = W / H > 1.35 ? [NAME] : ['MAHES', 'WARA'];
    var stretchOK = 'fontStretch' in mctx;
    function setFont(sz) { mctx.font = '800 ' + sz + 'px Archivo, "Arial Narrow", sans-serif'; if (stretchOK) mctx.fontStretch = 'extra-condensed'; }
    setFont(100);
    var capH = mctx.measureText('H').actualBoundingBoxAscent || 72;
    var widest = 0; lines.forEach(function (l) { widest = Math.max(widest, mctx.measureText(l).width); });
    var sx = stretchOK ? 1 : .72;           // fallback: squeeze a normal-width face
    var fitW = (W * (lines.length > 1 ? .86 : .9)) / (widest * sx);
    var gap = .2;
    var fitH = (H * (lines.length > 1 ? .74 : .64)) / (capH * (lines.length + gap * (lines.length - 1)));
    var s = Math.min(fitW, fitH) * 100;
    setFont(s);
    capH = mctx.measureText('H').actualBoundingBoxAscent || s * .72;
    var blockH = capH * (lines.length + gap * (lines.length - 1));
    var top = (H - blockH) / 2;
    letters = [];
    mctx.fillStyle = '#000'; mctx.textBaseline = 'alphabetic';
    var blockW = 0; lines.forEach(function (l) { blockW = Math.max(blockW, mctx.measureText(l).width * sx); });
    var left = (W - blockW) / 2;
    lines.forEach(function (line, li) {
      var base = top + capH * (li + 1) + capH * gap * li;
      mctx.save(); mctx.translate(left, base); mctx.scale(sx, 1); mctx.fillText(line, 0, 0); mctx.restore();
      for (var k = 0; k < line.length; k++) {
        var a = mctx.measureText(line.slice(0, k)).width * sx, b = mctx.measureText(line.slice(0, k + 1)).width * sx;
        letters.push({ x0: left + a, x1: left + b, y0: base - capH, y1: base, ch: line[k] });
      }
    });
    return capH;
  }

  function build() {
    var r = cv.getBoundingClientRect();
    W = Math.round(r.width); H = Math.round(r.height);
    if (W < 10 || H < 10) return false;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);

    // 1. rasterise the target
    var m = document.createElement('canvas'); m.width = W; m.height = H;
    var mctx = m.getContext('2d', { willReadFrequently: true });
    var capH = layoutName(mctx);
    var mask = mctx.getImageData(0, 0, W, H).data;
    function inside(x, y) { x = x | 0; y = y | 0; if (x < 0 || y < 0 || x >= W || y >= H) return 0; return mask[(y * W + x) * 4 + 3] > 127 ? 1 : 0; }

    // 2. spline grid
    KS = clamp(Math.round(capH / 17), 6, 14);
    GX = Math.ceil(W / KS); GY = Math.ceil(H / KS); CW = GX + 3; CH = GY + 3; NC = CW * CH;
    for (var k = 0; k < 16; k++) OFF16[k] = (k >> 2) * CW + (k & 3);
    C = new Float64Array(NC); Gc = new Float64Array(NC); Mm = new Float64Array(NC); Vv = new Float64Array(NC);
    bias = 0; mb = 0; vb = 0; tAdam = 0;
    // smooth noise init: random values on a coarse lattice, bilinear onto the knots ("epoch 0")
    var rr = rng(7 + W), step4 = 5, cx = Math.ceil(CW / step4) + 2, cy = Math.ceil(CH / step4) + 2, coarse = new Float64Array(cx * cy);
    for (k = 0; k < coarse.length; k++) coarse[k] = (rr() * 2 - 1) * 3.2;
    for (var j = 0; j < CH; j++) for (var i = 0; i < CW; i++) {
      var u = i / step4, v = j / step4, i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
      C[j * CW + i] = (coarse[j0 * cx + i0] * (1 - fu) + coarse[j0 * cx + i0 + 1] * fu) * (1 - fv) + (coarse[(j0 + 1) * cx + i0] * (1 - fu) + coarse[(j0 + 1) * cx + i0 + 1] * fu) * fv - .6;
    }

    // 3. training samples: jittered lattice, balanced weights
    var SS = Math.max(KS * .5, Math.sqrt(W * H / 13000));
    var nx = Math.floor(W / SS), ny = Math.floor(H / SS), cap = nx * ny;
    sBase = new Int32Array(cap); sW = new Float32Array(cap * 16); sY = new Uint8Array(cap); sWt = new Float32Array(cap);
    var w16 = new Float64Array(16), n = 0, n1 = 0, rj = rng(3);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      var px = (i + .5 + (rj() - .5) * .8) * SS, py = (j + .5 + (rj() - .5) * .8) * SS;
      var y = inside(px, py);
      sBase[n] = basis(px, py, w16); for (k = 0; k < 16; k++) sW[n * 16 + k] = w16[k];
      sY[n] = y; n1 += y; n++;
    }
    sN = n;
    var w1 = .5 / Math.max(1, n1), w0 = .5 / Math.max(1, n - n1);
    for (k = 0; k < n; k++) sWt[k] = sY[k] ? w1 : w0;
    UW = 150 / n;   // one visitor point outweighs the ~60 of his samples under its basis functions

    // 4. visible data dots: regular lattice (what the visitor sees of the dataset)
    dots = [];
    var VS = Math.max(9, Math.round(KS * 1.05));
    var ox = (W % VS) / 2 + VS / 2, oy = (H % VS) / 2 + VS / 2;
    for (var yy = oy; yy < H; yy += VS) for (var xx = ox; xx < W; xx += VS) dots.push({ x: xx, y: yy, c: inside(xx, yy) });

    // 5. render grid + per-cell target and letter index
    RC = W > 900 ? 3 : 2.5;
    RX = Math.ceil(W / RC) + 1; RY = Math.ceil(H / RC) + 1;
    Z = new Float32Array(RX * RY); T = new Float64Array(RY * CW);
    tgt = new Uint8Array(RX * RY); cellL = new Int16Array(RX * RY).fill(-1);
    wxC = new Float64Array(RX * 4); ixC = new Int32Array(RX); wyR = new Float64Array(RY * 4); iyR = new Int32Array(RY);
    for (i = 0; i < RX; i++) { ixC[i] = bsp(clamp(i * RC / KS, 0, GX - 1e-6), _w); for (k = 0; k < 4; k++) wxC[i * 4 + k] = _w[k]; }
    for (j = 0; j < RY; j++) { iyR[j] = bsp(clamp(j * RC / KS, 0, GY - 1e-6), _w); for (k = 0; k < 4; k++) wyR[j * 4 + k] = _w[k]; }
    for (j = 0; j < RY; j++) for (i = 0; i < RX; i++) {
      var X0 = i * RC, Y0 = j * RC, id = j * RX + i;
      tgt[id] = inside(X0, Y0);
      for (var L = 0; L < letters.length; L++) {
        var lt = letters[L], padX = KS * .6, padY = KS * 1.2;
        if (X0 >= lt.x0 - padX * .2 && X0 < lt.x1 + padX * .2 && Y0 >= lt.y0 - padY && Y0 < lt.y1 + padY) { cellL[id] = L; }
      }
    }
    off.width = RX; off.height = RY; img = octx.createImageData(RX, RY);
    letterIoU = letters.map(function () { return 0; });
    // re-basis visitor points for the new grid
    user.forEach(rebase);
    return true;
  }
  // a visitor point is a small disc: its centre plus six samples around it (radius ~1.1 knots)
  var DISC = [[0, 0]]; for (var dk = 0; dk < 6; dk++) DISC.push([Math.cos(dk * Math.PI / 3), Math.sin(dk * Math.PI / 3)]);
  function rebase(p) {
    p.bases = p.bases || new Int32Array(7); p.w = p.w || new Float32Array(7 * 16);
    var t = new Float64Array(16), rad = KS * 1.1;
    for (var s = 0; s < 7; s++) {
      p.bases[s] = basis(p.x * W + DISC[s][0] * rad, p.y * H + DISC[s][1] * rad, t);
      for (var k = 0; k < 16; k++) p.w[s * 16 + k] = t[k];
    }
  }

  /* ---------------- training ---------------- */
  function trainStep(lr) {
    Gc.fill(0); gbias = 0;
    var loss = 0, ok = 0, k, n, b, z, p, e, wt;
    for (n = 0; n < sN; n++) {
      b = sBase[n]; z = bias;
      var o = n * 16;
      for (k = 0; k < 16; k++) z += sW[o + k] * C[b + OFF16[k]];
      p = 1 / (1 + Math.exp(-z)); wt = sWt[n];
      if (sY[n]) { loss -= wt * Math.log(p + 1e-9); if (p >= .5) ok++; } else { loss -= wt * Math.log(1 - p + 1e-9); if (p < .5) ok++; }
      e = (p - sY[n]) * wt; gbias += e;
      for (k = 0; k < 16; k++) Gc[b + OFF16[k]] += e * sW[o + k];
    }
    for (n = 0; n < user.length; n++) {
      var U = user[n];
      for (var s = 0; s < 7; s++) {
        b = U.bases[s]; z = bias; var so = s * 16;
        for (k = 0; k < 16; k++) z += U.w[so + k] * C[b + OFF16[k]];
        p = 1 / (1 + Math.exp(-z)); e = (p - U.c) * UW; gbias += e;
        for (k = 0; k < 16; k++) Gc[b + OFF16[k]] += e * U.w[so + k];
      }
    }
    var norm = 1 + user.length * 7 * UW, lam = 2e-5;
    tAdam++;
    var b1 = .9, b2 = .99, c1 = 1 - Math.pow(b1, tAdam), c2 = 1 - Math.pow(b2, tAdam), g;
    for (k = 0; k < NC; k++) {
      g = Gc[k] / norm * 400 + lam * C[k];
      Mm[k] = b1 * Mm[k] + (1 - b1) * g; Vv[k] = b2 * Vv[k] + (1 - b2) * g * g;
      C[k] -= lr * (Mm[k] / c1) / (Math.sqrt(Vv[k] / c2) + 1e-6);
      if (C[k] > CMAX) C[k] = CMAX; else if (C[k] < -CMAX) C[k] = -CMAX;   // bounded weights: confident, but still teachable
    }
    g = gbias / norm;
    mb = b1 * mb + (1 - b1) * g; vb = b2 * vb + (1 - b2) * g * g; bias -= lr * (mb / c1) / (Math.sqrt(vb / c2) + 1e-6);
    steps++;
    lossNow = loss; accNow = ok / sN;
  }

  /* ---------------- field evaluation ---------------- */
  function evalField() {
    var i, j, k, a;
    for (j = 0; j < RY; j++) {
      var iy = iyR[j], w0 = wyR[j * 4], w1 = wyR[j * 4 + 1], w2 = wyR[j * 4 + 2], w3 = wyR[j * 4 + 3], o = j * CW;
      var r0 = iy * CW, r1 = r0 + CW, r2 = r1 + CW, r3 = r2 + CW;
      for (k = 0; k < CW; k++) T[o + k] = w0 * C[r0 + k] + w1 * C[r1 + k] + w2 * C[r2 + k] + w3 * C[r3 + k];
    }
    var inter = 0, uni = 0, LI = new Float64Array(letters.length * 2);
    for (j = 0; j < RY; j++) {
      var to = j * CW, zo = j * RX;
      for (i = 0; i < RX; i++) {
        a = ixC[i]; var q = i * 4;
        var z = bias + wxC[q] * T[to + a] + wxC[q + 1] * T[to + a + 1] + wxC[q + 2] * T[to + a + 2] + wxC[q + 3] * T[to + a + 3];
        Z[zo + i] = z;
        var pr = z > 0 ? 1 : 0, tg = tgt[zo + i];
        if (pr && tg) inter++; if (pr || tg) uni++;
        var L = cellL[zo + i];
        if (L >= 0) { if (pr && tg) LI[L * 2]++; if (pr || tg) LI[L * 2 + 1]++; }
      }
    }
    identity = uni ? inter / uni : 0;
    for (k = 0; k < letters.length; k++) letterIoU[k] = LI[k * 2 + 1] ? LI[k * 2] / LI[k * 2 + 1] : 0;
  }

  /* ---------------- drawing ---------------- */
  function contour(level, cs) {
    var nx = RX;
    ctx.beginPath();
    for (var j = 0; j < RY - 1; j++) for (var i = 0; i < RX - 1; i++) {
      var a = Z[j * nx + i] - level, b = Z[j * nx + i + 1] - level, c = Z[(j + 1) * nx + i + 1] - level, d = Z[(j + 1) * nx + i] - level;
      if ((a > 0) === (b > 0) && (b > 0) === (c > 0) && (c > 0) === (d > 0)) continue;
      var x0 = i * cs, y0 = j * cs, P = [];
      if ((a > 0) !== (b > 0)) P.push(x0 + cs * a / (a - b), y0);
      if ((b > 0) !== (c > 0)) P.push(x0 + cs, y0 + cs * b / (b - c));
      if ((d > 0) !== (c > 0)) P.push(x0 + cs * d / (d - c), y0 + cs);
      if ((a > 0) !== (d > 0)) P.push(x0, y0 + cs * a / (a - d));
      for (var k = 0; k + 3 < P.length; k += 4) { ctx.moveTo(P[k], P[k + 1]); ctx.lineTo(P[k + 2], P[k + 3]); }
    }
    ctx.stroke();
  }

  function draw() {
    if (!W || !Z) return;
    evalField();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // field image
    var d = img.data, bg = COL.bg, ac = COL.acc, ink = COL.ink, dark = COL.dark, n = RX * RY;
    var posMax = dark ? .9 : .94, negMax = dark ? .06 : .05;
    for (var q = 0; q < n; q++) {
      var p = 1 / (1 + Math.exp(-Z[q])), o = q * 4, a, c;
      if (p >= .5) { a = Math.pow(Math.min(1, (p - .5) * 2), .75) * posMax; c = ac; } else { a = (.5 - p) * 2 * negMax; c = ink; }
      d[o] = bg[0] + (c[0] - bg[0]) * a; d[o + 1] = bg[1] + (c[1] - bg[1]) * a; d[o + 2] = bg[2] + (c[2] - bg[2]) * a; d[o + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, RX, RY, 0, 0, RX * RC, RY * RC);

    // ruler ticks along the edges + faint grid
    ctx.strokeStyle = 'rgba(' + ink.join(',') + ',' + (dark ? .1 : .09) + ')'; ctx.lineWidth = 1;
    ctx.beginPath();
    var G = 96;
    for (var gx = G; gx < W; gx += G) { ctx.moveTo(Math.round(gx) + .5, 0); ctx.lineTo(Math.round(gx) + .5, H); }
    for (var gy = G; gy < H; gy += G) { ctx.moveTo(0, Math.round(gy) + .5); ctx.lineTo(W, Math.round(gy) + .5); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(' + ink.join(',') + ',.35)';
    ctx.beginPath();
    for (gx = 24; gx < W; gx += 24) { var tl = gx % G === 0 ? 9 : 5; ctx.moveTo(Math.round(gx) + .5, H); ctx.lineTo(Math.round(gx) + .5, H - tl); }
    for (gy = 24; gy < H; gy += 24) { tl = gy % G === 0 ? 9 : 5; ctx.moveTo(0, Math.round(gy) + .5); ctx.lineTo(tl, Math.round(gy) + .5); }
    ctx.stroke();

    // data dots — coloured by label AND by whether the model currently gets them right
    var r = W > 700 ? 1.1 : .9;
    var groups = [[], [], [], []]; // 0: label1 correct, 1: label1 wrong, 2: label0 correct, 3: label0 wrong
    for (var k = 0; k < dots.length; k++) {
      var D = dots[k], zi = Z[Math.min(RY - 1, Math.round(D.y / RC)) * RX + Math.min(RX - 1, Math.round(D.x / RC))], pr = zi > 0;
      groups[D.c ? (pr ? 0 : 1) : (pr ? 3 : 2)].push(D);
    }
    var fills = [
      'rgba(' + bg.join(',') + ',' + (dark ? .42 : .55) + ')',
      COL.accS,
      'rgba(' + ink.join(',') + ',' + (dark ? .2 : .2) + ')',
      COL.inkS
    ];
    for (var gi = 0; gi < 4; gi++) {
      var arr = groups[gi]; if (!arr.length) continue;
      ctx.fillStyle = fills[gi]; ctx.beginPath();
      var rr = gi === 1 || gi === 3 ? r * 1.6 : r;
      for (k = 0; k < arr.length; k++) ctx.rect(arr[k].x - rr, arr[k].y - rr, rr * 2, rr * 2);
      ctx.fill();
    }

    // contours: 25% / 75% dashed, 50% solid
    ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(' + ink.join(',') + ',' + (dark ? .38 : .34) + ')';
    contour(Math.log(3), RC); contour(-Math.log(3), RC);
    ctx.setLineDash([]); ctx.lineWidth = W > 700 ? 1.6 : 1.3; ctx.strokeStyle = COL.inkS;
    contour(0, RC);

    // visitor points
    for (k = 0; k < user.length; k++) {
      var U = user[k], ux = U.x * W, uy = U.y * H;
      var zz = Z[Math.min(RY - 1, Math.round(uy / RC)) * RX + Math.min(RX - 1, Math.round(ux / RC))];
      if ((zz > 0 ? 1 : 0) !== U.c) {
        ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.strokeStyle = COL.inkS;
        ctx.beginPath(); ctx.arc(ux, uy, 12, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.lineWidth = 2; ctx.strokeStyle = COL.bgS;
      ctx.lineWidth = 1.5;
      if (U.c) { ctx.fillStyle = COL.accS; ctx.beginPath(); ctx.arc(ux, uy, 5, 0, 6.2832); ctx.fill(); ctx.stroke(); }
      else { ctx.fillStyle = COL.inkS; ctx.beginPath(); ctx.rect(ux - 4.5, uy - 4.5, 9, 9); ctx.fill(); ctx.stroke(); }
    }
    if (dragIdx >= 0 && user[dragIdx]) { ctx.lineWidth = 1.5; ctx.strokeStyle = COL.accS; ctx.beginPath(); ctx.arc(user[dragIdx].x * W, user[dragIdx].y * H, 16, 0, 6.2832); ctx.stroke(); }
    // keyboard cursor
    if (kb.on && document.activeElement === cv) {
      var cx = kb.x * W, cy = kb.y * H;
      ctx.strokeStyle = COL.accS; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 6.2832); ctx.moveTo(cx - 22, cy); ctx.lineTo(cx - 8, cy); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 22, cy);
      ctx.moveTo(cx, cy - 22); ctx.lineTo(cx, cy - 8); ctx.moveTo(cx, cy + 8); ctx.lineTo(cx, cy + 22); ctx.stroke();
    }
    readout();
  }

  /* ---------------- readouts ---------------- */
  var lastDecode = '';
  function readout() {
    el.step.textContent = steps.toLocaleString('en-US');
    el.loss.textContent = isNaN(lossNow) ? '—' : lossNow.toFixed(3);
    el.acc.textContent = isNaN(accNow) ? '—' : (accNow * 100).toFixed(1) + '%';
    el.identity.textContent = steps ? identity.toFixed(3) : '—';
    el.nuser.textContent = user.length;
    var html = '', said = '';
    for (var i = 0; i < letters.length; i++) {
      var v = steps ? letterIoU[i] : 0, ch = letters[i].ch;
      if (v >= .8) { html += '<span>' + ch + '</span>'; said += ch; }
      else if (v >= .6) { html += '<span class="lo">' + ch + '</span>'; said += ch.toLowerCase(); }
      else { html += '<span class="q">?</span>'; said += '?'; }
    }
    if (html !== lastDecode) { el.decode.innerHTML = html; lastDecode = html; el.decode.setAttribute('aria-label', fill(D.predictAria, { said: said })); }
    cv.dataset.steps = steps; cv.dataset.identity = identity.toFixed(3); cv.dataset.user = user.length; cv.dataset.said = said;
  }
  function verdict() {
    var n = user.length, s;
    var V = D.verdict;
    if (!firstDone) s = V.training;
    else if (!n) s = fill(V.converged, { n: sN.toLocaleString('en-US') });
    var rel = baseId ? identity / baseId : identity;
    if (!firstDone || !n) {}
    else if (rel >= .975) s = fill(V.still, { n: n, points: n > 1 ? V.points : V.point });
    else if (rel >= .86) s = fill(V.mostly, { n: n });
    else s = V.outvoted;
    if (el.verdict.textContent !== s) el.verdict.textContent = s;
    return s;
  }
  function announce() { live.textContent = fill(D.announce, { said: cv.dataset.said || '', id: identity.toFixed(2), verdict: verdict() }); }

  /* ---------------- loop ---------------- */
  // time-based schedule so the show lasts the same on a 60 Hz laptop and a 120 Hz phone
  var RATE_FIRST = 95, LR_FIRST = .016, RATE_EDIT = 300, LR_EDIT = .09, runT0 = 0, runSteps = 0;
  function tick(now) {
    raf = 0;
    if (!training) return;
    if (!runT0) runT0 = now;
    var rate = firstDone ? RATE_EDIT : RATE_FIRST, lr = firstDone ? LR_EDIT : LR_FIRST;
    var want = Math.min(8, Math.floor((now - runT0) / 1000 * rate) - runSteps);
    for (var i = 0; i < want && budget > 0; i++) { trainStep(lr); budget--; runSteps++; }
    draw();
    if (!firstDone && steps > 60 && identity > .8) revealHero();
    if (budget <= 0) { training = false; onConverged(); }
    else if (visible) raf = requestAnimationFrame(tick);
  }
  function run(n) {
    if (!training) { runT0 = 0; runSteps = 0; }
    budget = Math.max(budget, n); training = true;
    if (reduceMQ.matches) { while (budget > 0) { trainStep(firstDone ? LR_EDIT : LR_FIRST); budget--; } training = false; draw(); onConverged(); return; }
    if (!raf && visible) raf = requestAnimationFrame(tick);
  }
  function onConverged() {
    if (!firstDone) { firstDone = true; revealHero(); showHint(); }
    if (!user.length) baseId = identity;
    verdict(); announce();
    app.emit('field:converged', {});
  }
  var revealed = false;
  function revealHero() { if (revealed) return; revealed = true; hero.classList.add('shown'); }
  var hintT = 0;
  function showHint() {
    if (user.length) return;
    el.hint.classList.add('show');
    clearTimeout(hintT); hintT = setTimeout(function () { el.hint.classList.remove('show'); }, 5200);
  }

  /* ---------------- edits ---------------- */
  function snapshot() { history.push(user.map(function (u) { return { x: u.x, y: u.y, c: u.c }; })); if (history.length > 40) history.shift(); el.undo.disabled = false; }
  function changed() { el.hint.classList.remove('show'); verdict(); run(firstDone ? 200 : 120); if (!training) draw(); }
  function addPoint(x, y, c) {
    if (user.length >= 400) return;
    var p = { x: clamp(x, .005, .995), y: clamp(y, .005, .995), c: c }; rebase(p); user.push(p);
  }
  function eraseNear(x, y, rad) {
    var before = user.length;
    user = user.filter(function (u) { return Math.hypot((u.x - x) * W, (u.y - y) * H) > rad; });
    return before !== user.length;
  }
  el.undo.addEventListener('click', function () {
    if (!history.length) return;
    user = history.pop().map(function (u) { rebase(u); return u; });
    el.undo.disabled = !history.length; changed();
  });
  el.reset.addEventListener('click', function () {
    if (user.length) snapshot();
    user = []; changed();
  });

  /* ---------------- pointer ---------------- */
  var dragIdx = -1, painting = false, lastPaint = null, downAt = null, pendingTap = false, moved = false;
  function pos(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, px: e.clientX - r.left, py: e.clientY - r.top }; }
  function hit(p, rad) { var best = -1, bd = rad; for (var i = 0; i < user.length; i++) { var dd = Math.hypot(user[i].x * W - p.px, user[i].y * H - p.py); if (dd < bd) { bd = dd; best = i; } } return best; }
  function drawing() { return wrap.classList.contains('drawing'); }

  cv.addEventListener('pointerdown', function (e) {
    if (e.button > 0 || !sN) return;
    kb.on = false;
    var p = pos(e), touch = e.pointerType !== 'mouse';
    downAt = p; moved = false;
    if (touch && !drawing()) { pendingTap = true; return; }      // phone: wait for a clean tap; let the page scroll
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    snapshot();
    if (tool === 'erase') { painting = true; if (eraseNear(p.x, p.y, 26)) changed(); return; }
    var i = hit(p, touch ? 22 : 13);
    if (i >= 0 && !touch) { dragIdx = i; cv.style.cursor = 'grabbing'; draw(); return; }
    addPoint(p.x, p.y, +tool); painting = true; lastPaint = p; changed();
  });
  cv.addEventListener('pointermove', function (e) {
    var p = pos(e);
    if (pendingTap && downAt && Math.hypot(p.px - downAt.px, p.py - downAt.py) > 10) pendingTap = false;
    if (dragIdx >= 0) { user[dragIdx].x = clamp(p.x, .005, .995); user[dragIdx].y = clamp(p.y, .005, .995); rebase(user[dragIdx]); changed(); return; }
    if (painting) {
      if (tool === 'erase') { if (eraseNear(p.x, p.y, 26)) changed(); return; }
      if (lastPaint && Math.hypot(p.px - lastPaint.px, p.py - lastPaint.py) >= 18) { addPoint(p.x, p.y, +tool); lastPaint = p; changed(); }
      return;
    }
    if (e.pointerType === 'mouse') cv.style.cursor = tool === 'erase' ? 'cell' : hit(p, 13) >= 0 ? 'grab' : 'crosshair';
  });
  function end(e) {
    if (pendingTap && e && e.type === 'pointerup') {
      var p = pos(e); snapshot();
      if (tool === 'erase') { if (!eraseNear(p.x, p.y, 30)) history.pop(); }
      else {
        var i = hit(p, 24);
        if (i >= 0) user.splice(i, 1);           // tap your own point to remove it
        else addPoint(p.x, p.y, +tool);
      }
      el.undo.disabled = !history.length; changed();
    }
    pendingTap = false;
    if (dragIdx >= 0) { dragIdx = -1; cv.style.cursor = 'grab'; draw(); }
    painting = false; lastPaint = null;
  }
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', function () { pendingTap = false; end(); });

  /* ---------------- keyboard ---------------- */
  cv.addEventListener('keydown', function (e) {
    var k = e.key, d = e.shiftKey ? .006 : .025, used = true;
    if (k === 'ArrowLeft') kb.x = clamp(kb.x - d, .01, .99);
    else if (k === 'ArrowRight') kb.x = clamp(kb.x + d, .01, .99);
    else if (k === 'ArrowUp') kb.y = clamp(kb.y - d * W / H, .01, .99);
    else if (k === 'ArrowDown') kb.y = clamp(kb.y + d * W / H, .01, .99);
    else if (k === 'Enter' || k === ' ') {
      snapshot();
      if (tool === 'erase') { if (!eraseNear(kb.x, kb.y, 30)) history.pop(); } else addPoint(kb.x, kb.y, +tool);
      el.undo.disabled = !history.length; changed();
    }
    else if (k === 'x' || k === 'X') { setTool(tool === '1' ? '0' : '1'); }
    else if (k === 'Backspace' || k === 'Delete') { el.undo.click(); }
    else used = false;
    if (used) { e.preventDefault(); kb.on = true; draw(); }
  });
  cv.addEventListener('focus', function () { kb.on = true; draw(); });
  cv.addEventListener('blur', function () { kb.on = false; draw(); });

  /* ---------------- tools ---------------- */
  var toolBtns = document.querySelectorAll('[data-tool]');
  function setTool(t) { tool = t; toolBtns.forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.tool === t)); b.tabIndex = b.dataset.tool === t ? 0 : -1; }); }
  toolBtns.forEach(function (b) {
    b.addEventListener('click', function () { setTool(b.dataset.tool); });
    b.addEventListener('keydown', function (e) {
      var list = Array.prototype.slice.call(toolBtns), i = list.indexOf(b);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); var nb = list[(i + 1) % list.length]; setTool(nb.dataset.tool); nb.focus(); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); nb = list[(i + list.length - 1) % list.length]; setTool(nb.dataset.tool); nb.focus(); }
    });
  });
  setTool('1');
  if (el.draw) el.draw.addEventListener('click', function () {
    var on = !drawing(); wrap.classList.toggle('drawing', on); el.draw.setAttribute('aria-pressed', String(on));
    el.draw.textContent = on ? D.drawOn : D.draw;
  });

  /* ---------------- lifecycle ---------------- */
  readColors();
  var built = false;
  function rebuild(keepTraining) {
    var wasFirst = firstDone;
    if (!build()) return;
    built = true;
    if (!started) { draw(); return; }
    if (wasFirst) {           // after a resize, re-fit quietly (no show)
      var sv = budget; budget = 0; training = false;
      for (var i = 0; i < 420; i++) trainStep(LR_FIRST * 1.4);
      budget = sv; draw(); if (!user.length) baseId = identity; verdict();
      if (user.length) run(120);
    } else { steps = 0; run(470); }
  }
  var lastW = 0, lastH = 0, rto = 0;
  function onResize() {
    var r = cv.getBoundingClientRect();
    if (Math.abs(r.width - lastW) < 2 && Math.abs(r.height - lastH) < 2) return;
    lastW = r.width; lastH = r.height;
    clearTimeout(rto); rto = setTimeout(function () { rebuild(true); }, built ? 180 : 0);
  }
  function start() {
    if (started) return; started = true;
    if (!built) { if (!build()) return; built = true; }
    run(470);
  }

  fontReady().then(function () {
    var r = cv.getBoundingClientRect(); lastW = r.width; lastH = r.height;
    if (build()) { built = true; draw(); }
    if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(cv); else window.addEventListener('resize', onResize);
    if (window.__loaderDone) setTimeout(start, 120);
    else document.addEventListener('loader:done', function () { setTimeout(start, 520); }, { once: true });
    setTimeout(revealHero, 6000);   // safety net: the headline never stays hidden
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible && training && !raf) raf = requestAnimationFrame(tick);
    }).observe(cv);
  }
  app.on('theme:change', function () { readColors(); if (built) draw(); });

  app.setStatus('model', function () {
    if (training) root.dataset.busy = 'model'; else if (root.dataset.busy === 'model') delete root.dataset.busy;
    if (!started || (!firstDone && !steps)) return S.modelWaiting;
    if (training) return fill(user.length ? S.modelTrainingUser : S.modelTraining, { steps: steps, n: user.length });
    return fill(S.modelDone, { id: identity.toFixed(2) });
  });
  window.TR_field = {
    // test hooks
    _state: function () { return { steps: steps, identity: identity, user: user.length, training: training, said: cv.dataset.said, firstDone: firstDone }; }
  };
}
