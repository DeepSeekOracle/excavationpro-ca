'use strict';
/* Steam integration point — deliberately a stub until the partner account is approved.
   Nothing here runs today, so the desktop build stays a plain offline game with no Valve runtime.

   After approval:
     1. npm i steamworks.js
     2. put the real steam_appid.txt beside main.js (dev) or next to the built .exe (packaged)
     3. set STEAM_ENABLED = true and call initSteam() from main.js inside app.whenReady()
     4. add achievements / cloud saves / rich presence where the TODOs are
     5. ship through Steamworks with the depot layout described in README.md
*/

const STEAM_ENABLED = false;

let client = null;

function initSteam() {
  if (!STEAM_ENABLED) {
    console.log('[steam] disabled — waiting for an approved appid');
    return null;
  }
  try {
    // eslint-disable-next-line global-require
    const steamworks = require('steamworks.js');
    client = steamworks.init();
    console.log('[steam] running as', client.localplayer.getName());
    // TODO: achievements — client.achievement.activate('FIRST_SORTIE')
    // TODO: cloud saves — mirror the save file through client.cloud
    // TODO: rich presence — client.localplayer.setRichPresence('status', 'In the hangar')
    return client;
  } catch (err) {
    console.warn('[steam] unavailable:', err && err.message);
    return null;
  }
}

module.exports = { initSteam, STEAM_ENABLED };
