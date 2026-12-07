# Steam go-live checklist

Everything that does **not** need an appid is already built. This is what remains on approval, in order,
with the exact files. Nothing here is active today: `steam.js` has `STEAM_ENABLED = false`.

## 1. Runtime (~15 minutes)

1. `cd games/glitchwing/desktop && npm i steamworks.js`
2. Copy `steam_appid.txt.example` → `steam_appid.txt` and put the real appid in it (480 is Valve's
   public test appid).
3. In `desktop/steam.js`: `STEAM_ENABLED = true` and `APP_ID = <your appid>`.
4. `npm start` — the console should print `[steam] running as <persona>` and the page should see
   `window.glitchwingDesktop.steam === true`.
5. Keep `steam_appid.txt` beside `main.js` for dev and place it beside the built `.exe` for the depot.

## 2. Achievements

`steam.js` already defines the API and the no-op-safe calls (`unlock(id)`, `ACHIEVEMENTS`). Create these
ACH ids in Steamworks **with these exact names**, then wire the triggers:

| achievement | create in Steamworks as | trigger (hook location) |
|---|---|---|
| First sortie | `FIRST_SORTIE` | first Arcade or Desert launch — `main.js` `launchArcade()` / `toFlight()` |
| Stage 5 cleared | `STAGE_5` | `arcade.js` `startLevel(5)` when reached |
| Stage 10 boss down | `BOSS_STAGE_10` | `arcade.js` boss death on the final stage |
| PVP victory | `PVP_VICTORY` | `pvp.js` match end with `won === true` |
| Full 8v8 | `FULL_SQUAD_8V8` | `main.js` lobby start with 15 bots / 16 humans |
| No-hit stage | `FLAWLESS_STAGE` | stage clear with `S.dmgFlash === 0` for the run |
| All 10 vehicles | `ALL_VEHICLES` | Hangar: all `unlocks.jets` present |
| Trophy shared | `TROPHY_SHARE` | `main.js` `shareTrophyCard()` success |

Wiring is one line per hook, in the renderer, through the preload bridge:

```js
// preload.js (extend the bridge once the runtime is approved)
contextBridge.exposeInMainWorld('glitchwingSteam', {
  unlock: (id) => ipcRenderer.send('steam:unlock', id),
});
```
plus an `ipcMain.on('steam:unlock', (_e, id) => steam.unlock(id))` in `main.js`.

## 3. Cloud saves

The game writes one value: `localStorage['glitchwing.save.v1']` on the `glitchwing://` origin.

- Mirror it after each save: read the string in the renderer, send it to main, `steam.saveCloud('save.json', data)`.
- On boot: `steam.loadCloud('save.json')` → if newer than the local copy, write it into `localStorage` before
  the game reads it (use `webContents.executeJavaScript` in `did-finish-load`, before first paint).
- Test both directions: fresh PC pulls the cloud save; a played PC pushes on exit (`before-quit`).
- Keep the file format identical to `save.js` so the web build and the Steam build stay compatible.

## 4. Steam Input

The game already reads the Gamepad API (arcade, flight, PVP). After approval, add a Steam Input action
manifest mapping the same physical controls so users can remap in the Steam overlay. No game code changes
are needed — the manifest is a separate file registered in Steamworks.

## 5. Build & depot

```powershell
cd games/glitchwing/desktop
npm run dist        # NSIS installer in desktop/dist/
```

- Upload `desktop/dist/win-unpacked/` as the depot (the game itself is packaged into `resources/game/`).
- Launch option: the `.exe` only; no arguments.
- Include `CREDITS.md` (or its content) in the depot — Steam wants the rights record, and it lists the
  Piper TTS disclosure.

## 6. Pre-ship test matrix

| test | expected |
|---|---|
| Steam client running, game launched from library | `[steam] running as …`, overlay opens with Shift+Tab |
| Steam client closed, game launched directly | game runs offline, no crash, no Steam errors |
| Achievement fires in a dev build (appid 480) | console logs the unlock; Steam test app shows it |
| Cloud save round-trip | new profile loads cloud progress; played profile pushes on exit |
| Fullscreen (F11) + Alt-Tab | window restores, GPU context guard does not trigger |
| 8v8 PVP with bots | ≥60 fps on the target GPU (soak script `qa/qa_soak.mjs`) |

## 7. What is deliberately still missing

- **Steam Networking Sockets**: PVP/co-op still use PeerJS + public STUN in the browser build. For
  Steam, swap the transport for SteamNetworkingSockets (no public broker, NAT handled by Valve). The
  single place to do it is `src/net_p2p.js` (transport) — the game logic is transport-agnostic.
- **TURN relay for the web build**: inject `window.GLITCHWING_TURN` before the modules run
  (`src/rtc.js` reads it). No credentials are shipped.
