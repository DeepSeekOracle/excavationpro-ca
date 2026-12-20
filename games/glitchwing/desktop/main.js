'use strict';
/* GLITCHWING desktop shell (Electron).
   The game is served from a privileged custom scheme so it keeps a stable origin — localStorage saves
   survive restarts — and stays a secure context, which WebRTC (PVP / 2P co-op) requires.
   Steam integration is deliberately a stub until the partner account is approved: see steam.js. */
const { app, BrowserWindow, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { initSteam, isEnabled } = require('./steam');

const SCHEME = 'glitchwing';
const TURN_FILE = path.join(
  app.isPackaged ? process.resourcesPath : __dirname,
  'turn.json',
);
const GAME_ROOT = app.isPackaged
  ? path.join(process.resourcesPath, 'game')
  : path.resolve(__dirname, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
}]);

let win = null;
let steamReady = false;

function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#05080d',
    autoHideMenuBar: true,
    show: false,
    title: 'GLITCHWING JET FIGHTER',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--gw-steam=${steamReady ? '1' : '0'}`],
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  win.once('ready-to-show', () => win.show());
  win.loadURL(`${SCHEME}://app/index.html`);

  // External links (support, socials, radio) open in the user's browser, never inside the shell.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${SCHEME}://`)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  // F11 fullscreen; Esc leaves fullscreen rather than the game handling it.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  win.on('closed', () => { win = null; });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });

  app.whenReady().then(() => {
    // Steam build must never load web ad networks (AdSense stays web-only on excavationpro.ca).
    const { session } = require('electron');
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ['*://*.googlesyndication.com/*', '*://*.doubleclick.net/*', '*://*.googleadservices.com/*'] },
      (_details, cb) => cb({ cancel: true }),
    );

    protocol.handle(SCHEME, async (request) => {
      const url = new URL(request.url);
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';

      // Optional TURN relay for PVP/co-op: desktop/turn.json becomes window.GLITCHWING_TURN.
      if (rel === 'rtc-config.js') {
        let relay = 'null';
        try {
          const raw = await fs.promises.readFile(TURN_FILE, 'utf8');
          JSON.parse(raw); // validate before injecting
          relay = raw.trim();
        } catch (_) { /* no relay configured */ }
        return new Response(`window.GLITCHWING_TURN = ${relay};\n`, {
          status: 200,
          headers: { 'content-type': 'application/javascript; charset=utf-8' },
        });
      }
      const file = path.normalize(path.join(GAME_ROOT, rel));
      if (!file.startsWith(path.normalize(GAME_ROOT))) {
        return new Response('forbidden', { status: 403 });
      }
      try {
        const body = await fs.promises.readFile(file);
        return new Response(body, {
          status: 200,
          headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' },
        });
      } catch (err) {
        const code = err && err.code === 'ENOENT' ? 404 : 500;
        return new Response(code === 404 ? 'not found' : 'read error', { status: code });
      }
    });

    steamReady = !!initSteam();
    if (steamReady) console.log('[steam] enabled', { configured: isEnabled() });
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => app.quit());
}
