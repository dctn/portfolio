// Theme: dark for everyone on a first visit (even with a light OS); a picked theme is saved and survives a reload;
// Auto follows the OS. Checks the first paint (before app.js runs) on home, /plain/ and 404.
import { serve, launch, newPage, shot, home, test, run, assert, noErrors, DESKTOP, PHONE } from './lib.mjs';
const S = await serve(+process.env.PORT || 4519); const B = await launch();

// records the theme at the end of parsing, before module scripts (app.js) run
const FIRST = `document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') window.__first = { theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor }; });`;
const state = (page) => page.evaluate(() => ({
  theme: document.documentElement.dataset.theme, pref: document.documentElement.dataset.themePref,
  saved: localStorage.getItem('hm-theme'), first: window.__first,
  checked: [...document.querySelectorAll('[data-theme-set][aria-checked="true"]')].map((b) => b.dataset.themeSet),
  cycle: (document.getElementById('theme-cycle-t') || {}).textContent,
  meta: document.getElementById('theme-color').content,
  bg: getComputedStyle(document.body).backgroundColor,
}));
const isDarkBg = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return r + g + b < 120; };

for (const device of [DESKTOP, PHONE]) {
  test(`first visit, light OS → dark on every page ${device.name}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: null, os: 'light' });
    await ctx.addInitScript(FIRST);
    for (const p of ['', 'plain/', 'nope-404']) {
      await (p ? page.goto(S.url + p) : home(page, S.url)); await page.waitForTimeout(300);
      const s = await state(page);
      assert(s.first && s.first.theme === 'dark' && isDarkBg(s.first.bg), `${p || 'home'}: first paint not dark ${JSON.stringify(s.first)}`);
      assert(s.theme === 'dark' && s.pref === 'dark' && s.saved === null, `${p || 'home'}: not dark by default ${JSON.stringify(s)}`);
      assert(s.meta === '#0c0d0f', 'theme-color meta not dark');
      if (device === DESKTOP) assert(s.checked.join() === 'dark', `${p || 'home'}: Dark should be the selected button, got ${s.checked}`);
      else assert(s.cycle === 'dark', `${p || 'home'}: cycle label ${s.cycle}`);
    }
    await home(page, S.url); await shot(page, `theme-first-visit-${device.name}`);
    noErrors(errors, 'first visit'); await ctx.close();
  });

  test(`light is remembered after a reload ${device.name}`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: null, os: 'dark' });
    await home(page, S.url);
    if (device === PHONE) { for (let i = 0; i < 3 && (await state(page)).pref !== 'light'; i++) await page.click('#theme-cycle'); }
    else await page.click('[data-theme-set="light"]');
    let s = await state(page); assert(s.theme === 'light' && s.saved === 'light', 'light not applied/saved ' + JSON.stringify(s));
    await page.reload(); await page.waitForTimeout(300);
    s = await state(page);
    assert(s.theme === 'light' && s.pref === 'light', 'light lost after reload ' + JSON.stringify(s));
    assert(!isDarkBg(s.bg) && s.meta === '#f3f1eb', 'light page not light ' + JSON.stringify(s));
    await page.goto(S.url + 'plain/'); s = await state(page); assert(s.theme === 'light', '/plain/ ignores the saved choice');
    noErrors(errors, 'persist'); await ctx.close();
  });
}

test('auto follows the OS', async () => {
  const { page, ctx, errors } = await newPage(B, { device: DESKTOP, theme: null, os: 'light' });
  await home(page, S.url);
  await page.click('[data-theme-set="auto"]');
  let s = await state(page); assert(s.pref === 'auto' && s.theme === 'light' && s.saved === 'auto', 'auto on light OS ' + JSON.stringify(s));
  await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(200);
  s = await state(page); assert(s.theme === 'dark' && s.pref === 'auto', 'auto did not follow OS → dark ' + JSON.stringify(s));
  await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(200);
  s = await state(page); assert(s.theme === 'light', 'auto did not follow OS → light');
  await page.reload(); await page.waitForTimeout(300);
  s = await state(page); assert(s.pref === 'auto' && s.theme === 'light' && s.checked.join() === 'auto', 'auto lost after reload ' + JSON.stringify(s));
  noErrors(errors, 'auto'); await ctx.close();
});

test('print stays light (paper) under the dark default', async () => {
  const { page, ctx, errors } = await newPage(B, { device: DESKTOP, theme: null, os: 'light' });
  await page.goto(S.url + 'plain/'); await page.emulateMedia({ media: 'print' });
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert(bg === 'rgb(255, 255, 255)', 'print background ' + bg);
  noErrors(errors, 'print'); await ctx.close();
});

test('favicon set on home, /plain/ and 404', async () => {
  const { page, ctx, errors } = await newPage(B, { device: DESKTOP, theme: null });
  for (const p of ['', 'plain/', 'nope-404']) {
    await page.goto(S.url + p + (p ? '' : '?noloader'));
    const links = await page.$$eval('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]', (l) => l.map((x) => x.getAttribute('href')));
    assert(links.length === 4 && links.every((h) => h.startsWith('/portfolio/assets/')), (p || 'home') + ': icon links ' + links);
    for (const h of links) { const r = await page.request.get(new URL(h, S.url).href); assert(r.status() === 200 && (await r.body()).length > 200, h + ' ' + r.status()); }
  }
  const m = await (await page.request.get(S.url + 'assets/site.webmanifest')).json();
  assert(m.name === 'H. Maheswara' && m.theme_color === '#0c0d0f' && m.icons.length === 2, 'manifest');
  for (const i of m.icons) assert((await page.request.get(S.url + 'assets/' + i.src)).status() === 200, 'manifest icon ' + i.src);
  noErrors(errors, 'favicon'); await ctx.close();
});

await run(); await B.close(); await S.close();
