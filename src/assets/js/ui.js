// Shared custom controls. Every control is keyboard + pointer + touch accessible.
import { $$, h, clamp } from './core.js';

/** radiogroup of [role=radio] buttons inside `group`; arrow keys move; returns {set(v), get()} */
export function radios(group, onChange, attr = 'v') {
  const btns = $$('[role="radio"]', group);
  let cur = (btns.find((b) => b.getAttribute('aria-checked') === 'true') || btns[0])?.dataset[attr];
  const paint = () => btns.forEach((b) => { const onB = b.dataset[attr] === cur; b.setAttribute('aria-checked', String(onB)); b.tabIndex = onB ? 0 : -1; });
  const set = (v, fire = false) => { cur = v; paint(); if (fire) onChange && onChange(v); };
  btns.forEach((b, i) => {
    b.addEventListener('click', () => set(b.dataset[attr], true));
    b.addEventListener('keydown', (e) => {
      const d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 0;
      if (!d) return; e.preventDefault();
      const nb = btns[(i + d + btns.length) % btns.length]; nb.focus(); set(nb.dataset[attr], true);
    });
  });
  paint();
  return { set, get: () => cur };
}

/** toggles: buttons with role=switch|checkbox toggling aria-checked */
export function toggles(btns, onChange) {
  btns.forEach((b) => b.addEventListener('click', () => {
    const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); onChange && onChange(b, v);
  }));
}

/** stepped slider: host gets .slider markup; labels = array of strings */
export function slider(host, { labels, value = 0, label, onChange }) {
  const n = labels.length - 1;
  const track = h('div', { class: 'sl-track', role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': n, style: `--n:${n}` },
    h('span', { class: 'sl-line' }), h('span', { class: 'sl-fill' }),
    labels.map((_, i) => h('span', { class: 'sl-stop', style: `--i:${i}` })), h('span', { class: 'sl-knob' }));
  const lab = h('div', { class: 'sl-labels', 'aria-hidden': 'true' }, labels.map((t, i) => h('span', { 'data-i': i }, t)));
  host.classList.add('slider'); host.replaceChildren(track, lab);
  let v = value, drag = false;
  const set = (nv, fire) => {
    v = clamp(Math.round(nv), 0, n); track.style.setProperty('--v', v);
    track.setAttribute('aria-valuenow', v); track.setAttribute('aria-valuetext', labels[v]);
    $$('span', lab).forEach((s) => s.classList.toggle('on', +s.dataset.i === v));
    if (fire) onChange && onChange(v);
  };
  const from = (e) => { const r = track.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * n; };
  track.addEventListener('pointerdown', (e) => { drag = true; track.classList.add('dragging'); try { track.setPointerCapture(e.pointerId); } catch (er) {} set(from(e), true); });
  track.addEventListener('pointermove', (e) => { if (drag) { const nv = Math.round(from(e)); if (nv !== v) set(nv, true); } });
  const end = () => { drag = false; track.classList.remove('dragging'); };
  track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
  track.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); set(v + d, true); } else if (e.key === 'Home') { e.preventDefault(); set(0, true); } else if (e.key === 'End') { e.preventDefault(); set(n, true); }
  });
  set(value, false);
  return { set, get: () => v, el: track };
}

/** rotary dial (from concept 4's knob): host div.dial; labels = array of strings; drag, tap a label, or arrow keys */
export function dial(host, { labels, value = 0, label, onChange }) {
  const n = labels.length, A0 = -135, A1 = 135;
  const ang = (i) => (n === 1 ? 0 : A0 + i * (A1 - A0) / (n - 1));
  host.classList.add('dial'); host.setAttribute('role', 'slider'); host.tabIndex = 0;
  host.setAttribute('aria-label', label); host.setAttribute('aria-valuemin', 0); host.setAttribute('aria-valuemax', n - 1);
  const S = { svg: true };
  const svg = h('svg', { viewBox: '-60 -60 120 120', 'aria-hidden': 'true' });
  const add = (tag, a, parent = svg) => { const e = h(tag, { ...a, svg: true }); parent.append(e); return e; };
  add('circle', { r: 50, class: 'd-ring' });
  for (let d = -135; d <= 135; d += 7.5) { const a = d * Math.PI / 180; add('line', { x1: Math.sin(a) * 52, y1: -Math.cos(a) * 52, x2: Math.sin(a) * 55, y2: -Math.cos(a) * 55, class: 'd-tick' }); }
  const det = labels.map((_, i) => { const a = ang(i) * Math.PI / 180; return add('line', { x1: Math.sin(a) * 52, y1: -Math.cos(a) * 52, x2: Math.sin(a) * 60, y2: -Math.cos(a) * 60, class: 'd-tick' }); });
  const arc = add('path', { class: 'd-arc' });
  add('circle', { r: 38, class: 'd-ring-in' });
  const rot = add('g', { class: 'd-rot' });
  add('line', { x1: 0, y1: -14, x2: 0, y2: -32, class: 'd-ptr' }, rot);
  add('circle', { r: 3, class: 'd-dot' });
  host.replaceChildren(svg);
  const lbls = labels.map((t, i) => { const b = h('button', { type: 'button', class: 'd-lbl', tabindex: -1 }, t); b.addEventListener('click', () => set(i, true)); host.append(b); return b; });
  const place = () => {
    const w = host.clientWidth, hh = host.clientHeight, cx = w / 2, cy = hh / 2 + hh * .04, rx = w * .42, ry = hh * .44;
    lbls.forEach((b, i) => { const a = ang(i) * Math.PI / 180; b.style.left = (cx + Math.sin(a) * rx) + 'px'; b.style.top = (cy - Math.cos(a) * ry) + 'px'; });
  };
  let v = value;
  function set(i, fire) {
    v = clamp(i, 0, n - 1); const a = ang(v);
    rot.style.transform = `rotate(${a}deg)`;
    const r = 55, s = A0 * Math.PI / 180, e = a * Math.PI / 180;
    arc.setAttribute('d', `M${Math.sin(s) * r} ${-Math.cos(s) * r} A${r} ${r} 0 ${a - A0 > 180 ? 1 : 0} 1 ${Math.sin(e) * r} ${-Math.cos(e) * r}`);
    det.forEach((d, j) => d.classList.toggle('on', j <= v));
    lbls.forEach((b, j) => b.classList.toggle('on', j === v));
    host.setAttribute('aria-valuenow', v); host.setAttribute('aria-valuetext', labels[v]);
    if (fire) onChange && onChange(v);
  }
  let drag = false;
  const pick = (e) => {
    const r = svg.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const a = clamp(Math.atan2(dx, -dy) * 180 / Math.PI, A0, A1); const i = Math.round((a - A0) / ((A1 - A0) / Math.max(1, n - 1))); if (i !== v) set(i, true);
  };
  svg.addEventListener('pointerdown', (e) => { drag = true; try { svg.setPointerCapture(e.pointerId); } catch (er) {} pick(e); host.focus({ preventScroll: true }); });
  svg.addEventListener('pointermove', (e) => { if (drag) pick(e); });
  svg.addEventListener('pointerup', () => { drag = false; }); svg.addEventListener('pointercancel', () => { drag = false; });
  host.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); set(v + d, true); } else if (e.key === 'Home') { e.preventDefault(); set(0, true); } else if (e.key === 'End') { e.preventDefault(); set(n - 1, true); }
  });
  set(value, false); place();
  if ('ResizeObserver' in window) new ResizeObserver(place).observe(host);
  return { set, get: () => v };
}

/** custom dropdown: a button that opens a listbox. options: [{v, t}] */
export function dropdown(btn, { options, value, label, onChange, container }) {
  const id = 'dd-' + Math.random().toString(36).slice(2, 8);
  const list = h('ul', { class: 'dd-list', role: 'listbox', id, tabindex: -1, 'aria-label': label, hidden: true });
  (container || btn.parentNode).append(list);
  btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', id);
  let cur = value, act = 0;
  const paint = () => {
    list.replaceChildren(...options.map((o, i) => h('li', { role: 'option', id: `${id}-${i}`, 'data-v': o.v, 'aria-selected': String(o.v === cur), class: i === act ? 'act' : '', onclick: () => { choose(o.v); close(true); } }, o.t)));
    list.setAttribute('aria-activedescendant', `${id}-${act}`);
  };
  const text = () => (options.find((o) => o.v === cur) || options[0]).t;
  const choose = (v) => { cur = v; btn.textContent = text(); onChange && onChange(v); };
  const open = () => {
    act = Math.max(0, options.findIndex((o) => o.v === cur)); paint(); list.hidden = false; btn.setAttribute('aria-expanded', 'true');
    const c = (container || btn.parentNode).getBoundingClientRect(), r = btn.getBoundingClientRect();
    list.style.left = Math.max(0, Math.min(r.left - c.left, c.width - list.offsetWidth)) + 'px'; list.style.top = (r.bottom - c.top + 6) + 'px';
    list.focus();
  };
  const close = (focus) => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (focus) btn.focus(); };
  btn.addEventListener('click', () => (list.hidden ? open() : close(true)));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
  list.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') act = Math.min(options.length - 1, act + 1); else if (e.key === 'ArrowUp') act = Math.max(0, act - 1);
    else if (e.key === 'Enter' || e.key === ' ') { choose(options[act].v); close(true); } else if (e.key === 'Escape') close(true); else if (e.key === 'Tab') { close(false); return; } else return;
    e.preventDefault(); if (!list.hidden) paint();
  });
  document.addEventListener('pointerdown', (e) => { if (!list.hidden && !list.contains(e.target) && e.target !== btn) close(false); });
  btn.textContent = text();
  return { set: (v) => { cur = v; btn.textContent = text(); }, get: () => cur };
}
