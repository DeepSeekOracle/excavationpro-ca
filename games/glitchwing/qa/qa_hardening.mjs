/* Hardening QA for v2.5.2: debug surface gate, peer-string escaping, GPU context-loss panel,
   and the build badge. Runs against the repo copy over a throwaway static server. */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { esc, safeTeam } from '../src/escape.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const OUT = fileURLToPath(new URL('./artifacts/', import.meta.url));
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};

const srv = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('Not Found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}/games/glitchwing/`;

const fails = [];
const ok = (name, cond, detail) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''}`);
  if (!cond) fails.push(name);
};

// --- unit: peer strings are escaped, teams are whitelisted
ok('esc escapes angle brackets', esc('<img src=x onerror=1>') === '&lt;img src=x onerror=1&gt;');
ok('esc escapes quotes', esc('a"b\'c') === 'a&quot;b&#39;c');
ok('safeTeam keeps red/blue', safeTeam('RED') === 'red' && safeTeam('blue') === 'blue');
ok('safeTeam rejects anything else', safeTeam('<script>') === 'blue' && safeTeam('') === 'blue');

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  // --- debug surface is off by default and on with ?debug=1
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(1200);
  const noDebug = await page.evaluate(() => typeof window.__gw);
  ok('window.__gw hidden without ?debug=1', noDebug === 'undefined', noDebug);

  const badge = await page.locator('text=/BUILD/').first().innerText().catch(() => '');
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'games', 'catalog.json'), 'utf8'));
  const gw = (catalog.games || []).find((g) => g.id === 'glitchwing') || {};
  ok('build badge matches catalog.json version',
    !!gw.version && badge.includes('v' + gw.version), { badge, catalog: gw.version });

  const dbg = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await dbg.goto(base + '?debug=1', { waitUntil: 'networkidle', timeout: 90000 });
  await dbg.waitForFunction(() => !!window.__gw, undefined, { timeout: 20000 });
  ok('window.__gw present with ?debug=1', true);

  // --- accessibility: FLASH EFFECTS setting reduces the damage flash, note is in the help panel
  const segFlash = await page.locator('#segFlash').count();
  ok('FLASH EFFECTS control exists', segFlash === 1, segFlash);
  const helpNote = await page.locator('#howto').innerText().catch(() => '');
  ok('photosensitivity note in HOW TO PLAY', /PHOTOSENSITIVITY/i.test(helpNote), helpNote.slice(0, 80));

  const lowFlash = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await lowFlash.addInitScript(() => {
    localStorage.setItem('glitchwing.save.v1', JSON.stringify({
      v: 1, callsign: 'PILOT', settings: { flashFx: false },
    }));
  });
  await lowFlash.goto(base + '?debug=1', { waitUntil: 'networkidle', timeout: 90000 });
  await lowFlash.waitForFunction(() => !!window.__gw, undefined, { timeout: 20000 });
  const flashVal = await lowFlash.evaluate(() => window.__gw.fx().flash);
  ok('REDUCED flash setting halves the effect to 0.2', flashVal === 0.2, flashVal);
  await lowFlash.close();

  // --- GPU context loss shows the blocking panel
  const lost = await dbg.evaluate(async () => {
    const canvases = [...document.querySelectorAll('canvas')];
    for (const c of canvases) {
      let gl = null;
      try { gl = c.getContext('webgl2') || c.getContext('webgl'); } catch (_) {}
      if (!gl) continue;
      const ext = gl.getExtension('WEBGL_lose_context');
      if (!ext) continue;
      ext.loseContext();
      await new Promise((r) => setTimeout(r, 400));
      return { found: true, panel: !!document.getElementById('gpuLost') };
    }
    return { found: false };
  });
  ok('a WebGL canvas was found and lost', lost.found, lost);
  ok('GPU reset panel shown on context loss', lost.panel === true, lost);
  await dbg.screenshot({ path: path.join(OUT, 'qa-gpu-reset-panel.png') });
} finally {
  await browser.close();
  srv.close();
}

console.log(fails.length ? `FAILURES: ${JSON.stringify(fails)}` : 'ALL HARDENING CHECKS PASSED');
if (fails.length) process.exitCode = 1;
