// Smoke test for the scaffold: every page loads with no errors, no overflow, in both themes and both sizes.
import { serve, launch, newPage, overflow, shot, home, test, run, assert, noErrors, DESKTOP, PHONE } from './lib.mjs';
const S = await serve(+process.env.PORT || 4511); const B = await launch();
for (const device of [DESKTOP, PHONE]) for (const theme of ['light', 'dark']) {
  test(`home ${device.name} ${theme}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme });
    await home(page, S.url);
    assert(await page.evaluate(() => document.documentElement.dataset.theme) === theme, 'theme not applied');
    const o = await overflow(page); assert(!o.length, 'overflow: ' + o.join(', '));
    await shot(page, `smoke-${device.name}-${theme}`, { fullPage: true });
    noErrors(errors, 'home'); await ctx.close();
  });
}
test('plain + 404', async () => {
  const { page, ctx, errors } = await newPage(B, {});
  await page.goto(S.url + 'plain/'); await shot(page, 'smoke-plain');
  const r = await page.goto(S.url + 'nope'); assert(r.status() === 404, '404 status'); await shot(page, 'smoke-404');
  noErrors(errors, 'plain/404'); await ctx.close();
});
test('links never leave the page', async () => {
  const { page, ctx, errors, captured } = await newPage(B, {});
  await home(page, S.url);
  await page.evaluate(() => { const a = document.querySelector('a[href^="mailto:"]'); a.click(); });
  const c = await captured(); assert(c.some((x) => x.url.startsWith('mailto:')), 'mailto not captured');
  noErrors(errors, 'links'); await ctx.close();
});
await run(); await B.close(); await S.close();
