// Whole-site integration: every section together, full-page scroll screenshots,
// cross-section events (query → request, fit → request → mail app, captured), resume PDF, LSTM item.
import { serve, launch, newPage, overflow, shot, scrollTo, home, test, run, assert, noErrors, DESKTOP, PHONE } from './lib.mjs';
const S = await serve(+process.env.PORT || 4530); const B = await launch();

async function scrollThrough(page) {
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 500) { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(90); }
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400);
}
const tapOrClick = (page, sel, phone) => (phone ? page.tap(sel) : page.click(sel));

for (const device of [DESKTOP, PHONE]) for (const theme of ['light', 'dark']) {
  const phone = device === PHONE, tag = `${device.name}-${theme}`;
  test(`whole page ${tag}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme });
    await home(page, S.url);
    await page.waitForFunction(() => window.TR_field && window.TR_field._state().firstDone, null, { timeout: 20000 });
    await scrollThrough(page);
    const o = await overflow(page); assert(!o.length, 'overflow: ' + o.join(' | '));
    await shot(page, `full-${tag}`, { fullPage: true });
    // every numbered section is present, in order
    const ids = await page.$$eval('main > .sec', (a) => a.map((s) => s.id));
    assert(ids.join() === 'model,query,card,fit,videos,request', 'section order ' + ids);
    noErrors(errors, 'whole page'); await ctx.close();
  });
  test(`query → request, fit → request, mail ${tag}`, async () => {
    const { page, ctx, errors, captured } = await newPage(B, { device, theme });
    await home(page, S.url);
    // 02 query: type a need, open the top result, carry it
    await scrollTo(page, '#q-in');
    await page.fill('#q-in', 'LSTM language model'); await page.keyboard.press('Enter');
    await page.waitForTimeout(900);
    const top = await page.evaluate(() => document.querySelector('#query').innerText);
    assert(/LSTM next-word model/.test(top), 'LSTM not found by query');
    await scrollTo(page, '#query .q-carry');
    await tapOrClick(page, '#query .q-carry', phone);
    await page.waitForTimeout(900);
    // 04 fit: change a dial/toggle so a readout exists, then attach it
    await scrollTo(page, '#fit');
    await tapOrClick(page, '#fit-checks [data-g="ml"]', phone);
    await tapOrClick(page, '#fit-checks [data-g="ml"]', phone);
    await scrollTo(page, '#fit-out-hire [data-attach]');
    await tapOrClick(page, '#fit-out-hire [data-attach]', phone);
    await page.waitForTimeout(900);
    const cards = await page.$$eval('#rq-cards .rq-card', (a) => a.map((c) => c.innerText.replace(/\s+/g, ' ')));
    assert(cards.length === 2, 'expected 2 attachments, got ' + cards.length + ': ' + cards.join(' || '));
    // 06 request: fill, compile, preview, open (captured — nothing leaves the page)
    await page.fill('#rq-name', 'Test Recruiter'); await page.fill('#rq-email', 'recruiter@example.com');
    await scrollTo(page, '#rq-compile'); await tapOrClick(page, '#rq-compile', phone);
    await page.waitForTimeout(700);
    const pre = await page.textContent('#rq-pre');
    assert(/LSTM/.test(pre) && /AI\/ML/.test(pre), 'compiled text lacks attachments:\n' + pre);
    await scrollTo(page, '#request', 'start'); await shot(page, `request-integrated-${tag}`);
    await tapOrClick(page, '#rq-open', phone);
    const c = await captured();
    const mail = c.find((x) => x.kind === 'openMail');
    assert(mail && mail.url.startsWith('mailto:h.maheswara30@gmail.com') && /LSTM/.test(decodeURIComponent(mail.url)), 'mailto not captured: ' + JSON.stringify(c));
    assert(page.url().startsWith(S.url), 'navigated away');
    noErrors(errors, 'events'); await ctx.close();
  });
}
test('resume PDF is linked everywhere and served', async () => {
  const { page, ctx, errors } = await newPage(B, {});
  await home(page, S.url);
  const hrefs = await page.$$eval('a[href$=".pdf"]', (a) => a.map((x) => x.getAttribute('href')));
  assert(hrefs.length >= 4 && hrefs.every((h) => h === '/portfolio/assets/resume/H-Maheswara-resume.pdf'), 'resume links ' + hrefs);
  const r = await page.request.get(S.url + 'assets/resume/H-Maheswara-resume.pdf');
  assert(r.status() === 200 && (await r.body()).slice(0, 4).toString() === '%PDF', 'pdf not served');
  const t = await page.evaluate(() => document.body.innerText);
  assert(!/Resume \(PDF\)[^\n]{0,8}EXAMPLE/.test(t), 'resume still a placeholder');
  const all = await page.evaluate(() => document.body.textContent);
  assert(!/owner to fill|EXAMPLE —/i.test(all) && /quoted after a short chat/i.test(all) && !/wa\.me/.test(await page.content()), 'placeholders should be gone, price line present');
  assert(/Jul 2026 – Present/.test(t) && !/Nov 2026/.test(t), 'IBT Aura date');
  assert(/Club Representative, Talent Club/.test(t), 'club role');
  await page.goto(S.url + 'plain/');
  const p = await page.evaluate(() => document.body.innerText);
  assert(/Jul 2026 – Present/.test(p) && /Club Representative/.test(p) && /LSTM next-word model/.test(p) && /H-Maheswara-resume\.pdf/.test(p), '/plain/ content');
  noErrors(errors, 'resume'); await ctx.close();
});
test('reduced motion: whole page', async () => {
  for (const device of [DESKTOP, PHONE]) {
    const { page, ctx, errors } = await newPage(B, { device, theme: 'dark', reduced: true });
    await page.goto(S.url, { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await scrollThrough(page);
    await shot(page, `full-reduced-${device.name}`, { fullPage: true });
    const o = await overflow(page); assert(!o.length, 'overflow: ' + o.join(' | '));
    noErrors(errors, 'reduced ' + device.name); await ctx.close();
  }
});
await run(); await B.close(); await S.close();
