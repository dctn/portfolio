// Content rules over the BUILT site: visible text (and JSON payload strings) must never contain
// "Adarna", the Windows-app numbers, iOS/iPhone, phone numbers, or live links to sites that are down.
import fs from 'node:fs'; import path from 'node:path';
const SITE = path.resolve(process.argv[2] || '_site');
const files = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : /\.(html|js|json|css)$/.test(f) && files.push(p); } })(SITE);
const bad = [];
const visible = (html) => html.replace(/<script(?![^>]*application\/json)[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/\s(href|src)="[^"]*"/g, ' ').replace(/"(url|href)":"[^"]*"/g, ' ').replace(/<[^>]+>/g, ' ');
const rules = [
  [/adarna/i, 'the word Adarna'],
  [/1,?488|0\.66\s*s|1\.8\s*s\b/, 'Windows-app numbers'],
  [/windows (desktop )?app/i, 'Windows app'],
  [/\b(ios|iphone)\b/i, 'iOS / iPhone'],
  [/focus music/i, 'focus music'],
  [/owner to fill/i, 'an "owner to fill" placeholder'],
  [/wa\.me/i, 'a wa.me link'],
  [/only engineer|outweighs you|outvoted his data|kept the miss|judged by other people/i, 'tone pass: bragging or snark that was removed'],
  [/(\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/, 'phone number'],
];
for (const f of files) {
  const raw = fs.readFileSync(f, 'utf8');
  const text = f.endsWith('.html') ? visible(raw) : f.endsWith('.json') ? visible(raw) : raw.replace(/https?:\/\/[^\s'"`)]+/g, ' ');
  for (const [re, what] of rules) { const m = text.match(re); if (m) bad.push(`${path.relative(SITE, f)}: ${what} → "${text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}"`); }
  for (const host of ['mockzen.tech', 'campusfest.live', 'upchatz.com']) if (raw.includes(host)) bad.push(`${path.relative(SITE, f)}: link to ${host}`);
  const tels = raw.match(/href="(tel:|https?:\/\/wa\.me)[^"]*"/g); if (tels) bad.push(`${path.relative(SITE, f)}: ${tels.join(', ')}`);
}
// the resume PDF is the ONLY place his phone number may live: it is not scanned, but it must exist and every link to it must resolve
const PDF = path.join(SITE, 'assets/resume/H-Maheswara-resume.pdf');
if (!fs.existsSync(PDF) || fs.statSync(PDF).size < 1000) bad.push('resume PDF missing: assets/resume/H-Maheswara-resume.pdf');
for (const f of files.filter((f) => f.endsWith('.html'))) {
  const raw = fs.readFileSync(f, 'utf8');
  for (const m of raw.matchAll(/href="\/portfolio\/(assets\/resume\/[^"]+)"/g)) if (!fs.existsSync(path.join(SITE, m[1]))) bad.push(path.relative(SITE, f) + ': broken resume link ' + m[1]);
}
console.log(bad.length ? 'CONTENT CHECK FAILED\n  ' + bad.join('\n  ') : `content check: ${files.length} files clean (no Adarna in visible text, no Windows numbers, no iOS, no phone numbers in HTML/JS/JSON, no dead-product links; resume PDF present)`);
process.exitCode = bad.length ? 1 : 0;
