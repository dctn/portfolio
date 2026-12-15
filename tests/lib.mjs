// Shared test helper. Every test imports from here — it is the only place that launches the browser.
// SAFETY: nothing may ever leave the page. mailto:, tel:, WhatsApp and external links are blocked and
// captured; window.open is stubbed; core.openMail goes to window.__openMail (captured). Never remove this.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = 'C:/Users/PC/.claude/jobs/3c2c3b57/tmp/pw/node_modules/playwright/index.mjs';
export const { chromium } = await import('file:///' + PW);

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SITE = path.resolve(HERE, '..', process.env.SITE_DIR || '_site');   // workers: SITE_DIR=_site-<name>
export const OUT = path.resolve(HERE, 'out', process.env.OUT_SUB || '');
export const PREFIX = '/portfolio/';

export const DESKTOP = { name: 'desktop', viewport: { width: 1440, height: 900 } };
export const PHONE = { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

/** Static server: /portfolio/* → _site/*, unknown paths → _site/404.html with status 404 (like GitHub Pages). Never port 5173. */
export function serve(port = 4510) {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!u.startsWith(PREFIX)) { res.writeHead(302, { Location: PREFIX }); return res.end(); }
    let f = path.join(SITE, u.slice(PREFIX.length));
    if (!f.startsWith(SITE)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); return res.end(fs.readFileSync(path.join(SITE, '404.html'))); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(port, '127.0.0.1', () => r({ srv, url: `http://127.0.0.1:${port}${PREFIX}`, close: () => new Promise((c) => srv.close(c)) })));
}

export const launch = () => chromium.launch({ channel: 'msedge' });

/* runs in the page before any site script */
const GUARD = `(() => {
  window.__captured = [];
  const cap = (kind, url) => window.__captured.push({ kind, url: String(url) });
  window.open = (u) => { cap('window.open', u); return null; };
  window.__openMail = (u) => cap('openMail', u);
  const blocked = (a) => {
    const h = a.getAttribute('href') || '';
    if (/^(mailto:|tel:|sms:|whatsapp:)/i.test(h)) return true;
    try { const u = new URL(a.href, location.href); return u.origin !== location.origin || /wa\\.me|whatsapp/i.test(u.host); } catch (e) { return true; }
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a && blocked(a)) { e.preventDefault(); e.stopImmediatePropagation(); cap('link', a.href); }
  }, true);
})();`;

/**
 * New page with guards + error collection.
 * opts: { device: DESKTOP|PHONE, theme: 'light'|'dark'|'auto'|null (null = first visit, nothing saved), os: 'light'|'dark' (OS colour scheme; defaults to theme or light), reduced: bool }
 * returns { page, ctx, errors, captured(), goto(path) }
 */
export async function newPage(browser, { device = DESKTOP, theme = 'light', os, reduced = false } = {}) {
  const { name, ...dev } = device;
  const errors = [];
  const ctx = await browser.newContext({ ...dev, reducedMotion: reduced ? 'reduce' : 'no-preference', colorScheme: os || (theme === 'dark' ? 'dark' : 'light') });
  await ctx.addInitScript(GUARD);
  if (theme) await ctx.addInitScript(`try { localStorage.setItem('hm-theme', ${JSON.stringify(theme)}); } catch (e) {}`);
  // second line of defence: the network never sees an outside request or a navigation away
  await ctx.route((u) => !/^https?:\/\/127\.0\.0\.1:/.test(u.href) && !/^(data|blob|about):/.test(u.protocol), (r) => { errors.push('blocked external request: ' + r.request().url()); return r.abort(); });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/\/nope/.test((m.location() || {}).url || '')) errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)));
  page.on('response', (r) => { if (r.status() >= 400 && !/404\.html$|\/nope/.test(r.url())) errors.push('http ' + r.status() + ': ' + r.url()); });
  page.on('popup', (p) => { errors.push('popup opened: ' + p.url()); p.close(); });
  return { page, ctx, errors, captured: () => page.evaluate(() => window.__captured) };
}

/** elements wider than the viewport (or sticking out of it) — should be [] */
export function overflow(page) {
  return page.evaluate(() => {
    const W = document.documentElement.clientWidth, bad = [];
    if (document.documentElement.scrollWidth > W + 1) bad.push('document scrollWidth ' + document.documentElement.scrollWidth + ' > ' + W);
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      let p = el.parentElement, clipped = false;
      while (p && p !== document.body) { const o = getComputedStyle(p); if (/(hidden|clip|auto|scroll)/.test(o.overflowX)) { clipped = true; break; } p = p.parentElement; }
      if (!clipped && (r.right > W + 1 || r.left < -1)) bad.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className.baseVal ?? el.className).split(' ').slice(0, 2).join('.')} [${Math.round(r.left)}→${Math.round(r.right)}]`);
    }
    return bad.slice(0, 12);
  });
}

export async function shot(page, file, opts = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, file + '.png'), ...opts });
}
/** scroll an element into view (use this instead of locator.scrollIntoViewIfNeeded on phone) */
export async function scrollTo(page, selector, block = 'center') {
  await page.locator(selector).first().evaluate((n, b) => n.scrollIntoView({ block: b, behavior: 'instant' }), block);
  await page.waitForTimeout(300);
}
/** screenshot one element (scrolled into view) */
export async function shotEl(page, selector, file) {
  const el = page.locator(selector).first();
  // scrollIntoViewIfNeeded misbehaves under phone emulation; scroll the page ourselves
  await el.evaluate((n) => n.scrollIntoView({ block: n.offsetHeight > innerHeight ? 'start' : 'center', behavior: 'instant' }));
  await page.waitForTimeout(900);
  fs.mkdirSync(OUT, { recursive: true });
  await el.screenshot({ path: path.join(OUT, file + '.png') });
}

/** go to the home page with the loader skipped and wait for all sections to init */
export async function home(page, url, q = '?noloader') {
  await page.goto(url + q, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 15000 });
}

/** tiny runner: test(name, fn) collects; run() prints PASS/FAIL lines and exits non-zero on failure */
const T = [];
export const test = (name, fn) => T.push({ name, fn });
export async function run() {
  let fail = 0;
  for (const t of T) {
    try { await t.fn(); console.log('PASS', t.name); }
    catch (e) { fail++; console.log('FAIL', t.name, '\n   ', String(e && e.stack || e).split('\n').slice(0, 4).join('\n    ')); }
  }
  console.log(`\n${T.length - fail}/${T.length} passed`);
  process.exitCode = fail ? 1 : 0;
}
export function assert(c, msg) { if (!c) throw new Error(msg); }
export function noErrors(errors, where) { assert(!errors.length, `${where}: ${errors.length} error(s)\n      ` + errors.slice(0, 8).join('\n      ')); }
