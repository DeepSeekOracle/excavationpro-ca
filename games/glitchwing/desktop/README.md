# GLITCHWING desktop shell

Offline Electron shell for the same `games/glitchwing` build. It exists so that Steam acceptance needs
no new engineering: the wrapper, the packaging config and the Steam hook are already in place.

## Run it

```powershell
cd games\glitchwing\desktop
npm install
npm start
```

## Build the Windows installer

```powershell
npm run dist     # NSIS installer in desktop\dist\
```

`npm run pack` produces an unpacked folder (faster, for testing).

## What it does

- Serves the game over a **privileged custom scheme** (`glitchwing://app/index.html`) instead of
  `file://`. That gives the page a stable origin (localStorage saves survive restarts) and keeps it a
  **secure context**, which WebRTC needs for PVP and 2P co-op.
- Node integration off, context isolation on, sandbox on, preload exposes only
  `window.glitchwingDesktop`.
- External links (SUPPORT, socials, radio hub) open in the system browser — never inside the shell.
- `F11` toggles fullscreen; single-instance lock; window state sane at 1600×900 with a 960×540 floor.

## Steam

The runtime layer is written and inert (`steam.js`, `STEAM_ENABLED = false`), the preload reports
`glitchwingDesktop.steam` truthfully, and the achievements/cloud/input/depot steps are in
`STEAM-CHECKLIST.md`. Content rights and the TTS disclosure are in `../CREDITS.md`.

## What is still Steam-specific (after approval)

| item | where |
|---|---|
| appid + `steam_appid.txt` | `desktop/` (dev) and next to the built `.exe` |
| Steamworks init | `desktop/steam.js` — set `STEAM_ENABLED = true`, `npm i steamworks.js` |
| achievements / cloud saves / rich presence | TODO markers in `steam.js` |
| Steam Input action manifest | not started; the game already reads the Gamepad API |
| overlay + fullscreen test on a real Steam client | after the appid exists |
| depot layout | ship `desktop/dist/win-unpacked/` contents; the game itself is in `resources/game/` |

**Nothing in this folder runs the Steam runtime today.** The shell is a plain offline game until an
appid is approved and `steam.js` is switched on, so a rejection costs nothing.

## Optional TURN relay

The shell serves `rtc-config.js` itself: if `turn.json` exists next to `main.js` (dev) or in
`resources/` (packaged), its contents become `window.GLITCHWING_TURN` and PVP/co-op use that relay.
Copy `turn.json.example` → `turn.json` and fill in the relay. Without the file the page gets an inert
stub and the game runs on public STUN exactly like the browser build. Validate the JSON — a broken file
is ignored on purpose.

## Saves

The game writes `localStorage['glitchwing.save.v1']` under the `glitchwing://` origin
(`%APPDATA%\Glitchwing Jet Fighter\Local Storage\`). When Steam Cloud is wired, mirror that value to a
file and point `steam.js` at it — do not move the live save until the cloud path is tested.

## Notes

- If the app exits immediately with `Cannot read properties of undefined (reading 'isPackaged')`, the
  shell has `ELECTRON_RUN_AS_NODE=1` set and Electron ran as plain Node. Clear it first:
  `Remove-Item Env:\ELECTRON_RUN_AS_NODE` (PowerShell) or `set ELECTRON_RUN_AS_NODE=` (cmd).
- Verified here with Electron 45.6.1: window title `GLITCHWING JET FIGHTER — Excavationpro`, URL
  `glitchwing://app/index.html`, build v2.7.13, 0 console/page errors, and a localStorage value that
  survived a reload (stable origin works). CDP check: launch with `--remote-debugging-port=9444` and
  connect over `http://127.0.0.1:9444`.

- `electron` and `electron-builder` are dev-only; they are not shipped inside the game folder.
- `desktop/node_modules` and `desktop/dist` are gitignored.
