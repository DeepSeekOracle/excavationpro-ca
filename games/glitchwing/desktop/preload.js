'use strict';
/* Minimal, sandboxed bridge. The page stays a normal web app; this only advertises the shell. */
const { contextBridge } = require('electron');

const steamArg = process.argv.find((a) => a.startsWith('--gw-steam='));
const steamOn = steamArg ? steamArg.endsWith('1') : false;

contextBridge.exposeInMainWorld('glitchwingDesktop', {
  shell: 'electron',
  steam: steamOn, // true only when the Steam runtime actually initialised
});
