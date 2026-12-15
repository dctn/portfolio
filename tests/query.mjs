// 02 · Query the work — every interaction, desktop 1440 + phone 390, light + dark, plus reduced motion.
// Run: SITE_DIR=_site-query OUT_SUB=query node tests/query.mjs
import { serve, launch, newPage, overflow, shot, home, test, run, assert, noErrors, DESKTOP, PHONE } from './lib.mjs';

const S = await serve(4521); const B = await launch();
const BANNED = [/adarna/i, /windows/i, /1,488/, /0\.66\s*s/, /1\.8\s*s/, /\biOS\b/, /iphone/i, /focus music/i, /\+91/, /mockzen\.tech/i, /campusfest\.live/i, /upchatz\.com/i];

async function open(page, device) {
  await home(page, S.url);
  await page.evaluate(() => document.querySelector('#query').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(1200);
}
// element shot from a full-page capture (tall elements, no stitched fixed bar)
async function shotEl(page, selector, file) {
  await page.waitForTimeout(900);
  const box = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.max(0, r.left + scrollX - 8), y: r.top + scrollY - 8, width: Math.min(r.width + 16, document.documentElement.clientWidth), height: r.height + 16 }; }, selector);
  await shot(page, file, { fullPage: true, clip: box });
}
const sel = (page) => page.evaluate(() => window.__query.S.selected);
const resultsTitles = (page) => page.$$eval('#query .q-results .q-res-t', (n) => n.map((x) => x.firstChild.textContent));
async function checkOverflow(page, where) { const o = await overflow(page); assert(!o.length, `${where} overflow: ${o.join(', ')}`); }
async function listenBrief(page) {
  await page.evaluate(() => { window.__briefs = []; document.addEventListener('brief:update', (e) => window.__briefs.push(e.detail)); });
}
async function bannedCheck(page) {
  const t = await page.evaluate(() => document.querySelector('#query').innerText);
  for (const re of BANNED) assert(!re.test(t), 'banned text in #query: ' + re);
}

for (const theme of ['light', 'dark']) {
  test(`desktop ${theme}: query, k, map, case studies, demos, carry`, async () => {
    const { page, ctx, errors, captured } = await newPage(B, { device: DESKTOP, theme });
    await open(page, DESKTOP); await listenBrief(page);
    const tag = `desktop-${theme}`;
    // default: hiring first
    assert(await page.inputValue('#q-in') === 'ML internship', 'default query');
    const firstChip = await page.$eval('#query .q-suggest .chip', (c) => [c.textContent.trim(), c.getAttribute('aria-pressed')]);
    assert(firstChip[0] === 'ML internship' && firstChip[1] === 'true', 'ML internship chip first + pressed');
    assert((await resultsTitles(page)).length === 5, 'k=5 results by default');
    assert(/q = \[/.test(await page.textContent('#query .q-vec')), 'vector readout');
    await shot(page, `${tag}-01-query`);
    await checkOverflow(page, 'initial');

    // type a need
    await page.fill('#q-in', 'django online store'); await page.waitForTimeout(500);
    let titles = await resultsTitles(page);
    assert(titles.some((t) => /e-commerce|Online store/.test(t)), 'typing re-ranks: ' + titles.join(' | '));
    const status = await page.textContent('#bar-status-t');
    assert(/02 query/.test(status) && /django online store/.test(status), 'status bar: ' + status);
    // a query with no known terms
    await page.fill('#q-in', 'zzqx'); await page.waitForTimeout(450);
    assert(/no known terms/.test(await page.textContent('#query .q-vec')), 'honest empty vector');
    // suggestion
    await page.click('#query .q-suggest .chip[data-q="RAG / LLM work"]'); await page.waitForTimeout(300);
    titles = await resultsTitles(page);
    assert(/GenAI|Tamil exam|LangChain|AI on your/.test(titles[0]), 'RAG suggestion top: ' + titles[0]);
    assert(await page.getAttribute('#query .q-suggest .chip[data-q="RAG / LLM work"]', 'aria-pressed') === 'true', 'chip pressed');
    // k
    await page.click('#query [data-k="1"]'); await page.click('#query [data-k="1"]'); await page.waitForTimeout(200);
    assert((await resultsTitles(page)).length === 7, 'k=7');
    await page.click('#query [data-k="-1"]'); await page.waitForTimeout(200);
    assert((await resultsTitles(page)).length === 6, 'k=6');
    await page.waitForTimeout(1000);
    await shot(page, `${tag}-02-rag-k6`);

    // zoom buttons
    const cam = () => page.evaluate(() => ({ ...window.__query.map.cam }));
    const c0 = await cam();
    await page.click('#query [data-z="in"]'); await page.waitForTimeout(700);
    const c1 = await cam(); assert(c1.s > c0.s * 1.2, 'zoom in');
    await page.click('#query [data-z="out"]'); await page.waitForTimeout(700);
    assert((await cam()).s < c1.s, 'zoom out');
    // drag to pan
    const box = await page.locator('#query .q-cv').boundingBox();
    await page.mouse.move(box.x + 120, box.y + box.height - 60); await page.mouse.down();
    await page.mouse.move(box.x + 220, box.y + box.height - 20, { steps: 8 }); await page.mouse.up();
    const c2 = await cam(); assert(Math.abs(c2.x - c1.x) > .05, 'drag pans the map');
    // wheel without clicking first → hint, no zoom
    await page.click('#query [data-z="fit"]'); await page.waitForTimeout(900);
    const sFit = (await cam()).s;
    await page.locator('#query .q-console').hover();
    await page.evaluate(() => document.querySelector('#query .q-cv').dispatchEvent(new WheelEvent('wheel', { deltaY: -200, bubbles: true, cancelable: true, clientX: 900, clientY: 600 })));
    assert(await page.$eval('#query .q-hint', (n) => n.classList.contains('on')), 'wheel hint shows');
    assert(Math.abs((await cam()).s - sFit) < 1e-6, 'no wheel zoom without focus');
    // keyboard on the map
    await page.focus('#query .q-cv');
    const k0 = await cam();
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp');
    const k1 = await cam(); assert(k1.x !== k0.x && k1.y !== k0.y, 'arrow keys pan');
    await page.keyboard.press('+'); await page.waitForTimeout(600);
    assert((await cam()).s > k1.s, '+ zooms');
    await page.keyboard.press('0'); await page.waitForTimeout(900);
    assert(Math.abs((await cam()).s - sFit) < 1, '0 fits');
    // click a point on the map
    const pt = await page.evaluate(() => { const m = window.__query.map, it = window.__query.index.byId.sales; const r = m.c.getBoundingClientRect(); return { x: r.left + m.sx(it.x), y: r.top + m.sy(it.y) }; });
    await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(900);
    assert(await sel(page) === 'sales', 'map click opens a case: ' + await sel(page));
    await shot(page, `${tag}-03-case-sales`);

    // open from the ranked list
    await page.evaluate(() => document.querySelector('#query').scrollIntoView({ behavior: 'instant' }));
    await page.click('#query .q-suggest .chip[data-q="ML internship"]'); await page.waitForTimeout(300);
    const second = (await resultsTitles(page))[1];
    await page.click('#query .q-results li:nth-child(2) .q-res'); await page.waitForTimeout(900);
    assert((await page.textContent('#q-case-h')).trim() === second, 'list opens case: ' + second);
    assert(await page.evaluate(() => document.activeElement && document.activeElement.id === 'q-case-h'), 'focus moves to the case heading');

    // checkpoint history: emotion (kept in the log, v2–v4 ghosts)
    await page.evaluate(() => window.__query.openItem('emotion', { scroll: true }));
    await page.waitForTimeout(1500);
    const emo = await page.evaluate(() => ({ bars: document.querySelectorAll('#query .q-eb').length, ghost: document.querySelectorAll('#query .q-eb.ghost').length, log: document.querySelector('#query .q-log').innerText }));
    assert(emo.bars === 6 && emo.ghost === 3, 'emotion bars ' + JSON.stringify(emo));
    assert(/kept in the log/.test(emo.log) && /67\.0/.test(emo.log) && /~50/.test(emo.log), 'emotion log');
    await shotEl(page, '#query .q-case', `${tag}-04-case-emotion`);
    // emotion demo slider by keyboard
    await page.focus('#query .q-rg'); await page.keyboard.press('End');
    assert(await page.getAttribute('#query .q-rg', 'aria-valuenow') === '1', 'emotion slider');

    // lighthouse: before → after
    await page.evaluate(() => window.__query.openItem('auraweb', { scroll: true })); await page.waitForTimeout(400);
    await page.click('#query .q-demo [role="radio"][data-v="after"]'); await page.waitForTimeout(900);
    const g = await page.$$eval('#query .q-g-n', (n) => n.map((x) => x.textContent));
    assert(g.join() === '100,100', 'lighthouse after: ' + g);
    await shotEl(page, '#query .q-case', `${tag}-05-case-lighthouse`);

    // mockzen demo
    await page.evaluate(() => window.__query.openItem('mockzen', { scroll: true })); await page.waitForTimeout(300);
    await page.fill('#query .q-ta', 'I measured the results and compared the numbers, then chose the better page because users finished more often.');
    await page.click('#query .q-demo .btn-line'); await page.waitForTimeout(200);
    assert(/\/ 10/.test(await page.textContent('#query .q-bign')), 'mockzen score');
    await page.click('#query .q-demo [role="radio"][data-v="1"]');
    assert(/RAG/.test(await page.textContent('#query .q-dq')), 'mockzen question switch');
    await shotEl(page, '#query .q-case', `${tag}-06-case-mockzen`);
    // upchatz
    await page.evaluate(() => window.__query.openItem('upchatz', { scroll: true })); await page.waitForTimeout(300);
    await page.click('#query .q-quick .chip:nth-child(2)'); await page.waitForTimeout(500);
    await page.fill('#query .q-demo .q-din', 'yes'); await page.press('#query .q-demo .q-din', 'Enter'); await page.waitForTimeout(500);
    assert(await page.$('#query .q-otable tr.new'), 'upchatz order row');
    // campusfest
    await page.evaluate(() => window.__query.openItem('campusfest', { scroll: true })); await page.waitForTimeout(300);
    await page.click('#query .q-demo .btn-line:nth-child(1)'); await page.click('#query .q-demo .btn-line:nth-child(1)');
    assert(await page.$$eval('#query .q-ticket.in', (n) => n.length) === 2, 'campusfest scans');
    // phishing
    await page.evaluate(() => window.__query.openItem('phishing', { scroll: true })); await page.waitForTimeout(300);
    assert(/likely phishing/.test(await page.textContent('#query .q-verdict')), 'phishing default verdict');
    await page.click('#query .q-quick .chip:nth-child(3)');
    assert(/looks fine/.test(await page.textContent('#query .q-verdict')), 'phishing github preset');
    // sales slider + lag toggle
    await page.evaluate(() => window.__query.openItem('sales', { scroll: true })); await page.waitForTimeout(300);
    await page.focus('#query .q-rg'); await page.keyboard.press('ArrowRight');
    assert(/21 days/.test(await page.textContent('#query .q-ctrl b')), 'sales horizon');
    await page.click('#query .q-demo .chip');
    // pricing
    await page.evaluate(() => window.__query.openItem('ecom', { scroll: true })); await page.waitForTimeout(300);
    const p0 = await page.textContent('#query .q-bign');
    await page.click('#query .q-quick .chip:nth-child(3)');
    assert(await page.textContent('#query .q-bign') !== p0, 'pricing add-on changes price');
    // RAG
    await page.evaluate(() => window.__query.openItem('genai', { scroll: true })); await page.waitForTimeout(300);
    await page.click('#query .q-quick .chip:nth-child(4)');
    assert(/Nothing in the documents/.test(await page.textContent('#query .q-answer')), 'rag says no match');
    // churn
    await page.evaluate(() => window.__query.openItem('churn', { scroll: true })); await page.waitForTimeout(300);
    const r0 = await page.textContent('#query .q-bign');
    await page.click('#query .q-demo [role="radio"][data-v="year"]');
    assert(await page.textContent('#query .q-bign') !== r0, 'churn contract');
    // attention sketch
    await page.evaluate(() => window.__query.openItem('attention', { scroll: true })); await page.waitForTimeout(300);
    await page.click('#query .q-demo .btn-line.btn-sm'); await page.waitForTimeout(150);
    assert(await page.$('#query .q-att-c.on'), 'attention lights a square');
    // client site: phone view + external link is captured, never followed
    await page.evaluate(() => window.__query.openItem('advent', { scroll: true })); await page.waitForTimeout(300);
    await page.click('#query .q-demo [role="radio"][data-v="phone"]'); await page.waitForTimeout(500);
    assert(await page.$eval('#query .q-site-view img', (i) => /advent-tours-phone/.test(i.src)), 'site phone view');
    await shotEl(page, '#query .q-case', `${tag}-07-case-advent`);
    await page.click('#query .q-demo a.btn-line');
    const cap = await captured(); assert(cap.some((c) => /adventtours\.co\.in/.test(c.url)), 'external link captured');

    // carry into the request (hire)
    await page.evaluate(() => { window.__query.runQuery('ML internship'); window.__query.openItem('mockzen', { scroll: true }); }); await page.waitForTimeout(300);
    await page.click('#query .q-carry'); await page.waitForTimeout(100);
    let br = await page.evaluate(() => window.__briefs);
    const d = br[br.length - 1];
    assert(d && d.from === 'query' && d.mode === 'hire' && d.go === true && d.lines.length >= 2 && d.ids[0] === 'mockzen' && /ML internship/.test(d.title), 'brief:update hire ' + JSON.stringify(d));
    assert(/Added to the request/.test(await page.textContent('#query .q-carry')), 'carry feedback');
    // service → project
    await page.evaluate(() => window.__query.openItem('svc-store', { scroll: true })); await page.waitForTimeout(300);
    await shotEl(page, '#query .q-case', `${tag}-08-case-service`);
    await page.click('#query .q-carry'); await page.waitForTimeout(100);
    br = await page.evaluate(() => window.__briefs);
    assert(br[br.length - 1].mode === 'project' && br[br.length - 1].from === 'query', 'service carries as project');

    // every item opens cleanly and nothing banned shows anywhere
    const ids = await page.evaluate(() => window.__query.index.ITEMS.map((i) => i.id));
    for (const id of ids) {
      await page.evaluate((i) => window.__query.openItem(i), id);
      await bannedCheck(page);
      await checkOverflow(page, 'case ' + id);
    }
    // all-work list opens items too
    await page.click('#query .q-all > summary'); await page.waitForTimeout(300);
    await page.click('#query .q-all [data-open="paper"]'); await page.waitForTimeout(600);
    assert(await sel(page) === 'paper', 'all-work list opens a case');
    await shotEl(page, '#query .q-case', `${tag}-09-case-paper`);
    await page.evaluate(() => window.__query.openItem('mockzen'));
    await page.evaluate(() => document.querySelector('#query .q-case').scrollIntoView({ behavior: 'instant', block: 'start' })); await page.waitForTimeout(1500);
    await shot(page, `${tag}-10-case-mockzen-view`);
    await checkOverflow(page, 'end');
    noErrors(errors, tag); await ctx.close();
  });

  test(`phone ${theme}: deck swipe, query, case`, async () => {
    const { page, ctx, errors } = await newPage(B, { device: PHONE, theme });
    await open(page, PHONE); await listenBrief(page);
    const tag = `phone-${theme}`;
    assert(!(await page.isVisible('#query .q-map')), 'map hidden on phone');
    assert(await page.isVisible('#query .q-deck'), 'deck visible');
    const cards = await page.$$eval('#query .q-card', (n) => n.length); assert(cards === 5, 'deck cards ' + cards);
    assert(await page.$$eval('#query .q-card.near .q-res', (n) => n.length) === 5, 'nearest card has k=5');
    await shot(page, `${tag}-01-query`);
    await page.evaluate(() => document.querySelector('#query .q-reshead').scrollIntoView({ block: 'start' })); await page.waitForTimeout(400);
    await shot(page, `${tag}-02-deck`);
    // swipe the deck with a real touch gesture
    const tb = await page.locator('#query .q-deck-track').boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const sy = Math.round(tb.y + 120);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y: sy }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 320 - i * 22, y: sy }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(900);
    const cur = await page.$$eval('#query .q-deck-nav button', (n) => n.findIndex((b) => b.getAttribute('aria-current') === 'true'));
    assert(cur >= 1, 'swipe moves to the next cluster: ' + cur);
    await shot(page, `${tag}-03-deck-swiped`);
    // tap a nav button
    await page.tap('#query .q-deck-nav button:nth-child(3)'); await page.waitForTimeout(900);
    assert(await page.$$eval('#query .q-deck-nav button', (n) => n.findIndex((b) => b.getAttribute('aria-current') === 'true')) === 2, 'nav tap');
    // type on phone
    await page.fill('#q-in', 'hotel booking website'); await page.waitForTimeout(500);
    const t0 = await page.$eval('#query .q-card.near .q-res-t', (n) => n.firstChild.textContent);
    assert(/Woodside|Bookings|Business website|Advent/.test(t0), 'phone query top: ' + t0);
    // suggestion chip tap (horizontal row)
    await page.tap('#query .q-suggest .chip[data-q="ML internship"]'); await page.waitForTimeout(300);
    // tap targets ≥ 44px for visible controls in the section's console + deck
    const small = await page.$$eval('#query .q-console button, #query .q-deck button', (n) => n.filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map((b) => b.className + ':' + Math.round(b.getBoundingClientRect().height)));
    assert(!small.length, 'small tap targets: ' + small.join(', '));
    // open a case from the deck
    await page.tap('#query .q-card.near li:nth-child(2) .q-res'); await page.waitForTimeout(1200);
    assert(await sel(page), 'case opened from deck');
    await shot(page, `${tag}-04-case`);
    for (const id of ['emotion', 'ecom', 'upchatz', 'auraweb', 'advent', 'campusfest', 'svc-whatsapp', 'mockzen']) {
      await page.evaluate((i) => window.__query.openItem(i, { scroll: true }), id); await page.waitForTimeout(1300);
      await checkOverflow(page, 'phone case ' + id);
      const smallD = await page.$$eval('#query .q-case button, #query .q-case a, #query .q-case [role="slider"]', (n) => n.filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height < 43.5; }).map((b) => (b.className || b.tagName) + ':' + Math.round(b.getBoundingClientRect().height)));
      assert(!smallD.length, `small tap targets in ${id}: ` + smallD.join(', '));
      if (['emotion', 'ecom', 'upchatz', 'auraweb'].includes(id)) await shotEl(page, '#query .q-case', `${tag}-05-case-${id}`);
    }
    await page.tap('#query .q-carry'); await page.waitForTimeout(100);
    const br = await page.evaluate(() => window.__briefs);
    assert(br.length && br[br.length - 1].from === 'query', 'phone carry');
    await bannedCheck(page);
    await checkOverflow(page, 'phone end');
    await shot(page, `${tag}-06-full`, { fullPage: true });
    noErrors(errors, tag); await ctx.close();
  });
}

for (const device of [DESKTOP, PHONE]) {
  test(`reduced motion ${device.name}: results show at once`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: 'light', reduced: true });
    await open(page, device);
    const st = await page.evaluate(() => { window.__query.runQuery('forecast sales'); const m = window.__query.map; return { anim: !!m.probeAnim, n: window.__query.S.results.length, busy: document.documentElement.dataset.busy || '' }; });
    assert(!st.anim && st.n > 0 && st.busy !== 'query', 'no probe animation: ' + JSON.stringify(st));
    await page.evaluate(() => window.__query.openItem('emotion', { scroll: true, from: document.querySelector('#query .q-res') }));
    assert(!(await page.$eval('#query .q-case', (c) => c.classList.contains('unfold') || c.classList.contains('play'))), 'no unfold/play classes');
    const op = await page.$eval('#query .q-log .ln', (n) => getComputedStyle(n).opacity);
    assert(op === '1', 'log lines visible at once');
    await page.waitForTimeout(200);
    await shot(page, `reduced-${device.name}`);
    await checkOverflow(page, 'reduced');
    noErrors(errors, 'reduced ' + device.name); await ctx.close();
  });
}

test('no JS: the all-work list reads on its own', async () => {
  const ctx = await B.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  await ctx.route((u) => !/^https?:\/\/127\.0\.0\.1:/.test(u.href), (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(S.url + '?noloader');
  assert(!(await page.isVisible('#query .q-live')), 'interactive shell hidden without JS');
  assert(await page.isVisible('#query .q-all-list li'), 'all-work list visible');
  const t = await page.textContent('#query .q-all');
  assert(/MockZen/.test(t) && /40\+ paying users/.test(t) && /Advent Tours/.test(t), 'list content');
  for (const re of BANNED) assert(!re.test(await page.evaluate(() => document.querySelector('#query').innerText)), 'banned (no-js) ' + re);
  await page.evaluate(() => document.querySelector('#query').scrollIntoView());
  await shot(page, 'nojs');
  await ctx.close();
});

await run(); await B.close(); await S.close();
