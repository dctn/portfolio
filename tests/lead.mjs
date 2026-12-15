// Lead-owned parts: loader, hero, model card, Plain view, theme switch, /plain/, 404, footer.
import { serve, launch, newPage, overflow, shot, shotEl, scrollTo, home, test, run, assert, noErrors, DESKTOP, PHONE } from './lib.mjs';
const S = await serve(+process.env.PORT || 4520); const B = await launch();
const state = (page) => page.evaluate(() => window.TR_field && window.TR_field._state());
const converged = (page) => page.waitForFunction(() => window.TR_field && window.TR_field._state().firstDone && !window.TR_field._state().training, null, { timeout: 20000 });

for (const device of [DESKTOP, PHONE]) {
  test(`loader ${device.name}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: 'light' });
    await page.goto(S.url, { waitUntil: 'load' });
    assert(await page.isVisible('#loader'), 'loader not visible');
    const t0 = Date.now(), seen = [];
    for (const p of [.25, .5, .75]) {
      await page.waitForFunction((p) => +document.getElementById('loader').dataset.progress >= p, p, { timeout: 8000 });
      const v = await page.evaluate(() => ({ ep: +loader.dataset.epoch, loss: +document.getElementById('ld-lossv').textContent }));
      seen.push(v); await shot(page, `loader-${Math.round(p * 100)}-${device.name}`);
    }
    // the line must still be visibly descending partway through, and the counter must keep moving
    assert(seen[0].loss > seen[1].loss + .05 && seen[1].loss > seen[2].loss + .03, 'loss not descending gradually: ' + JSON.stringify(seen));
    assert(seen[0].ep < seen[1].ep && seen[1].ep < seen[2].ep, 'epoch not advancing');
    await page.waitForFunction(() => window.__loaderDone, null, { timeout: 8000 });
    const ms = Date.now() - t0; assert(ms > 2600 && ms < 5500, 'loader duration ' + ms);
    console.log('   loader', device.name, JSON.stringify(seen), 'done after', ms, 'ms');
    await page.waitForTimeout(900);
    assert(!(await page.isVisible('#loader')), 'loader did not leave');
    noErrors(errors, 'loader'); await ctx.close();
  });
  test(`loader skip ${device.name}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: 'dark' });
    await page.goto(S.url, { waitUntil: 'load' });
    await page.waitForTimeout(300); await page.click('#ld-skip');
    await page.waitForFunction(() => window.__loaderDone, null, { timeout: 2000 });
    noErrors(errors, 'skip'); await ctx.close();
  });
  for (const theme of ['light', 'dark']) {
    test(`hero + card + plain ${device.name} ${theme}`, async () => {
      const { page, ctx, errors, captured } = await newPage(B, { device, theme });
      await home(page, S.url);
      await converged(page);
      let st = await state(page);
      assert(st.said === 'MAHESWARA', 'decoded ' + st.said);
      await page.waitForTimeout(900);
      await shot(page, `hero-${device.name}-${theme}`);
      // add points: "Not him" over the first letters
      await page.click('[data-tool="0"]');
      await scrollTo(page, '#field');
      const box = await page.locator('#field').boundingBox();
      for (let i = 0; i < 6; i++) {
        const x = box.x + box.width * (.1 + i * .08), y = box.y + box.height * (i % 2 ? .45 : .58);
        if (device === PHONE) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        await page.waitForTimeout(60);
      }
      await page.waitForFunction(() => !window.TR_field._state().training && window.TR_field._state().user > 0, null, { timeout: 15000 });
      st = await state(page); assert(st.user >= 6, 'points not added: ' + st.user);
      await shot(page, `hero-points-${device.name}-${theme}`);
      await page.click('#f-reset');
      await page.waitForFunction(() => !window.TR_field._state().training && window.TR_field._state().user === 0, null, { timeout: 15000 });
      // model card JSON
      await scrollTo(page, '#card', 'start');
      await shotEl(page, '#card', `card-${device.name}-${theme}`);
      await page.click('.mc-view [data-v="json"]');
      assert(await page.isVisible('#mc-json'), 'json not shown');
      await shotEl(page, '#card .mc', `card-json-${device.name}-${theme}`);
      await page.click('.mc-view [data-v="card"]');
      // footer
      await shotEl(page, '.foot', `footer-${device.name}-${theme}`);
      const o = await overflow(page); assert(!o.length, 'overflow: ' + o.join(' | '));
      // plain view overlay
      await page.click('#plain-open');
      assert(await page.isVisible('#plain'), 'plain not open');
      await page.waitForTimeout(600); await shot(page, `plainview-${device.name}-${theme}`);
      await page.click('#plain a[href^="mailto:"]');
      await page.keyboard.press('Escape');
      assert(!(await page.isVisible('#plain')), 'plain did not close');
      // external link click is captured, never followed
      await page.locator('.hero-links a').first().click();
      const c = await captured();
      assert(c.some((x) => x.url.startsWith('mailto:h.maheswara30@gmail.com')), 'mailto not captured');
      assert(c.some((x) => x.url.startsWith('https://github.com/dctn')), 'github not captured');
      assert(page.url().startsWith(S.url), 'navigated away: ' + page.url());
      noErrors(errors, 'hero'); await ctx.close();
    });
  }
  test(`theme switch ${device.name}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: 'light' });
    await home(page, S.url); await converged(page);
    if (device === PHONE) { for (let i = 0; i < 3 && await page.evaluate(() => document.documentElement.dataset.themePref) !== 'dark'; i++) await page.click('#theme-cycle'); }
    else await page.click('[data-theme-set="dark"]');
    assert(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'not dark');
    assert(await page.evaluate(() => localStorage.getItem('hm-theme')) === 'dark', 'not saved');
    await page.waitForTimeout(700); await shot(page, `theme-switched-${device.name}`);
    noErrors(errors, 'theme'); await ctx.close();
  });
  test(`plain page + 404 ${device.name}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: 'light' });
    await page.goto(S.url + 'plain/'); await page.waitForTimeout(400);
    await shot(page, `plain-page-${device.name}`, { fullPage: true });
    let o = await overflow(page); assert(!o.length, 'plain overflow: ' + o.join(' | '));
    if (device === DESKTOP) { await page.emulateMedia({ media: 'print' }); await shot(page, 'plain-print', { fullPage: true }); await page.emulateMedia({ media: 'screen' }); }
    const r = await page.goto(S.url + 'nope'); assert(r.status() === 404, '404');
    await page.waitForTimeout(1200); await shot(page, `404-${device.name}`);
    o = await overflow(page); assert(!o.length, '404 overflow: ' + o.join(' | '));
    noErrors(errors, 'plain/404'); await ctx.close();
  });
}
test('reduced motion', async () => {
  const { page, ctx, errors } = await newPage(B, { device: DESKTOP, theme: 'dark', reduced: true });
  await page.goto(S.url, { waitUntil: 'load' });
  assert(await page.evaluate(() => document.documentElement.classList.contains('no-loader')), 'loader should be skipped');
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await converged(page);
  await shot(page, 'reduced-hero');
  noErrors(errors, 'reduced'); await ctx.close();
});
await run(); await B.close(); await S.close();
