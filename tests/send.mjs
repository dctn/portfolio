// 06 Request → "Send to his inbox" (Google Apps Script). The real request.json keeps send.url empty, so this suite
// builds its own copy of the site with a fake Web app URL (src copied to _send-src, built into _site-send; both removed
// after). script.google.com is routed to fake replies: nothing ever reaches Google and no mail is sent.
// Run: node tests/send.mjs   (port 4524, or PORT)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, '_send-src'), OUTDIR = '_site-send';
const FAKE = 'https://script.google.com/macros/s/TEST-not-real/exec';

fs.rmSync(SRC, { recursive: true, force: true });
fs.rmSync(path.join(ROOT, OUTDIR), { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'src'), SRC, { recursive: true });
const dataFile = path.join(SRC, '_data', 'request.json');
const R = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
R.send.url = FAKE;
fs.writeFileSync(dataFile, JSON.stringify(R, null, 2));
execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs'), '--input=_send-src', '--output=' + OUTDIR, '--quiet'], { cwd: ROOT, stdio: 'inherit' });
fs.rmSync(SRC, { recursive: true, force: true });

process.env.SITE_DIR = OUTDIR;
const { serve, launch, newPage, overflow, OUT, home, test, run, assert, noErrors, DESKTOP, PHONE } = await import('./lib.mjs');
const S = await serve(Number(process.env.PORT) || 4524); const B = await launch();
const D = R.send;

const txt = (page, sel) => page.locator(sel).first().innerText();
async function tapOrClick(page, sel, phone) { const l = page.locator(sel).first(); await l.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); if (phone) await l.tap(); else await l.click(); }
async function shotEl(page, sel, file) {
  await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start', behavior: 'instant' }), sel);
  await page.waitForTimeout(900); fs.mkdirSync(OUT, { recursive: true });
  await page.locator(sel).first().screenshot({ path: path.join(OUT, file + '.png') });
}
async function smallTargets(page) {
  return page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('#request button, #request a, #request input, #request textarea')) {
      if (el.closest('.rq-empty, p.note')) continue;
      if (el.matches('[aria-hidden="true"][tabindex="-1"]')) continue;   // spam trap: hidden and unreachable
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (r.height < 43.5 || r.width < 43.5) bad.push(`${el.tagName.toLowerCase()}#${el.id} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return bad;
  });
}

/** fake Apps Script Web app: POST /exec → JSON { ok } with Access-Control-Allow-Origin: *. mode: ok | fail | abort.
 *  (Google answers via a 302 to googleusercontent.com; Playwright can't intercept a hop after a fulfilled redirect, so the
 *  fake answers directly: a redirect hop would reach the real network.) */
async function fakeScript(page) {
  const st = { mode: 'ok', delay: 0, posts: [], preflights: 0 };
  const cors = { 'Access-Control-Allow-Origin': '*' };
  await page.route(/^https:\/\/script\.google\.com\//, async (route) => {
    const q = route.request();
    if (q.method() === 'OPTIONS') { st.preflights++; return route.fulfill({ status: 204, headers: cors }); }
    st.posts.push({ method: q.method(), url: q.url(), headers: await q.allHeaders(), body: q.postData() || '' });
    if (st.delay) await new Promise((r) => setTimeout(r, st.delay));
    if (st.mode === 'abort') return route.abort('failed');
    return route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(st.mode === 'ok' ? { ok: true } : { ok: false, error: 'busy' }) });
  });
  return st;
}

// desktop dark + phone dark (both themes of the section are covered by fit.mjs)
for (const device of [DESKTOP, PHONE]) for (const theme of ['dark']) {
  const tag = `${device.name}-${theme}`, phone = device === PHONE;
  test(`send · ${tag}`, async () => {
    const { page, ctx, errors, captured } = await newPage(B, { device, theme });
    const fake = await fakeScript(page);
    await home(page, S.url);

    // with a URL set: Send is the solid button, mail app is the line button, the note and sub mention Send
    assert(await page.locator('#rq-send').getAttribute('class') === 'btn-solid', 'send is the solid button');
    assert(await page.locator('#rq-open').getAttribute('class') === 'btn-line', 'mail app is the line button');
    assert((await txt(page, '#request .sec-sub')).includes('press Send'), 'sub mentions Send');

    await page.fill('#rq-name', 'Priya Test');
    await page.fill('#rq-email', 'priya@example.com');
    await page.fill('#rq-for', 'ML engineer intern');
    await page.fill('#rq-msg', 'Ship one model to production.');
    await tapOrClick(page, '#rq-compile', phone);
    await page.waitForTimeout(700);
    assert(await page.locator('#rq-send').isVisible(), 'send visible after compile');
    assert(await txt(page, '#request .rq-out-note') === D.note, 'send note');
    assert(!(await page.locator('#rq-sent').isVisible()), 'status line empty before sending');
    assert(!fake.posts.length, 'compile sent something');
    if (!phone) await shotEl(page, '#request', `send-compiled-${tag}`);

    // 1. { ok:false } → fail line
    fake.mode = 'fail';
    await tapOrClick(page, '#rq-send', phone);
    await page.waitForFunction(() => document.querySelector('#rq-sent').classList.contains('bad'), null, { timeout: 5000 });
    assert(await txt(page, '#rq-sent') === D.fail, 'fail line: ' + await txt(page, '#rq-sent'));
    assert(fake.posts.length === 1, 'one post for ok:false');
    assert(!(await page.locator('#rq-send').isDisabled()), 're-enabled after fail');

    // 2. aborted request (network / CORS) → fail line
    fake.mode = 'abort';
    await page.evaluate(() => { const s = document.querySelector('#rq-sent'); s.textContent = ''; s.classList.remove('bad'); });
    await tapOrClick(page, '#rq-send', phone);
    await page.waitForFunction(() => document.querySelector('#rq-sent').classList.contains('bad'), null, { timeout: 5000 });
    assert(await txt(page, '#rq-sent') === D.fail, 'fail line after abort');
    assert(fake.posts.length === 2, 'one post for abort');

    // 3. bot box ticked → no request at all
    await page.evaluate(() => { document.querySelector('#rq-bot').checked = true; });
    await tapOrClick(page, '#rq-send', phone);
    await page.waitForTimeout(400);
    assert(fake.posts.length === 2, 'bot box: a request was sent');
    await page.evaluate(() => { document.querySelector('#rq-bot').checked = false; });

    // 4. success, disabled while sending → sent line, panel status "sent"
    fake.mode = 'ok'; fake.delay = 600;
    await tapOrClick(page, '#rq-send', phone);
    await page.waitForTimeout(150);
    assert(await page.locator('#rq-send').isDisabled(), 'disabled while sending');
    assert(await txt(page, '#rq-sent') === D.sending, 'sending line');
    await page.waitForFunction((t) => document.querySelector('#rq-sent').textContent === t, D.sent.replace('{email}', 'priya@example.com'), { timeout: 5000 });
    assert(!(await page.locator('#rq-sent').getAttribute('class')).includes('bad'), 'sent line not marked bad');
    assert(await page.locator('#rq-st').textContent() === D.st, 'panel status sent: ' + await page.locator('#rq-st').textContent());
    assert(!(await page.locator('#rq-send').isDisabled()), 're-enabled after send');
    fake.delay = 0;

    // the request: simple POST (no preflight, no custom headers), exactly the fields Code.gs reads
    const p = fake.posts[2];
    assert(p.url === FAKE && p.method === 'POST' && /^application\/x-www-form-urlencoded/.test(p.headers['content-type']), 'form-encoded POST: ' + p.headers['content-type']);
    assert(!fake.preflights, 'a CORS preflight was sent');
    assert(!Object.keys(p.headers).some((k) => /^x-/i.test(k)), 'custom header sent');
    const f = new URLSearchParams(p.body);
    assert([...f.keys()].sort().join() === 'botcheck,email,message,name,subject', 'fields: ' + [...f.keys()].join());
    assert(f.get('name') === 'Priya Test' && f.get('email') === 'priya@example.com' && f.get('botcheck') === '', 'name/email/botcheck');
    assert(f.get('subject') === 'Hiring: ML engineer intern · Priya Test', 'subject: ' + f.get('subject'));
    assert(f.get('message') === await page.locator('#rq-pre').textContent(), 'message = preview text');
    await shotEl(page, '#request', `send-sent-${tag}`);

    // 5. same text again → no second request; changed text → sends again
    await tapOrClick(page, '#rq-send', phone);
    await page.waitForTimeout(400);
    assert(fake.posts.length === 3, 'same text sent twice');
    await page.fill('#rq-msg', 'Ship two models.');
    await tapOrClick(page, '#rq-send', phone);
    await page.waitForFunction(() => document.querySelector('#rq-send') && !document.querySelector('#rq-send').disabled, null, { timeout: 5000 });
    await page.waitForTimeout(200);
    assert(fake.posts.length === 4, 'changed text should send: ' + fake.posts.length);

    // nothing opened, no overflow, tap targets, no errors besides the one aborted request
    const c = await captured(); assert(!c.length, 'something opened: ' + JSON.stringify(c));
    const o = await overflow(page); assert(!o.length, 'overflow: ' + o.join(', '));
    if (phone) { const s = await smallTargets(page); assert(!s.length, 'tap targets < 44px: ' + s.join(' | ')); }
    const rest = errors.filter((e) => !/script\.google\.com.*net::ERR_FAILED|^console: Failed to load resource: net::ERR_FAILED$/.test(e));
    assert(errors.length - rest.length <= 2, 'more than the aborted request failed: ' + errors.join(' | '));
    noErrors(rest, tag); await ctx.close();
  });
}

try { await run(); } finally { await B.close(); await S.close(); fs.rmSync(path.join(ROOT, OUTDIR), { recursive: true, force: true }); }
