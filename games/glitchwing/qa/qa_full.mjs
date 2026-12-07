import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));   // repo root
const OUT = fileURLToPath(new URL('./artifacts/', import.meta.url));  // qa/artifacts (gitignored)
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg'
};

const srv = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
  if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not Found'); return; }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise(r => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const baseUrl = `http://127.0.0.1:${port}/games/glitchwing/?debug=1`;

const consoleErrors = [];
const consoleWarns = [];
const pageErrors = [];
const httpErrors = [];
const findings = [];

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', msg => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
  else if (msg.type() === 'warning') consoleWarns.push(msg.text());
});
page.on('pageerror', err => pageErrors.push(String(err)));
page.on('response', res => {
  const u = res.url();
  if (u.startsWith(`http://127.0.0.1:${port}`) && res.status() >= 400) {
    httpErrors.push(`${res.status()} ${u}`);
  }
});

try {
  // Seed save with all 10 vehicles unlocked & 15000 points so we can test every vehicle & upgrade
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
  await page.waitForTimeout(700);

  // 1. HANGAR: cycle all 10 vehicles + check unlock/deploy labels + tabs + upgrades modal
  await page.click('#btnStart');
  await page.waitForTimeout(500);
  const hangarAudit = await page.evaluate(() => {
    const chips = [...document.querySelectorAll('#planeGrid .pchip')];
    const seen = [];
    for (const ch of chips) {
      ch.click();
      seen.push({
        chip: ch.textContent.trim().replace(/\s+/g, ' '),
        name: document.getElementById('loJetName')?.textContent.trim(),
        spec: document.getElementById('loJetSpec')?.textContent.trim(),
        btn: document.getElementById('btnUnlockPlane')?.textContent.trim()
      });
    }
    // Select kestrel back so we test equipping harpy from kestrel to inspect btn label
    chips[0]?.click();
    return { count: chips.length, seen };
  });
  console.log('HANGAR_VEHICLES:', hangarAudit.count);
  for (const s of hangarAudit.seen) {
    if (s.spec && s.spec.includes('undefined')) findings.push('Undefined in spec text: ' + s.name);
  }
  // Click all 4 tabs
  for (const tab of ['arcade', 'desert', 'pvp', 'scores']) {
    await page.click(`#loTabs button[data-tab="${tab}"]`);
    await page.waitForTimeout(200);
  }
  // Open upgrades modal and check count
  await page.click('#btnUpgrades');
  await page.waitForTimeout(200);
  const upCount = await page.locator('#upList > *').count();
  console.log('UPGRADE_CARDS:', upCount);
  await page.click('#upgrades .close');
  await page.waitForTimeout(200);

  // 2. ARCADE STRIKE: launch, fire, roll, special, pause, resume, screenshot, exit
  await page.click('#loTabs button[data-tab="arcade"]');
  await page.click('#btnArcade');
  await page.waitForFunction(() => window.__gw.screen() === 'arcade', undefined, { timeout: 12000 });
  await page.waitForTimeout(1000);
  await page.keyboard.down('Space');
  await page.keyboard.press('KeyR');
  await page.keyboard.press('ShiftLeft');
  await page.waitForTimeout(700);
  await page.keyboard.up('Space');
  const arcSt = await page.evaluate(() => window.__gw.arcade().state());
  console.log('ARCADE_STATE:', JSON.stringify(arcSt));
  if (Number.isNaN(arcSt.score) || arcSt.hp <= 0) findings.push('Bad arcade state: ' + JSON.stringify(arcSt));
  await page.screenshot({ path: path.join(OUT, 'debug-arcade.png') });
  // Pause & exit to hangar
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const arcPausedVis = await page.locator('#arcPause.is-on').count();
  console.log('ARCADE_PAUSE_OPEN:', arcPausedVis);
  await page.click('#btnArcBack');
  await page.waitForTimeout(500);
  // Close summary modal if it opened
  const sumOn1 = await page.locator('#summary.is-on').count();
  if (sumOn1) {
    await page.screenshot({ path: path.join(OUT, 'debug-trophy-card.png') });
    const trophyLinks = await page.evaluate(() => {
      const links = [...document.querySelectorAll('#sumShare a[data-share]')].map(a => ({ k: a.dataset.share, href: a.href }));
      const imgOk = (document.getElementById('sumCardImg')?.src || '').startsWith('data:image/png');
      return { imgOk, linkCount: links.length, sampleX: links.find(l => l.k === 'x')?.href || '' };
    });
    console.log('TROPHY_SUMMARY:', JSON.stringify(trophyLinks));
    if (!trophyLinks.imgOk || trophyLinks.linkCount < 7) findings.push('Trophy card/social links issue: ' + JSON.stringify(trophyLinks));
    await page.click('#btnSummOk');
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__gw.go('loadout'));
    await page.waitForTimeout(400);
  }

  // 3. DESERT SORTIE: launch, takeoff, cycle 3 cameras, test [M], [G], [X], [R], screenshot 1st & 3rd
  await page.click('#btnLaunch');
  await page.waitForFunction(() => window.__gw.screen() === 'flight', undefined, { timeout: 15000 });
  await page.waitForTimeout(800);
  // Click takeoff if visible, or press Space/KeyW
  if (await page.locator('#btnTakeoff').isVisible()) await page.click('#btnTakeoff');
  await page.keyboard.press('KeyW');
  await page.keyboard.press('KeyW');
  await page.waitForTimeout(1000);
  // Cycle to 3rd person (camMode=1)
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(600);
  await page.keyboard.press('KeyG'); // flares
  await page.keyboard.press('KeyX'); // cluster bomb
  await page.keyboard.press('KeyR'); // special
  await page.waitForTimeout(400);
  const flt3rd = await page.evaluate(() => window.__gw.flight());
  console.log('DESERT_3RD:', JSON.stringify({ phase: flt3rd.phase, camMode: flt3rd.camMode, camModeName: flt3rd.camModeName, hp: flt3rd.hp, spd: flt3rd.spd, flares: flt3rd.flares, clusters: flt3rd.clusters }));
  await page.screenshot({ path: path.join(OUT, 'debug-desert-3rd.png') });
  // Cycle to 1st person cockpit (camMode=2)
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'debug-desert-1st.png') });
  // Reset cam back to Tactical (camMode=0) and leave flight
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__gw.leaveFlight());
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__gw.go('loadout'));
  await page.waitForTimeout(400);

  // 4. PVP ARENA: test ALL 4 maps (archipelago, anvil, canyon, titan) + 1st person cockpit + tactical cam
  await page.click('#loTabs button[data-tab="pvp"]');
  await page.waitForTimeout(250);
  for (const mapId of ['archipelago', 'anvil', 'canyon', 'titan']) {
    await page.click(`[data-pvp-map="${mapId}"]`);
    await page.click('[data-pvp-bots="5"]');
    await page.click('#btnPvpSoloBots');
    await page.waitForFunction(() => window.__gw.pvp().getState().running, undefined, { timeout: 15000 });
    await page.waitForTimeout(900);
    await page.keyboard.press('KeyR');
    await page.keyboard.press('KeyG');
    await page.keyboard.press('KeyQ');
    await page.keyboard.down('Space');
    await page.waitForTimeout(400);
    await page.keyboard.up('Space');
    const st = await page.evaluate(() => window.__gw.pvp().getState());
    console.log(`PVP_${mapId.toUpperCase()}:`, JSON.stringify({
      map: st.map, arenaR: st.arenaR, mesas: st.mesaCount, pickups: st.pickupCount,
      ehp: st.ehp, hp: st.hp, shield: st.shield, loadedModels: st.loadedModels,
      peers: st.peers.length, hasNaN: Number.isNaN(st.x) || Number.isNaN(st.z) || Number.isNaN(st.hp)
    }));
    if (Number.isNaN(st.x) || Number.isNaN(st.z) || Number.isNaN(st.hp)) findings.push(`NaN in PVP ${mapId}`);
    if (mapId === 'archipelago') {
      await page.evaluate(() => window.__gw.pvp().debugSetCamMode(2));
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(OUT, 'debug-pvp-1st-cockpit.png') });
    } else if (mapId === 'canyon') {
      await page.evaluate(() => window.__gw.pvp().debugSetCamMode(0));
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(OUT, 'debug-pvp-canyon-tac.png') });
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
  }

  // 5. MOBILE 390x844 CHECK
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mobPage = await mobCtx.newPage();
  mobPage.on('pageerror', err => pageErrors.push('MOBILE: ' + String(err)));
  await mobPage.goto(baseUrl, { waitUntil: 'networkidle' });
  await mobPage.waitForFunction(() => !!window.__gw, undefined, { timeout: 15000 });
  await mobPage.waitForTimeout(600);
  const mobHub = await mobPage.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
  }));
  await mobPage.screenshot({ path: path.join(OUT, 'debug-mobile-hub.png') });
  await mobPage.click('#btnStart');
  await mobPage.waitForTimeout(500);
  const mobHangar = await mobPage.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
  }));
  await mobPage.screenshot({ path: path.join(OUT, 'debug-mobile-hangar.png') });
  console.log('MOBILE_AUDIT:', JSON.stringify({ mobHub, mobHangar }));
  if (mobHub.overflow) findings.push('Mobile hub horizontal overflow: ' + JSON.stringify(mobHub));
  if (mobHangar.overflow) findings.push('Mobile hangar horizontal overflow: ' + JSON.stringify(mobHangar));
  await mobCtx.close();

  if (findings.length || consoleErrors.length || pageErrors.length || httpErrors.length){
    process.exitCode = 1;
  }
  console.log('FINDINGS:', JSON.stringify(findings));
  console.log('CONSOLE_ERRORS:', JSON.stringify(consoleErrors));
  console.log('CONSOLE_WARNS_COUNT:', consoleWarns.length, consoleWarns.slice(0, 5));
  console.log('PAGE_ERRORS:', JSON.stringify(pageErrors));
  console.log('HTTP_ERRORS:', JSON.stringify(httpErrors));
} finally {
  await browser.close();
  srv.close();
}
