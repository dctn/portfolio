# Build contract: how sections plug into the site

Read this first, before `memory/04-design-brief.md`, `memory/02-decisions.md` (newest entries win) and `memory/03-about-me.md`.

## 1. Folders
```
site/
├── eleventy.config.js        lead: filters json, pretty, pad2, fill, byIds, where, url, slugify
├── src/
│   ├── _data/                one JSON file per owner (all visible text lives here)
│   ├── _includes/
│   │   ├── base.njk          lead: <head>, theme pre-paint, CSS links, JSON payload
│   │   ├── bar.njk           lead: top bar, theme switch, Plain view button
│   │   ├── sec-head.njk      lead: shared numbered section head
│   │   ├── footer.njk, plain-content.njk    lead
│   │   └── sections/<name>.njk              section owner
│   ├── assets/
│   │   ├── css/main.css      lead: tokens and shared components (read only for workers)
│   │   ├── css/sections/<name>.css          section owner
│   │   ├── js/app.js, core.js, ui.js        lead (read only for workers)
│   │   ├── js/sections/<name>.js            section owner (entry, default export init)
│   │   ├── js/sections/<name>-*.js          section owner (helper modules, e.g. query-search.js)
│   │   ├── img/  fonts/                     shared; add files, don't rename existing ones
│   ├── index.njk             lead: the home template, registers the sections
│   ├── plain.njk, 404.njk    lead
└── tests/lib.mjs             lead: the test helper. Your tests: tests/<name>.mjs
```

## 2. Who owns what
Edit ONLY your own files. If you need a change in a shared file, ask the lead through "main" and don't edit it yourself.

| Section | DOM id | Files (njk / js / css) | Data file | Owner |
|---|---|---|---|---|
| 0 Loader | `loader` | `loader.*` | `hero.json` → `loader` | lead |
| 01 Hero / Model | `model` | `hero.*` | `hero.json` | lead |
| 02 Query the work | `query` | `query.*`, `query-*.js` | `work.json` | **query worker** |
| 03 Model card | `card` | `card.*` | `card.json` | lead |
| 04 Fit | `fit` | `fit.*` | `fit.json` | **fit+request worker** |
| 05 Videos | `videos` | `videos.*` | `videos.json` | **videos worker** |
| 06 Request | `request` | `request.*` | `request.json` | **fit+request worker** |
| bar, footer, Plain view, /plain/, 404 | | | `site.json`, `card.json` | lead |

`work.json` and `query-search.js` already hold verified content and a working cosine search: an index of items with vectors, checkpoint logs, the lexicon and suggestions. Keep the facts, and extend or reshape the rest as you need.

## 3. Adding a section
A section has three files: `_includes/sections/<name>.njk`, `assets/js/sections/<name>.js` and `assets/css/sections/<name>.css`. It is registered by its name in `src/index.njk` → `sections: [...]` (front matter). The lead does the registration, and the stubs already exist.

The root element must stay like this:
```njk
<section class="sec" id="<dom id>" data-section="<name>" aria-labelledby="<name>-h">
  {% set d = { num: fit.num, label: fit.label, h: fit.h, sub: fit.sub, hid: 'fit-h' } %}{% include "sec-head.njk" %}
  <div class="sec-body wrap"> … </div>
</section>
```

**Render real HTML in the template**: text, lists, links and the no-JS fallback. JS only enhances it. With JS off, a section must still read correctly.

The JS module looks like this:
```js
export default function init(ctx) {
  const { section, data, $, $$, h, fill, emit, on, setStatus, onVisible, colors, reduced, isPhone, asset, openMail } = ctx;
  const D = data.fit;             // your data file, same object the template used
}
```
`app.js` imports every registered module in parallel and calls `init` in page order. It may be async. Errors are caught and logged, and a logged error fails the tests.

CSS: scope every rule under `#<dom id>` or a `.<name>-` class prefix. Use only the tokens below. Don't restyle shared classes globally.

## 4. Shared look (concept 1 "Training Run"); main.css
- **Tokens:**
  - Colours: `--bg --bg-2 --bg-3 --ink --ink-2 --ink-3 --rule --rule-2 --acc --acc-ink --acc-soft --hatch --shadow --scrim --photo` (a filter for photos).
  - Easing: `--ease` (expo-out, the only easing).
  - Sizes: `--dur --pad --maxw --gap --bar-h`.
  - Type: `--t-mono --t-mono-s --t-body --t-lede --t-h3 --t-h2 --t-num`.
  - Fonts: `--f-sans` (Archivo, tight: `font-stretch: 62–75%` + weight 800 for display), `--f-serif` (Instrument Serif italic, emphasis words only), `--f-mono` (JetBrains Mono, labels, numbers, specs).
- Light (`#f3f1eb` paper) and dark (`#0c0d0f`) are both designed. Use tokens and never hard-code colours. Canvases read `colors()` and redraw on `theme:change`.
- **ONE accent** (cobalt `--acc`), used sparingly. No gradients, glass, glow, bounce, emoji or icons in circles.
- **Classes:**
  - Text: `.wrap .sec .sec-head .kicker .num .h2 .h3 .sec-sub .sec-body .mono .label .serif .dim .acc .big-num`.
  - Buttons: `.btn-solid .btn-line .btn-sm .btn-wide .link`.
  - Controls: `.seg` (buttons with role=radio, aria-checked), `.chips .chip` (aria-pressed/aria-checked), `.tags`, `.toggle .toggles` (role=switch, aria-checked; markup `<button class="toggle" role="switch" aria-checked="false"><span class="bit"></span><span class="t">…</span><span class="s">…</span></button>`).
  - Fields and frames: `.field .input`, `.panel .panel-top .panel-body .demo-tag`, `.note`, `.ph` (placeholder slot; none in use now), `.rv` (reveal on enter), `.sr-only`.
- **Controls in `ui.js`** (import from `'../ui.js'`):
  - `radios(group, onChange)`
  - `toggles(btns, onChange)`
  - `slider(host, {labels, value, label, onChange})`
  - `dial(host, {labels, value, label, onChange})` (concept 4 rotary knob, role=slider, drag/tap labels/keys)
  - `dropdown(btn, {options, value, label, onChange})`
  - All are keyboard, pointer and touch accessible. Nothing is left as a browser default.
- **Motion:** 400–800 ms, `var(--ease)`. Animate transform/opacity/clip-path. With `reduced()` true, show the final state at once. Pause canvas loops offscreen with `onVisible`.
- **Phone (390 px):** every interaction gets its own touch version. Nothing works by hover only. Tap targets are at least 44 px. No element may be wider than the viewport.

## 5. Data → JS
- Every `src/_data/*.json` is available to templates by file name (`work`, `fit`…). The same objects are inlined once as `<script type="application/json" id="site-data">` and exposed as `core.data.<file>`. Never repeat visible text in JS. If you need a new string, add it to your data file.
- If a new data file isn't inlined yet, ask the lead. The payload list is in `base.njk`.
- Asset paths: `asset('img/x.webp')` (it adds the `/portfolio/` prefix). In templates use `{{ '/assets/img/x.webp' | url }}`.
- Templates: `{{ str | fill({n: 3}) }}` fills `{placeholders}`, and `fill()` in JS does the same. Other filters: `json`, `pretty`, `pad2`, `byIds(ids)`, `where(key, val)`.

## 6. Events between sections (on `document`, via `emit(name, detail)` / `on(name, fn)`)
| Event | Sent by | detail | Who listens |
|---|---|---|---|
| `brief:update` | query, fit | `{ from: 'query'\|'fit', mode: 'hire'\|'project'\|'hello', title, lines: [string], ids?: [itemId], role?, kind?, project?, go?: bool }` | request: keeps the newest per `from` and shows them as attachments. If the visitor hasn't picked a type yet, it sets type = mode. `go: true` makes it scroll to and focus the request. |
| `brief:clear` | query, fit | `{ from }` | request removes that attachment |
| `theme:change` | app | `{ theme: 'light'\|'dark', pref }` | any canvas |
| `loader:done` | loader | `{}` (also `window.__loaderDone = true`) | hero starts training |
| `app:ready` | app | `{}` after every init (also `<html class="ready">`) | tests |

Fit may also listen to `brief:update` with `from: 'query'` (e.g. to preselect). Hiring is always the first and default mode.

Top bar: `setStatus('<dom id>', () => 'text')` sets what the bar shows while your section is in view (put the strings in your data file). Set `document.documentElement.dataset.busy = '<dom id>'` while something runs, so the bar's dot blinks.

## 7. Content rules (strict; full list in the brief)
- **Use only real numbers:**
  - MockZen 40+ paying users
  - CampusFest 100+ users at its first live event
  - Built and ran 15+ live e-commerce sites at Critic Tech
  - Phishing F1 0.973 (P 0.975, R 0.971)
  - Sales R² 0.92, MAE ≈ 15
  - Emotion CNN 67% (6 versions; v5 65.6; ~50 early; v2–v4 only "lower")
  - Churn ANN 83% val
  - Best Paper AI-SDSC'25 (Dec 2025)
  - 100+ videos
  - Lighthouse accessibility 87 → 100, SEO 92 → 100
- Anything else that looks like data is labelled **sample** or **demo**.
- **IBT Aura**, public items only: "IBT Aura Pvt Ltd: AI & ML Engineering Intern · Jul – Nov 2026", the Clarus Health Android app on Google Play, product-website Lighthouse, and the Attention Test (link text "Attention Test").
- **Must appear NOWHERE:**
  - The word "Adarna" in visible text
  - A Windows app, 1,488 → 10, 1.8 s → 0.66 s
  - Backend, iOS/iPhone, voice or focus music for that job
  - Any phone number
- Client sites: Advent Tours and Vamsi's Woodside only.
- No live links to mockzen.tech, campusfest.live or upchatz.com. UpChatz is "launching soon".
- **No placeholders left.** Contact = email, GitHub, LinkedIn, Kaggle, resume PDF. No WhatsApp contact, no phone, no prices ("Price and timeline: quoted after a short chat…"). content-check fails on "owner to fill" or wa.me.
- **Recruiters first:** hiring is the first and default option in every choice, form and suggestion list. Freelance is short and secondary.
- **Videos:** no thumbnails, frames, photos or embeds. Show 100+, no dates, and "show the making" as animation.
- **Request:** nothing opens on its own. The visitor compiles, sees a preview, then clicks a real `<a href="mailto:…">` or calls `openMail(url)` from a click. Copy text works too.

## 8. Build, run, test
- `npm run dev` is the dev server at **http://localhost:4500/portfolio/** (the lead keeps it running; it rebuilds `_site` on save). Never use port 5173. `?noloader` skips the loader.
- Workers, so builds don't collide: build into your own folder with `npx @11ty/eleventy --output=_site-<name>` and run your tests with `SITE_DIR=_site-<name> OUT_SUB=<name> node tests/<name>.mjs`.
- `tests/lib.mjs` gives you:
  - `serve(port)`: serves the build under /portfolio/, with 404.html for unknown paths. Use a port of your own: query 4521, fit/request 4522, videos 4523.
  - `launch()`: Edge via Playwright.
  - `newPage(browser, {device: DESKTOP|PHONE, theme: 'light'|'dark', reduced})` returns `{page, errors, captured}`.
  - `scrollTo(page, selector, block)`: scroll an element into view. Use it instead of `locator.scrollIntoViewIfNeeded`, which jumps to a nonsense position under phone emulation.
  - `home(page, url)`: opens `?noloader` and waits for `html.ready`.
  - `overflow(page)`, `shot(page, name, opts)`, `shotEl(page, selector, name)`, and `test/run/assert/noErrors`.
- **Safety, never removed:**
  - `newPage` blocks every mailto:, tel:, WhatsApp and external link click (it captures them instead).
  - It stubs `window.open` and replaces `openMail` with a capture.
  - It aborts every non-local request.
  - Assert on `await captured()`.
  - Never test with a raw browser that has no guard.
- Each test must:
  - Run at desktop 1440×900 and phone 390×844, in light and dark, plus one reduced-motion run.
  - Have no console errors, page errors or failed requests.
  - Have `overflow(page)` return `[]`.
  - Leave screenshots in `tests/out/<name>/`.
  - Then LOOK at the screenshots and fix what's cramped or broken.
