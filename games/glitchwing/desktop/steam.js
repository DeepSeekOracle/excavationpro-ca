'use strict';
/* Steam integration layer — complete but INERT until the partner account is approved.

   Nothing here runs today: STEAM_ENABLED is false, so the desktop build is a plain offline game with
   no Valve runtime, no appid and no network to Steam. When the appid arrives, follow
   STEAM-CHECKLIST.md: set STEAM_ENABLED = true, install steamworks.js, drop steam_appid.txt, and the
   hooks below start doing real work.

   Failure policy: every call is wrapped, so a missing/expired Steam runtime can never crash the game.
*/

const STEAM_ENABLED = false;
const APP_ID = 0; // set to the real appid on approval (and drop steam_appid.txt beside the exe)

/* Achievement ids — these strings MUST match the Steamworks achievement API names.
   The trigger column lives in STEAM-CHECKLIST.md. */
const ACHIEVEMENTS = Object.freeze({
  FIRST_SORTIE: 'FIRST_SORTIE',
  STAGE_5: 'STAGE_5',
  BOSS_STAGE_10: 'BOSS_STAGE_10',
  PVP_VICTORY: 'PVP_VICTORY',
  FULL_SQUAD_8V8: 'FULL_SQUAD_8V8',
  FLAWLESS_STAGE: 'FLAWLESS_STAGE',
  ALL_VEHICLES: 'ALL_VEHICLES',
  TROPHY_SHARE: 'TROPHY_SHARE',
});

let client = null;
const unlocked = new Set();

function initSteam() {
  if (!STEAM_ENABLED) {
    console.log('[steam] disabled — waiting for an approved appid');
    return null;
  }
  try {
    // eslint-disable-next-line global-require
    const steamworks = require('steamworks.js');
    client = steamworks.init(APP_ID || undefined);
    console.log('[steam] running as', client.localplayer.getName());
    return client;
  } catch (err) {
    console.warn('[steam] unavailable:', err && err.message);
    client = null;
    return null;
  }
}

function unlock(id) {
  if (!client) return false;
  if (unlocked.has(id)) return true;
  try {
    client.achievement.activate(id);
    unlocked.add(id);
    return true;
  } catch (err) {
    console.warn('[steam] achievement failed', id, err && err.message);
    return false;
  }
}

function setPresence(text) {
  if (!client) return false;
  try {
    client.localplayer.setRichPresence('status', String(text || '').slice(0, 120));
    return true;
  } catch (_) {
    return false;
  }
}

/* Cloud saves. The game stores one JSON string; mirror it as a file so Steam Cloud can carry it.
   Until this is switched on, the browser/Electron localStorage remains the only save. */
function saveCloud(name, data) {
  if (!client) return false;
  try {
    client.cloud.writeFile(name, Buffer.from(String(data), 'utf8'));
    return true;
  } catch (err) {
    console.warn('[steam] cloud write failed', err && err.message);
    return false;
  }
}

function loadCloud(name) {
  if (!client) return null;
  try {
    const buf = client.cloud.readFile(name);
    return buf ? buf.toString('utf8') : null;
  } catch (_) {
    return null;
  }
}

module.exports = {
  initSteam,
  unlock,
  setPresence,
  saveCloud,
  loadCloud,
  ACHIEVEMENTS,
  isEnabled: () => STEAM_ENABLED,
  isRunning: () => !!client,
};
