// Shared core for every section module.
// - data: the same JSON Eleventy rendered into the page (#site-data). Never hard-code visible text in JS.
// - asset(path): prefix a path inside /assets/ with the site's pathPrefix (e.g. asset('img/mockzen.webp')).
// - emit/on: cross-section events on `document` (see CONTRACT.md for the list).
// - setStatus: what the top bar says while a section is in view.

const el = document.getElementById('site-data');
export const data = el ? JSON.parse(el.textContent) : {};
export const BASE = data.base || '/';
export const asset = (p) => BASE + 'assets/' + String(p).replace(/^\/+/, '');
export const root = document.documentElement;

export const $ = (s, c = document) => c.querySelector(s);
export const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** fill('Hello {name}', {name:'x'}) — the {placeholders} used in the data files */
export const fill = (s, o = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
export const pad2 = (n) => String(n).padStart(2, '0');
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const expo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = () => reduceMQ.matches;
export const isPhone = () => matchMedia('(max-width: 720px)').matches;
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const smooth = () => (reduced() ? 'auto' : 'smooth');

/** h('button', {class:'chip', onclick: fn}, 'text', child…) — tiny element builder (svg supported) */
export function h(tag, attrs = {}, ...kids) {
  const svg = tag === 'svg' || attrs.svg;
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false || k === 'svg') continue;
    if (k === 'class') node.setAttribute('class', v);
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) node.append(kid.nodeType ? kid : document.createTextNode(kid));
  return node;
}

/* ---------- events between sections ---------- */
export const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
export const on = (name, fn) => document.addEventListener(name, (e) => fn(e.detail, e));

/* ---------- theme colours for canvases ---------- */
export function colors() {
  const cs = getComputedStyle(root), g = (n) => cs.getPropertyValue(n).trim();
  return { dark: root.dataset.theme === 'dark', bg: g('--bg'), bg2: g('--bg-2'), bg3: g('--bg-3'), ink: g('--ink'), ink2: g('--ink-2'), ink3: g('--ink-3'), rule: g('--rule'), rule2: g('--rule-2'), acc: g('--acc'), accInk: g('--acc-ink') };
}

/* ---------- top-bar status ---------- */
const statusFns = {};
/** setStatus('query', () => 'text') — called by the bar while section #id is current */
export function setStatus(id, fn) { statusFns[id] = fn; }
export function statusFor(id) { const f = statusFns[id]; return f ? f() : ''; }

/** run fn whenever el enters/leaves the viewport (pause canvases offscreen) */
export function onVisible(node, fn, opts = { rootMargin: '80px' }) {
  if (!('IntersectionObserver' in window)) { fn(true); return; }
  new IntersectionObserver((es) => fn(es[es.length - 1].isIntersecting), opts).observe(node);
}

/** The ONE place the site hands off to the mail app. Only ever called from a user click. Tests replace window.__openMail. */
export function openMail(url) {
  if (typeof window.__openMail === 'function') { window.__openMail(url); return; }
  window.location.href = url;
}
