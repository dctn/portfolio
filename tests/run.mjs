// Full verification: fresh `npm run build` into _site, every tests/*.mjs suite (each on its own port), then the content check.
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTDIR = '_site';
fs.rmSync(path.join(ROOT, OUTDIR), { recursive: true, force: true });
execSync('npm run build --silent', { cwd: ROOT, stdio: 'inherit' });
const suites = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.mjs') && !['lib.mjs', 'run.mjs', 'content-check.mjs'].includes(f) && !f.startsWith('_')).sort();
let failed = 0, port = 4540;
for (const s of suites) {
  const name = s.replace('.mjs', '');
  console.log(`\n=== ${name} ===`);
  const r = spawnSync(process.execPath, [path.join('tests', s)], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, SITE_DIR: OUTDIR, OUT_SUB: 'verify/' + name, PORT: String(port++) } });
  if (r.status !== 0) { failed++; console.log(`!!! ${name} failed`); }
}
console.log('\n=== content ===');
const c = spawnSync(process.execPath, ['tests/content-check.mjs', OUTDIR], { cwd: ROOT, stdio: 'inherit' });
if (c.status !== 0) failed++;
console.log(failed ? `\n${failed} suite(s) FAILED` : `\nALL SUITES PASSED (${suites.join(', ')} + content check)`);
process.exitCode = failed ? 1 : 0;
