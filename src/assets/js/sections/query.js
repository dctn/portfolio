// 02 · Query the work. Type a need → it becomes a vector → a probe flies across the work map → the k nearest light up
// with cosine scores; open one → a case study unfolds with a mini demo and its checkpoint history (concept 1's training log).
// Phone: the map becomes a swipeable deck of clusters. "Carry this into the request" emits brief:update.
import { createIndex, topTerms } from './query-search.js';
import { WorkMap } from './query-map.js';
import { buildDemo } from './query-demos.js';

export default function init(ctx) {
  const { section, data, $, $$, h, fill, emit, on, setStatus, onVisible, colors, reduced, isPhone, asset, root, pad2 } = ctx;
  if (!section) return;
  const W = data.work, U = W.ui, SS = data.site.status;
  const index = createIndex(W);
  const { ITEMS, byId } = index;
  const CL = W.clusters;
  const BA = W.demos.lighthouse.views.map((v) => v.t);
  const live = $('.q-live', section);
  const S = { q: '', qv: {}, results: [], k: U.kDefault || 5, selected: null, carried: false };
  const smooth = () => (reduced() ? 'auto' : 'smooth');
  const clusterName = (c) => (CL[c] ? CL[c].name : c);
  const metaOf = (it) => (it.kind === 'record' ? it.short : it.result || it.kicker || it.short || '');
  const tag = (it) => (it.kind === 'service' ? U.legend.service : it.kind === 'tool' ? U.legend.tool : clusterName(it.cluster));

  /* ——— elements ——— */
  const form = $('.q-form', section), qIn = $('#q-in', section);
  const vecEl = $('.q-vec', section), resEl = $('.q-results', section);
  const chips = $$('.q-suggest .chip', section);
  const kVals = $$('[data-kv]', section);
  const cv = $('.q-cv', section), hint = $('.q-hint', section);
  const track = $('.q-deck-track', section), dnav = $('.q-deck-nav', section);
  const caseEl = $('.q-case', section);

  /* ——— the map ——— */
  const map = new WorkMap(cv, {
    items: ITEMS, clusters: CL, colors, ui: U,
    onPick: (it) => openItem(it.id, { scroll: true, from: cv }),
    onHint: () => { hint.classList.add('on'); clearTimeout(hint._t); hint._t = setTimeout(() => hint.classList.remove('on'), 1800); },
  });
  let seen = false;
  // own observer: core onVisible reads es[0], which can be a stale entry when two arrive in one batch
  const watch = (node, fn) => {
    if (!('IntersectionObserver' in window)) { onVisible(node, fn); return; }
    new IntersectionObserver((es) => fn(es[es.length - 1].isIntersecting), { rootMargin: '80px' }).observe(node);
  };
  watch(cv, (v) => {
    map.setVisible(v);
    // the first time the map comes into view, fly the probe in for the current query
    if (v && !seen) { seen = true; if (S.results.length && !reduced()) { map.probe = null; map.setResults(S.results, probeAt(S.results), S.q); markBusy(); } }
  });
  on('theme:change', () => map.setTheme());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => map.kick());
  $('[data-z="in"]', section).addEventListener('click', () => map.zoomStep(1.4));
  $('[data-z="out"]', section).addEventListener('click', () => map.zoomStep(1 / 1.4));
  $('[data-z="fit"]', section).addEventListener('click', () => map.fit(true));

  /* ——— query ——— */
  function probeAt(res) {
    const w = res.map((r) => Math.pow(r.s, 4)); const sw = w.reduce((a, b) => a + b, 0) || 1;
    let x = res.reduce((a, r, i) => a + r.it.x * w[i], 0) / sw, y = res.reduce((a, r, i) => a + r.it.y * w[i], 0) / sw;
    x = x * .7 + res[0].it.x * .3; y = y * .7 + res[0].it.y * .3;
    return { x: x + .03, y: y - .05 };
  }
  let busyT = 0;
  function markBusy() {
    if (reduced()) return;
    root.dataset.busy = 'query'; clearTimeout(busyT);
    busyT = setTimeout(() => { if (root.dataset.busy === 'query') delete root.dataset.busy; }, 1300);
  }
  function runQuery(text, o = {}) {
    const e = index.embed(text); S.q = String(text || '').trim(); S.qv = e.vec;
    S.results = S.q ? index.search(e.vec, S.k).filter((r) => r.s > .06) : [];
    S.ids = new Set(S.results.map((r) => r.it.id));
    // the vector, shown honestly
    if (!S.q) vecEl.replaceChildren(U.vecEmpty);
    else if (!Object.keys(e.vec).length) vecEl.replaceChildren(U.vecNone);
    else {
      const kids = ['q = [ '];
      topTerms(e.raw, 5).forEach(([d, x], i) => { if (i) kids.push(' · '); kids.push(h('b', {}, d), ' ' + x.toFixed(2)); });
      kids.push(' ] ', h('span', { class: 'dim' }, U.vecExpansion));
      e.ignored.slice(0, 3).forEach((w) => kids.push(' ', h('s', { class: 'dim' }, w)));
      vecEl.replaceChildren(...kids);
    }
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.q.toLowerCase() === S.q.toLowerCase())));
    if (S.results.length) { map.setResults(S.results, probeAt(S.results), S.q); markBusy(); } else map.clearResults();
    renderResults(o.quiet); renderDeck(); refreshCaseSim();
    if (S.carried) { S.carried = false; paintCarry(); }
  }
  let qt = 0;
  qIn.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => runQuery(qIn.value), 170); });
  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(qt); runQuery(qIn.value); if (isPhone()) qIn.blur(); });
  chips.forEach((c) => c.addEventListener('click', () => { qIn.value = c.dataset.q; clearTimeout(qt); runQuery(c.dataset.q); }));
  const setK = (k) => { S.k = Math.max(3, Math.min(8, k)); kVals.forEach((n) => { n.textContent = S.k; }); runQuery(S.q, { quiet: true }); };
  $$('[data-k]', section).forEach((b) => b.addEventListener('click', () => setK(S.k + +b.dataset.k)));

  function resBtn(r, i, top, place) {
    const it = r.it;
    const b = h('button', {
      class: 'q-res' + (top ? ' top' : ''), type: 'button', 'data-id': it.id, 'aria-current': String(S.selected === it.id),
      'aria-label': fill(U.simAria, { title: it.title, s: r.s.toFixed(2) }),
      onclick: () => openItem(it.id, { scroll: true, from: b }),
      onmouseenter: () => { map.hover = it; map.kick(); }, onmouseleave: () => { map.hover = null; map.kick(); },
      onfocus: () => { map.hover = it; map.kick(); }, onblur: () => { map.hover = null; map.kick(); },
    },
    h('span', { class: 'q-res-n mono' }, pad2(i + 1)),
    h('span', { class: 'q-res-t' }, it.title, h('span', { class: 'q-res-m mono' }, (it.kind === 'service' ? '◆ ' : '') + (place === 'cluster' ? '' : tag(it) + ' · ') + metaOf(it))),
    h('span', { class: 'q-res-s mono' }, h('b', {}, r.s.toFixed(2)), h('i', { style: `--w:${Math.max(0, r.s * 100).toFixed(0)}%` })));
    if (place === 'cluster' && S.ids && S.ids.has(it.id)) b.classList.add('hit');
    return b;
  }
  function renderResults(quiet) {
    if (!S.results.length) { resEl.replaceChildren(h('li', { class: 'q-empty mono' }, S.q ? U.resultsEmpty : U.resultsIdle)); return; }
    resEl.replaceChildren(...S.results.map((r, i) => h('li', { class: quiet || reduced() ? '' : 'q-in', style: `--i:${i}` }, resBtn(r, i, i === 0))));
  }

  /* ——— phone: swipeable deck of clusters ——— */
  function renderDeck() {
    const cards = [{ name: U.nearest, sub: fill(U.kVal, { k: S.k }), list: S.results.length ? S.results : null, near: true }];
    for (const c of W.deckOrder) {
      const its = ITEMS.filter((i) => i.cluster === c).map((it) => ({ it, s: index.cosine(S.qv, it.v) })).sort((a, b) => b.s - a.s || (b.it.primary ? 1 : 0) - (a.it.primary ? 1 : 0));
      cards.push({ name: CL[c].name, note: CL[c].note, sub: fill(U.deckSub, { n: its.length }), list: its });
    }
    const keep = track.scrollLeft;
    track.replaceChildren(...cards.map((c, ci) => {
      const card = h('article', { class: 'q-card' + (c.near ? ' near' : ''), 'aria-label': c.name },
        h('header', { class: 'q-card-h' }, h('b', { class: 'serif' }, c.name), h('span', { class: 'mono dim' }, c.sub)),
        c.note ? h('p', { class: 'q-card-note mono dim' }, c.note) : null);
      if (!c.list) card.append(h('p', { class: 'q-empty mono' }, S.q ? U.resultsEmpty : U.deckEmpty));
      else card.append(h('ol', {}, c.list.slice(0, 8).map((r, i) => h('li', {}, resBtn(r, i, c.near && i === 0, c.near ? 'deck' : 'cluster')))));
      return card;
    }));
    dnav.replaceChildren(...cards.map((c, i) => h('button', { type: 'button', 'aria-label': fill(U.deckShow, { name: c.name }), onclick: () => scrollDeck(i) }, h('i'))));
    track.scrollLeft = keep; syncDeck();
  }
  function scrollDeck(i) {
    const c = track.children[i]; if (!c) return;
    track.scrollTo({ left: c.offsetLeft - track.offsetLeft - (track.clientWidth - c.offsetWidth) / 2, behavior: smooth() });
  }
  function deckIndex() {
    const mid = track.scrollLeft + track.clientWidth / 2; let best = 0, bd = Infinity;
    [...track.children].forEach((c, i) => { const d = Math.abs(c.offsetLeft - track.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  function syncDeck() {
    const i = deckIndex(); [...dnav.children].forEach((b, j) => b.setAttribute('aria-current', String(i === j)));
    const c = track.children[i]; if (c) track.style.height = (c.offsetHeight + 6) + 'px'; // fit the visible card, no empty space below
  }
  track.addEventListener('scroll', () => requestAnimationFrame(syncDeck), { passive: true });

  /* ——— case study ——— */
  function ckHistory(it) {
    const L = it.log; if (!L) return null;
    const lines = h('div', { class: 'q-log mono' }, h('p', { class: 'ln', style: '--i:0' }, fill(U.ckLoad, { id: it.id })),
      L.rows.map((r, i) => h('p', { class: 'ln' + (r.state ? ' ' + r.state : '') + (r.ghost ? ' ghost' : ''), style: `--i:${i + 1}` },
        h('span', { class: 'k' }, r.k), h('span', {}, h('span', { class: 'v' }, r.v != null ? r.v : `${r.from} → ${r.to}`),
        r.state === 'miss' ? h('span', { class: 'mk' }, ' ' + U.logMissMark) : r.state === 'final' ? h('span', { class: 'mk' }, ' ' + U.ckFinal) : null,
        r.note ? h('span', { class: 'dim' }, ' · ' + r.note) : null))));
    let viz = null;
    if (L.chart === 'bars') {
      const rows = L.rows;
      viz = h('figure', { class: 'q-emo-plot' },
        h('div', { class: 'q-plot' },
          [100, 67, 50].map((g) => h('div', { class: 'q-gl' + (g === 67 ? ' acc' : ''), style: `bottom:${g}%` }, h('i', { class: 'mono' }, g + '%'))),
          h('div', { class: 'q-ebars' }, rows.map((r, i) => h('div', { class: 'q-eb' + (r.ghost ? ' ghost' : '') + (r.state ? ' ' + r.state : ''), style: `--h:${r.bar || 65.6};--i:${i}` },
            h('b', { class: 'mono' }, r.v), h('span', { class: 'mono' }, r.k))))),
        L.caption ? h('figcaption', { class: 'mono dim' }, L.caption) : null);
    } else if (L.chart === 'curve') {
      // illustrative shape only (no logged values): train keeps falling, validation turns up
      const pts = (f) => Array.from({ length: 41 }, (_, i) => { const x = i / 40; return (8 + x * 184).toFixed(1) + ',' + (8 + (1 - f(x)) * 104).toFixed(1); }).join(' ');
      const train = (x) => .92 * Math.exp(-3.2 * x) + .04, val = (x) => .95 * Math.exp(-3 * x) + .16 + .5 * Math.max(0, x - .38) ** 1.6;
      const S = (tag, at, ...k) => h(tag, { ...at, svg: true }, ...k);
      viz = h('figure', { class: 'q-curve' },
        h('svg', { viewBox: '0 0 200 124', role: 'img', 'aria-label': U.curveAria },
          S('line', { x1: 8, y1: 112, x2: 196, y2: 112, class: 'ax' }), S('line', { x1: 8, y1: 4, x2: 8, y2: 112, class: 'ax' }),
          S('polyline', { points: pts(train), class: 'tr' }), S('polyline', { points: pts(val), class: 'va' }),
          S('text', { x: 150, y: 93, class: 'lb', 'text-anchor': 'middle' }, U.curveTrain), S('text', { x: 150, y: 66, class: 'lb acc', 'text-anchor': 'middle' }, U.curveVal)),
        L.caption ? h('figcaption', { class: 'mono dim' }, L.caption) : null);
    } else if (L.chart === 'ba') {
      viz = h('figure', { class: 'q-ba' }, L.rows.map((r, i) => h('div', { class: 'q-ba-r', style: `--i:${i}` },
        h('p', { class: 'mono' }, r.k),
        h('div', { class: 'q-ba-row mono' }, h('span', { class: 'dim' }, BA[0]), h('i', { class: 'b', style: `--v:${r.from}` }), h('b', {}, r.from)),
        h('div', { class: 'q-ba-row mono' }, h('span', { class: 'dim' }, BA[1]), h('i', { class: 'a', style: `--v:${r.to}` }), h('b', { class: 'acc' }, r.to)))));
    }
    return h('section', { class: 'q-ck' + (viz ? ' has-viz' : '') },
      h('p', { class: 'label q-ck-h' }, U.ckH, h('span', { class: 'dim' }, ' · ' + L.title)),
      h('div', { class: 'q-ck-grid' }, lines, viz),
      L.note ? h('p', { class: 'note' }, L.note) : null);
  }
  function neighboursBlock(title, list) {
    return h('div', { class: 'q-nn' }, h('p', { class: 'label' }, title),
      list.map((n) => h('button', { type: 'button', class: 'q-nn-b', onclick: (e) => openItem(n.it.id, { scroll: true, from: e.currentTarget }) },
        h('span', {}, n.it.title), h('span', { class: 'mono' }, n.s.toFixed(2)))));
  }
  const simTxt = (it) => (S.q ? index.cosine(S.qv, it.v) : null);
  function refreshCaseSim() {
    const el = $('.q-case-sim', caseEl); const it = byId[S.selected]; if (!el || !it) return;
    const s = simTxt(it); el.hidden = s == null; if (s == null) return;
    el.replaceChildren(fill(U.simTo, { q: S.q.length > 24 ? S.q.slice(0, 23) + '…' : S.q }) + ' ', h('b', {}, s.toFixed(2)));
  }
  const carryBtn = () => $('.q-carry', caseEl);
  function paintCarry() { const b = carryBtn(); if (!b) return; const it = byId[S.selected]; b.textContent = S.carried ? U.carried : (it && it.kind === 'service' ? U.svcUse : U.carry); b.classList.toggle('done', S.carried); }
  function carry() {
    const it = byId[S.selected]; if (!it) return;
    const q = S.q || W.defaultQuery;
    const near = (S.results.length ? S.results : index.search(index.embed(q).vec, S.k)).filter((r) => r.it.kind === 'work').slice(0, 3);
    let detail;
    if (it.kind === 'service') {
      const sv = W.services[it.svc]; const proof = sv.proof.map((id) => byId[id]).filter(Boolean);
      detail = { from: 'query', mode: 'project', title: sv.title, ids: [it.id, ...sv.proof],
        lines: [fill(U.carrySvc, { title: sv.title, for: sv.for }), fill(U.carryProof, { list: proof.map((p) => p.title).join(', ') })], go: true };
    } else {
      const ids = [it.id, ...near.map((r) => r.it.id).filter((id) => id !== it.id)].slice(0, 4);
      const lines = [fill(U.carryQuery, { q }), fill(U.carryOpened, { title: it.title, result: metaOf(it) })];
      if (near.length) lines.push(fill(U.carryNearest, { list: near.map((r) => `${r.it.title} ${r.s.toFixed(2)}`).join(' · ') }));
      detail = { from: 'query', mode: 'hire', title: fill(U.carryTitle, { q }), lines, ids, go: true };
    }
    emit('brief:update', detail);
    S.carried = true; paintCarry();
  }
  function renderCase(it) {
    const kick = it.kicker || (it.kind === 'service' ? U.svcKick : it.kind === 'tool' ? U.toolKick : CL[it.cluster] ? CL[it.cluster].long : '');
    const main = [h('p', { class: 'q-case-kick mono' }, h('span', {}, kick), h('span', { class: 'q-case-sim', hidden: true })),
      h('h3', { class: 'q-case-h', id: 'q-case-h', tabindex: -1 }, it.title), it.short ? h('p', { class: 'q-case-short' }, it.short) : null];
    const facts = [];
    if (it.what) facts.push([U.whatK, it.what, 'wide']);
    if (it.built) facts.push([U.builtK, it.built, 'wide']);
    if (it.stack) facts.push([U.stackK, it.stack]);
    if (it.result) facts.push([U.resultK, it.result, 'num']);
    if (facts.length) main.push(h('dl', { class: 'q-facts' }, facts.map(([k, v, c]) => h('div', { class: c || '' }, h('dt', { class: 'label' }, k), h('dd', {}, v)))));
    main.push(ckHistory(it));
    const acts = h('div', { class: 'q-acts' }, h('button', { class: 'btn-solid q-carry', type: 'button', onclick: carry }, it.kind === 'service' ? U.svcUse : U.carry));
    if (it.url && !['site', 'live', 'attention', 'paper'].includes(it.demo)) acts.append(h('a', { class: 'btn-line', href: it.url, target: '_blank', rel: 'noopener' }, it.linkLabel || U.openLive, ' ', h('span', { 'aria-hidden': 'true' }, U.ext)));
    main.push(acts);

    const side = [];
    const demo = buildDemo(it, { data, ui: U, asset });
    if (demo) side.push(demo);
    if (it.kind === 'service') {
      const sv = W.services[it.svc];
      side.push(h('div', { class: 'panel q-demo' }, h('div', { class: 'panel-top' }, h('b', {}, U.svcBuild), h('span', { class: 'mono dim' }, fill(U.svcFor, { for: sv.for }))),
        h('div', { class: 'panel-body' }, h('ul', { class: 'q-build' }, sv.build.map((b) => h('li', {}, b))), h('p', { class: 'note q-mt-s' }, data.site.price.line))));
      side.push(neighboursBlock(U.svcProof, sv.proof.map((id) => byId[id]).filter(Boolean).map((p) => ({ it: p, s: index.cosine(it.v, p.v) }))));
    } else if (it.kind === 'tool') {
      side.push(neighboursBlock(U.usedIn, ITEMS.filter((o) => o.kind === 'work').map((o) => ({ it: o, s: index.cosine(it.v, o.v) })).sort((a, b) => b.s - a.s).slice(0, 4)));
    } else if (it.id === 'about') {
      side.push(h('div', { class: 'q-drow' }, h('a', { class: 'btn-line', href: '#card' }, U.aboutCard), h('a', { class: 'btn-line', href: '#request' }, U.aboutRequest)));
    } else if (it.cluster === 'content' && !demo) {
      const nw = ITEMS.filter((o) => o.kind === 'work' && o.cluster !== 'content').map((o) => ({ it: o, s: index.cosine(it.v, o.v) })).sort((a, b) => b.s - a.s)[0];
      side.push(h('div', { class: 'q-drow' }, h('a', { class: 'btn-line', href: '#videos' }, U.videoLink)));
      if (nw) side.push(neighboursBlock(U.reelNear, [nw]));
    }
    if (it.img && it.demo !== 'site') side.push(h('figure', { class: 'q-shot' }, h('img', { src: asset('img/' + it.img), alt: it.imgCap || it.title, width: it.imgW, height: it.imgH, loading: 'lazy', decoding: 'async' }), h('figcaption', { class: 'mono dim' }, it.imgCap || it.title)));
    if (it.kind !== 'tool' && it.kind !== 'service') side.push(neighboursBlock(U.nn, index.neighbours(it, 3)));

    caseEl.replaceChildren(h('div', { class: 'q-case-grid' }, h('div', { class: 'q-case-main' }, main.filter(Boolean)), h('div', { class: 'q-case-side' }, side)));
    refreshCaseSim();
  }
  function openItem(id, o = {}) {
    const it = byId[id]; if (!it) return;
    S.selected = id; S.carried = false; map.selected = id; map.kick();
    $$('.q-res', section).forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === id)));
    renderCase(it);
    if (o.scroll) {
      caseEl.scrollIntoView({ behavior: smooth(), block: 'start' });
      const hd = $('#q-case-h', caseEl); if (hd) hd.focus({ preventScroll: true });
    }
    // unfold from the point that was picked
    if (!reduced() && o.from) {
      const fr = o.from.getBoundingClientRect(), cr = caseEl.getBoundingClientRect();
      let ox = fr.left + fr.width / 2 - cr.left, oy = fr.top + fr.height / 2 - cr.top;
      if (o.from === cv && map.sx) { ox = fr.left + map.sx(it.x) - cr.left; oy = fr.top + map.sy(it.y) - cr.top; }
      caseEl.style.setProperty('--ox', ox + 'px'); caseEl.style.setProperty('--oy', oy + 'px');
      caseEl.classList.remove('unfold'); void caseEl.offsetWidth; caseEl.classList.add('unfold');
    }
    if (!reduced()) { caseEl.classList.remove('play'); void caseEl.offsetWidth; caseEl.classList.add('play'); }
  }
  caseEl.addEventListener('animationend', (e) => { if (e.target === caseEl) caseEl.classList.remove('unfold'); });

  /* ——— all work (plain list, rendered by the template) ——— */
  const all = $('.q-all', section);
  if (all) {
    all.open = false;
    $$('[data-open]', all).forEach((b) => { b.hidden = false; b.addEventListener('click', () => openItem(b.dataset.open, { scroll: true, from: b })); });
  }

  /* ——— status bar ——— */
  setStatus('query', () => (S.q ? fill(SS.query, { q: S.q.length > 28 ? S.q.slice(0, 27) + '…' : S.q, n: S.results.length }) : SS.queryEmpty));

  /* ——— boot: the default query (hiring first), default case ——— */
  live.classList.add('on');
  qIn.value = W.defaultQuery;
  openItem(W.defaultOpen);
  runQuery(W.defaultQuery, { quiet: true });
  window.__query = { S, map, openItem, runQuery, index };
}
