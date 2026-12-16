// 04 Fit + 06 Request: every interaction, desktop + phone, light + dark, plus reduced motion.
// Run: SITE_DIR=_site-fit OUT_SUB=fit node tests/fit.mjs   (port 4522). Nothing ever leaves the page (lib.mjs guards).
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, newPage, overflow, OUT, home, test, run, assert, noErrors, DESKTOP, PHONE } from './lib.mjs';

const S = await serve(4522); const B = await launch();
const MAIL = 'h.maheswara30@gmail.com';
const SEND_URL = JSON.parse(fs.readFileSync(new URL('../src/_data/request.json', import.meta.url), 'utf8')).send.url;

const txt = (page, sel) => page.locator(sel).first().innerText();
const count = (page, sel) => page.locator(sel).count();
const checked = (page, sel) => page.locator(sel).first().getAttribute('aria-checked');
async function noOverflow(page, where) { const o = await overflow(page); assert(!o.length, `${where} overflow: ${o.join(', ')}`); }
async function recordBriefs(page) {
  await page.evaluate(() => {
    window.__briefs = [];
    document.addEventListener('brief:update', (e) => window.__briefs.push({ ev: 'update', ...e.detail }));
    document.addEventListener('brief:clear', (e) => window.__briefs.push({ ev: 'clear', ...e.detail }));
  });
}
const briefs = (page) => page.evaluate(() => window.__briefs);
// Playwright's own scrollIntoViewIfNeeded jumps to a bogus scrollY in phone emulation (isMobile) — scroll with the DOM instead
async function into(page, sel) { await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), sel); await page.waitForTimeout(60); }
async function shotEl(page, sel, file) {
  await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start', behavior: 'instant' }), sel);
  await page.waitForTimeout(900); fs.mkdirSync(OUT, { recursive: true });
  await page.locator(sel).first().screenshot({ path: path.join(OUT, file + '.png') });
}
async function drag(page, sel, from, to) {
  await into(page, sel);
  const b = await page.locator(sel).first().boundingBox();
  const p = (f) => [b.x + b.width * f[0], b.y + b.height * f[1]];
  await page.mouse.move(...p(from)); await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(...p([from[0] + (to[0] - from[0]) * i / 6, from[1] + (to[1] - from[1]) * i / 6]));
  await page.mouse.up();
}
async function tapOrClick(page, loc, phone) { await loc.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); if (phone) await loc.tap(); else await loc.click(); }

/** tap targets in my two sections (phone): every control at least 44 px tall and wide (inline text links exempt) */
async function smallTargets(page) {
  return page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('#fit button, #fit a, #fit [role="slider"], #fit input, #request button, #request a, #request input, #request textarea, #request [role="slider"]')) {
      if (el.closest('.rq-empty, p.note, .fit-next-t')) continue;
      if (el.matches('[aria-hidden="true"][tabindex="-1"]')) continue;   // spam trap: hidden and unreachable, not a tap target
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (r.height < 43.5 || r.width < 43.5) bad.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent || '').trim().slice(0, 20)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return bad;
  });
}
async function contentRules(page) {
  const t = await page.evaluate(() => document.querySelector('#fit').innerText + '\n' + document.querySelector('#request').innerText);
  assert(!/adarna/i.test(t), 'the word Adarna is visible');
  assert(!/windows|1,488|0\.66 s|1\.8 s/i.test(t), 'Windows app or its numbers visible');
  assert(!/\+?91[\s-]?\d{5}|\b\d{10}\b/.test(t), 'looks like a phone number');
}

for (const device of [DESKTOP, PHONE]) for (const theme of ['light', 'dark']) {
  const tag = `${device.name}-${theme}`, phone = device === PHONE;
  test(`fit + request · ${tag}`, async () => {
    const { page, ctx, errors, captured } = await newPage(B, { device, theme });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: S.url.replace(/\/portfolio\/$/, '') });
    await home(page, S.url);
    await recordBriefs(page);
    await contentRules(page);

    /* ---------- 04 Fit: hiring by default ---------- */
    await into(page, '#fit');
    assert(await checked(page, '#fit-mode [data-v="hire"]') === 'true', 'hiring is not the default mode');
    assert(await txt(page, '#fit-title') === 'AI/ML internship', 'default title: ' + await txt(page, '#fit-title'));
    assert(await txt(page, '#fit-n') === '07', 'AI/ML evidence count ' + await txt(page, '#fit-n'));
    await shotEl(page, '#fit', `fit-hire-${tag}`);

    // role dial by keyboard
    await page.focus('#fit-role');
    await page.keyboard.press('ArrowRight');
    assert(await page.getAttribute('#fit-role', 'aria-valuetext') === 'Full-stack', 'role dial keyboard');
    assert(await txt(page, '#fit-title') === 'Full-stack internship', 'title after role key');
    assert(await txt(page, '#fit-n') === '05', 'full-stack evidence count');
    await page.keyboard.press('End');
    assert(await page.getAttribute('#fit-role', 'aria-valuetext') === 'Data', 'role End key');
    await page.keyboard.press('Home');
    assert(await page.getAttribute('#fit-role', 'aria-valuetext') === 'AI/ML', 'role Home key');

    // kind dial by drag (bottom-left → bottom-right), role dial by drag too
    await into(page, '#fit-kind');
    await drag(page, '#fit-kind svg', [0.2, 0.45], [0.8, 0.45]);
    assert(await page.getAttribute('#fit-kind', 'aria-valuetext') === 'Job', 'kind dial drag');
    await drag(page, '#fit-role svg', [0.5, 0.2], [0.8, 0.65]);
    assert(await page.getAttribute('#fit-role', 'aria-valuetext') === 'Data', 'role dial drag → ' + await page.getAttribute('#fit-role', 'aria-valuetext'));
    // tap a dial label
    await tapOrClick(page, page.locator('#fit-role .d-lbl', { hasText: 'AI/ML' }), phone);
    assert(await page.getAttribute('#fit-role', 'aria-valuetext') === 'AI/ML', 'role label tap');
    assert(await txt(page, '#fit-title') === 'AI/ML job', 'title AI/ML job: ' + await txt(page, '#fit-title'));

    // evidence checks
    await tapOrClick(page, page.locator('#fit-checks [data-g="ml"]'), phone);
    assert(await checked(page, '#fit-checks [data-g="ml"]') === 'false', 'ml toggle off');
    assert(await txt(page, '#fit-n') === '03', 'count after ml off: ' + await txt(page, '#fit-n'));
    assert(/4 more hidden/.test(await txt(page, '#fit-more')), 'hidden line');
    await page.focus('#fit-checks [data-g="ml"]'); await page.keyboard.press('Enter');
    assert(await checked(page, '#fit-checks [data-g="ml"]') === 'true', 'ml toggle on by keyboard');
    // every evidence line uses only numbers from the contract list
    const evN = await page.$$eval('#fit-ev .fit-ev-n', (a) => a.map((x) => x.textContent));
    const ok = ['0.973', '0.92', '67%', '83%', '40+', '100+', '15+', '87→100', 'Best'];
    assert(evN.every((n) => ok.includes(n)), 'unexpected evidence number ' + evN.join(','));
    let br = await briefs(page);
    const lastFit = br.filter((b) => b.from === 'fit').pop();
    assert(lastFit && lastFit.ev === 'update' && lastFit.mode === 'hire' && lastFit.title === 'AI/ML job' && lastFit.lines.length === 7 && !lastFit.go, 'fit brief:update payload ' + JSON.stringify(lastFit));
    if (!phone) await page.waitForFunction(() => /04 fit · hiring · AI\/ML job · 7/.test(document.querySelector('#bar-status-t').textContent), null, { timeout: 3000 });
    await noOverflow(page, 'fit hire');
    await shotEl(page, '#fit-read', `fit-readout-${tag}`);

    /* ---------- 04 Fit: a project for a business ---------- */
    await tapOrClick(page, page.locator('#fit-mode [data-v="project"]'), phone);
    assert(await page.locator('#fit-out-project').isVisible(), 'project readout visible');
    assert(!(await page.locator('#fit-out-hire').isVisible()), 'hire readout hidden');
    await tapOrClick(page, page.locator('#fit-types [data-v="travel"]'), phone);
    assert(await txt(page, '#fit-ptitle') === 'Travel agency website', 'type chip');
    await page.focus('#fit-pages .sl-track'); await page.keyboard.press('ArrowRight');
    assert(await txt(page, '#fit-pages-v') === '7', 'pages by key ' + await txt(page, '#fit-pages-v'));
    await drag(page, '#fit-pages .sl-track', [0.05, 0.5], [0.95, 0.5]);
    assert(await txt(page, '#fit-pages-v') === '10', 'pages by drag ' + await txt(page, '#fit-pages-v'));
    await tapOrClick(page, page.locator('#fit-feats [data-f="pay"]'), phone);
    assert(/Online payments/.test(await txt(page, '#fit-fl')), 'feature switch');
    assert(/quoted after a short chat/i.test(await txt(page, '#fit-out-project')) && !/owner to fill/i.test(await txt(page, '#fit-out-project')), 'price line');
    await noOverflow(page, 'fit project');
    await shotEl(page, '#fit', `fit-project-${tag}`);
    await tapOrClick(page, page.locator('#fit-out-project [data-attach]'), phone);
    await page.waitForTimeout(900);
    br = await briefs(page);
    const att = br.filter((b) => b.from === 'fit').pop();
    assert(att.go === true && att.mode === 'project' && att.project.pages === 10, 'attach payload ' + JSON.stringify(att));
    assert(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'rq-name', 'attach focuses the request');

    /* ---------- 06 Request: pre-filled ---------- */
    assert(await checked(page, '#rq-type [data-v="project"]') === 'true', 'type followed fit (project)');
    assert(await page.inputValue('#rq-for') === 'Travel agency website', 'for prefilled: ' + await page.inputValue('#rq-for'));
    assert(await count(page, '#rq-cards .rq-card') === 1, 'one attachment');
    // back to hiring in fit → request follows (visitor hasn't picked a type)
    await into(page, '#fit');
    await tapOrClick(page, page.locator('#fit-mode [data-v="hire"]'), phone);
    assert(await checked(page, '#rq-type [data-v="hire"]') === 'true', 'type back to hire');
    assert(await page.inputValue('#rq-for') === 'AI/ML job', 'role prefilled: ' + await page.inputValue('#rq-for'));
    // a simulated query brief
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('brief:update', { detail: { from: 'query', mode: 'hire', title: 'q = “ML internship” · 3 nearest', lines: ['Phishing-URL detection · score 0.91', 'Sales forecasting · score 0.88', 'Emotion detection (CNN) · score 0.80'], ids: ['phishing', 'sales', 'emotion'] } })));
    assert(await count(page, '#rq-cards .rq-card') === 2, 'two attachments');
    await into(page, '#request');
    await shotEl(page, '#request', `request-attached-${tag}`);
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('brief:clear', { detail: { from: 'query' } })));
    assert(await count(page, '#rq-cards .rq-card') === 1, 'brief:clear removed the query attachment');
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('brief:update', { detail: { from: 'query', mode: 'hire', title: 'q = “RAG / LLM work”', lines: ['Applied GenAI · score 0.93'] } })));
    // remove the fit attachment with its button (keyboard on desktop, tap on phone)
    const x = page.locator('#rq-cards [data-from="fit"] .rq-x');
    if (phone) await x.tap(); else { await x.focus(); await page.keyboard.press('Enter'); }
    assert(await count(page, '#rq-cards .rq-card') === 1, 'remove button');

    // type switch
    await tapOrClick(page, page.locator('#rq-type [data-v="hello"]'), phone);
    assert(!(await page.locator('#rq-for').isVisible()), 'hello hides the role field');
    assert(await page.locator('#rq-msg-k').textContent() === 'message', 'hello label');
    await page.focus('#rq-type [data-v="hello"]'); await page.keyboard.press('ArrowLeft');
    assert(await checked(page, '#rq-type [data-v="project"]') === 'true', 'type by arrow key');
    await tapOrClick(page, page.locator('#rq-type [data-v="hire"]'), phone);
    // fit no longer changes the type once the visitor picked one
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('brief:update', { detail: { from: 'fit', mode: 'project', title: 'Clinic website', lines: ['5 pages'] } })));
    assert(await checked(page, '#rq-type [data-v="hire"]') === 'true', 'picked type kept');

    // compile: errors, then a preview
    await tapOrClick(page, page.locator('#rq-compile'), phone);
    assert(/missing/.test(await txt(page, '#rq-err')) && await page.getAttribute('#rq-name', 'aria-invalid') === 'true', 'validation');
    assert(!(await page.locator('#rq-out').isVisible()), 'no preview while invalid');
    let c = await captured(); assert(!c.length, 'something opened before the click: ' + JSON.stringify(c));
    await page.fill('#rq-name', 'Priya Test');
    await page.fill('#rq-email', 'priya@example.com');
    await page.fill('#rq-for', 'ML engineer intern');
    await page.fill('#rq-msg', 'Ship one model to production.');
    await page.focus('#rq-msg'); await page.keyboard.press('Tab');
    await tapOrClick(page, page.locator('#rq-compile'), phone);
    await page.waitForTimeout(700);
    const pre = await txt(page, '#rq-pre');
    assert(/Priya Test <priya@example.com>/.test(pre) && /ML engineer intern/.test(pre) && /RAG \/ LLM work/.test(pre) && /Clinic website/.test(pre), 'preview text:\n' + pre);
    c = await captured(); assert(!c.length, 'compile opened something: ' + JSON.stringify(c));
    // Send renders only with request.json → send.url; without it the mail app is the solid button (Send itself: tests/send.mjs)
    if (SEND_URL) assert(await count(page, '#rq-send') === 1 && await page.locator('#rq-open').getAttribute('class') === 'btn-line', 'Send + line mail button with send.url');
    else assert(!(await count(page, '#rq-send')) && !(await count(page, '#rq-sent')) && await page.locator('#rq-open').getAttribute('class') === 'btn-solid', 'no Send without send.url');
    if (!phone) await page.waitForFunction(() => /06 request · hiring · compiled/.test(document.querySelector('#bar-status-t').textContent), null, { timeout: 3000 });
    await noOverflow(page, 'request compiled');
    await shotEl(page, '#request', `request-compiled-${tag}`);
    // live update of the preview after an edit
    await page.fill('#rq-msg', 'Ship two models.');
    assert(/Ship two models\./.test(await txt(page, '#rq-pre')), 'preview follows edits');

    // open in mail app → captured mailto, never opened
    await tapOrClick(page, page.locator('#rq-open'), phone);
    c = await captured();
    const m = c.find((x) => x.kind === 'openMail');
    assert(m && m.url.startsWith(`mailto:${MAIL}?subject=`), 'mailto captured: ' + JSON.stringify(c));
    const u = new URL(m.url);
    assert(u.searchParams.get('subject') === 'Hiring: ML engineer intern · Priya Test', 'subject: ' + u.searchParams.get('subject'));
    assert(/Ship two models\./.test(u.searchParams.get('body')), 'body');

    // copy
    await tapOrClick(page, page.locator('#rq-copy'), phone);
    await page.waitForTimeout(150);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    const preT = await page.locator('#rq-pre').textContent();
    assert(clip.replace(/\r\n/g, '\n') === preT, 'clipboard text: ' + JSON.stringify(clip.slice(0, 80)) + ' vs ' + JSON.stringify(preT.slice(0, 80)) + ' · ' + await txt(page, '#rq-copy'));
    assert(await txt(page, '#rq-copy') === 'Copied', 'copy label');

    // direct links never leave
    await tapOrClick(page, page.locator('#request .rq-direct a[href^="mailto:"]'), phone);
    await tapOrClick(page, page.locator('#request .rq-direct a[href*="github"]'), phone);
    c = await captured();
    assert(c.some((x) => x.kind === 'link' && x.url.startsWith('mailto:')) && c.some((x) => x.kind === 'link' && /github\.com\/dctn/.test(x.url)), 'direct links captured');

    if (phone) { const s = await smallTargets(page); assert(!s.length, 'tap targets < 44px: ' + s.join(' | ')); }
    await noOverflow(page, 'end');
    await contentRules(page);
    noErrors(errors, tag); await ctx.close();
  });
}

test('reduced motion · desktop light', async () => {
  const { page, ctx, errors, captured } = await newPage(B, { device: DESKTOP, theme: 'light', reduced: true });
  await home(page, S.url);
  await into(page, '#fit');
  await page.focus('#fit-role'); await page.keyboard.press('ArrowRight');
  await page.click('#fit-checks [data-g="web"]');
  await page.click('#fit-mode [data-v="project"]');
  await page.click('#fit-feats [data-f="ai"]');
  const anims = await page.evaluate(() => document.getAnimations().filter((a) => { const t = a.effect && a.effect.target; return t && t.closest && t.closest('#fit, #request'); }).map((a) => (a.animationName || a.transitionProperty || a.constructor.name) + ' on ' + a.effect.target.className + ' ' + a.effect.getTiming().duration));
  assert(!anims.length, `animations running with reduced motion: ${anims.join(', ')}`);
  assert(await page.evaluate(() => !document.querySelector('#fit .fit-in, #fit .fit-bump, #fit .fit-swap')), 'motion classes added with reduced motion');
  await page.click('#fit-out-project [data-attach]');
  assert(await page.evaluate(() => document.activeElement.id) === 'rq-name', 'focus moves at once');
  await shotEl(page, '#fit', 'fit-reduced');
  await page.fill('#rq-name', 'A'); await page.fill('#rq-email', 'a@b.co'); await page.click('#rq-compile');
  assert(await page.locator('#rq-out').isVisible(), 'preview visible');
  assert(await page.evaluate(() => !document.querySelector('#request .rq-in')), 'request motion with reduced motion');
  await shotEl(page, '#request', 'request-reduced');
  const c = await captured(); assert(!c.length, 'nothing opened');
  await noOverflow(page, 'reduced');
  noErrors(errors, 'reduced'); await ctx.close();
});

test('no JavaScript: both sections still read', async () => {
  const ctx = await B.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await ctx.route((u) => !/^https?:\/\/127\.0\.0\.1:/.test(u.href), (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(S.url + '?noloader');
  assert((await page.locator('#fit-ev li').count()) === 7, 'evidence list rendered without JS');
  assert(await page.locator('#request .rq-nojs').isVisible(), 'no-JS note visible');
  assert(!(await page.locator('#rq-form').isVisible()), 'form hidden without JS');
  await shotEl(page, '#fit-read', 'nojs-fit');
  await ctx.close();
});

await run(); await B.close(); await S.close();
