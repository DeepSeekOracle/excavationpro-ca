'use strict';
/* Minimal, sandboxed bridge. The page stays a normal web app; this only advertises the shell. */
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('glitchwingDesktop', {
  shell: 'electron',
  steam: false, // flips to true only when steam.js is wired to an approved appid
});
