// The index: free text → a vector over a small vocabulary → cosine similarity against every item.
// Pure functions; the vocabulary and the item vectors come from work.json.

export function normalize(v) {
  let n = 0; for (const x of Object.values(v)) n += x * x; n = Math.sqrt(n);
  if (!n) return {}; const o = {}; for (const [k, x] of Object.entries(v)) o[k] = x / n; return o;
}
export function cosine(a, b) { let s = 0; for (const k in a) if (b[k]) s += a[k] * b[k]; return s; }
export function topTerms(v, n = 4) { return Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, n); }

export function createIndex(W) {
  const ITEMS = W.items.map((it) => ({ ...it, v: normalize(it.vec) }));
  const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
  const LEX = new Map();
  for (const [dim, words] of Object.entries(W.lexicon.words)) for (const w of words.split(/\s+/)) {
    const v = LEX.get(w) || {}; v[dim] = Math.max(v[dim] || 0, 1); LEX.set(w, v);
  }
  for (const [w, v] of Object.entries(W.lexicon.extra)) LEX.set(w, { ...(LEX.get(w) || {}), ...v });
  const KEYS = [...LEX.keys()].sort((a, b) => a.length - b.length);
  const STOP = new Set(W.lexicon.stop.split(' '));

  // query expansion: dims that co-occur across the index leak a little weight into each other (a tiny LSA)
  const CO = {};
  for (const it of ITEMS) for (const d1 in it.v) for (const d2 in it.v) if (d1 !== d2) { CO[d1] ??= {}; CO[d1][d2] = (CO[d1][d2] || 0) + it.v[d1] * it.v[d2]; }
  for (const d1 in CO) { const m = Math.max(...Object.values(CO[d1])); for (const d2 in CO[d1]) CO[d1][d2] /= m; }
  function expand(q, a = 0.3) {
    if (!Object.keys(q).length) return q;
    const o = { ...q };
    for (const [d, x] of Object.entries(q)) for (const [d2, c] of Object.entries(CO[d] || {})) o[d2] = (o[d2] || 0) + a * x * c * c;
    return normalize(o);
  }

  function embed(text) {
    const vec = {}; const terms = []; const ignored = [];
    const add = (v, w = 1) => { for (const [d, x] of Object.entries(v)) vec[d] = (vec[d] || 0) + x * w; };
    let t = ' ' + String(text || '').toLowerCase().replace(/e-commerce/g, 'ecommerce').replace(/[^a-z0-9஀-௿+ ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    for (const [p, v] of Object.entries(W.lexicon.phrases)) if (t.includes(' ' + p + ' ')) { add(v); terms.push({ word: p, dims: v }); t = t.replace(' ' + p + ' ', ' '); }
    for (const raw of t.trim().split(' ')) {
      if (!raw || STOP.has(raw)) continue;
      let v = LEX.get(raw), w = 1;
      if (!v) for (const s of ['s', 'es', 'ing', 'ed', 'er']) if (raw.endsWith(s) && LEX.get(raw.slice(0, -s.length))) { v = LEX.get(raw.slice(0, -s.length)); break; }
      if (!v && raw.length >= 3) { const k = KEYS.find((k) => k.startsWith(raw)); if (k) { v = LEX.get(k); w = 0.55; } }
      if (v) { add(v, w); terms.push({ word: raw, dims: v, partial: w < 1 }); } else if (raw.length > 1) ignored.push(raw);
    }
    const raw = normalize(vec);
    return { vec: expand(raw), raw, terms, ignored };
  }

  const searchable = (it) => it.kind !== 'tool';
  function search(qv, k = 5, filter = searchable) {
    return ITEMS.filter(filter).map((it) => ({ it, s: cosine(qv, it.v) })).sort((a, b) => b.s - a.s || (b.it.primary ? 1 : 0) - (a.it.primary ? 1 : 0)).slice(0, k);
  }
  function neighbours(item, k = 3) {
    return ITEMS.filter((o) => o !== item && o.kind !== 'tool').map((o) => ({ it: o, s: cosine(item.v, o.v) })).sort((a, b) => b.s - a.s).slice(0, k);
  }
  return { ITEMS, byId, embed, search, neighbours, cosine };
}
