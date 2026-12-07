/* Record one continuous gameplay clip for the Steam trailer slot.

     node games/glitchwing/steam/trailer.mjs

   Writes steam/store/trailer/raw/trailer.webm (1920×1080), then converts to H.264 MP4 if ffmpeg is on
   PATH. Replace with a hand-edited trailer before shipping; this is the placeholder cut.
*/
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const RAW = path.join(HERE, 'store', 'trailer', 'raw');
fs.mkdirSync(RAW, { recursive: true });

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

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--disable-gpu-sandbox',
         '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  recordVideo: { dir: RAW, size: { width: 1920, height: 1080 } },
});
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.setItem('glitchwing.save.v1', JSON.stringify({
  v: 1, callsign: 'LIGHTFATHER', points: 18000, level: 1, unlockedTier: 2, selectedTier: 1,
  tierStage: 5, selectedStage: 1, selectedPlane: 'warthog',
  upgrades: { armour: 3, bombs: 3, clusters: 3, missiles: 3, gun: 3, firerate: 5, burn: 3 },
  unlocks: { jets: ['kestrel', 'falcon', 'warthog', 'spectre', 'viper', 'valkyrie', 'predator',
                    'harpy', 'nightstar', 'wasp'], bombs: ['mk82'], missiles: ['sidewinder'] },
})));

await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForFunction(() => !!window.__gw, undefined, { timeout: 30000 });
await page.waitForTimeout(5000);                    // hub: sunset airbase

await page.evaluate(() => window.__gw.go('loadout'));
await page.waitForTimeout(1500);
await page.click('#btnArcade');
await page.waitForFunction(() => window.__gw.screen() === 'arcade', undefined, { timeout: 20000 });
await page.waitForTimeout(1500);                    // stage banner
await page.keyboard.down('Space');
await page.keyboard.press('KeyR');
await page.waitForTimeout(9000);
await page.keyboard.press('KeyE');
await page.waitForTimeout(6000);
await page.keyboard.up('Space');
await page.waitForTimeout(1500);

const video = page.video();
await page.close();
await ctx.close();
const webm = await video.path();
console.log('webm', webm);

// convert to MP4 (Steam wants H.264)
const { spawnSync } = await import('node:child_process');
const out = path.join(HERE, 'store', 'trailer', 'trailer_1920x1080.mp4');
const r = spawnSync('ffmpeg', ['-y', '-i', webm, '-c:v', 'libx264', '-preset', 'medium',
  '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log('mp4', r.status === 0 ? out : 'ffmpeg failed (status ' + r.status + ')');

await browser.close();
srv.close();
