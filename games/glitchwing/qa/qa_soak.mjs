/* Soak: full 8v8 PVP (15 bots + you) for a long session. Samples frame rate, renderer counters,
   heap and match state; fails on any console/page/HTTP error, a dead frame rate or NaN state.
   Not part of the push gate — run it by hand or on a nightly schedule.

     node qa_soak.mjs [seconds] [sampleEverySeconds]
*/
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const OUT = fileURLToPath(new URL('./artifacts/', import.meta.url));
fs.mkdirSync(OUT, { recursive: true });

const SECONDS = Number(process.argv[2] || 300);
const EVERY = Number(process.argv[3] || 30);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ico': 'image/x-icon',
};
const srv = http.createServer((req, res) => {
  const p = (req.url || '/').split('?')[0];
  let f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}/games/glitchwing/?debug=1`;

const errors = [];
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--disable-gpu-sandbox',
         '--ignore-gpu-blocklist', '--enable-precise-memory-info'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('page: ' + String(e)));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()} ${r.url()}`); });

await page.addInitScript(() => localStorage.setItem('glitchwing.save.v1', JSON.stringify({
  v: 1, callsign: 'SOAK', points: 15000, level: 1, unlockedTier: 2, selectedTier: 1,
  tierStage: 5, selectedStage: 1, selectedPlane: 'warthog',
  upgrades: { armour: 3, bombs: 3, clusters: 3, missiles: 3, gun: 3, firerate: 5, burn: 3 },
  unlocks: { jets: ['kestrel', 'falcon', 'warthog', 'spectre', 'viper', 'valkyrie', 'predator',
                    'harpy', 'nightstar', 'wasp'], bombs: ['mk82'], missiles: ['sidewinder'] },
})));

await page.goto(base, { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForFunction(() => !!window.__gw, undefined, { timeout: 20000 });
await page.waitForTimeout(600);

await page.evaluate(() => window.__gw.go('loadout'));
await page.waitForTimeout(300);
await page.click('#loTabs button[data-tab="pvp"]');
await page.waitForTimeout(200);
await page.click('[data-pvp-map="archipelago"]');
await page.waitForTimeout(150);
await page.click('[data-pvp-bots="15"]');
await page.waitForTimeout(150);
await page.click('#btnPvpSoloBots');
await page.waitForFunction(() => window.__gw.pvp().getState().running, undefined, { timeout: 25000 });
await page.waitForTimeout(1500);

const fps = (ms) => page.evaluate((ms) => new Promise((res) => {
  const t0 = performance.now(); let n = 0, worst = 0, last = t0;
  function tick(t) {
    const dt = t - last; last = t; n++; if (dt > worst) worst = dt;
    if (t - t0 < ms) requestAnimationFrame(tick);
    else res({ avg: +(1000 / ((t - t0) / n)).toFixed(1), worstMs: +worst.toFixed(1) });
  }
  requestAnimationFrame(tick);
}), ms);

const samples = [];
const started = Date.now();
let dead = false;
while (Date.now() - started < SECONDS * 1000) {
  await page.waitForTimeout(Math.min(EVERY, 5) * 1000);
  const f = await fps(1000);
  const s = await page.evaluate(() => {
    const p = window.__gw.pvp();
    const st = p.getState();
    let info = null; try { info = p.debugInfo(); } catch (_) {}
    return {
      geoms: info ? info.geometries : null, tex: info ? info.textures : null,
      calls: info ? info.calls : null, tris: info ? info.triangles : null,
      peers: st.peers ? st.peers.length : null,
      alive: st.peers ? st.peers.filter((x) => x.alive).length : null,
      hp: st.hp, shield: st.shield,
      nan: [st.x, st.z, st.hp].some((v) => Number.isNaN(v)),
      heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    };
  });
  const row = { t: Math.round((Date.now() - started) / 1000), ...f, ...s };
  samples.push(row);
  console.log(JSON.stringify(row));
  if (row.avg < 20 || row.nan) { dead = true; break; }
  await page.waitForTimeout(Math.max(0, EVERY * 1000 - 2200));
}

await page.screenshot({ path: path.join(OUT, 'soak-final.png') });
const first = samples[0] || {};
const last = samples[samples.length - 1] || {};
const minFps = Math.min(...samples.map((s) => s.avg));
console.log('SOAK_SUMMARY:', JSON.stringify({
  seconds: Math.round((Date.now() - started) / 1000),
  samples: samples.length,
  minAvgFps: minFps,
  heap: [first.heap, last.heap],
  geometries: [first.geoms, last.geoms],
  textures: [first.tex, last.tex],
  peersFirstLast: [first.peers, last.peers],
  errors: errors.slice(0, 8),
}));

await browser.close();
srv.close();
if (errors.length || dead || minFps < 20) process.exitCode = 1;
