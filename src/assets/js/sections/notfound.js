// 404: the training data (sample, seeded) sits in two clusters; this URL lands far outside both.
export default function init({ section, colors, on, reduced }) {
  const cv = section && section.querySelector('canvas'); if (!cv) return;
  const g = cv.getContext('2d');
  let s = 404; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  const pts = []; for (let i = 0; i < 70; i++) { const c = i % 2; pts.push({ x: (c ? .3 : .16) + gauss() * .05, y: (c ? .36 : .62) + gauss() * .08, c }); }
  let t0 = 0;
  function draw(p) {
    const C = colors(), rc = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(rc.width * d); cv.height = Math.round(rc.height * d);
    const W = rc.width, H = rc.height; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    g.strokeStyle = C.rule2; g.lineWidth = 1; g.strokeRect(.5, .5, W - 1, H - 1);
    g.setLineDash([3, 4]); g.beginPath(); g.ellipse(W * .23, H * .5, W * .17, H * .38, 0, 0, 6.283); g.stroke(); g.setLineDash([]);
    for (const q of pts) { g.fillStyle = q.c ? C.acc : C.ink; if (q.c) { g.beginPath(); g.arc(q.x * W, q.y * H, 2.6, 0, 6.283); g.fill(); } else g.fillRect(q.x * W - 2, q.y * H - 2, 4, 4); }
    const qx = W * (.23 + .62 * p), qy = H * (.5 - .1 * p);
    g.strokeStyle = C.ink3; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(W * .23, H * .5); g.lineTo(qx, qy); g.stroke(); g.setLineDash([]);
    g.strokeStyle = C.acc; g.lineWidth = 2; g.beginPath(); g.moveTo(qx - 8, qy - 8); g.lineTo(qx + 8, qy + 8); g.moveTo(qx + 8, qy - 8); g.lineTo(qx - 8, qy + 8); g.stroke();
  }
  const frame = (now) => { if (!t0) t0 = now; const p = Math.min(1, (now - t0) / 900); draw(1 - Math.pow(2, -10 * p)); if (p < 1) requestAnimationFrame(frame); };
  if (reduced()) draw(1); else requestAnimationFrame(frame);
  on('theme:change', () => draw(1)); addEventListener('resize', () => draw(1));
}
