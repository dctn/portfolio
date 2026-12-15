// Page shell: theme, top bar (status, nav, progress), plain view overlay, reveals,
// then loads each registered section module: <main data-sections="hero query …"> → ./sections/<name>.js → default export init(ctx).
import * as core from './core.js';
const { data, root, $, $$, fill, reduced, statusFor, emit } = core;
const S = data.site || {};

if (reduced()) root.classList.add('reduce');
if (core.isTouch()) root.classList.add('touch');

/* ---------- theme: dark by default; light / dark / auto (follows the OS) once picked, remembered ---------- */
const DEF = S.themeDefault || 'dark';
const metaTC = document.getElementById('theme-color');
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const themeBtns = $$('[data-theme-set]');
const cycle = $('#theme-cycle'), cycleT = $('#theme-cycle-t');
function applyTheme(pref, save) {
  const dark = pref === 'dark' || (pref === 'auto' && darkMQ.matches);
  root.dataset.themePref = pref; root.dataset.theme = dark ? 'dark' : 'light';
  if (metaTC) metaTC.content = dark ? '#0c0d0f' : '#f3f1eb';
  themeBtns.forEach((b) => { const onB = b.dataset.themeSet === pref; b.setAttribute('aria-checked', String(onB)); b.tabIndex = onB ? 0 : -1; });
  if (cycle) { cycleT.textContent = pref; cycle.setAttribute('aria-label', fill(S.theme.cycleAria, { pref })); }
  if (save) { try { localStorage.setItem(S.themeKey, pref); } catch (e) {} }
  emit('theme:change', { theme: root.dataset.theme, pref });
}
themeBtns.forEach((b, i) => {
  b.addEventListener('click', () => applyTheme(b.dataset.themeSet, true));
  b.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    e.preventDefault(); const nb = themeBtns[(i + d + themeBtns.length) % themeBtns.length]; nb.focus(); applyTheme(nb.dataset.themeSet, true);
  });
});
if (cycle) cycle.addEventListener('click', () => { const o = ['auto', 'light', 'dark']; applyTheme(o[(o.indexOf(root.dataset.themePref || DEF) + 1) % 3], true); });
darkMQ.addEventListener('change', () => { if (root.dataset.themePref === 'auto') applyTheme('auto', false); });
applyTheme(root.dataset.themePref || DEF, false);

/* ---------- plain view overlay (quick exit) ---------- */
(function () {
  const dlg = $('#plain'), opener = $('#plain-open'); if (!dlg || !opener) return;
  const panel = $('.plain-panel', dlg); let last = null;
  const open = () => { last = document.activeElement; dlg.hidden = false; root.style.overflow = 'hidden'; panel.focus(); };
  const close = () => { dlg.hidden = true; root.style.overflow = ''; if (last) last.focus(); };
  opener.addEventListener('click', (e) => { e.preventDefault(); open(); });
  $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', close));
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = $$('a[href], button:not([disabled])', panel); if (!f.length) return;
    const first = f[0], lastF = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); lastF.focus(); }
    else if (!e.shiftKey && document.activeElement === lastF) { e.preventDefault(); first.focus(); }
  });
})();

/* ---------- reveals ---------- */
const rvIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rvIO.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
function armReveals(scope = document) { $$('.rv:not(.in)', scope).forEach((n) => (rvIO && !reduced() ? rvIO.observe(n) : n.classList.add('in'))); }


/* ---------- top bar: status, nav, progress ---------- */
const statusT = $('#bar-status-t'), statusEl = $('#bar-status'), prog = $('#bar-progress');
const secs = $$('main > .sec'), navs = $$('.bar-nav a');
let curSec = secs[0] ? secs[0].id : '';
function updateBar() {
  const vh = innerHeight, y = scrollY, max = document.documentElement.scrollHeight - vh;
  if (prog) prog.style.setProperty('--sp', max > 0 ? (y / max).toFixed(4) : 0);
  let cur = secs[0];
  secs.forEach((s) => { if (s.getBoundingClientRect().top < vh * .42) cur = s; });
  if (!cur) return;
  curSec = cur.id;
  navs.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + curSec));
  if (!statusT) return;
  const t = statusFor(curSec) || (S.status && S.status[curSec]) || '';
  if (statusT.textContent !== t) statusT.textContent = t;
  statusEl.classList.toggle('busy', root.dataset.busy === curSec);
}
let ticking = false;
addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; updateBar(); }); }, { passive: true });
addEventListener('resize', updateBar);
setInterval(updateBar, 250);


/* ---------- sections ---------- */
const main = $('main[data-sections]');
const names = main ? main.dataset.sections.split(/\s+/).filter(Boolean) : [];
(async () => {
  // import in parallel, init in page order; an init may return a promise but never blocks the next one
  const mods = await Promise.all(names.map((n) => import(`./sections/${n}.js`).catch((err) => { console.error(`[section ${n}]`, err); return null; })));
  const inits = names.map((name, i) => {
    const mod = mods[i]; if (!mod || typeof mod.default !== 'function') return null;
    try { return Promise.resolve(mod.default({ ...core, armReveals, updateBar, section: $(`[data-section="${name}"]`) })).catch((err) => console.error(`[section ${name}]`, err)); }
    catch (err) { console.error(`[section ${name}]`, err); return null; }
  });
  await Promise.all(inits);
  armReveals(); updateBar();
  root.classList.add('ready');
  emit('app:ready', {});
})();
