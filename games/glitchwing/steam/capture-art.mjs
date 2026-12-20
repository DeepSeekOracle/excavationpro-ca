/* Capture clean key art (no menus, no HUD) for the Steam capsules.

     node games/glitchwing/steam/capture-art.mjs

   The hub is a real-time 3D airfield behind a DOM menu, so hiding the menu yields a clean background.
   Output: games/glitchwing/steam/store/art/hub-clean.png (1920×1080) and hub-wide.png (crops ready).
*/
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const OUT = path.join(HERE, 'store', 'art');
fs.mkdirSync(OUT, { recursive: true });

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
const base = `http://127.0.0.1:${srv.address().port}/games/glitchwing/`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--disable-gpu-sandbox',
         '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(base, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForTimeout(6000);   // let the airfield, sun and jets settle

// Hide every DOM overlay; keep only the 3D layer.
await page.addStyleTag({ content: `
  #menu, #dock, #nowPlaying, #lygoDiscordBtn, footer, .foot, #grain, #bootErr, #radioBar, .support { display: none !important; }
  html, body { background: #05080d !important; }
` });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, 'hub-clean.png') });
console.log('art', path.join(OUT, 'hub-clean.png'));

await browser.close();
srv.close();
