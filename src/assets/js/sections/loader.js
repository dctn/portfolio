// 0 Loader — a real 2-8-1 network trains on sample data ("two moons"): one mini-batch Adam step per epoch,
// 2026 epochs. The curve is the real (smoothed) mini-batch loss, so its small bumps are real too.
// It is plotted against epoch on a log scale (labelled), which spreads the descent evenly across the run;
// the playhead moves at constant speed through that axis, and the epoch counter follows it.
// Skip button + Escape. Skipped for ?noloader and reduced motion (html.no-loader is set before paint).
export default function init(ctx) {
  /* ---------- tune here ---------- */
  var DURATION_MS = 3800;        // the whole show, 0 → 2026
  var HOLD_MS = 420;             // pause on "converged" before the curtain lifts
  var LR = .006, BATCH = 24, SMOOTH = .9, LOG_C = 15;   // training + display; LOG_C bends the log axis

  var T = ctx.data.hero.loader, fill = ctx.fill, root = document.documentElement, L = ctx.section;
  var finished = false;
  function signalDone() {
    if (window.__loaderDone) return;
    window.__loaderDone = true;
    root.classList.remove('loading');
    ctx.emit('loader:done', {});
  }
  if (!L || root.classList.contains('no-loader')) { signalDone(); return; }
  root.classList.add('loading');

  /* ---------- data: two moons, seeded (sample data) ---------- */
  function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var r = rng(2026);
  function gauss() { var u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  var X = [], Y = [], NPER = 36;
  for (var i = 0; i < NPER; i++) {
    var a = Math.PI * i / (NPER - 1);
    X.push([(Math.cos(a) + gauss() * .09 - .5) / 1.6, (Math.sin(a) + gauss() * .09 - .25) / 1.05]); Y.push(0);
    X.push([(1 - Math.cos(a) + gauss() * .09 - .5) / 1.6, (.5 - Math.sin(a) + gauss() * .09 - .25) / 1.05]); Y.push(1);
  }
  var N = X.length, HN = 8, NP = HN * 4 + 1;

  /* ---------- model: 2-8-1, tanh, sigmoid, mini-batch Adam ---------- */
  var oW1 = 0, ob1 = HN * 2, oW2 = ob1 + HN, ob2 = oW2 + HN;
  var P = new Float64Array(NP);
  for (var k = 0; k < HN * 2; k++) P[oW1 + k] = gauss() * 1.1;
  for (k = 0; k < HN; k++) P[oW2 + k] = gauss() * .4;
  var G = new Float64Array(NP), M = new Float64Array(NP), V = new Float64Array(NP), t = 0, h = new Float64Array(HN), rb = rng(7);
  function forward(W, x0, x1) {
    var z = W[ob2];
    for (var j = 0; j < HN; j++) { h[j] = Math.tanh(W[oW1 + j * 2] * x0 + W[oW1 + j * 2 + 1] * x1 + W[ob1 + j]); z += W[oW2 + j] * h[j]; }
    return 1 / (1 + Math.exp(-z));
  }
  function step() {
    G.fill(0); var loss = 0;
    for (var b = 0; b < BATCH; b++) {
      var n = (rb() * N) | 0, x = X[n], p = forward(P, x[0], x[1]), e = p - Y[n];
      loss += -(Y[n] ? Math.log(p + 1e-9) : Math.log(1 - p + 1e-9));
      G[ob2] += e;
      for (var j = 0; j < HN; j++) {
        G[oW2 + j] += e * h[j];
        var dh = e * P[oW2 + j] * (1 - h[j] * h[j]);
        G[oW1 + j * 2] += dh * x[0]; G[oW1 + j * 2 + 1] += dh * x[1]; G[ob1 + j] += dh;
      }
    }
    t++;
    for (var q = 0; q < NP; q++) {
      var g = G[q] / BATCH;
      M[q] = .9 * M[q] + .1 * g; V[q] = .999 * V[q] + .001 * g * g;
      P[q] -= LR * (M[q] / (1 - Math.pow(.9, t))) / (Math.sqrt(V[q] / (1 - Math.pow(.999, t))) + 1e-8);
    }
    return loss / BATCH;
  }
  // the whole run is real and cheap (~2026 × 24 samples): train it up front, keep the loss and a weight snapshot per epoch
  var EPOCHS = +T.target || 2026, loss = new Float64Array(EPOCHS + 1), snaps = new Float32Array((EPOCHS + 1) * NP), ema = 0;
  snaps.set(P, 0);
  for (var e = 1; e <= EPOCHS; e++) { var l = step(); ema = e === 1 ? l : SMOOTH * ema + (1 - SMOOTH) * l; loss[e] = ema; snaps.set(P, e * NP); }
  loss[0] = loss[1];
  var W = new Float64Array(NP);
  function weightsAt(ep) { for (var q = 0; q < NP; q++) W[q] = snaps[ep * NP + q]; return W; }

  // log-scaled epoch axis: x ∈ [0,1]  ↔  epoch
  var LOGD = Math.log(1 + EPOCHS / LOG_C);
  var xOf = function (ep) { return Math.log(1 + ep / LOG_C) / LOGD; };
  var epOf = function (x) { return Math.round(LOG_C * (Math.exp(x * LOGD) - 1)); };

  /* ---------- drawing ---------- */
  var cvL = document.getElementById('ld-loss'), cL = cvL.getContext('2d');
  var cvF = document.getElementById('ld-field'), cF = cvF.getContext('2d');
  var numEl = document.getElementById('ld-num'), logEl = document.getElementById('ld-log'), lossEl = document.getElementById('ld-lossv');
  var y1El = L.querySelector('.ld-y1'), ticksEl = L.querySelector('.ld-ticks');
  var top = Math.ceil(Math.max.apply(null, loss) * 10) / 10;
  y1El.textContent = top.toFixed(1);
  var COL;
  function readCol() { var c = ctx.colors(); COL = { ink: c.ink, acc: c.acc, rule: c.rule2, bg: c.bg }; }
  readCol();

  // epoch ticks under the chart (log scale, so they are not evenly spaced)
  if (ticksEl) ticksEl.replaceChildren.apply(ticksEl, [10, 100, 1000, EPOCHS].map(function (v) {
    var s = document.createElement('span'); s.textContent = v; s.style.left = (xOf(v) * 100) + '%'; return s;
  }));

  var rcL;
  function sizeLoss() {
    var rc = cvL.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    cvL.width = Math.max(1, Math.round(rc.width * d)); cvL.height = Math.max(1, Math.round(rc.height * d));
    cL.setTransform(d, 0, 0, d, 0, 0); rcL = rc;
  }
  sizeLoss();

  function drawLoss(ep) {
    var w = rcL.width, hh = rcL.height;
    cL.clearRect(0, 0, w, hh);
    cL.strokeStyle = COL.rule; cL.lineWidth = 1; cL.setLineDash([2, 4]); cL.beginPath();
    for (var g = 1; g < 4; g++) { var gy = Math.round(hh * g / 4) + .5; cL.moveTo(0, gy); cL.lineTo(w, gy); }
    [10, 100, 1000].forEach(function (v) { var gx = Math.round(xOf(v) * w) + .5; cL.moveTo(gx, 0); cL.lineTo(gx, hh); });
    cL.stroke(); cL.setLineDash([]);
    var Y0 = function (v) { return hh - (v / top) * hh; };
    // one vertex per pixel column (max over epochs in that column keeps the bumps honest)
    cL.strokeStyle = COL.acc; cL.lineWidth = 2; cL.lineJoin = 'round'; cL.beginPath();
    var lastPx = -1, started = false;
    for (var i = 0; i <= ep; i++) {
      var px = xOf(i) * w;
      if (Math.floor(px) === lastPx && i !== ep) continue;
      lastPx = Math.floor(px);
      if (started) cL.lineTo(px, Y0(loss[i])); else { cL.moveTo(px, Y0(loss[i])); started = true; }
    }
    cL.stroke();
    var lx = xOf(ep) * w, ly = Y0(loss[ep]);
    cL.fillStyle = COL.acc; cL.fillRect(lx - 4, ly - 4, 8, 8);
  }

  var FR = 40;
  var fimg = cF.createImageData(FR, FR), foff = document.createElement('canvas'); foff.width = foff.height = FR;
  var focx = foff.getContext('2d');
  function hexRgb(s) { var m = /^#?([0-9a-f]{6})$/i.exec(s); if (!m) return [29, 59, 214]; var v = parseInt(m[1], 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
  function drawField(ep) {
    var w = weightsAt(ep), d = fimg.data, cA = hexRgb(COL.acc), cB = hexRgb(COL.bg), cI = hexRgb(COL.ink);
    for (var j = 0; j < FR; j++) for (var i = 0; i < FR; i++) {
      var p = forward(w, i / (FR - 1) * 2 - 1, 1 - j / (FR - 1) * 2), o = (j * FR + i) * 4, a, c;
      if (p >= .5) { a = Math.min(1, (p - .5) * 2) * .75; c = cA; } else { a = (.5 - p) * 2 * .12; c = cI; }
      d[o] = cB[0] + (c[0] - cB[0]) * a; d[o + 1] = cB[1] + (c[1] - cB[1]) * a; d[o + 2] = cB[2] + (c[2] - cB[2]) * a; d[o + 3] = 255;
    }
    focx.putImageData(fimg, 0, 0);
    var S = cvF.width;
    cF.imageSmoothingEnabled = true; cF.drawImage(foff, 0, 0, S, S);
    for (var n = 0; n < N; n++) {
      var x = (X[n][0] + 1) / 2 * S, y = (1 - (X[n][1] + 1) / 2) * S;
      if (Y[n]) { cF.fillStyle = COL.bg; cF.beginPath(); cF.arc(x, y, 3.2, 0, 6.283); cF.fill(); cF.fillStyle = COL.acc; cF.beginPath(); cF.arc(x, y, 2.2, 0, 6.283); cF.fill(); }
      else { cF.fillStyle = COL.ink; cF.fillRect(x - 2, y - 2, 4, 4); }
    }
  }

  function pad(n) { return ('000' + n).slice(-4); }
  function show(ep, frac) {
    numEl.textContent = pad(ep);
    lossEl.textContent = loss[ep].toFixed(3);
    var s = ep >= EPOCHS ? fill(T.log.done, { l: loss[ep].toFixed(3) })
      : frac > .55 ? fill(T.log.late, { e: pad(ep) })
      : frac > .12 ? fill(T.log.early, { e: pad(ep) })
      : T.log.init;
    if (logEl.textContent !== s) logEl.textContent = s;
    L.dataset.epoch = ep; L.dataset.progress = frac.toFixed(3);   // for tests
  }

  function exit() {
    if (finished) return; finished = true;
    signalDone();
    L.classList.add('out');
    setTimeout(function () { L.classList.add('gone'); }, 720);
  }
  document.getElementById('ld-skip').addEventListener('click', exit);
  document.addEventListener('keydown', function onk(ev) { if (ev.key === 'Escape') { document.removeEventListener('keydown', onk); exit(); } });

  var t0 = 0, lastEp = -1;
  function frame(now) {
    if (finished) return;
    if (!t0) t0 = now;
    var frac = Math.min(1, (now - t0) / DURATION_MS);     // constant speed along the (log) epoch axis
    var ep = frac >= 1 ? EPOCHS : epOf(frac);
    if (ep !== lastEp) { drawLoss(ep); drawField(ep); show(ep, frac); lastEp = ep; }
    if (frac < 1) requestAnimationFrame(frame);
    else setTimeout(exit, HOLD_MS);
  }
  drawLoss(0); drawField(0); show(0, 0);
  requestAnimationFrame(frame);
  window.addEventListener('resize', function () { if (!finished) { sizeLoss(); drawLoss(Math.max(0, lastEp)); } });
}
