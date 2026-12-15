// 02 · Query the work — one small live demo per case study. Every demo is labelled (DEMO / SAMPLE / SKETCH / REAL NUMBERS).
// All visible text comes from work.json → demos; numbers inside demos are sample data unless the tag says otherwise.
import { h, fill, clamp, reduced } from '../core.js';
import { radios } from '../ui.js';

const fmt = (n) => n.toLocaleString('en-IN');
const ext = { target: '_blank', rel: 'noopener' };

function shell(title, tag, foot) {
  const body = h('div', { class: 'panel-body q-demo-body' });
  const el = h('div', { class: 'panel q-demo' },
    h('div', { class: 'panel-top' }, h('b', { class: 'q-demo-t' }, title), h('span', { class: 'demo-tag' }, tag)),
    body, foot ? h('p', { class: 'q-demo-foot mono' }, foot) : null);
  return { el, body };
}

/** custom continuous slider (role=slider): pointer, touch and keys */
function range({ min, max, step = 1, value, label, onInput, valueText }) {
  const fillEl = h('span', { class: 'q-rg-fill' }), thumb = h('span', { class: 'q-rg-thumb' });
  const el = h('div', { class: 'q-rg', role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max }, h('span', { class: 'q-rg-track' }), fillEl, thumb);
  let v = value;
  const set = (nv, fire = true) => {
    v = +clamp(Math.round(nv / step) * step, min, max).toFixed(4);
    const p = (v - min) / (max - min) * 100; fillEl.style.width = p + '%'; thumb.style.left = p + '%';
    el.setAttribute('aria-valuenow', v); if (valueText) el.setAttribute('aria-valuetext', valueText(v));
    if (fire && onInput) onInput(v);
  };
  const fromX = (x) => { const r = el.getBoundingClientRect(); set(min + clamp((x - r.left) / r.width, 0, 1) * (max - min)); };
  el.addEventListener('pointerdown', (e) => { try { el.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } fromX(e.clientX); el.focus({ preventScroll: true }); });
  el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) fromX(e.clientX); });
  el.addEventListener('keydown', (e) => {
    const big = (max - min) / 10;
    const m = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big }[e.key];
    if (m) { set(v + m); e.preventDefault(); } else if (e.key === 'Home') { set(min); e.preventDefault(); } else if (e.key === 'End') { set(max); e.preventDefault(); }
  });
  set(v, false);
  return { el, set, get: () => v };
}
const ctrl = (label, r, out) => h('div', { class: 'q-ctrl mono' }, h('span', {}, label), r.el, out || h('b'));

/** segmented control built on the shared .seg + radios() */
function seg(options, value, onChange, label) {
  const el = h('div', { class: 'seg mono', role: 'radiogroup', 'aria-label': label },
    options.map((o) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.v === value), 'data-v': o.v }, o.t)));
  radios(el, onChange);
  return el;
}
function bars(names) {
  const wrap = h('div', { class: 'q-bars' }); const rows = {};
  for (const n of names) { const i = h('i'), b = h('b', {}, '—'); rows[n] = { row: h('div', { class: 'q-brow mono' }, h('span', {}, n), i, b), i, b }; wrap.append(rows[n].row); }
  const set = (vals, f = (v) => v.toFixed(2)) => {
    const top = Object.entries(vals).sort((a, b) => b[1] - a[1])[0][0];
    for (const [n, v] of Object.entries(vals)) { rows[n].i.style.setProperty('--w', (v * 100).toFixed(1) + '%'); rows[n].b.textContent = f(v); rows[n].row.classList.toggle('top', n === top); }
  };
  return { el: wrap, set };
}
const bigN = () => h('div', { class: 'q-bign' });

/* ——— MockZen: score a sample answer ——— */
function mockzen(it, D) {
  const T = D.mockzen; let qi = 0;
  const { el, body } = shell(T.title, T.tag, T.foot);
  const qEl = h('p', { class: 'q-dq' }, T.qs[0].q);
  const ta = h('textarea', { class: 'q-ta', rows: 5, 'aria-label': T.taAria }); ta.value = T.qs[0].a;
  const B = bars(T.bars), overall = bigN();
  const filler = new Set(T.filler.split(' ')), structure = T.structure.split(' ');
  const score = () => {
    const words = ta.value.toLowerCase().match(/[a-z0-9']+/g) || [];
    const keys = new Set(T.qs[qi].keys.split(' '));
    const hits = new Set(words.filter((w) => keys.has(w))).size;
    const sents = ta.value.split(/[.!?]+/).filter((s) => s.trim().split(/\s+/).length > 2);
    const avg = words.length / Math.max(1, sents.length);
    const fill_ = words.filter((w) => filler.has(w)).length;
    const rel = clamp(hits / 5, 0, 1);
    const cla = clamp(1 - Math.abs(avg - 18) / 22 - fill_ * .08, 0, 1);
    const dep = clamp((words.length >= 45 ? .45 : words.length / 100) + (/\d/.test(ta.value) ? .2 : 0) + clamp((ta.value.match(/,/g) || []).length * .06, 0, .35), 0, 1);
    const stru = clamp(structure.filter((w) => words.includes(w)).length / 4, 0, 1);
    const v = [rel, cla, dep, stru];
    B.set(Object.fromEntries(T.bars.map((n, i) => [n, v[i]])));
    overall.replaceChildren(((rel + cla + dep + stru) / 4 * 10).toFixed(1), h('small', { class: 'mono' }, T.outOf));
  };
  const qs = seg(T.qs.map((q, i) => ({ v: String(i), t: q.label })), '0', (v) => { qi = +v; qEl.textContent = T.qs[qi].q; ta.value = T.qs[qi].a; score(); }, T.qAria);
  let tm; ta.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(score, 350); });
  body.append(h('div', { class: 'q-drow q-split' }, qs, overall), qEl, ta,
    h('div', { class: 'q-drow' }, h('button', { class: 'btn-line btn-sm', type: 'button', onclick: score }, T.score), h('span', { class: 'mono dim q-small' }, T.hint)), B.el);
  score();
  return el;
}

/* ——— UpChatz: a scripted WhatsApp order flow ——— */
function upchatz(it, D) {
  const T = D.upchatz, R = T.r;
  const { el, body } = shell(T.title, T.tag, T.foot);
  const chat = h('div', { class: 'q-chat', role: 'log', 'aria-live': 'polite' });
  const tbody = h('tbody'); let n = 1041; let pending = null;
  const table = h('table', { class: 'q-otable mono' }, h('thead', {}, h('tr', {}, T.cols.map((c) => h('th', {}, c)))), tbody);
  tbody.append(h('tr', {}, T.seed.map((c) => h('td', {}, c))));
  const say = (t, me) => { chat.append(h('div', { class: 'q-msg' + (me ? ' me' : '') }, t, h('small', { class: 'mono' }, me ? T.you : T.bot))); chat.scrollTop = chat.scrollHeight; };
  const reply = (text) => {
    const t = text.toLowerCase(); say(text, true); let r;
    if (pending && /^(yes|y|ok|confirm|sure)\b/.test(t)) {
      n++; const id = '#S-' + n;
      tbody.prepend(h('tr', { class: 'new' }, h('td', {}, id), h('td', {}, pending.item), h('td', {}, pending.when), h('td', {}, T.confirmed)));
      r = fill(R.confirm, { id }); pending = null;
    } else if (pending && /^(no|n|cancel)\b/.test(t)) { r = R.cancel; pending = null; }
    else if (/order|want|need|book/.test(t) && /cake|kg|brownie|cookie/.test(t)) {
      const kg = (t.match(/(\d+(?:\.\d+)?|½|half)\s*kg/) || [])[1] || '1';
      const flavour = (t.match(/chocolate|vanilla|red velvet|butterscotch|pineapple/) || ['chocolate'])[0];
      const when = (t.match(/today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday/) || ['tomorrow'])[0];
      pending = { item: `${kg === 'half' ? '½' : kg} kg ${flavour}`, when: when[0].toUpperCase() + when.slice(1, 3) };
      r = fill(R.ask, { item: pending.item, when });
    } else if (/price|cost|rate|how much/.test(t)) r = R.price;
    else if (/deliver|delivery|area|address/.test(t)) r = R.deliver;
    else if (/person|human|owner|call|talk/.test(t)) r = R.human;
    else r = R.other;
    setTimeout(() => say(r), reduced() ? 0 : 420);
  };
  const input = h('input', { class: 'q-din', type: 'text', placeholder: T.inPh, 'aria-label': T.inAria, autocomplete: 'off' });
  const form = h('form', { class: 'q-drow q-nowrap', onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) { reply(input.value.trim()); input.value = ''; } } }, input, h('button', { class: 'btn-line', type: 'submit' }, T.send));
  const quick = h('div', { class: 'chips q-quick' }, T.quick.map((q) => h('button', { class: 'chip', type: 'button', onclick: () => reply(q) }, q)));
  say(T.hello);
  body.append(chat, quick, form, h('p', { class: 'label q-mt' }, T.ordersH), h('div', { class: 'q-tablewrap' }, table));
  return el;
}

/* ——— CampusFest: QR check-in at the gate ——— */
function qr(seed) {
  let s = seed; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280; let d = '';
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    const finder = (x < 3 && y < 3) || (x > 5 && y < 3) || (x < 3 && y > 5);
    if (finder ? !(x % 3 === 1 && y % 3 === 1) : r() > .5) d += `M${x} ${y}h1v1h-1z`;
  }
  return h('svg', { viewBox: '0 0 9 9', 'aria-hidden': 'true', html: `<path d="${d}" fill="currentColor"/>` });
}
function campusfest(it, D) {
  const T = D.campusfest;
  const { el, body } = shell(T.title, T.tag, T.foot);
  const tickets = T.tickets.map((t, i) => { const st = h('span', { class: 'st' }, T.registered); const e = h('div', { class: 'q-ticket mono' }, qr(i * 77 + 13), h('div', {}, h('b', {}, t), h('br'), st)); return { el: e, st, in: false }; });
  const num = h('span', {}, '0');
  const count = h('div', { class: 'q-bign' }, num, h('small', { class: 'mono' }, fill(T.of, { n: tickets.length })));
  const cert = h('p', { class: 'mono q-small q-mt' }, T.certWait);
  const scan = () => {
    const t = tickets.find((x) => !x.in); if (!t) return;
    t.in = true; t.el.classList.add('in'); const d = new Date();
    t.st.textContent = fill(T.checkedIn, { t: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') });
    num.textContent = tickets.filter((x) => x.in).length;
  };
  const end = () => { const c = tickets.filter((x) => x.in); cert.textContent = fill(T.certDone, { n: c.length }); c.forEach((x) => { if (!x.st.textContent.endsWith(T.certMark)) x.st.textContent += T.certMark; }); };
  body.append(h('div', { class: 'q-drow q-split' }, count, h('div', { class: 'q-drow' },
    h('button', { class: 'btn-line btn-sm', type: 'button', onclick: scan }, T.scan), h('button', { class: 'btn-line btn-sm', type: 'button', onclick: end }, T.end))),
    h('div', { class: 'q-qrgrid' }, tickets.map((t) => t.el)), cert);
  return el;
}

/* ——— Sales forecast: sample series + seasonal rule ——— */
function sales(it, D) {
  const T = D.sales;
  const { el, body } = shell(T.title, T.tag, T.foot);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const N = 63; const hist = Array.from({ length: N }, (_, i) => 60 + i * .35 + [8, -4, -6, -2, 4, 18, 22][i % 7] + (r() - .5) * 12);
  let H = 14, lag = false;
  const W = 600, Ht = 230, pad = 28;
  const svg = h('svg', { class: 'q-svgchart', viewBox: `0 0 ${W} ${Ht}`, role: 'img', 'aria-label': T.aria });
  const out = h('b', {}, fill(T.days, { n: H }));
  const draw = () => {
    const fc = Array.from({ length: H }, (_, k) => (hist[N - 7 + (k % 7)] + hist[N - 14 + (k % 7)]) / 2 + (k + 7) * .175);
    const all = [...hist, ...fc]; const max = Math.max(...all) + 6, min = Math.min(...all) - 6;
    const X = (i) => pad + i * (W - pad * 2) / (N + 28 - 1), Y = (v) => Ht - pad - (v - min) / (max - min) * (Ht - pad * 2);
    const path = (arr, off = 0) => arr.map((v, i) => `${i ? 'L' : 'M'}${X(i + off).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const band = fc.map((v, i) => `${i ? 'L' : 'M'}${X(N + i).toFixed(1)} ${Y(v + 7 + i * .4).toFixed(1)}`).join('') + fc.map((_, i) => i).reverse().map((i) => `L${X(N + i).toFixed(1)} ${Y(fc[i] - 7 - i * .4).toFixed(1)}`).join('') + 'Z';
    svg.innerHTML = `
      <line x1="${X(N - .5)}" x2="${X(N - .5)}" y1="${pad - 8}" y2="${Ht - pad}" stroke="var(--rule-2)" stroke-dasharray="3 3"/>
      <text x="${X(N - .5) - 6}" y="${pad - 12}" text-anchor="end" class="q-svgt">${T.history}</text>
      <text x="${X(N - .5) + 6}" y="${pad - 12}" class="q-svgt acc">${fill(T.forecast, { h: H })}</text>
      <line x1="${pad}" x2="${W - pad}" y1="${Ht - pad}" y2="${Ht - pad}" stroke="var(--rule-2)"/>
      ${lag ? `<path d="${path(hist.slice(0, N - 7), 7)}" fill="none" stroke="var(--ink-3)" stroke-width="1" stroke-dasharray="2 3"/>` : ''}
      <path d="${path(hist)}" fill="none" stroke="var(--ink)" stroke-width="1.4"/>
      <path d="${band}" fill="var(--acc-soft)" stroke="none"/>
      <path class="fc" d="M${X(N - 1)} ${Y(hist[N - 1])}L${path(fc, N).slice(1)}" fill="none" stroke="var(--acc)" stroke-width="2"/>
      ${[0, 21, 42, 62].map((i) => `<text x="${X(i)}" y="${Ht - 8}" text-anchor="middle" class="q-svgt">${fill(T.day, { n: i + 1 })}</text>`).join('')}
      ${lag ? `<text x="${pad + 4}" y="${pad + 6}" class="q-svgt">${T.lagNote}</text>` : ''}`;
    const fcp = svg.querySelector('.fc');
    if (!reduced() && fcp.getTotalLength) { const L = fcp.getTotalLength(); fcp.style.strokeDasharray = L; fcp.style.strokeDashoffset = L; fcp.getBoundingClientRect(); fcp.style.transition = 'stroke-dashoffset .8s var(--ease)'; fcp.style.strokeDashoffset = 0; }
  };
  const rg = range({ min: 7, max: 28, step: 7, value: 14, label: T.horizonAria, valueText: (v) => fill(T.days, { n: v }), onInput: (v) => { H = v; out.textContent = fill(T.days, { n: v }); draw(); } });
  const tog = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false', onclick: () => { lag = !lag; tog.setAttribute('aria-pressed', String(lag)); draw(); } }, T.lag);
  body.append(svg, ctrl(T.horizon, rg, out), h('div', { class: 'q-drow q-mt-s' }, tog));
  draw();
  return el;
}

/* ——— Phishing URL checker ——— */
function phishing(it, D) {
  const T = D.phishing;
  const { el, body } = shell(T.title, T.tag, T.foot);
  const input = h('input', { class: 'q-din', type: 'text', 'aria-label': T.inAria, spellcheck: 'false', autocomplete: 'off' }); input.value = T.presets[1].url;
  const feat = h('div', { class: 'q-feat mono' }), verdict = h('div', { class: 'q-verdict' });
  const bait = /login|verify|secure|account|update|bank|signin|password/gi;
  const run = () => {
    const u = input.value.trim(); let host = '';
    try { host = new URL(/^https?:/.test(u) ? u : 'http://' + u).hostname; } catch (e) { host = u; }
    const ip = /^\d+\.\d+\.\d+\.\d+$/.test(host), yn = (b) => (b ? T.yes : T.no);
    const F = [
      [u.length, u.length > 54, .9], [Math.max(0, host.split('.').length - 2), host.split('.').length > 3, .8],
      [(host.match(/\d/g) || []).length, !ip && /\d/.test(host), .7], [yn(u.includes('@')), u.includes('@'), 1.4],
      [yn(ip), ip, 1.6], [yn(/^https:/.test(u)), !/^https:/.test(u), .6],
      [(u.match(bait) || []).length, (u.match(bait) || []).length > 0, 1.3], [(host.match(/-/g) || []).length, (host.match(/-/g) || []).length > 1, .7],
    ];
    feat.replaceChildren(...F.map(([v, bad], i) => h('div', {}, h('span', {}, T.feats[i]), h('span', { class: bad ? 'flag' : '' }, String(v) + (bad ? ' ▲' : '')))));
    const z = F.reduce((a, f) => a + (f[1] ? f[2] : 0), 0) - 2.6; const p = 1 / (1 + Math.exp(-z * 1.4));
    verdict.classList.toggle('bad', p > .5);
    verdict.replaceChildren(h('b', {}, p > .5 ? T.bad : T.ok), h('span', { class: 'mono' }, fill(T.score, { p: p.toFixed(2) })));
  };
  input.addEventListener('input', run);
  body.append(input, h('div', { class: 'chips q-quick', role: 'group', 'aria-label': T.presetAria }, T.presets.map((p) => h('button', { class: 'chip', type: 'button', onclick: () => { input.value = p.url; run(); } }, p.label))), feat, verdict);
  run();
  return el;
}

/* ——— Emotion: a toy 7-way softmax ——— */
function emotion(it, D) {
  const T = D.emotion; const st = { mouth: .6, brow: .5, eyes: .45 };
  const { el, body } = shell(T.title, T.tag, T.foot);
  const face = h('svg', { class: 'q-face', viewBox: '0 0 120 120', 'aria-hidden': 'true' });
  const B = bars(T.names);
  const draw = () => {
    const m = (st.mouth - .5) * 2, b = (st.brow - .5) * 2, e = st.eyes, ey = 4 + e * 7, bt = b < 0 ? 4 : 0;
    face.innerHTML = `<rect x="10" y="8" width="100" height="104" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
      <ellipse cx="42" cy="52" rx="6" ry="${ey / 2 + 1}" fill="var(--ink)"/><ellipse cx="78" cy="52" rx="6" ry="${ey / 2 + 1}" fill="var(--ink)"/>
      <path d="M30 ${36 - b * 6 + bt} L54 ${36 - b * 6 - bt} M66 ${36 - b * 6 - bt} L90 ${36 - b * 6 + bt}" stroke="var(--ink)" stroke-width="3" fill="none"/>
      <path d="M38 84 Q60 ${84 + m * 22} 82 84" stroke="var(--acc)" stroke-width="3" fill="none"/>`;
    const L = { happy: 3 * m, neutral: 1.6 - 2 * Math.abs(m) - Math.abs(b) - Math.abs(e - .45) * 2, surprise: 3 * (e - .5) + 2 * b, sad: -2.2 * m + .8 * b, angry: -2.4 * b - 1.2 * m, fear: 2 * (e - .5) + b - m, disgust: -1.4 * m - b * .8 - .4 };
    const vals = T.names.map((n, i) => Object.values(L)[i]); const mx = Math.max(...vals);
    const ex = vals.map((v) => Math.exp(v - mx)); const sum = ex.reduce((a, c) => a + c, 0);
    B.set(Object.fromEntries(T.names.map((n, i) => [n, ex[i] / sum])));
  };
  const sliders = T.sliders.map((s) => h('div', { class: 'q-ctrl q-ctrl-2 mono' }, h('span', {}, s.label), range({ min: 0, max: 1, step: .01, value: st[s.k], label: s.aria, onInput: (v) => { st[s.k] = v; draw(); } }).el));
  body.append(h('div', { class: 'q-drow q-emo' }, face, h('div', { class: 'q-emo-s' }, sliders)), B.el);
  draw();
  return el;
}

/* ——— Churn: toy logistic weights ——— */
function churn(it, D) {
  const T = D.churn; const st = { tenure: 6, bill: 1400, calls: 3, contract: 'month' };
  const { el, body } = shell(T.title, T.tag, T.foot);
  const pct = bigN(); const B = bars(T.bars);
  const upd = () => {
    const z = 1.1 - st.tenure * .05 + (st.bill - 1000) / 900 + st.calls * .38 - (st.contract === 'year' ? 1.6 : 0); const p = 1 / (1 + Math.exp(-z));
    pct.replaceChildren(Math.round(p * 100) + '%', h('small', { class: 'mono' }, T.risk)); B.set({ [T.bars[0]]: 1 - p, [T.bars[1]]: p });
  };
  const o1 = h('b', {}, fill(T.months, { n: st.tenure })), o2 = h('b', {}, '₹' + fmt(st.bill)), o3 = h('b', {}, String(st.calls));
  const r1 = range({ min: 1, max: 72, value: st.tenure, label: T.tenureAria, onInput: (v) => { st.tenure = v; o1.textContent = fill(T.months, { n: v }); upd(); } });
  const r2 = range({ min: 200, max: 3000, step: 50, value: st.bill, label: T.billAria, onInput: (v) => { st.bill = v; o2.textContent = '₹' + fmt(v); upd(); } });
  const r3 = range({ min: 0, max: 6, value: st.calls, label: T.callsAria, onInput: (v) => { st.calls = v; o3.textContent = v; upd(); } });
  body.append(h('div', { class: 'q-drow q-split' }, pct, seg(T.contract, 'month', (v) => { st.contract = v; upd(); }, T.contractAria)),
    ctrl(T.tenure, r1, o1), ctrl(T.bill, r2, o2), ctrl(T.calls, r3, o3), B.el);
  upd();
  return el;
}

/* ——— RAG: retrieval made visible ——— */
function rag(it, D) {
  const T = D.rag;
  const { el, body } = shell(T.title, T.tag, T.foot);
  const input = h('input', { class: 'q-din', type: 'text', 'aria-label': T.inAria, autocomplete: 'off' }); input.value = T.qs[0];
  const list = h('div', { class: 'q-chunks' }), ans = h('p', { class: 'q-answer' });
  const run = () => {
    const w = input.value.toLowerCase().match(/[a-z]+/g) || [];
    const sc = T.chunks.map((c) => { const keys = c.syn.split(' '); const hit = w.filter((x) => keys.includes(x)).length; const tw = c.t.toLowerCase().match(/[a-z]+/g); const lex = w.filter((x) => x.length > 3 && tw.includes(x)).length; return Math.min(.97, hit * .32 + lex * .18); });
    const order = sc.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]);
    list.replaceChildren(...T.chunks.map((c, i) => { const rank = order.findIndex((o) => o[1] === i); const hit = rank < 2 && sc[i] > 0; return h('div', { class: 'q-chunk' + (hit ? ' hit' : '') }, h('span', { class: 'mono' }, `#${i + 1} ${sc[i].toFixed(2)}`), c.t); }));
    ans.replaceChildren(order[0][0] > 0 ? h('span', {}, h('b', {}, fill(T.answer, { n: order[0][1] + 1 })), T.chunks[order[0][1]].t) : h('span', {}, T.none));
  };
  input.addEventListener('input', run);
  body.append(input, h('div', { class: 'chips q-quick', role: 'group', 'aria-label': T.qAria }, T.qs.map((q) => h('button', { class: 'chip', type: 'button', onclick: () => { input.value = q; run(); } }, q))), list, ans);
  run();
  return el;
}

/* ——— Pricing engine ——— */
function pricing(it, D) {
  const T = D.pricing; const st = { mode: 'inch', qty: 4, w: 36, hgt: 24, add: new Set(['eyelets']) };
  const { el, body } = shell(T.title, T.tag, T.foot);
  const price = h('div', { class: 'q-bign' }), lines = h('div', { class: 'q-feat q-feat-1 mono' });
  const upd = () => {
    const L = []; const base = st.mode === 'unit' ? 180 * st.qty : Math.round(st.w * st.hgt * .35 * st.qty);
    L.push([st.mode === 'unit' ? fill(T.lUnit, { q: st.qty }) : fill(T.lInch, { w: st.w, h: st.hgt, q: st.qty }), base]);
    if (st.add.has('eyelets')) L.push([T.lEyelets, 20 * st.qty]);
    if (st.add.has('lamination')) L.push([T.lLamination, Math.round(base * .12)]);
    let tot = L.reduce((a, l) => a + l[1], 0);
    if (st.add.has('rush')) { const v = Math.round(tot * .15); L.push([T.lRush, v]); tot += v; }
    lines.replaceChildren(...L.map(([n, v]) => h('div', {}, h('span', {}, n), h('span', {}, '₹' + fmt(v)))));
    price.replaceChildren('₹' + fmt(tot), h('small', { class: 'mono' }, T.sample));
  };
  const oq = h('b', {}, String(st.qty)), ow = h('b', {}, st.w + '″'), oh = h('b', {}, st.hgt + '″');
  const rq = range({ min: 1, max: 50, value: st.qty, label: T.qtyAria, onInput: (v) => { st.qty = v; oq.textContent = v; upd(); } });
  const rw = range({ min: 12, max: 120, step: 6, value: st.w, label: T.wAria, onInput: (v) => { st.w = v; ow.textContent = v + '″'; upd(); } });
  const rh = range({ min: 12, max: 96, step: 6, value: st.hgt, label: T.hAria, onInput: (v) => { st.hgt = v; oh.textContent = v + '″'; upd(); } });
  const dims = h('div', {}, ctrl(T.w, rw, ow), ctrl(T.hgt, rh, oh));
  const addons = h('div', { class: 'chips q-quick' }, T.addons.map((a) => { const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(st.add.has(a.k)), onclick: () => { st.add.has(a.k) ? st.add.delete(a.k) : st.add.add(a.k); b.setAttribute('aria-pressed', String(st.add.has(a.k))); upd(); } }, a.t); return b; }));
  body.append(h('div', { class: 'q-drow q-split' }, seg(T.rule, 'inch', (v) => { st.mode = v; dims.hidden = v === 'unit'; upd(); }, T.ruleAria), price),
    ctrl(T.qty, rq, oq), dims, addons, lines);
  upd();
  return el;
}

/* ——— Client site: real screenshots, desktop ↔ phone ——— */
function site(it, D, ctx) {
  const T = D.site;
  const { el, body } = shell(it.host, T.tag, null);
  const view = h('div', { class: 'q-site-view' });
  const img = h('img', { src: ctx.asset('img/' + it.img), alt: it.imgCap, width: it.imgW, height: it.imgH, loading: 'lazy', decoding: 'async' }); view.append(img);
  const frame = h('div', { class: 'q-site' }, h('div', { class: 'q-site-bar mono' }, h('i'), h('span', {}, it.host)), view);
  body.append(frame, h('div', { class: 'q-drow q-split q-mt-s' },
    seg(T.views, 'desktop', (v) => { const ph = v === 'phone'; view.classList.toggle('phone', ph); img.src = ctx.asset('img/' + (ph ? it.imgPhone : it.img)); img.removeAttribute('width'); img.removeAttribute('height'); }, T.viewAria),
    h('a', { class: 'btn-line btn-sm', href: it.url, ...ext }, it.linkLabel, ' ', h('span', { 'aria-hidden': 'true' }, ctx.ui.ext))));
  return el;
}

/* ——— Channel: points to 05, no frames or photos ——— */
function channel(it, D, ctx) {
  const T = D.channel, L = ctx.data.site.links;
  const { el, body } = shell(T.title, T.tag, T.foot);
  body.append(h('p', { class: 'q-dtext' }, T.body),
    h('div', { class: 'q-drow' }, h('a', { class: 'btn-line btn-sm', href: '#videos' }, ctx.ui.videoLink),
      h('a', { class: 'btn-line btn-sm', href: L.youtube.url, ...ext }, L.youtube.label, ' ', h('span', { 'aria-hidden': 'true' }, ctx.ui.ext)),
      h('a', { class: 'btn-line btn-sm', href: L.instagram.url, ...ext }, L.instagram.label, ' ', h('span', { 'aria-hidden': 'true' }, ctx.ui.ext))));
  return el;
}

/* ——— Live product: the link, said plainly ——— */
function live(it, D, ctx) {
  const { el, body } = shell(it.title, D.live.tag, null);
  body.append(h('p', { class: 'q-dtext' }, it.short), h('p', { class: 'mono dim q-small' }, it.stack),
    h('div', { class: 'q-drow q-mt-s' }, h('a', { class: 'btn-line', href: it.url, ...ext }, it.linkLabel, ' ', h('span', { 'aria-hidden': 'true' }, ctx.ui.ext))));
  return el;
}

/* ——— Attention Test: a 10-second sketch (not the real game) ——— */
function attention(it, D, ctx) {
  const T = D.attention;
  const { el, body } = shell(T.title, T.tag, T.foot);
  const cells = Array.from({ length: 9 }, (_, k) => h('button', { type: 'button', class: 'q-att-c', 'aria-label': fill(T.cell, { n: k + 1 }) }));
  const grid = h('div', { class: 'q-att', role: 'group', 'aria-label': T.gridAria }, cells);
  const score = h('b', { class: 'mono', 'aria-live': 'polite' }, '—');
  const go = h('button', { class: 'btn-line btn-sm', type: 'button' }, T.start);
  let on = -1, hits = 0, miss = 0, t0 = 0, tm = 0, playing = false;
  const show = () => {
    cells.forEach((c) => c.classList.remove('on')); if (!playing) return;
    if (performance.now() - t0 > 10000 || !el.isConnected) { playing = false; go.textContent = T.again; return; }
    on = Math.floor(Math.random() * 9); cells[on].classList.add('on'); tm = setTimeout(show, 900);
  };
  cells.forEach((c, k) => c.addEventListener('click', () => { if (!playing) return; if (k === on) { hits++; clearTimeout(tm); show(); } else miss++; score.textContent = fill(T.score, { h: hits, m: miss }); }));
  go.addEventListener('click', () => { hits = miss = 0; playing = true; t0 = performance.now(); score.textContent = fill(T.score, { h: 0, m: 0 }); go.textContent = T.playing; clearTimeout(tm); show(); });
  body.append(grid, h('div', { class: 'q-drow q-mt-s' }, go, score, h('a', { class: 'btn-line btn-sm', href: it.url, ...ext }, it.linkLabel, ' ', h('span', { 'aria-hidden': 'true' }, ctx.ui.ext))));
  return el;
}

/* ——— Lighthouse: the real before → after, as gauges ——— */
function lighthouse(it, D) {
  const T = D.lighthouse; const rows = it.log.rows; const R = 34, C = 2 * Math.PI * R;
  const { el, body } = shell(T.title, T.tag, T.foot);
  const g = rows.map((r) => {
    const arc = h('circle', { svg: true, class: 'q-g-arc', cx: 44, cy: 44, r: R, 'stroke-dasharray': C, 'stroke-dashoffset': C });
    const num = h('b', { class: 'q-g-n' }, '—');
    const svg = h('svg', { viewBox: '0 0 88 88', 'aria-hidden': 'true' }, h('circle', { svg: true, class: 'q-g-bg', cx: 44, cy: 44, r: R }), arc);
    return { r, arc, num, el: h('div', { class: 'q-gauge' }, h('div', { class: 'q-g-ring' }, svg, num), h('span', { class: 'mono' }, r.k)) };
  });
  const set = (v) => g.forEach((x) => {
    const val = v === 'after' ? x.r.to : x.r.from;
    x.arc.style.strokeDashoffset = String(C * (1 - val / 100)); x.num.textContent = val;
    x.el.classList.toggle('after', v === 'after');
  });
  body.append(h('div', { class: 'q-gauges' }, g.map((x) => x.el)), h('div', { class: 'q-drow q-mt-s' }, seg(T.views, 'before', set, T.viewAria)));
  requestAnimationFrame(() => set('before'));
  return el;
}

/* ——— Paper: a drawn cover with the award stamp ——— */
function paper(it, D, ctx) {
  const T = D.paper;
  const { el, body } = shell(T.title, T.tag, null);
  body.append(h('div', { class: 'q-paper' }, h('p', { class: 'label' }, T.venue), h('p', { class: 'q-paper-t' }, T.paperTitle),
    h('p', { class: 'mono dim q-small' }, T.conf), h('div', { class: 'q-paper-lines', 'aria-hidden': 'true' }, Array.from({ length: 6 }, (_, i) => h('i', { style: `--i:${i}` }))),
    h('span', { class: 'q-paper-stamp mono' }, T.stamp)),
  h('div', { class: 'q-drow q-mt-s' }, h('a', { class: 'btn-line btn-sm', href: it.url, ...ext }, it.linkLabel, ' ', h('span', { 'aria-hidden': 'true' }, ctx.ui.ext))));
  return el;
}

const DEMOS = { mockzen, upchatz, campusfest, sales, phishing, emotion, churn, rag, pricing, site, channel, live, attention, lighthouse, paper };
/** ctx: { data, ui, asset } */
export function buildDemo(it, ctx) { const f = DEMOS[it.demo]; return f ? f(it, ctx.data.work.demos, ctx) : null; }
