/* Steam store capture: drives the real build at 1920×1080 and writes screenshots (and optionally a
   short trailer). Run from the repo root or anywhere — paths resolve from this file.

     node games/glitchwing/steam/capture.mjs
     node games/glitchwing/steam/capture.mjs --video

   Screenshots land in games/glitchwing/steam/store/screenshots/, video in .../trailer/raw/.
*/
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');           // repo root
const OUT = path.join(HERE, 'store', 'screenshots');
const VID = path.join(HERE, 'store', 'trailer', 'raw');
const WANT_VIDEO = process.argv.includes('--video');
fs.mkdirSync(OUT, { recursive: true });
if (WANT_VIDEO) fs.mkdirSync(VID, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ico': 'image/x-icon', '.md': 'text/markdown',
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

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--disable-gpu-sandbox',
         '--ignore-gpu-blocklist', '--window-size=1920,1080'],
});
const ctx = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  ...(WANT_VIDEO ? { recordVideo: { dir: VID, size: { width: 1920, height: 1080 } } } : {}),
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', String(e)));

await page.addInitScript(() => localStorage.setItem('glitchwing.save.v1', JSON.stringify({
  v: 1, callsign: 'LIGHTFATHER', points: 25000, level: 1, unlockedTier: 2, selectedTier: 1,
  tierStage: 5, selectedStage: 1, selectedPlane: 'overlord',
  upgrades: { armour: 3, bombs: 3, clusters: 3, missiles: 3, gun: 3, firerate: 5, burn: 3 },
  unlocks: { jets: ['kestrel', 'falcon', 'warthog', 'spectre', 'viper', 'valkyrie', 'predator',
                    'harpy', 'nightstar', 'wasp', 'gunship', 'overlord'], bombs: ['mk82'], missiles: ['sidewinder'] },
})));

const shot = async (name) => {
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  console.log('shot', name);
};
const goLoadout = async (tab) => {
  await page.evaluate(() => window.__gw.go('loadout'));
  await page.waitForTimeout(350);
  if (tab) { await page.click(`#loTabs button[data-tab="${tab}"]`); await page.waitForTimeout(300); }
};

await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForFunction(() => !!window.__gw, undefined, { timeout: 30000 });
await page.waitForTimeout(4000);                   // sunset airbase settles
await shot('01-hub');

// Everything after the hub reloads the page between modes: no pause modal can intercept a click.
const fresh = async () => {
  await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForFunction(() => !!window.__gw, undefined, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__gw.go('loadout'));
  await page.waitForTimeout(400);
};

// fighter hangar = the loadout screen with the 3D turntable showcasing CITADEL OVERLORD
await page.evaluate(() => window.__gw.go('loadout'));
await page.waitForTimeout(2600);
await shot('02-hangar');

// arcade combat (switch to Kestrel for classic arcade action)
await fresh();
await page.locator('#planeGrid .pchip').nth(0).click();
await page.waitForTimeout(300);
await page.click('#btnArcade');
await page.waitForFunction(() => window.__gw.screen() === 'arcade', undefined, { timeout: 20000 });
await page.waitForTimeout(1500);
await shot('03a-arcade-stage-banner');
await page.keyboard.down('Space');
await page.keyboard.press('KeyR');
await page.waitForTimeout(6000);
await page.keyboard.press('KeyE');
await page.waitForTimeout(2000);
await page.keyboard.up('Space');
await shot('03b-arcade-combat');

// PVP 3v3 over Storm Archipelago (wingmen on the wingtips)
await fresh();
await page.click('#loTabs button[data-tab="pvp"]');
await page.waitForTimeout(400);
await page.click('[data-pvp-map="archipelago"]');
await page.click('[data-pvp-bots="5"]');
await page.click('#btnPvpSoloBots');
await page.waitForFunction(() => window.__gw.pvp().getState().running, undefined, { timeout: 25000 });
await page.waitForTimeout(9000);
await shot('04-pvp-3v3');
await page.keyboard.press('KeyM');
await page.waitForTimeout(1200);
await shot('05-pvp-tactical-map');
await page.keyboard.press('KeyM');
await page.waitForTimeout(500);

// 8v8: 7 wingmen + 8 hostiles, the biggest lobby the game supports
await fresh();
await page.click('#loTabs button[data-tab="pvp"]');
await page.waitForTimeout(400);
await page.click('[data-pvp-map="archipelago"]');
await page.click('[data-pvp-bots="15"]');
await page.click('#btnPvpSoloBots');
await page.waitForFunction(() => window.__gw.pvp().getState().running, undefined, { timeout: 25000 });
await page.waitForTimeout(7000);
await shot('07-pvp-8v8');

// desert sortie, 3rd person, airborne
await fresh();
await page.click('#loTabs button[data-tab="desert"]');
await page.waitForTimeout(500);
await page.click('#btnLaunch');
await page.waitForFunction(() => window.__gw.screen() === 'flight', undefined, { timeout: 20000 });
await page.waitForTimeout(900);
if (await page.locator('#btnTakeoff').isVisible().catch(() => false)) await page.click('#btnTakeoff');
await page.keyboard.press('KeyW');
await page.waitForTimeout(1200);
await page.keyboard.press('KeyV');
await page.waitForTimeout(8000);
await shot('06-desert-sortie');

// Squadron Tactics Arcade Command Bridge & Live 3D Hex Carrier Battle
await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForFunction(() => !!window.__gw, undefined, { timeout: 30000 });
await page.waitForTimeout(1400);
await page.click('#btnTactics');
await page.waitForTimeout(900);
await shot('08-tactics-lobby');
await page.click('#btnTacPractice');
await page.waitForTimeout(4800);
await shot('09-tactics-battle');

if (WANT_VIDEO) {
  // keep rolling a few more seconds, then close so the video is flushed
  await page.keyboard.down('Space');
  await page.waitForTimeout(6000);
  await page.keyboard.up('Space');
  const video = page.video();
  await page.close();
  const file = await video.path();
  console.log('video', file);
}

await ctx.close();
await browser.close();
srv.close();
console.log('done');
