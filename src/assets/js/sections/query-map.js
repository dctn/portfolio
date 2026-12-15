// 02 · Query the work — the canvas map. Ported from concept 5 (nearest neighbour), restyled for concept 1.
// Renders only while something changes, and never while offscreen (owner calls setVisible from onVisible).
import { expo, clamp, reduced, fill } from '../core.js';

const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';
const SERIF = '"Instrument Serif", Georgia, serif';
const SANS = '"Archivo", "Helvetica Neue", Arial, sans-serif';

export class WorkMap {
  /**
   * opts: items (with x, y, cluster, kind, primary, title), clusters ({key: {name, label:[x,y], note}}),
   * colors() → theme, ui (work.ui strings), onPick(item), onHint()
   */
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.o = Object.assign({ bounds: [-1.2, -1.18, 1.2, 1.06], pad: 26 }, opts);
    this.items = opts.items; this.ui = opts.ui;
    this.cam = { x: 0, y: 0, s: 200 }; this.fitS = 200;
    this.camAnim = null; this.probe = null; this.probeAnim = null; this.trail = [];
    this.results = []; this.resultIds = new Set(); this.hover = null; this.selected = null; this.arrive = 0; this.label = '';
    this.visible = true; this.raf = 0; this.active = false; this.ptrs = new Map(); this.down = null; this.pinch = 0;
    this.theme = opts.colors(); this.W = 0; this.H = 0; this.dpr = 1;
    if ('ResizeObserver' in window) new ResizeObserver(() => this.resize()).observe(canvas);
    this.bind(); this.resize();
  }
  setVisible(v) { this.visible = v; if (v) this.kick(); else if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; } }
  resize() {
    const r = this.c.getBoundingClientRect(); if (!r.width || !r.height) return;
    const first = !this.W;
    this.dpr = Math.min(2, devicePixelRatio || 1); this.W = r.width; this.H = r.height;
    this.c.width = Math.round(r.width * this.dpr); this.c.height = Math.round(r.height * this.dpr);
    this.fit(false, first);
  }
  region() { const p = this.o.pad; return { x: p, y: p, w: this.W - p * 2, h: this.H - p * 2 }; }
  fit(animate = true) {
    const R = this.region(), b = this.o.bounds;
    const s = Math.min(R.w / (b[2] - b[0]), R.h / (b[3] - b[1])); this.fitS = s;
    this.moveCam({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s }, animate ? 800 : 0);
  }
  moveCam(to, dur = 700) {
    if (!dur || reduced()) { Object.assign(this.cam, to); this.camAnim = null; }
    else this.camAnim = { from: { ...this.cam }, to, t0: performance.now(), dur };
    this.kick();
  }
  sx(x) { const R = this.region(); return (x - this.cam.x) * this.cam.s + R.x + R.w / 2; }
  sy(y) { const R = this.region(); return (y - this.cam.y) * this.cam.s + R.y + R.h / 2; }
  wx(px) { const R = this.region(); return (px - R.x - R.w / 2) / this.cam.s + this.cam.x; }
  wy(py) { const R = this.region(); return (py - R.y - R.h / 2) / this.cam.s + this.cam.y; }
  zoomBy(f, px, py) {
    const R = this.region(); px ??= R.x + R.w / 2; py ??= R.y + R.h / 2;
    const s = clamp(this.cam.s * f, this.fitS * .7, this.fitS * 6);
    const wx = this.wx(px), wy = this.wy(py);
    this.camAnim = null; Object.assign(this.cam, { x: wx - (px - R.x - R.w / 2) / s, y: wy - (py - R.y - R.h / 2) / s, s }); this.kick();
  }
  zoomStep(f) { this.moveCam({ x: this.cam.x, y: this.cam.y, s: clamp(this.cam.s * f, this.fitS * .7, this.fitS * 6) }, 450); }
  pan(dx, dy) { this.camAnim = null; this.cam.x -= dx / this.cam.s; this.cam.y -= dy / this.cam.s; this.kick(); }
  zoom() { return this.cam.s / this.fitS; }

  setResults(results, at, label = '') {
    this.results = results; this.resultIds = new Set(results.map((r) => r.it.id)); this.label = label;
    const from = this.probe ? { ...this.probe } : { x: at.x - .35, y: at.y + .5 };
    this.probe = { ...from };
    if (reduced()) { this.probe = { ...at }; this.arrive = performance.now() - 3000; this.probeAnim = null; this.trail = []; }
    else {
      const mx = (from.x + at.x) / 2, my = (from.y + at.y) / 2, dx = at.x - from.x, dy = at.y - from.y;
      this.probeAnim = { from, to: at, ctrl: { x: mx - dy * .35, y: my + dx * .35 }, t0: performance.now(), dur: 820 }; this.trail = [];
    }
    this.kick();
  }
  clearResults() { this.results = []; this.resultIds = new Set(); this.probe = null; this.probeAnim = null; this.trail = []; this.kick(); }
  /** true while the probe is still travelling or the neighbourhood is still drawing in */
  busy() { return !!this.probeAnim || (this.probe && performance.now() - this.arrive < 900); }
  setTheme() { this.theme = this.o.colors(); this.kick(); }
  kick() { if (!this.raf && this.visible) this.raf = requestAnimationFrame((t) => { this.raf = 0; this.frame(t); }); }

  frame(now) {
    let more = false;
    if (this.camAnim) {
      const a = this.camAnim, t = clamp((now - a.t0) / a.dur, 0, 1), e = expo(t);
      for (const k of ['x', 'y', 's']) this.cam[k] = a.from[k] + (a.to[k] - a.from[k]) * e;
      if (t >= 1) this.camAnim = null; else more = true;
    }
    if (this.probeAnim) {
      const a = this.probeAnim, t = clamp((now - a.t0) / a.dur, 0, 1), e = expo(t), u = 1 - e;
      this.probe.x = u * u * a.from.x + 2 * u * e * a.ctrl.x + e * e * a.to.x;
      this.probe.y = u * u * a.from.y + 2 * u * e * a.ctrl.y + e * e * a.to.y;
      this.trail.push({ x: this.probe.x, y: this.probe.y }); if (this.trail.length > 40) this.trail.shift();
      if (t >= 1) { this.probeAnim = null; this.arrive = now; } else more = true;
    } else if (this.trail.length) { this.trail.shift(); more = true; }
    if (this.probe && !this.probeAnim && now - this.arrive < 900) more = true;
    this.draw(now);
    if (more) this.kick();
  }

  draw(now) {
    const { ctx, dpr, W, H } = this; const T = this.theme; if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const zoom = this.zoom(), narrow = W < 600;
    // hairline grid every .25 units
    ctx.lineWidth = 1; ctx.strokeStyle = T.rule; ctx.globalAlpha = .9;
    const step = zoom > 2.4 ? .125 : .25;
    const x0 = Math.floor(this.wx(0) / step) * step, x1 = this.wx(W), y0 = Math.floor(this.wy(0) / step) * step, y1 = this.wy(H);
    ctx.beginPath();
    for (let x = x0; x <= x1; x += step) { const p = Math.round(this.sx(x)) + .5; ctx.moveTo(p, 0); ctx.lineTo(p, H); }
    for (let y = y0; y <= y1; y += step) { const p = Math.round(this.sy(y)) + .5; ctx.moveTo(0, p); ctx.lineTo(W, p); }
    ctx.stroke(); ctx.globalAlpha = 1;
    // origin cross
    ctx.strokeStyle = T.ink3; ctx.beginPath();
    const ox = this.sx(0), oy = this.sy(0); ctx.moveTo(ox - 5, oy); ctx.lineTo(ox + 5, oy); ctx.moveTo(ox, oy - 5); ctx.lineTo(ox, oy + 5); ctx.stroke();

    const has = this.results.length > 0;
    // cluster names (serif italic) and captions; boxes kept so item labels avoid them
    const capBoxes = [];
    for (const [k, c] of Object.entries(this.o.clusters)) {
      if (!c.label) continue;
      const x = this.sx(c.label[0]), y = this.sy(c.label[1]);
      if (x < -200 || x > W + 200 || y < -60 || y > H + 60) continue;
      ctx.globalAlpha = has ? .55 : 1;
      const size = clamp(18 + 8 * Math.sqrt(zoom), 18, 46);
      ctx.font = `italic 400 ${size}px ${SERIF}`; ctx.fillStyle = T.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(c.name, x, y);
      const nw = ctx.measureText(c.name).width; capBoxes.push({ x: x - nw / 2, y: y - size * .8, w: nw, h: size * .9 });
      if (!narrow) {
        ctx.font = `400 10px ${MONO}`; ctx.fillStyle = T.ink3;
        const cap = fill(this.ui.clusterCap, { n: this.items.filter((i) => i.cluster === k).length, note: c.note });
        const cw = ctx.measureText(cap).width; ctx.fillText(cap, x, y + 15); capBoxes.push({ x: x - cw / 2, y: y + 6, w: cw, h: 13 });
      }
      ctx.globalAlpha = 1;
    }
    // probe trail
    const P = this.probe; const arriveT = this.probeAnim ? 0 : clamp((now - this.arrive) / 700, 0, 1);
    if (this.trail.length > 1) {
      ctx.strokeStyle = T.acc; ctx.lineWidth = 1;
      for (let i = 1; i < this.trail.length; i++) {
        ctx.globalAlpha = i / this.trail.length * .5; ctx.beginPath();
        ctx.moveTo(this.sx(this.trail[i - 1].x), this.sy(this.trail[i - 1].y)); ctx.lineTo(this.sx(this.trail[i].x), this.sy(this.trail[i].y)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // neighbourhood ball + lines to the k nearest
    if (P && has) {
      const px = this.sx(P.x), py = this.sy(P.y), e = expo(arriveT), max = this.results[0].s || 1;
      let far = 0; for (const r of this.results) far = Math.max(far, Math.hypot(this.sx(r.it.x) - px, this.sy(r.it.y) - py));
      if (arriveT > 0) {
        ctx.setLineDash([2, 4]); ctx.strokeStyle = T.ink3; ctx.lineWidth = 1; ctx.globalAlpha = .9 * e;
        ctx.beginPath(); ctx.arc(px, py, far * e + 4, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        if (!narrow) { ctx.font = `400 10px ${MONO}`; ctx.fillStyle = T.ink2; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(fill(this.ui.kNearest, { k: this.results.length }), px, py + far * e + 18); }
        ctx.globalAlpha = 1;
      }
      this.results.forEach((r, i) => {
        const t = clamp(arriveT * 1.6 - i * .12, 0, 1); if (t <= 0) return; const ee = expo(t);
        const x = this.sx(r.it.x), y = this.sy(r.it.y);
        ctx.strokeStyle = T.acc; ctx.lineWidth = i === 0 ? 1.6 : 1; ctx.globalAlpha = .35 + .65 * (r.s / max);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (x - px) * ee, py + (y - py) * ee); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }
    // points: work ●, service ◆, tool □, record ◎
    const labels = [];
    const sorted = [...this.items].sort((a, b) => (this.resultIds.has(a.id) ? 1 : 0) - (this.resultIds.has(b.id) ? 1 : 0));
    for (const it of sorted) {
      const x = this.sx(it.x), y = this.sy(it.y); if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
      const hit = this.resultIds.has(it.id), hov = this.hover === it, sel = this.selected === it.id;
      ctx.globalAlpha = has && !hit && !hov && !sel ? .45 : 1;
      const r = (it.primary ? 4 : 3.2) * clamp(Math.pow(zoom, .35), 1, 1.6) + (hov ? 1.5 : 0);
      ctx.fillStyle = T.ink; ctx.strokeStyle = T.ink; ctx.lineWidth = 1.2;
      if (it.kind === 'service') { ctx.beginPath(); ctx.moveTo(x, y - r - 1); ctx.lineTo(x + r + 1, y); ctx.lineTo(x, y + r + 1); ctx.lineTo(x - r - 1, y); ctx.closePath(); ctx.fill(); }
      else if (it.kind === 'tool') ctx.strokeRect(x - r + .5, y - r + .5, r * 2 - 1, r * 2 - 1);
      else if (it.kind === 'record') { ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
      if (hit || sel) { ctx.strokeStyle = T.acc; ctx.lineWidth = sel ? 2 : 1.5; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, r + 6, 0, 7); ctx.stroke(); }
      const show = hit || hov || sel || it.primary || zoom > 1.7;
      if (show) labels.push({ it, x, y, r, hit: hit ? 1 : 0, hov: hov ? 1 : 0, sel: sel ? 1 : 0 });
      ctx.globalAlpha = 1;
    }
    // labels with greedy collision avoidance (hovered, then results, then selected, then primary)
    labels.sort((a, b) => (b.hov - a.hov) || (b.hit - a.hit) || (b.sel - a.sel) || ((b.it.primary ? 1 : 0) - (a.it.primary ? 1 : 0)));
    const placed = [...capBoxes]; ctx.textBaseline = 'middle';
    const fs = narrow ? 11 : 12;
    for (const L of labels) {
      const res = this.results.find((r) => r.it.id === L.it.id), score = res ? res.s.toFixed(2) : null;
      ctx.font = `500 ${fs}px ${SANS}`; const title = L.it.title; const tw = ctx.measureText(title).width;
      ctx.font = `600 10.5px ${MONO}`; const sw = score ? ctx.measureText(score).width + 10 : 0;
      const w = tw + sw + (score ? 6 : 0), h = 18;
      const hitsAny = (q) => placed.some((p) => !(q.x > p.x + p.w || q.x + q.w < p.x || q.y > p.y + p.h || q.y + q.h < p.y));
      const cands = [[L.x + L.r + 9, L.y - h / 2], [L.x - L.r - 9 - w, L.y - h / 2], [L.x - w / 2, L.y - L.r - 8 - h], [L.x - w / 2, L.y + L.r + 8], [L.x + L.r + 6, L.y - h - 6], [L.x + L.r + 6, L.y + 6]]
        .filter(([x]) => x > 2 && x + w < W - 2);
      let pick = cands.find(([x, y]) => !hitsAny({ x: x - 2, y: y - 1, w: w + 4, h: h + 2 }));
      if (!pick) { if (!L.hov && !L.hit && !L.sel) continue; pick = cands[0] || [L.x + L.r + 9, L.y - h / 2]; }
      const [lx, ly] = pick; const rect = { x: lx - 2, y: ly - 1, w: w + 4, h: h + 2 }; placed.push(rect);
      const faint = has && !L.hit && !L.hov && !L.sel; const ga = faint ? .5 : 1;
      ctx.globalAlpha = ga * .85; ctx.fillStyle = T.bg3; ctx.fillRect(rect.x, rect.y, rect.w, rect.h); ctx.globalAlpha = ga;
      let cx = lx;
      if (score) {
        ctx.fillStyle = T.acc; ctx.fillRect(cx, ly + 1, sw, h - 2);
        ctx.fillStyle = T.accInk; ctx.font = `600 10.5px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText(score, cx + 5, ly + h / 2 + .5);
        cx += sw + 6;
      }
      ctx.fillStyle = L.hit || L.hov || L.sel ? T.ink : T.ink2; ctx.font = `500 ${fs}px ${SANS}`; ctx.textAlign = 'left';
      ctx.fillText(title, cx, ly + h / 2 + .5);
    }
    ctx.globalAlpha = 1;
    // the probe itself
    if (P) {
      const px = this.sx(P.x), py = this.sy(P.y);
      ctx.strokeStyle = T.acc; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(px - 16, py); ctx.lineTo(px - 7, py); ctx.moveTo(px + 7, py); ctx.lineTo(px + 16, py);
      ctx.moveTo(px, py - 16); ctx.lineTo(px, py - 7); ctx.moveTo(px, py + 7); ctx.lineTo(px, py + 16); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fillStyle = T.acc; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = T.bg3; ctx.stroke();
      if (this.label) {
        ctx.font = `500 11px ${MONO}`; const t = fill(this.ui.probeLabel, { q: this.label.length > 26 ? this.label.slice(0, 25) + '…' : this.label });
        const w = ctx.measureText(t).width;
        const cand = [[px + 12, py + 26], [px - 12 - w, py + 26], [px + 12, py - 26], [px - 12 - w, py - 26], [px - w / 2, py + 44], [px - w / 2, py - 44]];
        const ok = ([x, y]) => x > 4 && x + w < W - 4 && !placed.some((p) => !(x - 4 > p.x + p.w || x + w + 4 < p.x || y - 9 > p.y + p.h || y + 9 < p.y));
        const [lx, ly] = cand.find(ok) || cand[0];
        ctx.fillStyle = T.bg3; ctx.globalAlpha = .9; ctx.fillRect(lx - 4, ly - 9, w + 8, 18); ctx.globalAlpha = 1;
        ctx.fillStyle = T.acc; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, lx, ly);
      }
    }
  }

  hit(px, py, tol = 16) {
    let best = null, bd = tol;
    for (const it of this.items) { const d = Math.hypot(this.sx(it.x) - px, this.sy(it.y) - py); if (d < bd) { bd = d; best = it; } }
    return best;
  }
  bind() {
    const c = this.c;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', (e) => {
      this.active = true; this.ptrs.set(e.pointerId, pos(e)); this.down = { p: pos(e), moved: 0, type: e.pointerType };
      if (this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
      if (e.pointerType === 'mouse') { try { c.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } }
    });
    c.addEventListener('pointermove', (e) => {
      const p = pos(e);
      if (this.ptrs.has(e.pointerId)) {
        const prev = this.ptrs.get(e.pointerId); this.ptrs.set(e.pointerId, p);
        if (this.ptrs.size === 2) {
          const [a, b] = [...this.ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (this.pinch) this.zoomBy(d / this.pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          this.pinch = d; if (this.down) this.down.moved = 99; return;
        }
        if (this.down && (e.pointerType !== 'mouse' || (e.buttons & 1))) {
          const dx = p[0] - prev[0], dy = p[1] - prev[1]; this.down.moved += Math.abs(dx) + Math.abs(dy);
          if (this.down.moved > 4 && e.pointerType === 'mouse') { this.pan(dx, dy); c.classList.add('dragging'); }
          return;
        }
      }
      if (e.pointerType === 'mouse') { const h = this.hit(p[0], p[1]); if (h !== this.hover) { this.hover = h; c.style.cursor = h ? 'pointer' : ''; this.kick(); } }
    });
    const up = (e) => {
      const p = pos(e); this.ptrs.delete(e.pointerId); if (this.ptrs.size < 2) this.pinch = 0;
      c.classList.remove('dragging');
      if (this.down && this.down.moved < 6 && this.ptrs.size === 0) {
        const h = this.hit(p[0], p[1], this.down.type === 'mouse' ? 16 : 24);
        if (h && this.o.onPick) this.o.onPick(h);
      }
      if (this.ptrs.size === 0) this.down = null;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => { this.ptrs.delete(e.pointerId); this.down = null; this.pinch = 0; });
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { this.active = false; if (this.hover) { this.hover = null; this.kick(); } } });
    c.addEventListener('blur', () => { this.active = false; });
    c.addEventListener('wheel', (e) => {
      if (!(this.active || e.ctrlKey || e.metaKey)) { this.o.onHint && this.o.onHint(); return; }
      e.preventDefault(); const p = pos(e); this.zoomBy(Math.exp(-e.deltaY * .0016), p[0], p[1]);
    }, { passive: false });
    c.addEventListener('keydown', (e) => {
      const k = e.key, st = 60;
      if (k === 'ArrowLeft') this.pan(st, 0); else if (k === 'ArrowRight') this.pan(-st, 0);
      else if (k === 'ArrowUp') this.pan(0, st); else if (k === 'ArrowDown') this.pan(0, -st);
      else if (k === '+' || k === '=') this.zoomStep(1.35); else if (k === '-' || k === '_') this.zoomStep(1 / 1.35);
      else if (k === '0') this.fit(true); else return;
      e.preventDefault();
    });
  }
}
