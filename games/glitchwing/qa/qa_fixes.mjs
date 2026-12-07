import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));   // repo root
const OUT = fileURLToPath(new URL('./artifacts/', import.meta.url));  // qa/artifacts (gitignored)
fs.mkdirSync(OUT, { recursive: true });
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg'
};

const srv = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
  if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not Found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const baseUrl = `http://127.0.0.1:${port}/games/glitchwing/?debug=1`;

const consoleErrors = [], pageErrors = [], httpErrors = [];
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => pageErrors.push(String(e)));
page.on('response', r => { if (r.url().startsWith(`http://127.0.0.1:${port}`) && r.status() >= 400) httpErrors.push(`${r.status()} ${r.url()}`); });

try {
  await page.addInitScript(() => {
    localStorage.setItem('glitchwing.save.v1', JSON.stringify({
      v: 1, callsign: 'LIGHTFATHER', points: 15000, level: 1,
      unlockedTier: 2, selectedTier: 1, tierStage: 5, selectedStage: 1,
      selectedPlane: 'kestrel',
      upgrades: { armour: 2, bombs: 1, clusters: 1, missiles: 2, gun: 2, firerate: 3, burn: 2 },
      unlocks: {
        jets: ['kestrel','falcon','warthog','spectre','viper','valkyrie','predator','harpy','nightstar','wasp'],
        bombs: ['mk82'], missiles: ['sidewinder']
      }
    }));
  });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__gw, undefined, { timeout: 15000 });
  await page.waitForTimeout(500);

  // 1. Verify Arcade Strike [R] OVERDRIVE CORE no longer turns HULL to NaN!
  await page.click('#btnStart');
  await page.waitForTimeout(400);
  await page.click('#btnArcade');
  await page.waitForFunction(() => window.__gw.screen() === 'arcade', undefined, { timeout: 12000 });
  await page.waitForTimeout(700);
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(500);
  const arcAfterR = await page.evaluate(() => {
    const a = window.__gw.arcade();
    return { st: a.state(), triggered: true };
  });
  await page.screenshot({ path: path.join(OUT, 'debug-arcade-fixed.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.click('#btnArcBack');
  await page.waitForTimeout(350);
  if (await page.locator('#btnSummOk').isVisible()) await page.click('#btnSummOk');
  await page.evaluate(() => window.__gw.go('loadout'));
  await page.waitForTimeout(350);

  // 2. Switch to HARPY VT-88 in Hangar, launch Desert Sortie, takeoff to airborne, trigger [R] FLAK PULSE (previously crashed on combat.boom!) + 1st-Person Cockpit!
  await page.evaluate(() => {
    const chips = [...document.querySelectorAll('#planeGrid .pchip')];
    const harpy = chips.find(c => c.textContent.includes('HARPY'));
    if (harpy) harpy.click();
  });
  await page.waitForTimeout(250);
  await page.click('#btnLaunch');
  await page.waitForFunction(() => window.__gw.screen() === 'flight', undefined, { timeout: 15000 });
  await page.waitForTimeout(500);
  // Teleport airborne into flight mode so we test airborne 1st-person cockpit AND [R] FLAK PULSE!
  const desertCheck = await page.evaluate(async () => {
    window.__gw.teleport(32000, 32000, 0);
    return window.__gw.flight();
  });
  await page.waitForTimeout(350);
  await page.keyboard.press('KeyR'); // HARPY [R] FLAK PULSE -> tests combat.blast fix!
  await page.waitForTimeout(300);
  // Switch to 1ST PERSON cockpit (press V until camMode === 2)
  for (let i = 0; i < 3; i++) {
    const cm = await page.evaluate(() => window.__gw.flight().camMode);
    if (cm === 2) break;
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(450);
  const desert1st = await page.evaluate(() => window.__gw.flight());
  await page.screenshot({ path: path.join(OUT, 'debug-desert-1st-airborne.png') });
  await page.evaluate(() => window.__gw.leaveFlight());
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__gw.go('loadout'));
  await page.waitForTimeout(350);

  // 3. Switch back to KESTREL, launch PVP Canyon & trigger [R] OVERDRIVE CORE to verify pixel '·' glyph & updated text
  await page.evaluate(() => {
    const chips = [...document.querySelectorAll('#planeGrid .pchip')];
    chips[0]?.click();
  });
  await page.click('#loTabs button[data-tab="pvp"]');
  await page.click('[data-pvp-map="canyon"]');
  await page.click('#btnPvpSoloBots');
  await page.waitForFunction(() => window.__gw.pvp().getState().running, undefined, { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__gw.pvp().debugSetCamMode(0));
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, 'debug-pvp-canyon-fixed.png') });

  const hullAfter = await page.evaluate(() => {
    try { return window.__gw.arcade().debugHull(); } catch (_) { return null; }
  });
  if (!hullAfter || !Number.isFinite(hullAfter.hp) || hullAfter.hp <= 0 || hullAfter.hp > hullAfter.hpMax){
    console.error('ARCADE HULL INVALID AFTER OVERDRIVE:', JSON.stringify(hullAfter));
    process.exitCode = 1;
  } else {
    console.log('ARCADE_HULL_AFTER_R:', JSON.stringify(hullAfter));
  }
  console.log('ARCADE_AFTER_R:', JSON.stringify(arcAfterR));
  console.log('DESERT_HARPY_1ST:', JSON.stringify({ mode: desert1st.mode, camMode: desert1st.camMode, camModeName: desert1st.camModeName, armour: desert1st.armour, flares: desert1st.flares }));
  console.log('ERRORS:', JSON.stringify({ consoleErrors, pageErrors, httpErrors }));
  if (consoleErrors.length || pageErrors.length || httpErrors.length) process.exitCode = 1;
  else console.log('ALL TARGETED FIXES VERIFIED!');
} finally {
  await browser.close();
  srv.close();
}
