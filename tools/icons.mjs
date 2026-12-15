// Renders the raster icons from one SVG mark (dark tile, cobalt M) with Playwright. Run: node tools/icons.mjs
// Writes src/assets/icons/{favicon.ico (32, PNG inside), apple-touch-icon.png 180, icon-192.png, icon-512.png}.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = await import('file:///' + (process.env.PW || 'C:/Users/PC/.claude/jobs/3c2c3b57/tmp/pw/node_modules/playwright/index.mjs'));
const OUT = path.resolve(HERE, '../src/assets/icons'); fs.mkdirSync(OUT, { recursive: true });
// full-bleed tile (iOS / Android round the corners themselves); M kept inside the maskable safe zone
const tile = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect fill="#0c0d0f" width="32" height="32" rx="${rx}"/><g transform="translate(16 16.5) scale(.72) translate(-16 -16.5)"><path fill="#6e89ff" d="M6.5 24.5V7.5h3.6L16 16.6l5.9-9.1h3.6v17h-3.7V14.2l-5.8 8.6-5.8-8.6v10.3z"/><rect fill="#f3f1eb" opacity=".55" x="6.5" y="26.6" width="19" height="1.4"/></g></svg>`;
const fav = fs.readFileSync(path.resolve(HERE, '../src/assets/favicon.svg'), 'utf8');
const b = await chromium.launch({ channel: 'msedge' }); const page = await b.newPage({ colorScheme: 'dark' });   // favicon.ico gets the dark (default) look
async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
fs.writeFileSync(path.join(OUT, 'apple-touch-icon.png'), await png(tile(0), 180));
fs.writeFileSync(path.join(OUT, 'icon-192.png'), await png(tile(0), 192));
fs.writeFileSync(path.join(OUT, 'icon-512.png'), await png(tile(0), 512));
const p32 = await png(fav, 32);
const ico = Buffer.alloc(22); ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9); ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(p32.length, 14); ico.writeUInt32LE(22, 18);
fs.writeFileSync(path.join(OUT, 'favicon.ico'), Buffer.concat([ico, p32]));
await b.close(); console.log('icons written to', OUT);
