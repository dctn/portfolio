// 04 Fit — owner: fit+request worker.
// Hiring (default): role + job-type dials and evidence checks → a readout built only from measured numbers in fit.json.
// Project (secondary): business type, pages fader, feature switches → a scope readout; price is quoted after a chat (no numbers).
// Sends brief:update { from: 'fit' } once the visitor touches it; "Attach" sends go: true (request scrolls + focuses).
import { radios, toggles, slider, dial } from '../ui.js';

export default function init(ctx) {
  const { section, data, $, $$, h, fill, emit, setStatus, reduced, pad2, root } = ctx;
  if (!section) return;
  const D = data.fit, H = D.hire, P = D.project;

  const S = {
    mode: 'hire', touched: false,
    role: 0, kind: 0, g: Object.fromEntries(H.checks.map((c) => [c.v, true])),
    type: 0, pages: P.types[0].def, f: Object.fromEntries(P.feats.map((f) => [f.v, !!f.on])),
  };
  let shownIds = null;

  /* ---------- hiring ---------- */
  const hire = () => {
    const role = H.roles[S.role], kind = H.kinds[S.kind];
    const all = H.evidence.filter((e) => e.roles.includes(role.v));
    const ev = all.filter((e) => S.g[e.g]);
    return { role, kind, ev, hidden: all.length - ev.length, title: fill(H.titleFmt, { role: role.label, kind: kind.word }) };
  };
  const evRow = (e, i, isNew) => h('li', { class: isNew ? 'fit-in' : null, style: isNew ? `--i:${i}` : null },
    h('a', { href: e.href },
      h('span', { class: 'fit-ev-n' }, e.n), h('span', { class: 'fit-ev-u mono' }, e.u),
      h('span', { class: 'fit-ev-t' }, e.t), h('span', { class: 'fit-ev-s' }, e.s)));

  function renderHire(anim) {
    const s = hire();
    $('#fit-role-v', section).textContent = s.role.label;
    $('#fit-kind-v', section).textContent = s.kind.label;
    $('#fit-title', section).textContent = s.title;
    const n = $('#fit-n', section);
    if (n.textContent !== pad2(s.ev.length)) { n.textContent = pad2(s.ev.length); if (anim) bump(n); }
    const list = $('#fit-ev', section);
    const prev = shownIds || new Set(s.ev.map((e) => e.id));
    list.replaceChildren(...(s.ev.length ? s.ev.map((e, i) => evRow(e, i, anim && !prev.has(e.id))) : [h('li', { class: 'fit-empty' }, H.empty)]));
    shownIds = new Set(s.ev.map((e) => e.id));
    const more = $('#fit-more', section);
    more.hidden = !s.hidden; more.textContent = fill(H.hiddenFmt, { n: s.hidden });
    return s;
  }

  /* ---------- project ---------- */
  const project = () => {
    const T = P.types[S.type];
    const pages = T.pages.slice(0, S.pages);
    const feats = P.feats.filter((f) => S.f[f.v]);
    const st = P.steps;
    const steps = [...st.start.map((x) => fill(x, { pages: S.pages })), ...['price', 'pay', 'book', 'wa', 'ai'].filter((k) => S.f[k]).map((k) => st[k]), ...st.end];
    return { T, pages, feats, steps, title: T.name };
  };
  let prevSteps = null;
  function renderProject(anim) {
    const s = project();
    $('#fit-ptitle', section).textContent = s.title;
    $('#fit-pages-v', section).textContent = S.pages;
    setNum($('#fit-pn', section), s.pages.length, anim);
    $('#fit-pl', section).textContent = s.pages.join(' · ');
    setNum($('#fit-fn', section), s.feats.length, anim);
    $('#fit-fl', section).textContent = s.feats.length ? s.feats.map((f) => f.t).join(' · ') : P.featsNone;
    setNum($('#fit-sn', section), s.steps.length, anim);
    const was = prevSteps || new Set(s.steps);
    $('#fit-steps', section).replaceChildren(...s.steps.map((t, i) => h('li', { class: anim && !was.has(t) ? 'fit-in' : null, style: '--i:0' }, t)));
    prevSteps = new Set(s.steps);
    return s;
  }

  /* ---------- shared ---------- */
  const setNum = (el, v, anim) => { const t = pad2(v); if (el.textContent !== t) { el.textContent = t; if (anim) bump(el); } };
  function bump(el) {
    if (reduced()) return;
    el.classList.remove('fit-bump'); void el.offsetWidth; el.classList.add('fit-bump');
  }
  let busyT = 0;
  function busy() {
    if (reduced()) return;
    root.dataset.busy = 'fit'; clearTimeout(busyT);
    busyT = setTimeout(() => { if (root.dataset.busy === 'fit') delete root.dataset.busy; }, 650);
  }

  function render(anim) {
    anim = anim && !reduced();
    const isHire = S.mode === 'hire';
    $$('[data-for]', section).forEach((el) => { el.hidden = el.dataset.for !== S.mode; });
    const s = isHire ? renderHire(anim) : renderProject(anim);
    $('#fit-live', section).textContent = isHire
      ? `${s.title}: ${s.ev.length} ${H.countK}`
      : `${s.title}: ${fill(P.pagesLine, { n: s.pages.length, list: s.pages.join(', ') })}`;
    return s;
  }

  function brief(go) {
    if (S.mode === 'hire') {
      const s = hire();
      if (!s.ev.length && !go) { emit('brief:clear', { from: 'fit' }); return; }
      emit('brief:update', {
        from: 'fit', mode: 'hire', title: s.title, role: s.role.label, kind: s.kind.label, go: !!go,
        ids: s.ev.map((e) => e.id), lines: s.ev.map((e) => `${e.n} ${e.u} · ${e.t}`),
      });
    } else {
      const s = project();
      emit('brief:update', {
        from: 'fit', mode: 'project', title: s.title, go: !!go,
        project: { type: s.T.v, name: s.title, pages: s.pages.length, features: s.feats.map((f) => f.v) },
        lines: [fill(P.pagesLine, { n: s.pages.length, list: s.pages.join(', ') }), fill(P.featsLine, { list: s.feats.length ? s.feats.map((f) => f.t).join(', ') : P.featsNone })],
      });
    }
  }

  function changed() { S.touched = true; render(true); busy(); brief(false); }

  /* ---------- controls ---------- */
  radios($('#fit-mode', section), (v) => {
    S.mode = v;
    const out = $(`#fit-out-${v}`, section), cfg = $(`#fit-cfg-${v}`, section);
    changed();
    if (!reduced()) [cfg, out].forEach((el) => { el.classList.remove('fit-swap'); void el.offsetWidth; el.classList.add('fit-swap'); });
  });

  dial($('#fit-role', section), { labels: H.roles.map((r) => r.label), value: 0, label: H.roleAria, onChange: (v) => { S.role = v; changed(); } });
  dial($('#fit-kind', section), { labels: H.kinds.map((k) => k.label), value: 0, label: H.kindAria, onChange: (v) => { S.kind = v; changed(); } });
  toggles($$('#fit-checks .toggle', section), (b, v) => { S.g[b.dataset.g] = v; changed(); });

  const pagesSl = slider($('#fit-pages', section), {
    labels: Array.from({ length: P.pagesMax }, (_, i) => String(i + 1)), value: S.pages - 1, label: P.pagesAria,
    onChange: (v) => { S.pages = v + 1; changed(); },
  });
  radios($('#fit-types', section), (v) => {
    S.type = Math.max(0, P.types.findIndex((t) => t.v === v));
    S.pages = P.types[S.type].def; pagesSl.set(S.pages - 1, false);
    changed();
  });
  toggles($$('#fit-feats .toggle', section), (b, v) => { S.f[b.dataset.f] = v; changed(); });

  $$('[data-attach]', section).forEach((b) => {
    b.hidden = false;
    b.addEventListener('click', () => { S.touched = true; brief(true); });
  });

  setStatus('fit', () => {
    if (S.mode === 'hire') { const s = hire(); return fill(D.status.hire, { title: s.title, n: s.ev.length }); }
    const s = project(); return fill(D.status.project, { title: s.title, pages: s.pages.length });
  });

  render(false);
}
