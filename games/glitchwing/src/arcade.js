/* ARCADE STRIKE - 10-stage vertical sea-assault campaign.
   Features 6 selectable player jets, bounded Tier 0-3 split-gun & expanding-AOE missile
   upgrades, 10 distinct hostile jet archetypes with varied weapons, designated Elite
   health-pack droppers, 10 unique bosses with escort swarms, tuned progressive shot speed,
   and a crisp 640x360 retro pixel arcade HUD. */

import * as THREE from '../vendor/three.module.js';
import { getPlane, animateRotorcraft, setStealthVisual } from './planes.js?v=20261220a';
import { ENEMY_TYPES } from './enemy_roster.js?v=20261220a';
import { sfx } from './sfx.js?v=20261220a';
import { BOMBERS } from './bombers.js?v=20261220a';
import { drawPixelText, textWidth } from './wordmark.js?v=20261220a';
import { guardContext } from './gpu.js?v=20261220a';
import { fx } from './fx.js?v=20261220a';
import { comms, drawCommsHUD } from './comms.js?v=20261220a';
import { music } from './music.js?v=20261220a';
import { applyArcadeCelMaterial, attachHullOutline, createMachAfterburner, updateMachAfterburner } from './pixel_shader.js?v=20261220a';

const W = 640, H = 360;
const VIEW_H = 360;
const VIEW_W = VIEW_H * (W / H);

/* 10 escalating stages: distinct boss, ocean tint, tuned shot speed (142 -> 224 u/s),
   enemy pool, and boss escort swarm profile (Stages 4-10). */
const LEVELS = [
  { boss: 'b25',       hp: 420,  count: 0, speed: 1.00, fire: 1.00, shotSpd: 142, code: 'PACIFIC ATOLL',    tint: 0xFFFFFF, bg: 0x0B243B, swarm: null },
  { boss: 'b17',       hp: 580,  count: 1, speed: 1.06, fire: 0.94, shotSpd: 152, code: 'CORAL STRAIT',     tint: 0xD8F8F4, bg: 0x0A2A38, swarm: null },
  { boss: 'b24',       hp: 720,  count: 1, speed: 1.12, fire: 0.89, shotSpd: 162, code: 'STORM FRONT',      tint: 0xB8C8E8, bg: 0x0C1A32, swarm: null },
  { boss: 'b29',       hp: 860,  count: 2, speed: 1.16, fire: 0.84, shotSpd: 171, code: 'DUSK FLEET',       tint: 0xE8C8C4, bg: 0x1A182E, swarm: { kind: 'dart',    n: 2, every: 11.0 } },
  { boss: 'valkyr',    hp: 1000, count: 2, speed: 1.20, fire: 0.80, shotSpd: 180, code: 'IRON ARCHIPELAGO', tint: 0xC4D0DA, bg: 0x101B26, swarm: { kind: 'hornet',  n: 3, every: 10.5 } },
  { boss: 'hydra',     hp: 1140, count: 2, speed: 1.24, fire: 0.77, shotSpd: 189, code: 'MIDNIGHT RAID',    tint: 0x8CA2CC, bg: 0x071022, swarm: { kind: 'stealth', n: 2, every: 10.5 } },
  { boss: 'aegis',     hp: 1300, count: 3, speed: 1.28, fire: 0.74, shotSpd: 198, code: 'CRIMSON HORIZON',  tint: 0xE6B4B0, bg: 0x22101A, swarm: { kind: 'sabre',   n: 3, every: 9.5 } },
  { boss: 'obsidian',  hp: 1460, count: 3, speed: 1.32, fire: 0.71, shotSpd: 207, code: 'POLAR TRENCH',     tint: 0xC4E8FF, bg: 0x082034, swarm: { kind: 'stealth', n: 3, every: 9.2 } },
  { boss: 'leviathan', hp: 1640, count: 3, speed: 1.36, fire: 0.69, shotSpd: 215, code: 'TEMPEST CORE',     tint: 0xC8B4DC, bg: 0x160E28, swarm: { kind: 'scythe',  n: 3, every: 9.0 } },
  { boss: 'sovereign', hp: 1880, count: 4, speed: 1.40, fire: 0.66, shotSpd: 224, code: 'FINAL CITADEL',    tint: 0xA8B8C8, bg: 0x0A0E18, swarm: { kind: 'lance',   n: 4, every: 8.6 } }
];

/* 10 unique telegraphed Boss Signature Attacks (1 per stage boss: distinct telegraph + dodge mechanic) */
const BOSS_SPECIALS = {
  b25:       { id: 'carpet',    name: 'CARPET BOMB RUN',     hint: 'DODGE BOMB LANES',  col: '#FF9638', hex: 0xFF9638, tele: 1.25, dur: 1.75, cd: 6.2 },
  b17:       { id: 'flakwall',  name: 'FLAK BARRAGE WALL',   hint: 'FLY THRU SAFE GAP', col: '#FFD448', hex: 0xFFD448, tele: 1.25, dur: 1.45, cd: 6.4 },
  b24:       { id: 'scissor',   name: 'TWIN SCISSOR SWEEP',  hint: 'WEAVE CROSSFIRE',   col: '#FF6A38', hex: 0xFF6A38, tele: 1.20, dur: 2.20, cd: 6.6 },
  b29:       { id: 'shockring', name: 'THERMAL SHOCKWAVE',   hint: 'ENTER RING BREACH', col: '#FF4D6D', hex: 0xFF4D6D, tele: 1.30, dur: 1.90, cd: 6.8 },
  valkyr:    { id: 'strafe',    name: 'SUPERSONIC STRAFE',   hint: 'CLEAR DIVE LANE',   col: '#FF3B30', hex: 0xFF3B30, tele: 1.25, dur: 1.65, cd: 7.0 },
  hydra:     { id: 'seekers',   name: 'QUAD SEEKER SALVO',   hint: 'ROLL OR COUNTER',   col: '#C864FF', hex: 0xC864FF, tele: 1.15, dur: 1.35, cd: 6.6 },
  aegis:     { id: 'lasergrid', name: 'ROTATING LASER GRID', hint: 'ORBIT BETWEEN BEAMS', col: '#38E8FF', hex: 0x38E8FF, tele: 1.30, dur: 2.45, cd: 7.2 },
  obsidian:  { id: 'railgun',   name: 'ORBITAL RAILGUN',     hint: 'BREAK LOCK LANE',   col: '#FF2E54', hex: 0xFF2E54, tele: 1.35, dur: 1.35, cd: 7.0 },
  leviathan: { id: 'mines',     name: 'MINEFIELD VORTEX',    hint: 'CLEAR BLAST RINGS', col: '#FF8C1A', hex: 0xFF8C1A, tele: 1.35, dur: 1.85, cd: 7.2 },
  sovereign: { id: 'omega',     name: 'OMEGA CITADEL BEAM',  hint: 'THREAD TWIN BEAMS', col: '#FFD659', hex: 0xFFD659, tele: 1.35, dur: 2.55, cd: 7.4 }
};

/* Build a 20-wave + Boss (index 20 at t=96.0) campaign plan tailored to each stage.
   Waves 7, 13, 18 are designated ELITE waves that drop +35 HULL Health Repair Packs! */
function buildStagePlan(stageIdx){
  const s = stageIdx;
  const scouts   = s < 2 ? ['dart', 'hornet'] : (s < 5 ? ['dart', 'hornet', 'lance', 'sabre'] : ['lance', 'sabre', 'scythe', 'hornet']);
  const midMix   = s < 2 ? ['hornet', 'lance'] : (s < 5 ? ['sabre', 'harrier', 'lance'] : ['harrier', 'scythe', 'sabre', 'lance']);
  const raiders  = s < 4 ? ['stealth', 'lance'] : ['stealth', 'scythe', 'harrier'];
  const elites   = s < 2 ? ['gunship'] : (s < 5 ? ['gunship', 'condor'] : ['gunship', 'condor', 'cyclone']);
  const pick = (arr, i) => arr[(i + s) % arr.length];

  return [
    { t: 1.4,  kind: pick(scouts, 0),  n: 5, form: 'v',      motion: 'straight', spd: 82,  fire: 1.85, label: 'INTERCEPT' },
    { t: 5.7,  kind: pick(scouts, 1),  n: 6, form: 'line',   motion: 'sine',     spd: 88,  fire: 1.80, x: -60, amp: 26 },
    { t: 10.1, kind: pick(scouts, 2),  n: 6, form: 'line',   motion: 'sine',     spd: 88,  fire: 1.80, x: 60,  amp: -26 },
    { t: 14.6, kind: pick(midMix, 0),  n: 7, form: 'stream', motion: 'straight', spd: 106, fire: 1.70, x: -38, gap: 0.16, label: 'SQUADRON RUN' },
    { t: 19.0, kind: pick(scouts, 3),  n: 6, form: 'v',      motion: 'zigzag',   spd: 84,  fire: 1.75, zig: 46 },
    { t: 23.4, kind: pick(raiders, 0), n: 3, form: 'dive',   motion: 'dash',     spd: 150, label: 'RAIDER WING' },
    // Wave 7 — Designated ELITE wave #1 (drops Health Repair Pack!)
    { t: 28.0, kind: pick(elites, 0),  n: 2, form: 'pair',   motion: 'hover',    spd: 30,  fire: 1.25, holdY: 58, label: 'ELITE ESCORT' },
    { t: 33.4, kind: pick(midMix, 1),  n: 5, form: 'line',   motion: 'hover',    spd: 72,  fire: 1.45, x: 0, holdY: 42 },
    { t: 38.0, kind: pick(scouts, 1),  n: 7, form: 'fan',    motion: 'straight', spd: 92,  fire: 1.70 },
    { t: 42.4, kind: pick(midMix, 2),  n: 8, form: 'stream', motion: 'sine',     spd: 102, fire: 1.65, x: 0, gap: 0.14, amp: 30 },
    { t: 47.0, kind: pick(raiders, 1), n: 4, form: 'pincer', motion: 'dash',     spd: 118, fire: 1.60, label: 'FLANK ASSAULT' },
    { t: 51.6, kind: pick(scouts, 2),  n: 8, form: 'arc',    motion: 'sine',     spd: 98,  fire: 1.65, amp: 34 },
    // Wave 13 — Designated ELITE wave #2 (drops Health Repair Pack!)
    { t: 56.4, kind: pick(elites, 1),  n: 2, form: 'pair',   motion: 'hover',    spd: 28,  fire: 1.20, holdY: 54, label: 'HEAVY ELITES' },
    { t: 61.8, kind: pick(raiders, 2), n: 4, form: 'dive',   motion: 'dash',     spd: 158 },
    { t: 66.2, kind: pick(midMix, 0),  n: 6, form: 'v',      motion: 'hover',    spd: 68,  fire: 1.35, holdY: 62 },
    { t: 70.8, kind: pick(scouts, 3),  n: 9, form: 'stream', motion: 'zigzag',   spd: 110, fire: 1.55, x: 20, gap: 0.13 },
    { t: 75.4, kind: pick(midMix, 1),  n: 8, form: 'pincer', motion: 'sine',     spd: 104, fire: 1.55, amp: 24 },
    // Wave 18 — Designated ELITE wave #3 (drops Health Repair Pack right before boss!)
    { t: 80.2, kind: pick(elites, 2),  n: 2, form: 'pair',   motion: 'straight', spd: 32,  fire: 1.15, label: 'FLAGSHIP GUARD' },
    { t: 85.0, kind: pick(scouts, 0),  n: 8, form: 'fan',    motion: 'dash',     spd: 116, fire: 1.50 },
    { t: 89.4, kind: pick(raiders, 0), n: 5, form: 'dive',   motion: 'dash',     spd: 170, label: 'FINAL INTERCEPT' },
    { t: 96.0, kind: 'boss' }
  ];
}

/* ---------------- procedural pixel textures ---------------- */
function makePixelTex(w, h, draw, repeatX, repeatY){
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeatX || repeatY){
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX || 1, repeatY || 1);
  }
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

function seaTexture(){
  const S = 256;
  /* Close steps. A hard threshold between these reads as a seam across the whole sea. */
  const PAL = [
    [12, 36, 62], [18, 52, 84], [24, 70, 108], [32, 90, 132],
    [44, 112, 154], [64, 136, 174], [96, 164, 196]
  ];
  const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const TAU = Math.PI * 2;
  return makePixelTex(S, S, (g) => {
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++){
      for (let x = 0; x < S; x++){
        const u = x / S, v = y / S;
        /* Integer cycles: the tile's far edge is the same wave as the near edge. */
        const wave = Math.sin(v * TAU * 3 + Math.sin(u * TAU * 2) * 0.85);
        const chop = Math.sin(u * TAU * 4 - v * TAU) * 0.16;
        const h = wave * 0.84 + chop;
        const scaled = Math.max(0, Math.min(5.999, (h + 1) * 3));
        const base = Math.floor(scaled);
        const frac = scaled - base;
        const dith = (B4[y & 3][x & 3] + 0.5) / 16;
        let idx = Math.max(0, Math.min(6, base + (frac > dith ? 1 : 0)));
        if (h > 0.78 && ((x * 3 + y * 5) & 31) === 0){
          img.data[(y * S + x) * 4] = 210;
          img.data[(y * S + x) * 4 + 1] = 232;
          img.data[(y * S + x) * 4 + 2] = 244;
          img.data[(y * S + x) * 4 + 3] = 255;
          continue;
        }
        const col = PAL[idx];
        const o = (y * S + x) * 4;
        img.data[o] = col[0]; img.data[o+1] = col[1]; img.data[o+2] = col[2]; img.data[o+3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }, 6, 4);
}

function propIslandTex(variant){
  return makePixelTex(96, 96, (g) => {
    const cx = 48, cy = 48, rx = variant === 0 ? 34 : 26, ry = variant === 0 ? 28 : 34;
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++){
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      const ang = Math.atan2(dy, dx);
      const d = Math.hypot(dx, dy) + Math.sin(ang * 3 + variant * 2) * 0.16 + Math.cos(ang * 5 - variant) * 0.09;
      if (d > 1.16) continue;
      let col = null;
      if (d > 1.03){ if (((x + y) & 1) === 0) col = 'rgba(130,206,228,0.55)'; }
      else if (d > 0.90) col = '#2A7A96';
      else if (d > 0.78) col = '#C4A874';
      else if (d > 0.50) col = ((x * 5 + y * 9) % 7 === 0) ? '#295634' : '#356E3E';
      else col = ((x * 3 + y * 7) % 5 === 0) ? '#4A8248' : '#2D5E36';
      if (col){ g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  });
}

function propShipTex(isCarrier){
  const w = isCarrier ? 44 : 20, h = isCarrier ? 128 : 76;
  return makePixelTex(w, h, (g) => {
    const mid = Math.floor(w / 2);
    for (let y = h - 34; y < h; y++){
      const t = (y - (h - 34)) / 34, spread = Math.floor(3 + t * (mid - 4));
      g.fillStyle = t < 0.5 ? 'rgba(195,232,248,0.55)' : 'rgba(130,196,228,0.28)';
      g.fillRect(mid - spread, y, 2, 1); g.fillRect(mid + spread - 2, y, 2, 1);
      if ((y & 1) === 0){ g.fillStyle = 'rgba(165,218,242,0.25)'; g.fillRect(mid - Math.floor(spread * 0.5), y, spread, 1); }
    }
    if (isCarrier){
      g.fillStyle = '#182430'; g.fillRect(9, 10, 26, 86);
      g.fillStyle = '#3A4652'; g.fillRect(10, 8, 24, 86);
      g.fillStyle = '#4B5866'; g.fillRect(12, 10, 20, 82);
      g.fillStyle = '#D9B258'; g.fillRect(21, 14, 2, 74);
      g.fillStyle = '#E8F1F8';
      for (let y = 16; y < 86; y += 8){ g.fillRect(13, y, 1, 4); g.fillRect(30, y, 1, 4); }
      g.fillStyle = '#26303A'; g.fillRect(29, 36, 6, 22);
      g.fillStyle = '#6A7886'; g.fillRect(30, 38, 4, 16);
      g.fillStyle = '#FFB347'; g.fillRect(31, 40, 2, 2);
      g.fillStyle = '#B8C4D0';
      g.fillRect(14, 24, 4, 3); g.fillRect(15, 22, 2, 6);
      g.fillRect(14, 62, 4, 3); g.fillRect(15, 60, 2, 6);
    } else {
      g.fillStyle = '#182430'; g.fillRect(mid - 5, 10, 10, 36);
      g.fillStyle = '#465462'; g.fillRect(mid - 4, 8, 8, 36);
      g.fillStyle = '#667686'; g.fillRect(mid - 2, 4, 4, 6);
      g.fillStyle = '#28323C'; g.fillRect(mid - 3, 18, 6, 12);
      g.fillStyle = '#8898A8'; g.fillRect(mid - 1, 12, 2, 4); g.fillRect(mid - 1, 34, 2, 4);
    }
  });
}

function cloudTex(seed){
  return makePixelTex(96, 64, (g) => {
    const puffs = [[30, 32, 20, 14], [48, 26, 24, 16], [64, 34, 18, 12], [44, 38, 22, 12]];
    for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++){
      let hit = 0;
      for (const [px, py, rx, ry] of puffs){
        const d = ((x - px) / rx)**2 + ((y - py) / ry)**2;
        if (d < 1) hit = Math.max(hit, 1 - d);
      }
      if (hit <= 0.08 || (hit < 0.30 && ((x + y + seed) & 1) !== 0)) continue;
      g.fillStyle = hit > 0.55 ? 'rgba(232,242,252,0.48)' : 'rgba(186,210,230,0.30)';
      g.fillRect(x, y, 1, 1);
    }
  });
}

function shadowTex(){
  return makePixelTex(32, 32, (g) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++){
      const d = ((x - 15.5) / 14)**2 + ((y - 15.5) / 14)**2;
      if (d < 0.85 && (d < 0.55 || ((x + y) & 1) === 0)){
        g.fillStyle = 'rgba(4,10,18,0.42)'; g.fillRect(x, y, 1, 1);
      }
    }
  });
}

function tracerTex(heavy){
  return makePixelTex(8, 24, (g) => {
    g.fillStyle = heavy ? '#38B8FF' : '#F07A24'; g.fillRect(2, 2, 4, 19);
    g.fillStyle = heavy ? '#8EE6FF' : '#FFC24B'; g.fillRect(2, 1, 4, 15);
    g.fillStyle = '#FFF8DC'; g.fillRect(3, 0, 2, 12);
    g.fillStyle = '#FFFFFF'; g.fillRect(3, 1, 2, 6);
  });
}

function enemyOrbTex(kind){
  return makePixelTex(12, 12, (g) => {
    const map = [
      '....####....','..##RRRR##..','.#RRYYYYRR#.','.#RYWWWWYR#.',
      '#RYWWWWWWYR#','#RYWWWWWWYR#','#RYWWWWWWYR#','#RYWWWWWWYR#',
      '.#RYWWWWYR#.','.#RRYYYYRR#.','..##RRRR##..','....####....'
    ];
    const pal = kind === 'mine'
      ? { '#': '#220832', R: '#D844FF', Y: '#FF88E8', W: '#FFFFFF' }
      : (kind === 'flak'
        ? { '#': '#3A1806', R: '#FF7C24', Y: '#FFD858', W: '#FFFFFF' }
        : { '#': '#4A0812', R: '#FF3E38', Y: '#FFAE42', W: '#FFFCE6' });
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++){
      if (pal[map[y][x]]){ g.fillStyle = pal[map[y][x]]; g.fillRect(x, y, 1, 1); }
    }
  });
}

function rocketTex(hostile){
  return makePixelTex(12, 28, (g) => {
    g.fillStyle = '#182028'; g.fillRect(3, 3, 6, 20);
    g.fillStyle = hostile ? '#FF8B7A' : '#E8F1F8'; g.fillRect(4, 5, 4, 16);
    g.fillStyle = hostile ? '#FF3030' : '#E0574C'; g.fillRect(4, 1, 4, 4);
    g.fillStyle = '#8A98A8'; g.fillRect(2, 19, 2, 5); g.fillRect(8, 19, 2, 5);
    g.fillStyle = '#FFF3C4'; g.fillRect(5, 22, 2, 3);
    g.fillStyle = '#FF8A28'; g.fillRect(4, 24, 4, 4);
  });
}

function itemTex(){
  return makePixelTex(28, 28, (g) => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++){
      const d = Math.hypot(x - 13.5, y - 13.5);
      if (d <= 13 && d > 11){ g.fillStyle = '#63E0FF'; g.fillRect(x, y, 1, 1); }
      else if (d <= 11 && d > 10){ g.fillStyle = '#0D2434'; g.fillRect(x, y, 1, 1); }
      else if (d <= 10){ g.fillStyle = '#0B1722'; g.fillRect(x, y, 1, 1); }
    }
    g.fillStyle = '#FFFFFF'; g.fillRect(12, 8, 4, 11);
    g.fillStyle = '#FF5244'; g.fillRect(12, 5, 4, 3); g.fillRect(13, 4, 2, 1);
    g.fillStyle = '#9FB3C8'; g.fillRect(9, 16, 3, 4); g.fillRect(16, 16, 3, 4);
    g.fillStyle = '#FFC24B'; g.fillRect(12, 19, 4, 3);
  });
}

/* Emerald cross Health Repair Pack dropped by Elite enemies (+35 HULL) */
function healthTex(){
  return makePixelTex(28, 28, (g) => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++){
      const d = Math.hypot(x - 13.5, y - 13.5);
      if (d <= 13 && d > 11){ g.fillStyle = '#6CE08A'; g.fillRect(x, y, 1, 1); }
      else if (d <= 11 && d > 10){ g.fillStyle = '#0C2416'; g.fillRect(x, y, 1, 1); }
      else if (d <= 10){ g.fillStyle = '#0A1A12'; g.fillRect(x, y, 1, 1); }
    }
    g.fillStyle = '#FFFFFF'; g.fillRect(11, 7, 6, 14); g.fillRect(7, 11, 14, 6);
    g.fillStyle = '#6CE08A'; g.fillRect(12, 8, 4, 12); g.fillRect(8, 12, 12, 4);
  });
}

function makeBoomFrames(){
  const specs = [
    [[14, '#FFFFFF'], [12, '#FFF3C4'], [9, '#FFC24B']],
    [[15, '#F07A24'], [12, '#FFC24B'], [8, '#FFF3C4'], [4, '#FFFFFF']],
    [[15, '#C03A1E'], [13, '#F07A24'], [9, '#FFC24B'], [5, '#FFF3C4']],
    [[14, '#4A4E56'], [11, '#C03A1E'], [7, '#F07A24']],
    [[13, '#3A3E46'], [9, '#585E68']]
  ];
  return specs.map((rings, f) => makePixelTex(32, 32, (g) => {
    for (const [r, col] of rings){
      g.fillStyle = col;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++){
        const d = Math.hypot(x, y);
        if (f >= 3 && d < r * 0.35) continue;
        const edge = r - (f >= 2 ? ((x * 5 + y * 7 + f * 3) & 3) * 0.7 : 0);
        if (d <= edge && (d < edge - 1.2 || ((x + y + f) & 1) === 0)) g.fillRect(16 + x, 16 + y, 1, 1);
      }
    }
  }));
}

function shockRingTex(){
  return makePixelTex(32, 32, (g) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++){
      const d = Math.hypot(x - 15.5, y - 15.5);
      if (d >= 12.2 && d <= 14.8){
        g.fillStyle = d >= 13.0 && d <= 14.0 ? '#FFF3C4' : '#FFB347';
        g.fillRect(x, y, 1, 1);
      }
    }
  });
}

function sparkTex(){
  return makePixelTex(6, 6, (g) => {
    g.fillStyle = '#FF7A28'; g.fillRect(1, 0, 4, 6); g.fillRect(0, 1, 6, 4);
    g.fillStyle = '#FFF3C4'; g.fillRect(2, 2, 2, 2);
  });
}

function brassTex(){
  return makePixelTex(4, 4, (g) => {
    g.fillStyle = '#FFD966'; g.fillRect(1, 1, 2, 2);
    g.fillStyle = '#C98A28'; g.fillRect(1, 2, 2, 1);
  });
}

function wreckageTex(){
  return makePixelTex(8, 8, (g) => {
    g.fillStyle = '#383E46'; g.fillRect(1, 2, 6, 4);
    g.fillStyle = '#8A96A4'; g.fillRect(2, 2, 4, 2);
    g.fillStyle = '#FF7A28'; g.fillRect(1, 5, 3, 2);
    g.fillStyle = '#FFF3C4'; g.fillRect(2, 5, 1, 1);
  });
}

function muzzleTex(){
  return makePixelTex(12, 12, (g) => {
    g.fillStyle = '#FFB347'; g.fillRect(5, 0, 2, 12); g.fillRect(0, 5, 12, 2);
    g.fillStyle = '#FFF8DC'; g.fillRect(3, 3, 6, 6);
    g.fillStyle = '#FFFFFF'; g.fillRect(4, 4, 4, 4);
  });
}

function smokeTex(){
  return makePixelTex(16, 16, (g) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++){
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d < 6.5 && ((x * 7 + y * 13) % 5 !== 0)){
        g.fillStyle = d < 3.5 ? '#6B727A' : '#3C424A'; g.fillRect(x, y, 1, 1);
      }
    }
  });
}

function flameTexture(){
  return makePixelTex(16, 64, (g) => {
    for (let y = 0; y < 64; y++){
      const k = y / 63, w = Math.max(1, Math.round((1 - k) * 6 + 1));
      g.fillStyle = k < 0.16 ? '#FFFFFF' : k < 0.36 ? '#FFF0A0' : k < 0.64 ? '#FF8A28' : '#C83A28';
      g.globalAlpha = Math.max(0.18, 1 - k * 0.72);
      g.fillRect(8 - w, y, w * 2, 1);
    }
  });
}

/* ---------------- HUD pixel art drawing helpers ---------------- */
function drawPanel(g, x, y, w, h, bg, border, accent){
  g.fillStyle = bg || 'rgba(7,12,18,0.82)'; g.fillRect(x, y, w, h);
  g.fillStyle = border || '#243444';
  g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1);
  g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
  if (accent){
    g.fillStyle = accent;
    g.fillRect(x, y, 4, 1); g.fillRect(x, y, 1, 4);
    g.fillRect(x + w - 4, y, 4, 1); g.fillRect(x + w - 1, y, 1, 4);
    g.fillRect(x, y + h - 1, 4, 1); g.fillRect(x, y + h - 4, 1, 4);
    g.fillRect(x + w - 4, y + h - 1, 4, 1); g.fillRect(x + w - 1, y + h - 4, 1, 4);
  }
}

function drawMiniJet(g, x, y, alive){
  const body = alive ? '#E8F1F8' : '#26303A';
  const wing = alive ? '#9FB3C8' : '#1A222A';
  const tip  = alive ? '#E0574C' : '#3A2426';
  const cab  = alive ? '#63D8FF' : '#24323D';
  const P = (dx, dy, w, h, c) => { g.fillStyle = c; g.fillRect(x + dx, y + dy, w, h); };
  P(5, 0, 1, 2, body); P(4, 2, 3, 2, body); P(5, 3, 1, 2, cab); P(3, 4, 5, 2, body);
  P(1, 5, 9, 2, wing); P(0, 6, 2, 2, tip); P(9, 6, 2, 2, tip); P(4, 6, 3, 3, body);
  P(2, 9, 7, 1, wing); P(4, 10, 1, 1, alive ? '#FFB347' : '#26303A'); P(6, 10, 1, 1, alive ? '#FFB347' : '#26303A');
}

function drawMiniMissile(g, x, y, loaded){
  if (!loaded){
    g.fillStyle = '#1E2A35'; g.fillRect(x + 2, y + 1, 1, 9); g.fillRect(x + 1, y + 8, 3, 2);
    return;
  }
  g.fillStyle = '#FF5244'; g.fillRect(x + 2, y, 1, 2);
  g.fillStyle = '#E8F1F8'; g.fillRect(x + 1, y + 2, 3, 6);
  g.fillStyle = '#63E0FF'; g.fillRect(x + 2, y + 3, 1, 4);
  g.fillStyle = '#9FB3C8'; g.fillRect(x, y + 7, 5, 2);
  g.fillStyle = '#FFB347'; g.fillRect(x + 2, y + 9, 1, 2);
}

/* ============================================================================ */
export function createArcade(canvas, hud, opts){
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
guardContext(renderer);
  renderer.setPixelRatio(1);
  /* Playfield and HUD stay 640×360. This buffer is the finer picture. */
  renderer.setSize(1280, 720, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0B243B);
  scene.fog = new THREE.Fog(0x103350, 290, 520);

  const CAM_BASE_X = 0, CAM_BASE_Y = 300, CAM_BASE_Z = 86;
  const camera = new THREE.OrthographicCamera(-VIEW_W/2, VIEW_W/2, VIEW_H/2, -VIEW_H/2, 1, 900);
  camera.position.set(CAM_BASE_X, CAM_BASE_Y, CAM_BASE_Z);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, -4);

  const seaMap = seaTexture();
  const seaMat = new THREE.MeshBasicMaterial({ map: seaMap, fog: true, color: 0xFFFFFF });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(VIEW_W * 4.8, VIEW_H * 4.8), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -20;
  scene.add(sea);

  scene.add(new THREE.HemisphereLight(0xCFE4FF, 0x224A72, 1.8));
  scene.add(new THREE.AmbientLight(0xB8CFE8, 1.6));
  const sun = new THREE.DirectionalLight(0xFFF1D4, 3.2);
  sun.position.set(-90, 160, 70);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x74B8F0, 1.1);
  rim.position.set(110, 60, -100);
  scene.add(rim);

  function relight(root, disposeOld){
    root.traverse(function(o){
      if (!o.isMesh || o.userData.isRotorBlur || o.userData.isOutline || o.userData.isAfterburner) return;
      const m = o.material;
      if (m && (m.userData?.isArcadeCel || m.blending === THREE.AdditiveBlending)) return;
      o.material = new THREE.MeshStandardMaterial({
        color: m && m.color ? m.color.clone() : new THREE.Color(0xffffff),
        vertexColors: !!(m && m.vertexColors),
        roughness: 0.78, metalness: 0.12, side: THREE.DoubleSide,
        emissive: new THREE.Color(0x000000), emissiveIntensity: 0
      });
      if (disposeOld && m && m.dispose) m.dispose();
    });
  }

  /* Enemy visuals own exactly two things: their material and their shadow plane.
     The voxel geometry is shared per kind, so it is deliberately NOT disposed here. */
  function releaseEnemyVisual(e){
    if (!e) return;
    const mesh = e.mesh;
    if (mesh && mesh.traverse){
      mesh.traverse(function(o){
        if ((o.isMesh || o.isSprite) && o.material && o.material.dispose) o.material.dispose();
      });
    }
    const sh = e.shadow;
    if (sh){
      if (sh.geometry && sh.geometry.dispose) sh.geometry.dispose();
      if (sh.material && sh.material.dispose) sh.material.dispose();
    }
  }

  /* ---- Parallax ocean props + drifting clouds ---- */
  const propTexes = [
    { tex: propShipTex(true),  w: 38, h: 112 },
    { tex: propShipTex(false), w: 18, h: 68  },
    { tex: propIslandTex(0),   w: 92, h: 92  },
    { tex: propIslandTex(1),   w: 84, h: 84  }
  ];
  const seaProps = [];
  for (let i = 0; i < 6; i++){
    const spec = propTexes[i % propTexes.length];
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.w, spec.h),
      new THREE.MeshBasicMaterial({ map: spec.tex, transparent: true, depthWrite: false, opacity: 0.92, fog: true })
    );
    mesh.rotation.x = -Math.PI / 2;
    const px = ((i * 157) % Math.floor(VIEW_W - 60)) - (VIEW_W / 2 - 30);
    const py = -VIEW_H / 2 + (i / 6) * (VIEW_H + 220);
    mesh.position.set(px, -17.5, -py);
    scene.add(mesh);
    seaProps.push({ mesh, x: px, y: py, spd: 26, h: spec.h });
  }

  const cloudTexes = [cloudTex(0), cloudTex(1)];
  const clouds = [];
  for (let i = 0; i < 6; i++){
    const w = 110 + (i % 3) * 34, h = w * 0.66;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: cloudTexes[i % 2], transparent: true, depthWrite: false, opacity: 0.85 })
    );
    mesh.rotation.x = -Math.PI / 2;
    const cx = ((i * 193 + 40) % Math.floor(VIEW_W)) - VIEW_W / 2;
    const cy = -VIEW_H / 2 + (i / 6) * (VIEW_H + 180);
    mesh.position.set(cx, -8.5, -cy);
    scene.add(mesh);
    clouds.push({ mesh, x: cx, y: cy, spd: 46 + (i % 3) * 14, h });
  }

  /* ---- Dynamic player airframe mount (supports all 6 selectable jets!) ---- */
  const ftex = flameTexture();
  let player = null;
  let flames = [];
  let activePlane = getPlane('kestrel');
  let activeUpgrades = { gun: 0, missiles: 0, armour: 0, burn: 0, bombs: 0 };

  function mountPlayerPlane(planeId){
    activePlane = getPlane(planeId);
    if (player && player.group) scene.remove(player.group);
    player = activePlane.build();
    applyArcadeCelMaterial(player.group, { fog: false });
    attachHullOutline(player.group, { px: 1.05 });
    player.group.scale.setScalar(activePlane.heavy ? 0.48 : 0.58);
    player.group.rotation.y = Math.PI;
    scene.add(player.group);
    flames = [];
    const nozzles = activePlane.nozzles || [[-6.5, -1.5, -28], [6.5, -1.5, -28]];
    for (const [nx, ny, nz] of nozzles){
      const fm = createMachAfterburner({ width: 8.6, length: 28, opacity: 0.96 });
      fm.position.set(nx, ny, nz + 1);
      player.bank.add(fm);
      flames.push(fm);
    }
    if (window.__arcadeDebug) window.__arcadeDebug.playerGroup = player.group;
  }
  mountPlayerPlane('kestrel');

  const shTex = shadowTex();
  const playerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 38),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  playerShadow.rotation.x = -Math.PI / 2;
  playerShadow.position.set(0, -14, 74);
  scene.add(playerShadow);

  const mzlTex = muzzleTex();
  const muzzles = [];
  for (const side of [-1, 1]){
    const ms = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mzlTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    ms.scale.set(13, 13, 1);
    ms.visible = false;
    scene.add(ms);
    muzzles.push(ms);
  }

  /* ---- Shared crisp pixel sprite textures ---- */
  const shotTex = tracerTex(false);
  const heavyShotTex = tracerTex(true);
  const eBulletTex = enemyOrbTex('std');
  const eFlakTex   = enemyOrbTex('flak');
  const eMineTex   = enemyOrbTex('mine');
  const rocketSpriteTex = rocketTex(false);
  const homerSpriteTex = rocketTex(true);
  const pickupTex = itemTex();
  const healTex   = healthTex();
  const boomFrames = makeBoomFrames();
  const ringTex = shockRingTex();
  const spkTex = sparkTex();
  const brsTex = brassTex();
  const wrkTex = wreckageTex();
  const smkTex = smokeTex();

  let PLAN = buildStagePlan(0);

  const S = {
    on: false, paused: false, t: 0, score: 0, dispScore: 0, lives: 3, phase: 'play', waveIdx: 0,
    px: 0, py: -74, cool: 0, inv: 0, boomT: 0, endT: 0, win: false,
    bank: 0, missiles: 3, mslCap: 6, mCool: 0, autoFire: true, lock: null,
    rollT: 0, rollDir: 1, rollCd: 0, rollCdMax: 9.0, rollCharges: 1, rollChargesMax: 1, rollDur: 0.55,
    spin: 0, hp: 100, hpMax: 100,
    planeId: 'kestrel', planeName: 'KESTREL PX-01', gunLv: 0, mslLv: 0,
    isChopper: false, stealthT: 0, stealthCd: 0, mslSide: 1, gunYaw: 0,
    boss: null, bossHp: 0, bossMax: 420, bossPhase: 0, bossT: 0, bossFireT: 0,
    bossWindup: 0, bossHitT: 0, bossDying: 0, bossShadow: null, bossSwarmT: 6, bossTurrets: [],
    tier: 1, bossTotal: 1, bossSpawned: 0, bossDefeated: 0, bossActive: 0,
    camZoom: 1.0, camZoomTarget: 1.0, startStage: 1, stagesCleared: 0,
    level: 0, levelName: '', bossName: '',
    msg: '', msgSub: '', msgT: 0, msgKind: 'info',
    waveBanner: '', waveBannerT: 0,
    shake: 0, hitStop: 0, slowMo: 0, dmgFlash: 0, muzzleT: 0,
    combo: 0, comboT: 0, maxCombo: 0,
    kills: 0, bossesDown: 0, shotsFired: 0, shotsHit: 0, bestWave: 0,
    reviveT: 0
  };
  const keys = {};

  // 2-Player Serverless WebRTC Co-Op Wingman State
  const coop = {
    enabled: false, p2p: null, isHost: true, myId: '', myCallsign: 'PILOT',
    sendAcc: 0, unsubs: [], wing: null
  };
  function clearWingman(){
    if (coop.wing && coop.wing.rig && coop.wing.rig.group){
      scene.remove(coop.wing.rig.group);
    }
    coop.wing = null;
  }
  function mountWingman(info){
    if (!info) return null;
    if (coop.wing && coop.wing.id === info.id && coop.wing.planeId === (info.plane || 'kestrel')){
      if (info.callsign) coop.wing.callsign = info.callsign;
      return coop.wing;
    }
    clearWingman();
    const spec = getPlane(info.plane || 'kestrel');
    const rig = spec.build();
    relight(rig.group);
    rig.group.scale.setScalar(0.58);
    rig.group.rotation.y = Math.PI;
    rig.group.position.set(info.x || 44, 3, -(info.y || -74));
    scene.add(rig.group);
    coop.wing = {
      id: info.id || 'wingman',
      callsign: info.callsign || 'WINGMAN',
      planeId: spec.id,
      spec, rig,
      x: info.x || 44, y: info.y || -74,
      tx: info.x || 44, ty: info.y || -74,
      bank: 0, tb: 0, hp: spec.maxHp, hpMax: spec.maxHp,
      alive: true, firing: false, fireAcc: 0, stealth: false, score: 0
    };
    return coop.wing;
  }
  function bindCoopNet(){
    coop.unsubs.forEach(u => u());
    coop.unsubs = [];
    if (!coop.enabled || !coop.p2p) return;
    coop.unsubs.push(coop.p2p.on('roster', (list) => {
      if (!S.on || !Array.isArray(list)) return;
      const w = list.find(r => r.id !== coop.myId);
      if (w) mountWingman(w);
    }));
    coop.unsubs.push(coop.p2p.on('state', (msg) => {
      if (!S.on || !msg || !msg.coop) return;
      if (msg.id === coop.myId) return;
      const w = mountWingman({ id: msg.id, callsign: msg.cs, plane: msg.plane, x: msg.x, y: msg.y });
      if (!w) return;
      w.tx = msg.x; w.ty = msg.y; w.tb = msg.bank || 0;
      w.hp = msg.hp ?? w.hpMax; w.hpMax = msg.hpMax || w.hpMax;
      w.alive = !!msg.alive; w.firing = !!msg.firing; w.stealth = !!msg.stealth;
      if (typeof msg.score === 'number') w.score = msg.score;
    }));
    coop.unsubs.push(coop.p2p.on('event', (ev) => {
      if (!S.on || !ev || ev.from === coop.myId) return;
      if (ev.kind === 'coopMsl'){
        const s = sprite(rocketSpriteTex, 22, false);
        s.scale.set(11, 26, 1);
        const fl = sprite(mzlTex, 13, true);
        fl.material.color.setHex(0x63E0FF);
        missiles.push({ x: ev.x || 0, y: (ev.y || -74) + 10, vx: 0, vy: 210, s, fl, t: 0 });
      } else if (ev.kind === 'coopSpec'){
        addRing(ev.x || 0, ev.y || -74, 44, ev.hex || 0x63E0FF);
      }
    }));
  }

  const bosses = [];
  const bossHazards = [];
  const enemies = [];
  const pshots = [];
  const eshots = [];
  const booms = [];
  const missiles = [];
  const homers = [];
  const drops = [];
  const nums = [];
  let contrailT = 0;

  function pointToSegDist(px, py, x1, y1, x2, y2){
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-4) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function angleDiff(a, b){
    let d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  }

  const halfW = () => (VIEW_W * 0.5) / Math.max(0.4, S.camZoom);
  const halfH = () => (VIEW_H * 0.5) / Math.max(0.4, S.camZoom);
  function worldToHud(wx, wy){
    return {
      x: Math.round(((wx * S.camZoom) / VIEW_W + 0.5) * W),
      y: Math.round((0.5 - (wy * S.camZoom) / VIEW_H) * H)
    };
  }

  function shakeEnabled(){ return (opts && typeof opts.shakeEnabled === 'function') ? opts.shakeEnabled() : true; }
  function hitNumbersEnabled(){ return (opts && typeof opts.hitNumbersEnabled === 'function') ? opts.hitNumbersEnabled() : true; }
  function addShake(amount){ if (shakeEnabled()) S.shake = Math.min(1.6, Math.max(S.shake, amount)); }

  function dropShot(arr, i){
    const b = arr[i];
    if (b && b.s){ scene.remove(b.s); b.s.material.dispose(); }
    arr.splice(i, 1);
  }

  function sprite(tex, size, additive){
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false
    }));
    s.scale.set(size, size, 1);
    scene.add(s);
    return s;
  }

  function addNum(x, y, txt, col, scale){
    if (!hitNumbersEnabled()) return;
    nums.push({ x, y, txt: String(txt), t: 0, col: col || '#FFE08A', scale: scale || 1 });
  }

  function addSmoke(x, y, size, life, vy){
    const s = sprite(smkTex, size || 12, false);
    s.material.opacity = 0.55;
    s.position.set(x, 0.5, -y);
    booms.push({ s, life: life || 0.45, max: life || 0.45, baseSize: size || 12, grow: 14, isSmoke: true, vx: (Math.random()-0.5)*14, vy: vy || -18 });
  }

  function addSparks(x, y, count, speed){
    for (let i = 0; i < count; i++){
      const a = Math.random() * Math.PI * 2, sp = (speed || 95) * (0.45 + Math.random() * 0.9);
      const s = sprite(spkTex, 4.5 + Math.random() * 3.5, true);
      s.position.set(x, 3.5, -y);
      const life = 0.24 + Math.random() * 0.24;
      booms.push({ s, life, max: life, baseSize: 6, grow: -3, isSpark: true, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    }
  }

  function addWreckage(x, y, count){
    for (let i = 0; i < count; i++){
      const a = Math.random() * Math.PI * 2, sp = 42 + Math.random() * 88;
      const s = sprite(wrkTex, 7 + Math.random() * 4, false);
      s.position.set(x, 3.2, -y);
      const life = 0.48 + Math.random() * 0.34;
      booms.push({ s, life, max: life, baseSize: 8, grow: -2, isWreck: true,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 24, spin: (Math.random() - 0.5) * 14 });
    }
  }

  function addShells(x, y){
    for (const side of [-1, 1]){
      const s = sprite(brsTex, 3.5, false);
      s.position.set(x + side * 7, 1.8, -(y + 4));
      booms.push({ s, life: 0.24, max: 0.24, baseSize: 3.5, grow: -1, isSpark: true,
        vx: side * (36 + Math.random() * 24), vy: -(50 + Math.random() * 30) });
    }
  }

  function addRing(x, y, size, color){
    const s = sprite(ringTex, size * 0.4, true);
    if (color) s.material.color.setHex(color);
    s.position.set(x, 2.5, -y);
    booms.push({ s, life: 0.30, max: 0.30, baseSize: size * 0.4, grow: size * 1.5, isRing: true });
  }

  function boom(x, y, size, silent){
    const sz = size || 24;
    if (sz >= 22){
      const fl = sprite(mzlTex, sz * 1.25, true);
      fl.position.set(x, 3.8, -y);
      booms.push({ s: fl, life: 0.11, max: 0.11, baseSize: sz * 0.9, grow: sz * 0.6, isRing: true });
    }
    const s = sprite(boomFrames[0], sz, false);
    s.position.set(x, 3, -y);
    booms.push({ s, life: 0.40, max: 0.40, baseSize: sz * 0.88, grow: sz * 0.62, isFrame: true });
    if (sz >= 18){
      addRing(x, y, sz * 1.15, sz >= 50 ? 0xFF7038 : 0xFFC24B);
      addSparks(x, y, sz >= 50 ? 22 : (sz >= 30 ? 12 : 7), sz >= 50 ? 165 : 105);
      addSmoke(x + (Math.random()-0.5)*8, y + (Math.random()-0.5)*8, sz * 0.55, 0.55, -24);
    }
    if (sz >= 24) addWreckage(x, y, sz >= 50 ? 6 : 3);
    if (sz >= 38) addRing(x, y, sz * 1.65, 0xFFF3C4);
    if (!silent) sfx.boom(sz * 2);
  }

  function flashMesh(mesh, on){
    if (!mesh) return;
    mesh.traverse(function(o){
      if (!o.isMesh || !o.material || !o.material.emissive) return;
      o.material.emissive.setHex(on ? 0xFFD08A : 0x000000);
      o.material.emissiveIntensity = on ? 0.36 : 0;
    });
  }

  /* Expanding semi-realistic missile AOE detonation! */
  function detonateMissile(mx, my){
    const lv = S.mslLv;
    const specId = activePlane.special ? activePlane.special.id : 'overdrive';
    const specActive = S.stealthT > 0;
    const dmgBoost = specActive ? (specId === 'aegis' ? 1.45 : 1.25) : 1.0;
    const radius = [26, 48, 70, 94][lv] || 26;
    const splashDmg = +(([3, 4, 5, 6][lv] || 3) * dmgBoost).toFixed(2);
    const blastVis = [30, 44, 58, 74][lv] || 30;
    boom(mx, my, blastVis);
    addRing(mx, my, radius * 1.15, lv >= 2 ? 0x63E0FF : 0xFFB347);
    addShake(0.32 + lv * 0.14);

    // AOE splash damage across all enemies inside blast radius
    for (let j = enemies.length - 1; j >= 0; j--){
      const e = enemies[j];
      const d = Math.hypot(e.x - mx, e.y - my);
      if (d <= radius){
        e.hp -= splashDmg;
        e.hitT = 0.06;
        addNum(e.x, e.y + 8, String(splashDmg), '#63E0FF', 1);
        if (e.hp <= 0){
          killEnemy(j);
        }
      }
    }
    // Tier 3 Thermobaric AOE also vaporizes enemy bullets caught in the shockwave core!
    if (lv >= 3){
      for (let bi = eshots.length - 1; bi >= 0; bi--){
        if (Math.hypot(eshots[bi].x - mx, eshots[bi].y - my) <= radius * 0.72){
          dropShot(eshots, bi);
        }
      }
    }
  }

  function killEnemy(j){
    const e = enemies[j];
    if (!e) return;
    S.kills += 1;
    S.combo = Math.min(8, S.combo + 1);
    S.comboT = 3.2;
    if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    const pts = e.score * Math.max(1, S.combo);
    S.score += pts;
    addNum(e.x, e.y + 10, '+' + pts, S.combo >= 3 ? '#63E0FF' : '#FFB347', S.combo >= 4 ? 2 : 1);
    if (S.combo >= 2) sfx.combo(S.combo);
    boom(e.x, e.y, e.elite ? 46 : 24);

    if (e.elite){
      addShake(0.65);
      S.hitStop = Math.max(S.hitStop, 0.025);
      // Elite enemies drop Health Repair Packs when damaged (or missile pod when near full!)
      if (S.hp < S.hpMax * 0.88 || Math.random() < 0.65) spawnDrop(e.x, e.y, 'health');
      else spawnDrop(e.x, e.y, 'missile');
      if (Math.random() < 0.45) spawnDrop(e.x + 14, e.y - 6, 'missile');
      comms.say('kill');
    } else {
      addShake(0.22);
      if (Math.random() < 0.16) spawnDrop(e.x, e.y, 'missile');
      if (S.kills % 5 === 0 || S.combo === 4 || S.combo === 7) comms.say('kill');
    }
    removeEnemy(j);
  }

  function removeEnemy(j){
    const e = enemies[j];
    if (!e) return;
    if (S.lock === e) S.lock = null;
    releaseEnemyVisual(e);
    if (e.mesh) scene.remove(e.mesh);
    if (e.shadow) scene.remove(e.shadow);
    enemies.splice(j, 1);
  }

  function syncBossState(){
    const primary = bosses.find(b => b.dying <= 0) || bosses[0] || null;
    S.boss = primary ? primary.mesh : null;
    S.bossShadow = primary ? primary.shadow : null;
    S.bossHp = primary ? primary.hp : 0;
    S.bossMax = primary ? primary.maxHp : (LEVELS[S.level] ? LEVELS[S.level].hp : 420);
    S.bossPhase = primary ? primary.phase : 0;
    S.bossT = primary ? primary.t : 0;
    S.bossFireT = primary ? primary.fireT : 0;
    S.bossWindup = primary ? primary.windup : 0;
    S.bossHitT = primary ? primary.hitT : 0;
    S.bossDying = primary ? primary.dying : 0;
    S.bossTurrets = primary ? primary.turrets : [];
    S.bossActive = bosses.filter(b => b.dying <= 0).length;
    if (!primary) S.bossName = '';
  }

  function clearBoss(){
    for (const bo of bosses){
      if (bo.mesh) scene.remove(bo.mesh);
      if (bo.shadow) scene.remove(bo.shadow);
    }
    bosses.length = 0;
    bossHazards.length = 0;
    S.bossTotal = S.tier || 1;
    S.bossSpawned = 0;
    S.bossDefeated = 0;
    S.bossActive = 0;
    S.camZoomTarget = 1.0;
    syncBossState();
  }

  function clearAll(){
    for (const e of enemies){ releaseEnemyVisual(e); if (e.mesh) scene.remove(e.mesh); if (e.shadow) scene.remove(e.shadow); }
    enemies.length = 0;
    for (const m of missiles){ if (m.s) scene.remove(m.s); if (m.fl) scene.remove(m.fl); }
    missiles.length = 0;
    for (const h of homers){ if (h.s) scene.remove(h.s); if (h.fl) scene.remove(h.fl); }
    homers.length = 0;
    for (const d of drops){ if (d.s) scene.remove(d.s); if (d.glow) scene.remove(d.glow); }
    drops.length = 0;
    for (const b of pshots) if (b.s) scene.remove(b.s);
    for (const b of eshots) if (b.s) scene.remove(b.s);
    pshots.length = 0; eshots.length = 0;
    for (const b of booms) scene.remove(b.s);
    booms.length = 0; nums.length = 0;
    clearBoss();
  }

  /* ---------------- spawning (10 original enemy types) ---------------- */
  function spawnEnemy(kind, x, y, opts2){
    const spec = ENEMY_TYPES[kind] || ENEMY_TYPES.hornet;
    const o = opts2 || {};
    const lv = LEVELS[S.level] || LEVELS[0];
    const hpBoost = spec.elite ? Math.round(S.level * 4) : (S.level >= 5 ? 1 : 0);
    const mesh = spec.mesh();
    relight(mesh, true);
    mesh.scale.setScalar(spec.scale);
    const maxHp = spec.hp + hpBoost;
    const e = {
      kind, name: spec.name, x, y, x0: x, vx: o.vx || 0, vy: -(o.speed || 60),
      hp: maxHp, maxHp, score: spec.score, elite: !!spec.elite, weapon: spec.weapon,
      fireEvery: (o.fire || spec.fire) * lv.fire,
      fireT: 0.45 + Math.random() * 0.45,
      missileEvery: (spec.weapon === 'homer' || spec.weapon === 'dualHomer') ? 2.3 * lv.fire : 0,
      missileT: 0.8 + Math.random() * 0.8,
      t: 0, zt: 0, hoverT: 0, hitT: 0,
      motion: o.motion || 'straight', amp: o.amp || 24, ph: Math.random() * 6.28,
      zig: o.zig || 40, holdY: o.holdY || 52, spd: o.speed || 60, mesh
    };
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.shadow, spec.shadow),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.42 })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x + 10, -14, -y + 10);
    scene.add(sh);
    e.shadow = sh;
    mesh.position.set(x, 1.5, -y);
    scene.add(mesh);
    enemies.push(e);
    return e;
  }

  function fireWave(w, waveNum){
    const lv = LEVELS[S.level] || LEVELS[0];
    const spec = ENEMY_TYPES[w.kind] || ENEMY_TYPES.hornet;
    const n = spec.elite ? (w.n || 2) : ((w.n || 4) + lv.count);
    const spd = (w.spd || 82) * lv.speed;
    const fireRate = w.fire ? w.fire : undefined;
    const top = VIEW_H/2 + 14;
    if (waveNum > S.bestWave) S.bestWave = waveNum;

    if (w.label || waveNum === 1 || waveNum % 5 === 0){
      S.waveBanner = 'WAVE ' + String(waveNum).padStart(2, '0') + (w.label ? ' // ' + w.label : '');
      S.waveBannerT = 2.2;
    }
    if (spec.elite) comms.say('heavy', { index: 0 });
    else if (w.kind === 'stealth' || w.kind === 'scythe') comms.say('heavy', { index: 1 });
    else if (waveNum === 2 || waveNum === 9 || waveNum === 15) comms.say('incoming');

    for (let i = 0; i < n; i++){
      let x = w.x || 0, y = top;
      switch (w.form){
        case 'v': { const k = i - (n-1)/2; x = (w.x||0) + k*30; y = top + Math.abs(k)*14; break; }
        case 'line': x = (w.x||0) + (i - (n-1)/2)*26; break;
        case 'fan': { const k = n > 1 ? (i/(n-1) - 0.5) : 0; x = (w.x||0) + k*180; y = top + Math.abs(k)*18; break; }
        case 'dive': x = (w.x||0) + (i - (n-1)/2)*62; y = top + 6; break;
        case 'pair': x = (i === 0 ? -56 : 56); y = top - 4; break;
        case 'stream': x = (w.x||0) + Math.sin(i*1.1)*18; y = top + i*5; break;
        case 'pincer': {
          const k = Math.floor(i/2);
          x = (i % 2 === 0 ? -1 : 1) * (VIEW_W/2 + 24);
          y = top - 20 + k*22;
          break;
        }
        case 'arc': { const k = n > 1 ? (i/(n-1) - 0.5) : 0; x = (w.x||0) + k*230; y = top + Math.abs(k)*40; break; }
        default: x = (w.x||0) + (i - (n-1)/2)*28;
      }

      const e = spawnEnemy(w.kind, x, y, {
        speed: spd, fire: fireRate, motion: w.motion || 'straight',
        amp: w.amp, zig: w.zig, holdY: w.holdY
      });

      if (w.form === 'dive') e.vx = (i % 2 ? 46 : -46);
      if (w.form === 'pincer') e.vx = (x < 0 ? 1 : -1) * 42;
      if (w.form === 'arc') e.vx = (x < 0 ? 1 : -1) * 18;
      if (spec.elite){ e.spd = 26; e.vy = -26; }
      if (e.motion === 'hover') e.spd = Math.min(e.spd, 66);
      e.mesh.position.set(e.x, 1.5, -e.y);
    }
  }

  function startLevel(i){
    S.level = i;
    const lv = LEVELS[i] || LEVELS[0];
    PLAN = buildStagePlan(i);
    S.levelName = BOMBERS[lv.boss].name;
    // Stage-themed ocean lighting & atmosphere
    seaMat.color.setHex(lv.tint || 0xFFFFFF);
    scene.background.setHex(lv.bg || 0x0B243B);
    scene.fog.color.setHex(lv.bg || 0x103350);

    S.t = 0; S.waveIdx = 0; S.phase = 'play'; S.endT = 0;
    S.bossHp = 0; S.bossPhase = 0; S.bossT = 0; S.bossFireT = 1.6;
    S.bossWindup = 0; S.bossDying = 0; S.bossHitT = 0; S.bossSwarmT = 6.5;
    S.camZoom = 1.0; S.camZoomTarget = 1.0;
    camera.zoom = 1.0; camera.updateProjectionMatrix();
    clearBoss();
    for (const e of enemies){ releaseEnemyVisual(e); if (e.mesh) scene.remove(e.mesh); if (e.shadow) scene.remove(e.shadow); }
    enemies.length = 0;
    for (const b of eshots){ if (b.s) scene.remove(b.s); }
    eshots.length = 0;
    for (const h of homers){ if (h.s) scene.remove(h.s); if (h.fl) scene.remove(h.fl); }
    homers.length = 0;
    S.msg = (S.tier > 1 ? ('LVL ' + String(S.tier).padStart(2, '0') + ' · ') : '') + 'STAGE ' + (i + 1) + ' / 10 // ' + lv.code;
    S.msgSub = S.tier > 1 ? (S.levelName + '  [' + S.tier + 'X BOSS]') : ('TARGET: ' + S.levelName);
    S.msgKind = 'stage';
    S.msgT = 3.2;
    S.bossName = '';
    music.setScene('fight');
    comms.say('launch', { force: true, prio: 2 });
  }

  function assignBossSlots(){
    const live = bosses.filter(b => b.dying <= 0);
    const n = live.length;
    if (n === 0) return;
    if (n === 1){
      live[0].homeX = 0; live[0].homeY = 92;
      return;
    }
    if (n === 2){
      live[0].homeX = -112; live[0].homeY = 98;
      live[1].homeX =  112; live[1].homeY = 98;
      return;
    }
    if (n === 3){
      const xs = [-156, 0, 156], ys = [114, 78, 114];
      for (let i = 0; i < 3; i++){ live[i].homeX = xs[i]; live[i].homeY = ys[i]; }
      return;
    }
    if (n === 4){
      const xs = [-184, -62, 62, 184], ys = [118, 82, 82, 118];
      for (let i = 0; i < 4; i++){ live[i].homeX = xs[i]; live[i].homeY = ys[i]; }
      return;
    }
    // 5..20 stacked bosses: clean staggered formation rows with wingtip clearance across the zoomed arena
    const cols = n <= 8 ? 4 : 5;
    for (let i = 0; i < n; i++){
      const r = Math.floor(i / cols);
      const c = i % cols;
      const inRow = Math.min(cols, n - r * cols);
      const span = Math.min(540, (inRow - 1) * 132);
      live[i].homeX = inRow > 1 ? (-span * 0.5 + (c / (inRow - 1)) * span) : 0;
      live[i].homeY = 64 + r * 66 + ((c & 1) ? 10 : 0);
    }
  }

  function spawnNextBoss(isFirst){
    const lv = LEVELS[S.level] || LEVELS[0];
    const spec = BOMBERS[lv.boss];
    const idx = S.bossSpawned + 1;
    S.bossSpawned = idx;

    const b = spec.mesh();
    b.scale.setScalar(0.72);
    b.rotation.y = Math.PI;
    const startX = isFirst ? 0 : ((idx % 2 === 0 ? 1 : -1) * Math.min(150, halfW() * 0.45));
    const startZ = -(halfH() + 68);
    b.position.set(startX, 4, startZ);
    scene.add(b);

    const bsh = new THREE.Mesh(
      new THREE.PlaneGeometry(148, 92),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.45 })
    );
    bsh.rotation.x = -Math.PI / 2;
    bsh.position.set(startX + 16, -15, startZ + 18);
    scene.add(bsh);

    const tHp = Math.min(130, Math.max(48, Math.round(lv.hp * 0.08)));
    const turrets = (b.userData && b.userData.wingTurrets ? b.userData.wingTurrets : []).map(wt => ({
      id: wt.id, localX: wt.localX, localZ: wt.localZ,
      group: wt.group, crater: wt.crater, flash: wt.flash, tMat: wt.tMat,
      hp: tHp, maxHp: tHp, alive: true, hitT: 0
    }));

    const sigSpec = BOSS_SPECIALS[lv.boss] || BOSS_SPECIALS.b25;
    const bo = {
      idx, mesh: b, shadow: bsh, name: spec.name,
      bossKey: lv.boss, sigSpec,
      sigState: 'idle', sigT: 0, sigMax: 1, sigAcc: 0, sigCount: 0,
      sigCd: isFirst ? 3.6 : (4.8 + Math.random() * 1.4), sigData: null,
      hp: lv.hp, maxHp: lv.hp, phase: 0, t: 0,
      fireT: isFirst ? 1.5 : (2.1 + Math.random() * 0.7),
      windup: 0, hitT: 0, dying: 0,
      spawnedNext: false, homeX: 0, homeY: 68,
      phaseOff: (idx - 1) * 1.45,
      turrets
    };
    bosses.push(bo);
    assignBossSlots();
    S.bossName = spec.name;
    syncBossState();

    if (isFirst){
      S.bossSwarmT = 6.0;
      S.msg = S.bossTotal > 1 ? ('WARNING // ' + S.bossTotal + 'X BOSS ENCOUNTER') : 'WARNING // BOSS APPROACHING';
      S.msgSub = S.bossTotal > 1 ? (spec.name + '  [1/' + S.bossTotal + ']') : spec.name;
      S.msgKind = 'warn';
      S.msgT = 3.0;
      sfx.bossWarn();
      addShake(0.45);
      comms.say('boss', { force: true, prio: 3 });
    } else {
      S.waveBanner = 'REINFORCEMENT ' + idx + '/' + S.bossTotal + ' // ' + spec.name;
      S.waveBannerT = 2.8;
      sfx.bossWarn();
      addShake(0.42);
      comms.say('heavy', { force: true, prio: 2 });
    }
    return bo;
  }

  function spawnBoss(){
    clearBoss();
    S.bossTotal = Math.max(1, Math.min(20, S.tier || 1));
    S.bossSpawned = 0;
    S.bossDefeated = 0;
    music.setScene('boss');
    return spawnNextBoss(true);
  }

  function checkBossReinforce(bo){
    if (!bo || bo.spawnedNext || S.bossSpawned >= S.bossTotal) return;
    if (bo.hp <= bo.maxHp * 0.5){
      bo.spawnedNext = true;
      spawnNextBoss(false);
    }
  }

  function bossTurretPos(t, bo){
    const mesh = (bo && bo.mesh) || S.boss;
    if (!mesh) return { x: 0, y: 0 };
    return {
      x: mesh.position.x - t.localX * 0.72,
      y: -mesh.position.z + t.localZ * 0.72
    };
  }

  function damageBossHull(bo, dmg){
    if (!bo || bo.dying > 0) return;
    bo.hp -= dmg;
    bo.hitT = 0.05;
    checkBossReinforce(bo);
    if (bo.hp <= 0) triggerBossDeath(bo);
    syncBossState();
  }

  function damageBossTurret(bo, t, dmg){
    if (!bo || !t || !t.alive || bo.dying > 0) return;
    t.hp -= dmg;
    t.hitT = 0.08;
    // 40% structural bleed-through to boss hull
    bo.hp = Math.max(1, bo.hp - dmg * 0.4);
    checkBossReinforce(bo);
    if (t.hp <= 0){
      t.alive = false;
      t.hp = 0;
      if (t.group) t.group.visible = false;
      if (t.flash) t.flash.visible = false;
      if (t.crater) t.crater.visible = true;
      const pos = bossTurretPos(t, bo);
      const pts = 300 + S.level * 50;
      S.score += pts;
      S.combo = Math.min(8, S.combo + 1);
      S.comboT = 3.2;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      S.hitStop = 0.035;
      addShake(0.65);
      boom(pos.x, pos.y, 44);
      addRing(pos.x, pos.y, 34, 0xFFB347);
      addSparks(pos.x, pos.y, 12, 130);
      addNum(pos.x, pos.y + 10, 'TURRET +' + pts, '#FFB347', 1);
      S.waveBanner = 'WING TURRET DESTROYED!';
      S.waveBannerT = 1.8;
      comms.say('kill');
    }
    syncBossState();
  }

  function triggerBossDeath(bo){
    const target = bo || bosses.find(b => b.dying <= 0);
    if (!target || target.dying > 0) return;
    // Ensure chained reinforcement spawns even if a huge burst skipped past 50% HP
    checkBossReinforce(target);
    target.hp = 0; target.windup = 0; target.sigState = 'idle'; target.sigData = null; target.dying = 1.05;
    S.bossesDown += 1;
    const isFinal = (S.bossDefeated + 1 >= S.bossTotal) && bosses.every(b => b === target || b.dying > 0);
    S.hitStop = isFinal ? 0.065 : 0.04;
    if (isFinal) S.slowMo = 0.95;
    const bonus = 800 + S.level * 250;
    S.score += bonus;
    const bx = target.mesh.position.x, by = -target.mesh.position.z;
    addNum(bx, by + 10, '+' + bonus, '#63E0FF', 2);
    addShake(isFinal ? 1.3 : 0.85);
    boom(bx, by, 76);
    if (isFinal){
      bossHazards.length = 0;
      for (let i = eshots.length - 1; i >= 0; i--) dropShot(eshots, i);
      for (let i = homers.length - 1; i >= 0; i--){
        if (homers[i].s){ scene.remove(homers[i].s); homers[i].s.material.dispose(); }
        if (homers[i].fl){ scene.remove(homers[i].fl); homers[i].fl.material.dispose(); }
        homers.splice(i, 1);
      }
      comms.say('win', { force: true, prio: 3 });
    } else {
      // Clear local flak around the exploding flagship so the player has clean room
      for (let i = eshots.length - 1; i >= 0; i--){
        if (Math.hypot(eshots[i].x - bx, eshots[i].y - by) < 130) dropShot(eshots, i);
      }
      comms.say('kill');
    }
    syncBossState();
  }

  function setPaused(p){
    if (!S.on) return;
    S.paused = !!p;
    if (opts && opts.onPauseChange) opts.onPauseChange(S.paused);
    if (!S.paused) last = performance.now();
  }

  /* ---------------- 10 UNIQUE TELEGRAPHED BOSS SIGNATURE ATTACKS ---------------- */
  function startBossSpecial(bo, hW, hH){
    const spec = bo.sigSpec || BOSS_SPECIALS.b25;
    const bx = bo.mesh.position.x, by = -bo.mesh.position.z;
    bo.sigState = 'tele';
    bo.sigT = spec.tele;
    bo.sigMax = spec.tele;
    bo.sigAcc = 0;
    bo.sigCount = (bo.sigCount || 0) + 1;
    bo.windup = 0;
    if (bo.mesh.userData && bo.mesh.userData.turretFlashes){
      for (const fl of bo.mesh.userData.turretFlashes) fl.visible = false;
    }

    const clampX = (x, pad) => Math.max(-hW + pad, Math.min(hW - pad, x));
    const clampY = (y, lo, hi) => Math.max(lo, Math.min(hi, y));
    let data = {};

    switch (spec.id){
      case 'carpet': {
        const cx = clampX(S.px, 98);
        data = { lanes: [cx - 88, cx, cx + 88], wave: 0 };
        break;
      }
      case 'flakwall': {
        const yLine = clampY(S.py + 22, -78, 16);
        const shift = (S.px > 0 ? -1 : 1) * (76 + Math.random() * 28);
        const gapX = clampX(S.px + shift, 56);
        data = { yLine, gapX, gapHalf: 36, firedWaves: 0 };
        break;
      }
      case 'scissor': {
        data = { sweepDir: (bo.sigCount % 2 === 0) ? 1 : -1, angL: -Math.PI/2 - 0.88, angR: -Math.PI/2 + 0.88 };
        break;
      }
      case 'shockring': {
        const g1 = -Math.PI / 2 + (Math.random() - 0.5) * 0.7;
        const g2 = g1 + (Math.random() < 0.5 ? 1 : -1) * (Math.PI * 0.68);
        data = { gap1: g1, gap2: g2, gapHalf: 0.37, wave: 0 };
        break;
      }
      case 'strafe': {
        data = { laneX: clampX(S.px, 44), origY: bo.homeY, divePhase: 0, looped: false, wakeAcc: 0 };
        break;
      }
      case 'seekers': {
        const cx = clampX(S.px, 82);
        data = { targets: [cx - 72, cx - 24, cx + 24, cx + 72], launched: 0 };
        break;
      }
      case 'lasergrid': {
        data = { dir: (bo.sigCount % 2 === 0) ? 1 : -1, baseAng: -Math.PI / 2 + 0.36, curAng: -Math.PI / 2 + 0.36, spokes: 3 };
        break;
      }
      case 'railgun': {
        data = { beamX: clampX(S.px, 28), locked: false, halfW: 21 };
        break;
      }
      case 'mines': {
        const cx = clampX(S.px, 95);
        const cy = clampY(S.py + 12, -84, 22);
        const pts = [];
        for (let k = 0; k < 6; k++){
          const a = (k / 6) * Math.PI * 2 + (bo.sigCount * 0.4);
          pts.push({ x: clampX(cx + Math.cos(a) * 76, 26), y: clampY(cy + Math.sin(a) * 56, -hH + 26, by - 36) });
        }
        if (bo.phase >= 1) pts.push({ x: cx, y: cy });
        data = { pts, deployed: false, vortexAng: 0 };
        break;
      }
      case 'omega': {
        const inward = (bo.sigCount % 2) === 1;
        data = { inward, offL: inward ? -112 : -36, offR: inward ? 112 : 36, halfW: 13, spiralAng: 0 };
        break;
      }
    }
    bo.sigData = data;
    sfx.bossSpecial();
    addShake(0.28);
  }

  function updateBossSpecial(bo, dt, lv, hW, hH, liveCount){
    const spec = bo.sigSpec || BOSS_SPECIALS.b25;
    const b = bo.mesh;
    const bx = b.position.x, by = -b.position.z;
    const d = bo.sigData || {};
    let overrideMove = false;

    if (bo.sigState === 'tele'){
      bo.sigT -= dt;
      const p = Math.max(0, Math.min(1, 1 - bo.sigT / Math.max(0.01, bo.sigMax)));

      // Attack-specific telegraph motion
      if (spec.id === 'strafe'){
        // Slide smoothly to align nose onto the locked dive runway
        b.position.x += (d.laneX - b.position.x) * Math.min(1, dt * 5.5);
        b.position.z += (-(bo.homeY + 12) - b.position.z) * Math.min(1, dt * 4.0);
        if (bo.shadow) bo.shadow.position.set(b.position.x + 16, -15, b.position.z + 18);
        overrideMove = true;
      } else if (spec.id === 'railgun'){
        if (p < 0.62){
          d.beamX += (Math.max(-hW + 26, Math.min(hW - 26, S.px)) - d.beamX) * Math.min(1, dt * 4.8);
          // Boss nudges gently toward beamX so nose aligns with railgun emitter
          b.position.x += (d.beamX - b.position.x) * Math.min(1, dt * 2.2);
          if (bo.shadow) bo.shadow.position.set(b.position.x + 16, -15, b.position.z + 18);
          overrideMove = true;
        } else if (!d.locked){
          d.locked = true;
          sfx.lock();
        }
      }

      // Transition from telegraph -> active fire
      if (bo.sigT <= 0){
        bo.sigState = 'fire';
        bo.sigT = spec.dur;
        bo.sigMax = spec.dur;
        bo.sigAcc = 0;
        if (spec.id === 'railgun' || spec.id === 'lasergrid' || spec.id === 'omega' || spec.id === 'strafe' || spec.id === 'shockring'){
          sfx.beam();
          addShake(spec.id === 'railgun' || spec.id === 'omega' ? 0.85 : 0.55);
        } else if (spec.id === 'seekers'){
          sfx.alarm();
        } else {
          sfx.flak();
          addShake(0.35);
        }
      }
      return overrideMove;
    }

    if (bo.sigState === 'fire'){
      bo.sigT -= dt;
      bo.sigAcc += dt;
      const p = Math.max(0, Math.min(1, 1 - bo.sigT / Math.max(0.01, bo.sigMax)));
      const hitable = S.inv <= 0 && S.rollT <= 0 && S.phase === 'play';

      switch (spec.id){
        case 'carpet': {
          // 4 staggered rows of bombs down the 3 telegraphed vertical corridors
          const rowTarget = [28, -24, -74, -120];
          while (d.wave < 4 && bo.sigAcc >= d.wave * 0.34){
            const ty = rowTarget[d.wave];
            for (const lx of d.lanes){
              bossHazards.push({
                kind: 'bomb', x: lx, y: by - 10, vy: -225,
                targetY: Math.max(-hH + 22, ty), blastR: 25, col: spec.col, hex: spec.hex
              });
            }
            sfx.bombDrop();
            d.wave += 1;
          }
          break;
        }
        case 'flakwall': {
          // 2 synchronized horizontal flak walls across the arena with a clean safe corridor gap
          while (d.firedWaves < 2 && bo.sigAcc >= d.firedWaves * 0.68){
            const yOff = d.firedWaves === 0 ? 0 : -14;
            for (let fx = -hW + 22; fx <= hW - 22; fx += 34){
              if (Math.abs(fx - d.gapX) < d.gapHalf - 2) continue;
              bossHazards.push({
                kind: 'bomb', x: fx, y: by - 8, vy: -240,
                targetY: d.yLine + yOff, blastR: 21, col: spec.col, hex: spec.hex, shrapnel: true
              });
            }
            sfx.flak(); addShake(0.32);
            d.firedWaves += 1;
          }
          break;
        }
        case 'scissor': {
          // Twin converging/diverging diagonal incendiary streams from left & right wing mounts
          const tri = p < 0.5 ? (p * 2) : ((1 - p) * 2);
          const sweep = -0.88 + tri * 1.18;
          d.angL = -Math.PI / 2 + sweep * d.sweepDir;
          d.angR = -Math.PI / 2 - sweep * d.sweepDir;
          if (bo.sigAcc >= 0.115){
            bo.sigAcc -= 0.115;
            const spd = lv.shotSpd * 1.06;
            const lx = bx - 48, rx = bx + 48, wy = by - 12;
            eshots.push({ x: lx, y: wy, vx: Math.cos(d.angL) * spd, vy: Math.sin(d.angL) * spd, kind: 'flak' });
            eshots.push({ x: rx, y: wy, vx: Math.cos(d.angR) * spd, vy: Math.sin(d.angR) * spd, kind: 'flak' });
            if (Math.random() < 0.45) sfx.enemyGun();
          }
          break;
        }
        case 'shockring': {
          // 2 expanding solid thermal shockwave rings with two navigable 42-deg breach wedges
          while (d.wave < 2 && bo.sigAcc >= d.wave * 0.78){
            const rot = d.wave * 0.55;
            bossHazards.push({
              kind: 'ring', x: bx, y: by - 6, r: 20, maxR: Math.hypot(hW, hH) * 1.55,
              speed: 158, thick: 12, gap1: d.gap1 + rot, gap2: d.gap2 + rot, gapHalf: d.gapHalf,
              col: spec.col, hex: spec.hex
            });
            addRing(bx, by - 6, 48, spec.hex);
            addShake(0.45);
            if (d.wave > 0) sfx.beam();
            d.wave += 1;
          }
          break;
        }
        case 'strafe': {
          // Physical supersonic dive straight down the red runway corridor + twin wake blasts!
          overrideMove = true;
          let curY = -b.position.z;
          if (!d.looped){
            curY -= 470 * dt;
            b.position.x = d.laneX;
            b.position.z = -curY;
            b.rotation.z = 0;
            d.wakeAcc += dt;
            if (d.wakeAcc >= 0.11 && curY > -hH - 10 && curY < hH){
              d.wakeAcc = 0;
              addSmoke(d.laneX - 24, curY + 18, 16, 0.45, 30);
              addSmoke(d.laneX + 24, curY + 18, 16, 0.45, 30);
              eshots.push({ x: d.laneX - 26, y: curY, vx: -58, vy: -35, kind: 'flak' });
              eshots.push({ x: d.laneX + 26, y: curY, vx:  58, vy: -35, kind: 'flak' });
            }
            if (hitable && Math.abs(S.px - d.laneX) < 30 && Math.abs(S.py - curY) < 24){
              damagePlayer(28);
            }
            if (curY < -hH - 64){
              d.looped = true;
              b.position.z = -(hH + 62);
            }
          } else {
            // Smoothly glide back down from top of screen into home formation
            b.position.x += (bo.homeX - b.position.x) * Math.min(1, dt * 4.5);
            b.position.z += (-bo.homeY - b.position.z) * Math.min(1, dt * 4.5);
          }
          if (bo.shadow) bo.shadow.position.set(b.position.x + 16, -15, b.position.z + 18);
          break;
        }
        case 'seekers': {
          // 4-missile staggered homing salvo from wing + hull bays
          const offs = [-52, -20, 20, 52];
          while (d.launched < 4 && bo.sigAcc >= d.launched * 0.24){
            fireHomer({ x: bx, y: by - 8 }, offs[d.launched]);
            d.launched += 1;
          }
          break;
        }
        case 'lasergrid': {
          // 3 continuous rotating plasma beams anchored to Aegis carrier core
          d.curAng = d.baseAng + p * 2.05 * d.dir;
          const beamLen = 370;
          if (Math.random() < 0.45) addSparks(bx, by - 4, 2, 110);
          if (hitable){
            for (let k = 0; k < d.spokes; k++){
              const a = d.curAng + (k / d.spokes) * Math.PI * 2;
              const x2 = bx + Math.cos(a) * beamLen;
              const y2 = (by - 4) + Math.sin(a) * beamLen;
              if (pointToSegDist(S.px, S.py, bx, by - 4, x2, y2) < 11){
                damagePlayer(24);
                break;
              }
            }
          }
          break;
        }
        case 'railgun': {
          // Colossal full-screen crimson-white plasma railgun column locked on d.beamX!
          overrideMove = true;
          b.position.x += (d.beamX - b.position.x) * Math.min(1, dt * 6);
          if (bo.shadow) bo.shadow.position.set(b.position.x + 16, -15, b.position.z + 18);
          if (Math.random() < 0.65) addSparks(d.beamX + (Math.random() - 0.5) * 28, by - 22, 2, 135);
          if (hitable && S.py < by - 8 && Math.abs(S.px - d.beamX) < (d.halfW - 2)){
            damagePlayer(28);
          }
          break;
        }
        case 'mines': {
          // Deploy hex ring of pulsing proximity air-mines + slow bow plasma vortex
          if (!d.deployed){
            d.deployed = true;
            d.pts.forEach((pt, idx) => {
              bossHazards.push({
                kind: 'mine', x: pt.x, y: pt.y, t: 0, armT: 1.0 + idx * 0.14,
                blastR: 29, col: spec.col, hex: spec.hex
              });
            });
            sfx.bombDrop();
          }
          if (bo.sigAcc >= 0.22){
            bo.sigAcc -= 0.22;
            d.vortexAng += 0.48;
            const spd = lv.shotSpd * 0.72;
            for (let k = 0; k < 4; k++){
              const a = d.vortexAng + (k / 4) * Math.PI * 2;
              eshots.push({ x: bx, y: by - 10, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, kind: 'mine' });
            }
          }
          break;
        }
        case 'omega': {
          // Twin sweeping Sovereign Citadel plasma beams + royal-gold spiral bullet galaxy!
          const tri = p < 0.5 ? (p * 2) : ((1 - p) * 2);
          const span = d.inward ? (116 - tri * 80) : (34 + tri * 86);
          d.offL = -span;
          d.offR =  span;
          const xL = bx + d.offL, xR = bx + d.offR;
          if (bo.sigAcc >= 0.20){
            bo.sigAcc -= 0.20;
            d.spiralAng += 0.44;
            const spd = lv.shotSpd * 0.66;
            for (let k = 0; k < 4; k++){
              const a = d.spiralAng + (k / 4) * Math.PI * 2;
              eshots.push({ x: bx, y: by - 8, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, kind: 'flak' });
            }
          }
          if (hitable && S.py < by - 8){
            if (Math.abs(S.px - xL) < (d.halfW - 2) || Math.abs(S.px - xR) < (d.halfW - 2)){
              damagePlayer(26);
            }
          }
          break;
        }
      }

      if (bo.sigT <= 0){
        bo.sigState = 'idle';
        bo.sigData = null;
        const multiPace = 1 + (liveCount - 1) * 0.35;
        bo.sigCd = spec.cd * (bo.phase >= 1 ? 0.78 : 1.0) * multiPace;
        bo.fireT = Math.max(bo.fireT, 0.95);
      }
      return overrideMove;
    }

    return false;
  }

  function updateBossHazards(dt, lv){
    const hitable = S.inv <= 0 && S.rollT <= 0 && S.phase === 'play';
    for (let i = bossHazards.length - 1; i >= 0; i--){
      const h = bossHazards[i];
      if (h.kind === 'bomb'){
        h.y += h.vy * dt;
        if (Math.random() < 0.4) addSmoke(h.x, h.y + 6, 8, 0.25, 16);
        if (h.y <= h.targetY){
          const bx = h.x, by = h.y;
          bossHazards.splice(i, 1);
          bossHazards.push({ kind: 'blast', x: bx, y: by, r: 6, maxR: h.blastR, t: 0, dur: 0.42, col: h.col, hex: h.hex });
          boom(bx, by, h.blastR * 1.35, true);
          addRing(bx, by, h.blastR * 1.15, h.hex || 0xFF9638);
          if (h.shrapnel){
            const sp2 = lv.shotSpd * 0.68;
            for (let k = 0; k < 4; k++){
              const a = (k / 4) * Math.PI * 2 + 0.785;
              eshots.push({ x: bx, y: by, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, kind: 'std' });
            }
          }
          continue;
        }
      } else if (h.kind === 'mine'){
        h.t += dt;
        if (h.t >= h.armT){
          const mx = h.x, my = h.y;
          bossHazards.splice(i, 1);
          bossHazards.push({ kind: 'blast', x: mx, y: my, r: 8, maxR: h.blastR, t: 0, dur: 0.45, col: h.col, hex: h.hex });
          boom(mx, my, 36, false);
          addRing(mx, my, h.blastR * 1.2, h.hex || 0xFF8C1A);
          const sp2 = lv.shotSpd * 0.65;
          for (let k = 0; k < 6; k++){
            const a = (k / 6) * Math.PI * 2;
            eshots.push({ x: mx, y: my, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, kind: 'std' });
          }
          continue;
        }
      } else if (h.kind === 'blast'){
        h.t += dt;
        const p = Math.min(1, h.t / h.dur);
        h.r = h.maxR * (0.35 + 0.65 * Math.sin(p * Math.PI * 0.5));
        if (hitable && p < 0.78 && Math.hypot(S.px - h.x, S.py - h.y) < h.r * 0.86){
          damagePlayer(22);
        }
        if (h.t >= h.dur){ bossHazards.splice(i, 1); continue; }
      } else if (h.kind === 'ring'){
        h.r += h.speed * dt;
        if (hitable){
          const dist = Math.hypot(S.px - h.x, S.py - h.y);
          if (Math.abs(dist - h.r) < h.thick * 0.65){
            const ang = Math.atan2(S.py - h.y, S.px - h.x);
            const inSafe = angleDiff(ang, h.gap1) < h.gapHalf || angleDiff(ang, h.gap2) < h.gapHalf;
            if (!inSafe) damagePlayer(24);
          }
        }
        if (h.r >= h.maxR){ bossHazards.splice(i, 1); continue; }
      }
    }
  }

  function drawBossSpecialsHUD(g){
    const pxU = (H / VIEW_H) * S.camZoom;
    const flash = Math.floor(S.t * 16) % 2 === 0;
    const liveBosses = bosses.filter(bo => bo.dying <= 0);

    // 1. Persistent world-space boss hazards (carpet bombs, blast rings, mines, shockwave rings)
    for (const h of bossHazards){
      const sp = worldToHud(h.x, h.y);
      if (h.kind === 'bomb'){
        const r = Math.max(3, Math.round(4.5 * pxU));
        g.fillStyle = h.col || '#FF9638';
        g.beginPath(); g.arc(sp.x, sp.y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFFFFF';
        g.fillRect(sp.x - 1, sp.y - 1, 2, 2);
        // Target landing reticle
        const tp = worldToHud(h.x, h.targetY);
        g.strokeStyle = 'rgba(255,150,56,0.55)';
        g.lineWidth = 1;
        g.beginPath(); g.arc(tp.x, tp.y, Math.max(4, Math.round(h.blastR * 0.45 * pxU)), 0, Math.PI * 2); g.stroke();
      } else if (h.kind === 'mine'){
        const p = Math.max(0, Math.min(1, h.t / h.armT));
        const radPx = Math.max(8, Math.round(h.blastR * pxU));
        g.fillStyle = 'rgba(255,140,26,' + (0.08 + p * 0.16).toFixed(2) + ')';
        g.beginPath(); g.arc(sp.x, sp.y, radPx, 0, Math.PI * 2); g.fill();
        g.strokeStyle = (p > 0.72 && flash) ? '#FFFFFF' : (h.col || '#FF8C1A');
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(sp.x, sp.y, radPx, 0, Math.PI * 2); g.stroke();
        // Countdown arming arc
        g.strokeStyle = '#FFF3C4';
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(sp.x, sp.y, radPx - 3, -Math.PI/2, -Math.PI/2 + p * Math.PI * 2); g.stroke();
        // Core mine body
        g.fillStyle = flash ? '#FFFFFF' : '#FF4838';
        g.fillRect(sp.x - 3, sp.y - 3, 6, 6);
      } else if (h.kind === 'blast'){
        const p = Math.min(1, h.t / h.dur);
        const radPx = Math.max(5, Math.round(h.r * pxU));
        g.save();
        g.globalAlpha = Math.max(0, 1 - p);
        g.fillStyle = h.col || '#FF9638';
        g.beginPath(); g.arc(sp.x, sp.y, radPx, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#FFF7D6';
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(sp.x, sp.y, radPx, 0, Math.PI * 2); g.stroke();
        g.restore();
      } else if (h.kind === 'ring'){
        const radPx = Math.max(8, Math.round(h.r * pxU));
        // Convert world angles (y-up) to canvas angles (y-down -> negate angle!)
        const g1 = -h.gap1, g2 = -h.gap2, gh = h.gapHalf;
        const norm = a => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const gaps = [norm(g1), norm(g2)].sort((a, b) => a - b);
        const segs = [
          [gaps[0] + gh, gaps[1] - gh],
          [gaps[1] + gh, gaps[0] + Math.PI * 2 - gh]
        ];
        g.save();
        g.lineCap = 'butt';
        for (const [a0, a1] of segs){
          if (a1 <= a0) continue;
          g.strokeStyle = 'rgba(255,77,109,0.45)';
          g.lineWidth = Math.max(6, Math.round(h.thick * pxU));
          g.beginPath(); g.arc(sp.x, sp.y, radPx, a0, a1); g.stroke();
          g.strokeStyle = '#FFF2F5';
          g.lineWidth = 3;
          g.beginPath(); g.arc(sp.x, sp.y, radPx, a0, a1); g.stroke();
        }
        g.restore();
      }
    }

    // 2. Per-boss telegraph danger overlays & continuous beam visuals
    for (const bo of liveBosses){
      if (bo.sigState === 'idle' || !bo.sigData) continue;
      const spec = bo.sigSpec || BOSS_SPECIALS.b25;
      const d = bo.sigData;
      const bx = bo.mesh.position.x, by = -bo.mesh.position.z;
      const bHud = worldToHud(bx, by);
      const p = Math.max(0, Math.min(1, 1 - bo.sigT / Math.max(0.01, bo.sigMax)));

      g.save();
      if (spec.id === 'carpet' && bo.sigState === 'tele'){
        const lw = Math.round(32 * pxU);
        for (const lx of d.lanes){
          const lp = worldToHud(lx, by - 14);
          g.fillStyle = 'rgba(255,150,56,' + (0.12 + p * 0.16).toFixed(2) + ')';
          g.fillRect(lp.x - Math.round(lw / 2), lp.y, lw, H - lp.y);
          g.strokeStyle = flash ? '#FFE6A8' : spec.col;
          g.lineWidth = 1.5;
          g.strokeRect(lp.x - Math.round(lw / 2), lp.y, lw, H - lp.y);
          // Scrolling bomb lane chevrons
          const off = Math.round((S.t * 80) % 24);
          g.strokeStyle = '#FFD28A';
          for (let cy = lp.y + 12 + off; cy < H - 48; cy += 24){
            g.beginPath();
            g.moveTo(lp.x - 6, cy - 4); g.lineTo(lp.x, cy + 2); g.lineTo(lp.x + 6, cy - 4);
            g.stroke();
          }
        }
      } else if (spec.id === 'flakwall' && bo.sigState === 'tele'){
        const yp = worldToHud(0, d.yLine).y;
        const gL = worldToHud(d.gapX - d.gapHalf, d.yLine).x;
        const gR = worldToHud(d.gapX + d.gapHalf, d.yLine).x;
        const bandH = Math.max(14, Math.round(24 * pxU));
        g.fillStyle = 'rgba(255,212,72,' + (0.16 + p * 0.18).toFixed(2) + ')';
        if (gL > 0) g.fillRect(0, yp - Math.round(bandH/2), gL, bandH);
        if (gR < W) g.fillRect(gR, yp - Math.round(bandH/2), W - gR, bandH);
        g.strokeStyle = flash ? '#FFFFFF' : spec.col;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, yp); g.lineTo(gL, yp);
        g.moveTo(gR, yp); g.lineTo(W, yp);
        g.stroke();
        // Green SAFE gap indicator
        g.strokeStyle = '#6CE08A';
        g.strokeRect(gL, yp - Math.round(bandH/2), gR - gL, bandH);
        const st = 'SAFE';
        drawPixelText(g, st, Math.round((gL + gR) / 2 - textWidth(st, 1) / 2), yp - 3, 1, '#6CE08A', '#05080E');
      } else if (spec.id === 'scissor'){
        const lHud = worldToHud(bx - 48, by - 12);
        const rHud = worldToHud(bx + 48, by - 12);
        const len = 360;
        const aL = bo.sigState === 'tele' ? (-Math.PI/2 - 0.88 * d.sweepDir) : d.angL;
        const aR = bo.sigState === 'tele' ? (-Math.PI/2 + 0.88 * d.sweepDir) : d.angR;
        const drawRay = (ox, oy, ang) => {
          const ex = ox + Math.cos(ang) * len;
          const ey = oy - Math.sin(ang) * len;
          g.strokeStyle = bo.sigState === 'tele' ? (flash ? '#FFF0C4' : spec.col) : 'rgba(255,106,56,0.55)';
          g.lineWidth = bo.sigState === 'tele' ? 2 : 5;
          if (bo.sigState === 'tele') g.setLineDash([6, 5]);
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex, ey); g.stroke();
          g.setLineDash([]);
        };
        drawRay(lHud.x, lHud.y, aL);
        drawRay(rHud.x, rHud.y, aR);
      } else if (spec.id === 'shockring' && bo.sigState === 'tele'){
        const r = Math.round((18 + (1 - p) * 46) * pxU);
        g.strokeStyle = flash ? '#FFFFFF' : spec.col;
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(bHud.x, bHud.y, r, 0, Math.PI * 2); g.stroke();
        // Safe breach direction guides
        g.strokeStyle = '#6CE08A'; g.lineWidth = 2; g.setLineDash([4, 4]);
        for (const ga of [d.gap1, d.gap2]){
          g.beginPath();
          g.moveTo(bHud.x + Math.cos(ga) * 16, bHud.y - Math.sin(ga) * 16);
          g.lineTo(bHud.x + Math.cos(ga) * 115, bHud.y - Math.sin(ga) * 115);
          g.stroke();
        }
        g.setLineDash([]);
      } else if (spec.id === 'strafe'){
        const lp = worldToHud(d.laneX, 0);
        const lw = Math.round(62 * pxU);
        const alpha = bo.sigState === 'tele' ? (0.16 + p * 0.22) : 0.14;
        g.fillStyle = 'rgba(255,59,48,' + alpha.toFixed(2) + ')';
        g.fillRect(lp.x - Math.round(lw/2), 24, lw, H - 24);
        g.strokeStyle = flash ? '#FFFFFF' : '#FF3B30';
        g.lineWidth = 2;
        g.strokeRect(lp.x - Math.round(lw/2), 24, lw, H - 24);
        if (bo.sigState === 'tele'){
          const off = Math.round((S.t * 140) % 28);
          g.strokeStyle = '#FFE08A'; g.lineWidth = 2;
          for (let cy = 48 + off; cy < H - 48; cy += 28){
            g.beginPath();
            g.moveTo(lp.x - 14, cy - 6); g.lineTo(lp.x, cy + 5); g.lineTo(lp.x + 14, cy - 6);
            g.stroke();
          }
          const lbl = 'DIVE LANE';
          drawPixelText(g, lbl, lp.x - Math.round(textWidth(lbl, 1)/2), Math.round(H * 0.56), 1, '#FFFFFF', '#05080E');
        }
      } else if (spec.id === 'seekers' && bo.sigState === 'tele'){
        for (const tx of d.targets){
          const tp = worldToHud(tx, S.py);
          const r = 10 + Math.round((1 - p) * 12);
          g.strokeStyle = flash ? '#FFFFFF' : spec.col;
          g.lineWidth = 1.5;
          g.beginPath(); g.arc(tp.x, tp.y, r, 0, Math.PI * 2); g.stroke();
          g.beginPath();
          g.moveTo(tp.x - r - 3, tp.y); g.lineTo(tp.x + r + 3, tp.y);
          g.moveTo(tp.x, tp.y - r - 3); g.lineTo(tp.x, tp.y + r + 3);
          g.stroke();
          g.strokeStyle = 'rgba(200,100,255,0.35)';
          g.setLineDash([4, 4]);
          g.beginPath(); g.moveTo(bHud.x, bHud.y); g.lineTo(tp.x, tp.y); g.stroke();
          g.setLineDash([]);
        }
      } else if (spec.id === 'lasergrid'){
        const oHud = worldToHud(bx, by - 4);
        const lenPx = Math.round(370 * pxU);
        const angBase = bo.sigState === 'tele' ? d.baseAng : d.curAng;
        for (let k = 0; k < d.spokes; k++){
          const a = angBase + (k / d.spokes) * Math.PI * 2;
          const ex = oHud.x + Math.cos(a) * lenPx;
          const ey = oHud.y - Math.sin(a) * lenPx;
          if (bo.sigState === 'tele'){
            g.strokeStyle = flash ? '#FFFFFF' : spec.col;
            g.lineWidth = 2;
            g.setLineDash([7, 5]);
            g.beginPath(); g.moveTo(oHud.x, oHud.y); g.lineTo(ex, ey); g.stroke();
            g.setLineDash([]);
          } else {
            g.strokeStyle = 'rgba(56,232,255,0.42)';
            g.lineWidth = Math.max(12, Math.round(18 * pxU));
            g.beginPath(); g.moveTo(oHud.x, oHud.y); g.lineTo(ex, ey); g.stroke();
            g.strokeStyle = '#38E8FF';
            g.lineWidth = Math.max(6, Math.round(9 * pxU));
            g.beginPath(); g.moveTo(oHud.x, oHud.y); g.lineTo(ex, ey); g.stroke();
            g.strokeStyle = '#FFFFFF';
            g.lineWidth = 3;
            g.beginPath(); g.moveTo(oHud.x, oHud.y); g.lineTo(ex, ey); g.stroke();
          }
        }
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.arc(oHud.x, oHud.y, bo.sigState === 'fire' ? 9 : 5, 0, Math.PI * 2); g.fill();
      } else if (spec.id === 'railgun'){
        const rHud = worldToHud(d.beamX, by - 14);
        const bwPx = Math.round(d.halfW * 2 * pxU);
        if (bo.sigState === 'tele'){
          // Danger band + razor tracking sightline
          g.fillStyle = d.locked ? 'rgba(255,46,84,0.28)' : 'rgba(255,46,84,0.12)';
          g.fillRect(rHud.x - Math.round(bwPx / 2), rHud.y, bwPx, H - rHud.y);
          g.strokeStyle = d.locked ? (flash ? '#FFFFFF' : '#FF2E54') : '#FF8098';
          g.lineWidth = d.locked ? 3 : 1.5;
          g.beginPath(); g.moveTo(rHud.x, rHud.y); g.lineTo(rHud.x, H); g.stroke();
          const tag = d.locked ? 'LOCKED!' : 'TRACKING';
          drawPixelText(g, tag, rHud.x - Math.round(textWidth(tag, 1)/2), Math.round(H * 0.54), 1, d.locked ? '#FFFFFF' : '#FF8098', '#05080E');
        } else {
          // Full-screen plasma railgun column
          const pulse = 0.85 + 0.15 * Math.sin(S.t * 48);
          const outerW = Math.round(bwPx * 1.28 * pulse);
          const coreW  = Math.max(8, Math.round(bwPx * 0.56));
          g.fillStyle = 'rgba(255,46,84,0.42)';
          g.fillRect(rHud.x - Math.round(outerW / 2), rHud.y, outerW, H - rHud.y);
          g.fillStyle = '#FF2E54';
          g.fillRect(rHud.x - Math.round(bwPx / 2), rHud.y, bwPx, H - rHud.y);
          g.fillStyle = '#FFF5F7';
          g.fillRect(rHud.x - Math.round(coreW / 2), rHud.y, coreW, H - rHud.y);
          g.fillStyle = '#FFFFFF';
          g.beginPath(); g.arc(rHud.x, rHud.y, Math.round(bwPx * 0.55), 0, Math.PI * 2); g.fill();
        }
      } else if (spec.id === 'mines' && bo.sigState === 'tele'){
        for (const pt of d.pts){
          const pp = worldToHud(pt.x, pt.y);
          const r = Math.max(8, Math.round(29 * pxU));
          g.strokeStyle = flash ? '#FFE8B0' : spec.col;
          g.lineWidth = 1.5; g.setLineDash([4, 4]);
          g.beginPath(); g.arc(pp.x, pp.y, r, 0, Math.PI * 2); g.stroke();
          g.setLineDash([]);
          g.fillStyle = spec.col;
          g.fillRect(pp.x - 2, pp.y - 2, 4, 4);
        }
      } else if (spec.id === 'omega'){
        const lHud = worldToHud(bx + d.offL, by - 14);
        const rHud = worldToHud(bx + d.offR, by - 14);
        const bwPx = Math.round(d.halfW * 2 * pxU);
        for (const bh of [lHud, rHud]){
          if (bo.sigState === 'tele'){
            g.fillStyle = 'rgba(255,214,89,' + (0.14 + p * 0.18).toFixed(2) + ')';
            g.fillRect(bh.x - Math.round(bwPx / 2), bh.y, bwPx, H - bh.y);
            g.strokeStyle = flash ? '#FFFFFF' : '#FFD659';
            g.lineWidth = 2;
            g.strokeRect(bh.x - Math.round(bwPx / 2), bh.y, bwPx, H - bh.y);
          } else {
            const outerW = Math.round(bwPx * 1.35);
            const coreW  = Math.max(6, Math.round(bwPx * 0.5));
            g.fillStyle = 'rgba(255,214,89,0.40)';
            g.fillRect(bh.x - Math.round(outerW / 2), bh.y, outerW, H - bh.y);
            g.fillStyle = '#FFD659';
            g.fillRect(bh.x - Math.round(bwPx / 2), bh.y, bwPx, H - bh.y);
            g.fillStyle = '#FFFFFF';
            g.fillRect(bh.x - Math.round(coreW / 2), bh.y, coreW, H - bh.y);
            g.fillStyle = '#FFFFFF';
            g.beginPath(); g.arc(bh.x, bh.y, Math.round(bwPx * 0.55), 0, Math.PI * 2); g.fill();
          }
        }
      }
      g.restore();
    }
  }

  /* ---------------- input (controls & signs preserved 100%) ---------------- */
  let lastTapDir = 0, lastTapAt = 0;
  const onKey = (e, down) => {
    const k = e.key.toLowerCase();
    if (down && !e.repeat){
      if (k === 'escape'){ e.preventDefault(); if (S.phase === 'play') setPaused(!S.paused); return; }
      if (S.paused) return;
      if (k === ' '){ S.autoFire = !S.autoFire; sfx.lock(); }
      else if (k === 'e' || k === 'x'){ fireMissile(); }
      else if (k === 'f'){ toggleLock(); }
      else if (k === 'shift' || k === 'q' || k === 'control' || k === 'b'){ barrelRoll(); }
      else if (k === 'r'){ triggerStealth(); }
      else if (k === 'a' || k === 'arrowleft' || k === 'd' || k === 'arrowright'){
        const dir = (k === 'd' || k === 'arrowright') ? 1 : -1;
        const now = performance.now();
        if (lastTapDir === dir && (now - lastTapAt) < 240){
          barrelRoll(dir);
          lastTapDir = 0; lastTapAt = 0;
        } else {
          lastTapDir = dir; lastTapAt = now;
        }
      }
    }
    const used = ['arrowleft','arrowright','arrowup','arrowdown',' ','a','d','w','s','x','shift'];
    if (used.indexOf(k) >= 0){
      keys[k] = down;
      if (k === ' ' || k.indexOf('arrow') === 0) e.preventDefault();
    }
  };
  const kd = e => onKey(e, true);
  const ku = e => onKey(e, false);
  const onBlur = () => {
    for (const k in keys) keys[k] = false;
    touchAx = 0; touchAy = 0;
  };
  const onVis = () => {
    if (document.hidden && S.on && !S.paused && S.phase === 'play'){
      onBlur();
      setPaused(true);
    }
  };

  /* ---------------- gamepad + touch input (non-invasive, keyboard signs untouched) ---------------- */
  const padPrev = Object.create(null);
  let padConnected = false;
  let padAx = 0, padAy = 0;
  let touchAx = 0, touchAy = 0;

  function pollArcadePad(){
    padAx = 0; padAy = 0;
    if (!navigator.getGamepads){ padConnected = false; return; }
    const pads = navigator.getGamepads();
    let p = null;
    for (let i = 0; i < pads.length; i++){ if (pads[i] && pads[i].connected){ p = pads[i]; break; } }
    if (!p){ padConnected = false; return; }
    padConnected = true;
    const b = i => !!(p.buttons[i] && p.buttons[i].pressed);
    const edge = (name, val) => { const was = !!padPrev[name]; padPrev[name] = val; return val && !was; };

    if (edge('start', b(9)) && S.phase === 'play'){ setPaused(!S.paused); return; }
    if (S.paused) return;

    const lx = p.axes[0] || 0, ly = p.axes[1] || 0;
    const dx = (Math.abs(lx) > 0.18 ? lx : 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    const dy = (Math.abs(ly) > 0.18 ? -ly : 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
    padAx = Math.max(-1, Math.min(1, dx));
    padAy = Math.max(-1, Math.min(1, dy));

    if (edge('auto', b(0) || b(7))){ S.autoFire = !S.autoFire; sfx.lock(); }
    if (edge('roll', b(1) || b(5))) barrelRoll();
    if (edge('msl',  b(2) || b(3))) fireMissile();
    if (edge('lock', b(4))) toggleLock();
    if (edge('stealth', b(6) || b(10) || b(11))) triggerStealth();
  }

  let raf = 0, last = 0;

  /* Semi-realistic player gun volley based on gunLv (0..3) & plane quirks (incl. PREDATOR wide belly Gatling!) */
  function firePlayerGuns(){
    const lv = S.gunLv;
    const specId = activePlane.special ? activePlane.special.id : 'overdrive';
    const stealthBoost = S.stealthT > 0 ? (specId === 'aegis' ? 1.45 : 1.25) : 1.0;
    const dmg = activePlane.gunDmg * (lv >= 3 ? 1.15 : 1.0) * stealthBoost;
    const heavy = lv >= 3 || activePlane.id === 'warthog' || !!activePlane.heavy || S.stealthT > 0;
    const hasSplit = lv >= 2 || activePlane.builtInSpread || !!activePlane.sideGuns;

    if (activePlane.wideCone){
      // PREDATOR: Single center rotating belly Gatling firing a WIDER cone than jets!
      const degs = lv === 0 ? [-16, 0, 16]
        : (lv === 1 ? [-24, 0, 24]
        : (lv === 2 ? [-36, -18, 0, 18, 36]
        : [-46, -23, 0, 23, 46]));
      const sp = 280;
      for (let i = 0; i < degs.length; i++){
        const rad = (degs[i] * Math.PI) / 180;
        const pDmg = dmg * (degs[i] === 0 ? 1.05 : 0.82);
        pshots.push({
          x: S.px, y: S.py + 12,
          vx: Math.sin(rad) * sp, vy: Math.cos(rad) * sp,
          dmg: pDmg, heavy: heavy || degs[i] === 0, rot: rad
        });
      }
      S.gunYaw = Math.sin(S.t * 16) * 0.48;
      S.shotsFired += degs.length;
      S.muzzleT = 0.045;
      if (S.shotsFired % 4 < 2) addShells(S.px, S.py);
      sfx.gun();
      return;
    }

    // Core forward barrels
    if (lv === 0){
      pshots.push({ x: S.px - 6, y: S.py + 10, vx: 0, vy: 270, dmg, heavy });
      pshots.push({ x: S.px + 6, y: S.py + 10, vx: 0, vy: 270, dmg, heavy });
    } else if (lv === 1){
      pshots.push({ x: S.px,     y: S.py + 13, vx: 0, vy: 285, dmg: dmg * 1.1, heavy });
      pshots.push({ x: S.px - 9, y: S.py + 8,  vx: -12, vy: 272, dmg: dmg * 0.9, heavy: false });
      pshots.push({ x: S.px + 9, y: S.py + 8,  vx:  12, vy: 272, dmg: dmg * 0.9, heavy: false });
    } else if (lv === 2){
      pshots.push({ x: S.px - 6, y: S.py + 11, vx: 0, vy: 280, dmg, heavy });
      pshots.push({ x: S.px + 6, y: S.py + 11, vx: 0, vy: 280, dmg, heavy });
    } else {
      // Lv 3 Heavy 5-way fan (triple nose core + dual 45° angled wing pods)
      pshots.push({ x: S.px,     y: S.py + 14, vx: 0, vy: 295, dmg: dmg * 1.15, heavy: true });
      pshots.push({ x: S.px - 8, y: S.py + 10, vx: -18, vy: 280, dmg, heavy: true });
      pshots.push({ x: S.px + 8, y: S.py + 10, vx:  18, vy: 280, dmg, heavy: true });
    }

    // 45° angled semi-realistic wing-pod split cannons (Lv 2+, or built-in on Viper-V / Valkyrie)
    if (hasSplit){
      const sp = 265, ang = Math.PI / 4.8; // crisp ~38°-45° flanking coverage
      const svx = Math.sin(ang) * sp, svy = Math.cos(ang) * sp;
      pshots.push({ x: S.px - 11, y: S.py + 6, vx: -svx, vy: svy, dmg: dmg * 0.85, heavy: false, rot: -ang });
      pshots.push({ x: S.px + 11, y: S.py + 6, vx:  svx, vy: svy, dmg: dmg * 0.85, heavy: false, rot:  ang });
    }

    S.shotsFired += hasSplit ? (lv >= 3 ? 5 : 4) : (lv === 1 ? 3 : 2);
    S.muzzleT = 0.045;
    if (S.shotsFired % 4 < 2) addShells(S.px, S.py);
    sfx.gun();
  }

  /* Enemy weapon firing using stage-scaled projectile speed (142 -> 224 u/s) */
  function fireEnemyWeapon(e){
    const lv = LEVELS[S.level] || LEVELS[0];
    const sp = lv.shotSpd;
    const dx = S.px - e.x, dy = S.py - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const baseAng = Math.atan2(dy, dx);

    switch (e.weapon){
      case 'double':
        eshots.push({ x: e.x - 4, y: e.y - 6, vx: ux * sp, vy: uy * sp, kind: 'std' });
        eshots.push({ x: e.x + 4, y: e.y - 6, vx: ux * sp, vy: uy * sp, kind: 'std' });
        sfx.enemyGun();
        break;
      case 'twin':
        eshots.push({ x: e.x, y: e.y - 6, vx: ux * sp * 1.06, vy: uy * sp * 1.06, kind: 'std' });
        eshots.push({ x: e.x, y: e.y - 12, vx: ux * sp * 0.90, vy: uy * sp * 0.90, kind: 'std' });
        sfx.enemyGun();
        break;
      case 'flank2':
        for (const off of [-0.24, 0.24]){
          const a = baseAng + off;
          eshots.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, kind: 'std' });
        }
        sfx.enemyGun();
        break;
      case 'spread3':
        for (const off of [-0.26, 0, 0.26]){
          const a = baseAng + off;
          eshots.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * sp * 0.94, vy: Math.sin(a) * sp * 0.94, kind: 'std' });
        }
        sfx.flak();
        break;
      case 'spread5':
        for (let k = -2; k <= 2; k++){
          const a = baseAng + k * 0.20;
          eshots.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * sp * 0.88, vy: Math.sin(a) * sp * 0.88, kind: 'std' });
        }
        sfx.flak();
        break;
      case 'flakSplit':
        eshots.push({ x: e.x, y: e.y - 6, vx: ux * sp * 0.82, vy: uy * sp * 0.82, kind: 'flak', splitT: 0.72 });
        sfx.flak();
        break;
      case 'mine':
        eshots.push({ x: e.x, y: e.y - 4, vx: 0, vy: -32, kind: 'mine', splitT: 1.55 });
        sfx.enemyGun();
        break;
      case 'dualHomer':
        fireHomer(e, -8);
        fireHomer(e, 8);
        eshots.push({ x: e.x, y: e.y - 6, vx: ux * sp, vy: uy * sp, kind: 'std' });
        break;
      default:
        eshots.push({ x: e.x, y: e.y - 6, vx: ux * sp, vy: uy * sp, kind: 'std' });
        sfx.enemyGun();
    }
  }

  function update(rawDt){
    if (S.hitStop > 0){
      S.hitStop = Math.max(0, S.hitStop - rawDt);
      if (S.shake > 0) S.shake = Math.max(0, S.shake - rawDt * 2.4);
      return;
    }

    let dt = rawDt;
    if (S.slowMo > 0){ S.slowMo = Math.max(0, S.slowMo - rawDt); dt = rawDt * 0.38; }

    S.t += dt;
    if (S.inv > 0) S.inv = Math.max(0, S.inv - dt);
    if (S.msgT > 0) S.msgT = Math.max(0, S.msgT - rawDt);
    if (S.waveBannerT > 0) S.waveBannerT = Math.max(0, S.waveBannerT - rawDt);
    if (S.dmgFlash > 0) S.dmgFlash = Math.max(0, S.dmgFlash - rawDt * 2.6);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - rawDt * 2.8);
    if (S.muzzleT > 0) S.muzzleT = Math.max(0, S.muzzleT - rawDt);

    if (S.dispScore < S.score){
      const diff = S.score - S.dispScore;
      S.dispScore = Math.min(S.score, S.dispScore + Math.max(1, Math.ceil(diff * Math.min(1, rawDt * 14))));
    } else { S.dispScore = S.score; }

    if (S.comboT > 0){ S.comboT -= dt; if (S.comboT <= 0){ S.combo = 0; S.comboT = 0; } }

    // Dynamic tactical camera zoom-out for multi-boss encounters
    const activeForCam = bosses.length;
    if (activeForCam <= 1) S.camZoomTarget = 1.0;
    else if (activeForCam === 2) S.camZoomTarget = 0.78;
    else if (activeForCam === 3) S.camZoomTarget = 0.68;
    else if (activeForCam === 4) S.camZoomTarget = 0.58;
    else S.camZoomTarget = Math.max(0.42, 0.55 - (activeForCam - 5) * 0.025);
    if (Math.abs(S.camZoom - S.camZoomTarget) > 0.0005){
      S.camZoom += (S.camZoomTarget - S.camZoom) * Math.min(1, rawDt * 2.4);
      camera.zoom = S.camZoom;
      camera.updateProjectionMatrix();
    } else if (S.camZoom !== S.camZoomTarget){
      S.camZoom = S.camZoomTarget;
      camera.zoom = S.camZoom;
      camera.updateProjectionMatrix();
    }
    const hW = halfW(), hH = halfH();

    // Sea + parallax scroll
    seaMap.offset.y += dt * 0.11;
    seaMap.offset.x += dt * 0.008;
    for (const p of seaProps){
      p.y -= p.spd * dt;
      if (p.y < -hH - p.h){ p.y = hH + p.h + Math.random() * 140; p.x = (Math.random() - 0.5) * (hW * 2 - 70); }
      p.mesh.position.set(p.x, -17.5, -p.y);
    }
    for (const cl of clouds){
      cl.y -= cl.spd * dt;
      if (cl.y < -hH - cl.h){ cl.y = hH + cl.h + Math.random() * 80; cl.x = (Math.random() - 0.5) * (hW * 2); }
      cl.mesh.position.set(cl.x, -8.5, -cl.y);
    }

    // Player move (plane-specific speed, control signs untouched!)
    const kAx = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0);
    const kAy = (keys.arrowup || keys.w ? 1 : 0) - (keys.arrowdown || keys.s ? 1 : 0);
    const ax = Math.max(-1, Math.min(1, kAx + padAx + touchAx));
    const ay = Math.max(-1, Math.min(1, kAy + padAy + touchAy));
    S.px += ax * activePlane.moveSpd * dt;
    S.py += ay * (activePlane.moveSpd * 0.80) * dt;
    S.px = Math.max(-hW + 16, Math.min(hW - 16, S.px));
    S.py = Math.max(-hH + 22, Math.min(hH - 42, S.py));

    // Multi-charge barrel roll recharge (1 or 2 charges per plane!)
    if (S.rollCharges < S.rollChargesMax){
      S.rollCd = Math.max(0, S.rollCd - dt);
      if (S.rollCd <= 0){
        S.rollCharges += 1;
        S.rollCd = S.rollCharges < S.rollChargesMax ? S.rollCdMax : 0;
      }
    }
    if (S.rollT > 0){
      S.rollT = Math.max(0, S.rollT - dt);
      const k = 1 - S.rollT / S.rollDur;
      S.spin = S.rollDir * k * Math.PI * 2;
      S.px += S.rollDir * 124 * dt;
      S.px = Math.max(-hW + 16, Math.min(hW - 16, S.px));
      if (Math.random() < 0.78){
        const vx = sprite(spkTex, 7, true);
        vx.material.color.setHex(0x63E0FF);
        vx.position.set(S.px + (Math.random()-0.5)*18, 2, -(S.py - 8));
        booms.push({ s: vx, life: 0.24, max: 0.24, baseSize: 7, grow: -4, isSpark: true, vx: -S.rollDir*24, vy: -70 });
      }
    } else { S.spin = 0; }

    // Banking (control signs untouched!)
    const bankTarget = ax * 0.7;
    S.bank += (bankTarget - S.bank) * Math.min(1, dt * 9);
    player.bank.rotation.z = S.bank + S.spin;
    const flameT = performance.now() * 0.001;
    for (let i = 0; i < flames.length; i++){
      const fl = flames[i], boost = ay > 0 ? 1.32 : (ay < 0 ? 0.72 : 1.0);
      updateMachAfterburner(fl, flameT + i * 0.4, (0.94 + Math.sin(flameT * 26 + i) * 0.08) * boost, ay > 0 ? 1.0 : 0.65, 0.96);
    }

    contrailT -= dt;
    if (contrailT <= 0 && S.phase === 'play'){
      contrailT = S.hp <= S.hpMax * 0.35 ? 0.06 : 0.13;
      if (S.hp <= S.hpMax * 0.35){
        addSmoke(S.px + (Math.random()-0.5)*8, S.py - 12, 13, 0.5, -45);
      } else if (Math.abs(S.bank) > 0.25 || ay > 0){
        for (const side of [-14, 14]){
          const s = sprite(smkTex, 5, true);
          s.material.color.setHex(0xCFE8FF); s.material.opacity = 0.26;
          s.position.set(S.px + side, 0.8, -(S.py - 6));
          booms.push({ s, life: 0.25, max: 0.25, baseSize: 5, grow: 3, isSmoke: true, vx: 0, vy: -52 });
        }
      }
    }

    // Signature [R] Special Ability countdown (all 7 vehicles!) & rotor animation
    if (S.stealthT > 0){
      S.stealthT -= dt;
      if (S.stealthT <= 0){
        const sp = activePlane.special || { name: 'SPECIAL', cd: 18 };
        S.stealthT = 0;
        S.stealthCd = S.isChopper ? (activePlane.stealthCd || 45.0) : (sp.cd || 18.0);
        S.waveBanner = sp.name + ' OFFLINE // ' + Math.round(S.stealthCd) + 'S CD';
        S.waveBannerT = 1.8;
      }
    } else if (S.stealthCd > 0){
      S.stealthCd = Math.max(0, S.stealthCd - dt);
    }
    if (S.isChopper && player && player.group){
      animateRotorcraft(player.group, dt, {
        rpm: ay > 0 ? 1.35 : 1.0,
        gunYaw: S.gunYaw,
        firing: S.muzzleT > 0 || S.autoFire
      });
      setStealthVisual(player.group, S.stealthT > 0, S.t);
    }

    if (S.mCool > 0) S.mCool -= dt;

    // Auto fire (starter speed = 50% RPM, +10% per firerate tier up to 100% max; Overdrive/Cobra boost ROF!)
    if (S.reviveT > 0){
      S.reviveT -= dt;
      if (player && player.group) player.group.visible = false;
      if (S.reviveT <= 0){
        S.reviveT = 0; S.hp = Math.round(S.hpMax * 0.75); S.inv = 3.0;
        if (player && player.group) player.group.visible = true;
        addRing(S.px, S.py, 42, 0x63E0FF);
        S.waveBanner = 'BACK IN FORMATION!'; S.waveBannerT = 1.6;
        sfx.pickup();
      }
    } else if (player && player.group){
      player.group.visible = true;
    }

    S.cool -= dt;
    if (S.autoFire && S.cool <= 0 && S.phase === 'play' && S.reviveT <= 0){
      const spId = activePlane.special ? activePlane.special.id : '';
      const rpmMult = (0.50 + 0.10 * (S.fireRateLv || 0)) * (S.stealthT > 0 && (spId === 'overdrive' || spId === 'cobra') ? 1.42 : 1.0);
      S.cool = activePlane.gunRate / rpmMult;
      firePlayerGuns();
    }

    // 2-Player Co-Op Wingman smooth interpolation, firing & 20 Hz state sync
    if (coop.enabled && coop.p2p){
      coop.sendAcc += dt;
      if (coop.sendAcc >= 0.05){
        coop.sendAcc = 0;
        coop.p2p.sendState({
          coop: 1, x: Math.round(S.px), y: Math.round(S.py), bank: +S.bank.toFixed(2),
          hp: Math.round(S.hp), hpMax: S.hpMax,
          alive: S.reviveT <= 0 && S.lives > 0 && S.phase === 'play',
          firing: S.autoFire && S.phase === 'play' && S.reviveT <= 0,
          stealth: S.stealthT > 0, plane: S.planeId, cs: coop.myCallsign, score: S.score
        });
      }
      if (coop.wing){
        const w = coop.wing;
        const bl = 1 - Math.exp(-14 * dt);
        w.x = THREE.MathUtils.lerp(w.x, w.tx, bl);
        w.y = THREE.MathUtils.lerp(w.y, w.ty, bl);
        w.bank = THREE.MathUtils.lerp(w.bank, w.tb, 1 - Math.exp(-10 * dt));
        if (w.rig && w.rig.group){
          w.rig.group.visible = !!w.alive;
          w.rig.group.position.set(w.x, 3, -w.y);
          w.rig.bank.rotation.z = w.bank;
          if (w.spec && w.spec.isChopper){
            animateRotorcraft(w.rig.group, dt, { rpm: 1.15, firing: w.firing });
            setStealthVisual(w.rig.group, !!w.stealth, S.t);
          }
        }
        if (w.alive && w.firing && S.phase === 'play'){
          w.fireAcc += dt;
          if (w.fireAcc >= 0.14){
            w.fireAcc = 0;
            pshots.push({ x: w.x - 6, y: w.y + 10, vx: 0, vy: 280, dmg: 0.9, heavy: false });
            pshots.push({ x: w.x + 6, y: w.y + 10, vx: 0, vy: 280, dmg: 0.9, heavy: false });
          }
        }
      }
    }

    // Player bullets
    for (let i = pshots.length - 1; i >= 0; i--){
      const b = pshots[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > hH + 14 || Math.abs(b.x) > hW + 20) dropShot(pshots, i);
    }

    // Enemy homing missiles
    const lv = LEVELS[S.level] || LEVELS[0];
    const homerSpd = Math.min(200, lv.shotSpd * 0.96);
    for (let i = homers.length - 1; i >= 0; i--){
      const h = homers[i];
      h.t += dt;
      if (h.t < HOMER_LOCK){
        const dx = S.px - h.x, dy = S.py - h.y;
        let da = Math.atan2(dx, dy) - Math.atan2(h.vx, h.vy);
        while (da > Math.PI) da -= Math.PI*2; while (da < -Math.PI) da += Math.PI*2;
        const a = Math.atan2(h.vx, h.vy) + Math.max(-2.6*dt, Math.min(2.6*dt, da));
        h.vx = Math.sin(a) * homerSpd; h.vy = Math.cos(a) * homerSpd;
      }
      h.x += h.vx * dt; h.y += h.vy * dt;
      if (h.s){ h.s.position.set(h.x, 2, -h.y); h.s.material.rotation = -Math.atan2(h.vx, h.vy); }
      if (h.fl){ h.fl.position.set(h.x - h.vx * 0.06, 2.2, -(h.y - h.vy * 0.06)); const sc = 9 + Math.random()*5; h.fl.scale.set(sc, sc, 1); }
      if (Math.random() < 0.62) addSmoke(h.x, h.y + 4, 8, 0.28, 12);
      if (S.inv <= 0 && S.rollT <= 0 && S.phase === 'play' && Math.abs(h.x - S.px) < 11 && Math.abs(h.y - S.py) < 11){
        damagePlayer(26);
        if (h.s){ scene.remove(h.s); h.s.material.dispose(); }
        if (h.fl){ scene.remove(h.fl); h.fl.material.dispose(); }
        homers.splice(i, 1); continue;
      }
      if (h.t > 3.8 || Math.abs(h.x) > hW + 40 || h.y < -hH - 40){
        if (h.s){ scene.remove(h.s); h.s.material.dispose(); }
        if (h.fl){ scene.remove(h.fl); h.fl.material.dispose(); }
        homers.splice(i, 1);
      }
    }

    // Player homing AOE missiles
    const mslDirectDmg = +((5 + S.mslLv) * (S.stealthT > 0 ? 1.25 : 1.0)).toFixed(2);
    for (let i = missiles.length - 1; i >= 0; i--){
      const m = missiles[i];
      m.t += dt;
      let best = (S.lock && enemies.indexOf(S.lock) >= 0) ? S.lock : null;
      if (!best){
        let bd = 1e9;
        for (const e of enemies){
          const d = Math.hypot(e.x - m.x, e.y - m.y);
          if (d < bd){ bd = d; best = e; }
        }
      }
      let tx = best ? best.x : null;
      let ty = best ? best.y : null;
      if (tx === null && bosses.length){
        let bBest = null, bd = 1e9;
        for (const bo of bosses){
          if (bo.dying > 0) continue;
          const d = Math.hypot(bo.mesh.position.x - m.x, -bo.mesh.position.z - m.y);
          if (d < bd){ bd = d; bBest = bo; }
        }
        if (bBest){ tx = bBest.mesh.position.x; ty = -bBest.mesh.position.z; }
      }
      if (tx !== null){
        let da = Math.atan2(tx - m.x, ty - m.y) - Math.atan2(m.vx, m.vy);
        while (da > Math.PI) da -= Math.PI*2; while (da < -Math.PI) da += Math.PI*2;
        const a = Math.atan2(m.vx, m.vy) + Math.max(-3.8*dt, Math.min(3.8*dt, da));
        m.vx = Math.sin(a) * 215; m.vy = Math.cos(a) * 215;
      }
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.s){ m.s.position.set(m.x, 2, -m.y); m.s.material.rotation = -Math.atan2(m.vx, m.vy); }
      if (m.fl){ m.fl.position.set(m.x - m.vx * 0.055, 2.2, -(m.y - m.vy * 0.055)); const sc = 11 + Math.random()*6; m.fl.scale.set(sc, sc, 1); }
      if (Math.random() < 0.80) addSmoke(m.x, m.y - 6, 10, 0.36, -24);
      let done = m.t > 3.8;
      if (!done){
        for (let j = enemies.length - 1; j >= 0; j--){
          const e = enemies[j];
          if (Math.abs(m.x - e.x) < 16 && Math.abs(m.y - e.y) < 16){
            e.hp -= mslDirectDmg; e.hitT = 0.06; S.shotsHit += 1;
            addNum(e.x, e.y + 8, String(mslDirectDmg), '#FFB347');
            if (e.hp <= 0) killEnemy(j);
            detonateMissile(m.x, m.y);
            done = true; break;
          }
        }
      }
      if (!done && bosses.length){
        for (const bo of bosses){
          if (bo.dying > 0) continue;
          // Check destroyable wing turrets first
          if (bo.turrets && bo.turrets.length){
            for (const wt of bo.turrets){
              if (!wt.alive) continue;
              const tp = bossTurretPos(wt, bo);
              if (Math.hypot(m.x - tp.x, m.y - tp.y) < 18){
                const bdmg = mslDirectDmg + 2;
                damageBossTurret(bo, wt, bdmg);
                S.score += bdmg; S.shotsHit += 1;
                detonateMissile(m.x, m.y);
                addNum(tp.x, tp.y + 8, String(bdmg), '#FFB347');
                done = true; break;
              }
            }
          }
          if (done) break;
          if (((m.x - bo.mesh.position.x)/74)**2 + ((m.y + bo.mesh.position.z)/44)**2 < 1){
            const bdmg = mslDirectDmg + 1;
            S.score += bdmg; S.shotsHit += 1;
            detonateMissile(m.x, m.y);
            addNum(m.x, m.y + 8, String(bdmg), '#FFB347');
            damageBossHull(bo, bdmg);
            done = true; break;
          }
        }
      }
      if (done || m.y > hH + 24){
        if (m.s){ scene.remove(m.s); m.s.material.dispose(); }
        if (m.fl){ scene.remove(m.fl); m.fl.material.dispose(); }
        missiles.splice(i, 1);
      }
    }

    // Floating pickups (Missile Pods + Elite Health Repair Packs)
    for (let i = drops.length - 1; i >= 0; i--){
      const d = drops[i];
      d.t += dt;
      const dx = S.px - d.x, dy = S.py - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 82){ d.x += (dx/dist)*112*dt; d.y += (dy/dist)*112*dt; }
      else { d.y -= 26*dt; }
      const bob = Math.sin(d.t * 4 + (d.phase || 0)) * 1.5;
      if (d.s){ d.s.position.set(d.x, 2 + bob, -d.y); d.s.material.rotation = Math.sin(d.t*2.5)*0.12; }
      if (d.glow){
        d.glow.position.set(d.x, 1, -d.y);
        const sc = 30 + Math.sin(d.t*6 + (d.phase||0)) * 5;
        d.glow.scale.set(sc, sc, 1);
        d.glow.material.opacity = 0.35 + Math.sin(d.t*5 + (d.phase||0))*0.18;
      }
      if (dist < 16){
        if (d.kind === 'health'){
          const heal = 35;
          S.hp = Math.min(S.hpMax, S.hp + heal);
          addRing(d.x, d.y, 28, 0x6CE08A);
          addNum(d.x, d.y + 10, '+' + heal + ' HULL', '#6CE08A', 1);
          sfx.pickup();
        } else {
          S.missiles = Math.min(S.mslCap, S.missiles + 1);
          addRing(d.x, d.y, 24, 0x63E0FF);
          addNum(d.x, d.y + 10, '+1 MSL', '#63E0FF', 1);
          sfx.pickup();
          comms.say('missile', { index: 1 });
        }
        if (d.s){ scene.remove(d.s); d.s.material.dispose(); }
        if (d.glow){ scene.remove(d.glow); d.glow.material.dispose(); }
        drops.splice(i, 1);
      } else if (d.y < -hH - 24){
        if (d.s){ scene.remove(d.s); d.s.material.dispose(); }
        if (d.glow){ scene.remove(d.glow); d.glow.material.dispose(); }
        drops.splice(i, 1);
      }
    }

    // Enemy bullets (including splitting flak shells and pulsing air-mines!)
    for (let i = eshots.length - 1; i >= 0; i--){
      const b = eshots[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.splitT != null){
        b.splitT -= dt;
        if (b.splitT <= 0){
          const bx = b.x, by = b.y, sp2 = lv.shotSpd * 0.78;
          dropShot(eshots, i);
          addSparks(bx, by, 5, 80);
          for (let k = 0; k < 4; k++){
            const a = (k / 4) * Math.PI * 2 + 0.785;
            eshots.push({ x: bx, y: by, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, kind: 'std' });
          }
          continue;
        }
      }
      if (b.y < -hH - 18 || b.y > hH + 28 || Math.abs(b.x) > hW + 28) dropShot(eshots, i);
    }

    // Enemies
    for (let i = enemies.length - 1; i >= 0; i--){
      const e = enemies[i];
      e.t += dt;
      if (e.hitT > 0){ e.hitT -= rawDt; flashMesh(e.mesh, e.hitT > 0); }
      const prevX = e.x;
      switch (e.motion){
        case 'sine': e.y -= e.spd*dt; e.x = e.x0 + Math.sin(e.t*1.9 + e.ph)*e.amp + e.vx*e.t; break;
        case 'zigzag': e.y -= e.spd*dt; e.zt += dt; e.x += (Math.floor(e.zt/0.42)%2 ? 1 : -1)*e.zig*dt; break;
        case 'dash': e.y -= (e.t < 0.85 ? e.spd*0.32 : e.spd*2.25)*dt; e.x += e.vx*dt; break;
        case 'hover':
          if (e.y > e.holdY) e.y -= e.spd*dt;
          else { e.hoverT += dt; e.x += Math.sin(e.hoverT*1.5)*26*dt + e.vx*dt; if (e.hoverT > 5.0) e.y -= e.spd*1.7*dt; }
          break;
        default: e.x += e.vx*dt; e.y -= e.spd*dt;
      }
      const dxFrame = (e.x - prevX) / Math.max(0.004, dt);
      e.mesh.position.set(e.x, 1.5, -e.y);
      e.mesh.rotation.z = Math.max(-0.45, Math.min(0.45, -dxFrame * 0.005));
      if (e.shadow) e.shadow.position.set(e.x + 10, -14, -e.y + 10);
      if (e.y < -hH - 34){ removeEnemy(i); continue; }

      if (e.missileEvery && e.weapon === 'homer'){
        e.missileT -= dt;
        if (e.missileT <= 0 && e.y > -60 && e.y < VIEW_H/2){
          e.missileT = e.missileEvery * (0.85 + Math.random()*0.4);
          fireHomer(e, 0);
        }
      } else if (e.fireEvery){
        e.fireT -= dt;
        if (e.fireT <= 0 && e.y > -45 && e.y < VIEW_H/2 - 6){
          e.fireT = e.fireEvery * (0.8 + Math.random()*0.45);
          fireEnemyWeapon(e);
        }
      }
    }

    // Multi-boss encounter loop (chained 50%-HP reinforcements up to Tier 20!)
    if (bosses.length > 0){
      const liveBosses = bosses.filter(bo => bo.dying <= 0);
      const liveCount = Math.max(1, liveBosses.length);
      let anyArrived = false;
      let anyEnraged = false;

      for (let bi = bosses.length - 1; bi >= 0; bi--){
        const bo = bosses[bi];
        const b = bo.mesh;
        bo.t += dt;
        if (b.userData && b.userData.props){
          for (const pr of b.userData.props) pr.rotation.z += dt * 44;
        }

        if (bo.dying > 0){
          bo.dying -= rawDt;
          b.position.x += (Math.random() - 0.5) * 4;
          b.rotation.z = Math.sin(bo.t * 18) * 0.14;
          if (Math.random() < 0.42){
            boom(b.position.x + (Math.random()-0.5)*110, -b.position.z + (Math.random()-0.5)*55, 34 + Math.random()*28, Math.random() > 0.35);
            addShake(0.6);
          }
          if (bo.dying <= 0){
            const bx = b.position.x, by = -b.position.z;
            boom(bx, by, 98); boom(bx - 32, by + 12, 62, true); boom(bx + 32, by - 10, 62, true);
            addSparks(bx, by, 28, 175); addShake(1.3);
            if (bo.mesh) scene.remove(bo.mesh);
            if (bo.shadow) scene.remove(bo.shadow);
            bosses.splice(bi, 1);
            S.bossDefeated += 1;
            assignBossSlots();
            if (bosses.length === 0){
              if (S.bossSpawned < S.bossTotal){
                // Safety fallback: ensure all Tier bosses appear
                spawnNextBoss(false);
              } else {
                S.stagesCleared += 1;
                S.phase = 'clear'; S.endT = 2.8; S.camZoomTarget = 1.0;
                S.msg = (S.level >= LEVELS.length - 1) ? 'CITADEL DESTROYED!' : 'FLAGSHIP DOWN';
                S.msgSub = (S.tier > 1 ? ('LVL ' + String(S.tier).padStart(2, '0') + ' · ') : '') + 'STAGE ' + (S.level + 1) + ' / 10 COMPLETE';
                S.msgKind = 'clear'; S.msgT = 3.0;
                sfx.clear();
              }
            }
          }
          continue;
        }

        // Live boss update
        checkBossReinforce(bo);
        if (bo.hitT > 0){ bo.hitT -= rawDt; flashMesh(b, bo.hitT > 0); }

        // Unique per-boss telegraphed signature attack state machine
        let overrideMove = false;
        if (bo.sigState !== 'idle'){
          overrideMove = updateBossSpecial(bo, dt, lv, hW, hH, liveCount);
        } else if (b.position.z > -(bo.homeY + 34)){
          bo.sigCd -= dt;
          const anyOtherSig = liveBosses.some(o => o !== bo && o.sigState !== 'idle');
          if (bo.sigCd <= 0 && !anyOtherSig){
            startBossSpecial(bo, hW, hH);
          }
        }

        if (!overrideMove){
          const swayAmp = liveCount === 1 ? 52 : (liveCount === 2 ? 26 : 18);
          const targetX = bo.homeX + Math.sin(bo.t * (0.55 + S.level * 0.03) + bo.phaseOff) * swayAmp;
          const targetZ = -bo.homeY + Math.sin(bo.t * 0.9 + bo.phaseOff) * 6.5;
          const prevBx = b.position.x;
          b.position.x += (targetX - b.position.x) * Math.min(1, dt * (liveCount === 1 && bo.t > 1.2 ? 6.0 : 2.6));
          b.position.z += (targetZ - b.position.z) * Math.min(1, dt * 2.6);
          b.rotation.z = Math.max(-0.14, Math.min(0.14, -(b.position.x - prevBx) / Math.max(0.01, dt) * 0.0022));
          if (bo.shadow) bo.shadow.position.set(b.position.x + 16, -15, b.position.z + 18);
        }
        if (b.position.z > -(bo.homeY + 34)) anyArrived = true;
        if (bo.phase >= 1) anyEnraged = true;

        if (bo.phase >= 1 && b.userData.enginePos && Math.random() < 0.32){
          const ep = b.userData.enginePos[Math.floor(Math.random() * b.userData.enginePos.length)];
          addSmoke(b.position.x - ep.x * 0.72, -(b.position.z - ep.z * 0.72), 14, 0.55, 22);
        }

        // Destroyed wing turret smoke trails + live turret hit-flash
        if (bo.turrets && bo.turrets.length){
          for (const wt of bo.turrets){
            if (!wt.alive){
              if (Math.random() < 0.28){
                const tp = bossTurretPos(wt, bo);
                addSmoke(tp.x + (Math.random()-0.5)*5, tp.y, 12, 0.52, 20);
              }
            } else if (wt.hitT > 0){
              wt.hitT -= rawDt;
              if (wt.tMat){
                wt.tMat.emissive.setHex(wt.hitT > 0 ? 0xFFD08A : 0x000000);
                wt.tMat.emissiveIntensity = wt.hitT > 0 ? 0.55 : 0;
              }
            }
          }
        }

        // Telegraphed boss volley (paused cleanly while executing signature special!)
        const multiPace = 1 + (liveCount - 1) * 0.34;
        const rate = Math.max(0.75, (bo.phase === 0 ? 1.40 : 0.92) - S.level * 0.03) * multiPace;
        if (bo.sigState !== 'idle'){
          bo.windup = 0;
        } else if (bo.windup > 0){
          bo.windup -= dt;
          const pulse = 0.5 + 0.5 * Math.sin(bo.windup * 36);
          if (b.userData.turretFlashes){
            for (const fl of b.userData.turretFlashes){
              const deadWt = bo.turrets && bo.turrets.find(w => w.flash === fl && !w.alive);
              if (deadWt){ fl.visible = false; continue; }
              fl.visible = true; fl.material.opacity = 0.45 + pulse * 0.55; fl.scale.setScalar(0.8 + pulse * 0.65);
            }
          }
          if (bo.windup <= 0){
            if (b.userData.turretFlashes) for (const fl of b.userData.turretFlashes) fl.visible = false;
            bo.fireT = rate;
            const bx = b.position.x, by = -b.position.z;
            const bSpd = lv.shotSpd * 0.96;
            const deadTurrets = bo.turrets ? bo.turrets.filter(w => !w.alive).length : 0;
            const fanHalf = (S.level >= 2 && liveCount <= 3) ? 2 : 1;
            const baseA = Math.atan2(S.py - by, S.px - bx);
            for (let k = -fanHalf; k <= fanHalf; k++){
              const a = baseA + k * 0.21;
              eshots.push({ x: bx, y: by - 10, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, kind: 'std' });
            }
            // Live wing turrets fire twin flank salvos (silenced when destroyed!)
            if (bo.turrets && bo.turrets.length){
              for (const wt of bo.turrets){
                if (!wt.alive) continue;
                const tp = bossTurretPos(wt, bo);
                const ta = Math.atan2(S.py - tp.y, S.px - tp.x);
                const offs = liveCount > 2 ? [0] : [-0.14, 0.14];
                for (const off of offs){
                  eshots.push({ x: tp.x, y: tp.y - 6, vx: Math.cos(ta + off) * bSpd * 0.92, vy: Math.sin(ta + off) * bSpd * 0.92, kind: 'std' });
                }
              }
            }
            if (bo.phase >= 1){
              const baseRing = liveCount > 2 ? 5 : (S.level >= 6 ? 10 : 8);
              const ringCount = Math.max(4, baseRing - deadTurrets * 2);
              const ringSpd = lv.shotSpd * 0.64;
              for (let k = 0; k < ringCount; k++){
                const a = (k / ringCount) * Math.PI * 2 + bo.t;
                eshots.push({ x: bx, y: by, vx: Math.cos(a) * ringSpd, vy: Math.sin(a) * ringSpd, kind: 'flak' });
              }
              if (S.level >= 5 && (liveCount <= 2 || bo.idx === 1)) fireHomer({ x: bx, y: by - 8 }, 0);
            }
            sfx.flak(); addShake(0.20);
            const mf = sprite(mzlTex, 36, true);
            mf.position.set(bx, 6, -by + 12);
            booms.push({ s: mf, life: 0.12, max: 0.12, baseSize: 30, grow: 14, isRing: true });
          }
        } else {
          bo.fireT -= dt;
          if (bo.fireT <= 0 && b.position.z > -(bo.homeY + 34)){ bo.windup = 0.60; sfx.telegraph(); }
        }

        if (bo.hp <= bo.maxHp * 0.5 && bo.phase === 0){
          bo.phase = 1;
          if (S.bossTotal === 1){
            S.msg = 'ENRAGED // FULL SALVO';
            S.msgSub = bo.name;
            S.msgKind = 'warn'; S.msgT = 2.4;
            sfx.bossWarn(); addShake(0.55);
            comms.say('enraged', { force: true, prio: 2 });
          }
        }
      }

      // Boss Escort Swarms (Stages 4-10, capped cleanly)
      if (lv.swarm && anyArrived && bosses.length > 0){
        S.bossSwarmT -= dt;
        if (S.bossSwarmT <= 0 && enemies.length < 5){
          S.bossSwarmT = lv.swarm.every * (anyEnraged ? 0.80 : 1.0);
          const cnt = lv.swarm.n;
          for (let si = 0; si < cnt; si++){
            const sx = (si - (cnt - 1) / 2) * 70;
            spawnEnemy(lv.swarm.kind, sx, hH + 16 + Math.abs(sx) * 0.15, {
              speed: 90 * lv.speed, motion: si % 2 === 0 ? 'sine' : 'straight', amp: 24
            });
          }
          comms.say('incoming');
        }
      }
      syncBossState();
    }
    if (bossHazards.length > 0) updateBossHazards(dt, lv);

    // Collisions: player shots vs enemies & multi-bosses
    for (let i = pshots.length - 1; i >= 0; i--){
      const b = pshots[i];
      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--){
        const e = enemies[j];
        const rad = e.elite ? 18 : 13;
        if (Math.abs(b.x - e.x) < rad && Math.abs(b.y - e.y) < rad){
          const dmg = b.dmg || 1;
          e.hp -= dmg; e.hitT = 0.05; hit = true; S.shotsHit += 1;
          addNum(b.x, b.y + 6, dmg > 1.05 ? dmg.toFixed(1) : '1', b.heavy ? '#63E0FF' : '#FFE89E', 1);
          if (e.hp <= 0) killEnemy(j);
          else { addSparks(b.x, b.y, 3, 65); sfx.hit(); }
          break;
        }
      }
      if (!hit && bosses.length){
        for (const bo of bosses){
          if (bo.dying > 0) continue;
          if (((b.x - bo.mesh.position.x)/74)**2 + ((b.y + bo.mesh.position.z)/44)**2 < 1){
            const dmg = b.dmg || 1;
            // Route wing-aligned shots to the live wing turret first so players can knock them out cleanly!
            let hitWT = null;
            if (bo.turrets && bo.turrets.length){
              for (const wt of bo.turrets){
                if (!wt.alive) continue;
                const tp = bossTurretPos(wt, bo);
                if (Math.abs(b.x - tp.x) < 22){ hitWT = wt; break; }
              }
            }
            if (hitWT){
              damageBossTurret(bo, hitWT, dmg);
              hit = true; S.score += 6; S.shotsHit += 1;
              addNum(b.x, b.y + 6, dmg > 1.05 ? dmg.toFixed(1) : '1', '#FFB347', 1);
              addSparks(b.x, b.y, 3, 75); sfx.hit();
            } else {
              hit = true; S.score += 5; S.shotsHit += 1;
              addNum(b.x, b.y + 6, dmg > 1.05 ? dmg.toFixed(1) : '1', b.heavy ? '#63E0FF' : '#FFE89E', 1);
              addSparks(b.x, b.y, 3, 70); sfx.hit();
              damageBossHull(bo, dmg);
            }
            break;
          }
        }
      }
      if (hit) dropShot(pshots, i);
    }

    // Enemy shots & bodies vs player
    if (S.inv <= 0 && S.rollT <= 0 && S.phase === 'play'){
      for (let i = eshots.length - 1; i >= 0; i--){
        const b = eshots[i];
        if (Math.abs(b.x - S.px) < 7 && Math.abs(b.y - S.py) < 7){
          dropShot(eshots, i); damagePlayer(20); break;
        }
      }
      for (const e of enemies){
        const r = e.elite ? 16 : 12;
        if (Math.abs(e.x - S.px) < r && Math.abs(e.y - S.py) < r){ damagePlayer(34); break; }
      }
    }

    for (let i = nums.length - 1; i >= 0; i--){ nums[i].t += rawDt; if (nums[i].t > 0.78) nums.splice(i, 1); }

    for (let i = booms.length - 1; i >= 0; i--){
      const b = booms[i];
      b.life -= dt;
      const k = Math.min(1, 1 - b.life / b.max);
      if (b.isFrame){
        const fi = Math.min(boomFrames.length - 1, Math.floor(k * boomFrames.length));
        if (b.s.material.map !== boomFrames[fi]){ b.s.material.map = boomFrames[fi]; b.s.material.needsUpdate = true; }
        b.s.scale.setScalar(b.baseSize + k * b.grow);
        b.s.material.opacity = k < 0.75 ? 1 : (1 - (k - 0.75) / 0.25);
      } else if (b.isRing){
        b.s.scale.setScalar(b.baseSize + k * b.grow);
        b.s.material.opacity = (1 - k) * 0.9;
      } else if (b.isSpark){
        b.s.position.x += b.vx * dt; b.s.position.z -= b.vy * dt;
        b.vx *= Math.pow(0.2, dt); b.vy *= Math.pow(0.2, dt);
        b.s.scale.setScalar(Math.max(1.5, b.baseSize + k * b.grow));
        b.s.material.opacity = 1 - k;
      } else if (b.isWreck){
        b.s.position.x += b.vx * dt; b.s.position.z -= b.vy * dt;
        b.s.material.rotation += (b.spin || 6) * dt;
        b.s.scale.setScalar(Math.max(2, b.baseSize + k * b.grow));
        b.s.material.opacity = k < 0.7 ? 1 : (1 - (k - 0.7) / 0.3);
        if (Math.random() < 0.25) addSmoke(b.s.position.x, -b.s.position.z, 6, 0.25, -10);
      } else if (b.isSmoke){
        b.s.position.x += (b.vx || 0) * dt; b.s.position.z -= (b.vy || -18) * dt;
        b.s.scale.setScalar(b.baseSize + k * b.grow);
        b.s.material.opacity = (1 - k) * 0.52;
      }
      if (b.life <= 0){ scene.remove(b.s); b.s.material.dispose(); booms.splice(i, 1); }
    }

    if (S.phase === 'play'){
      while (S.waveIdx < PLAN.length && PLAN[S.waveIdx].t <= S.t){
        const idx = S.waveIdx++, w = PLAN[idx];
        if (w.kind === 'boss') spawnBoss();
        else fireWave(w, idx + 1);
      }
    }
    if (S.phase === 'clear'){
      S.endT -= rawDt;
      if (S.endT <= 0){
        if (S.level < LEVELS.length - 1){
          S.lives = Math.min(3, S.lives + 1);
          S.hp = S.hpMax;
          startLevel(S.level + 1);
        } else {
          S.win = true;
          if (opts.onEnd){ opts.onEnd(getSummary(true)); S.phase = 'done'; }
        }
      }
    } else if (S.phase === 'over'){
      S.endT -= rawDt;
      if (S.endT <= 0 && opts.onEnd){ opts.onEnd(getSummary(false)); S.phase = 'done'; }
    }
  }

  function getSummary(win){
    const acc = S.shotsFired > 0 ? Math.min(100, Math.round((S.shotsHit / S.shotsFired) * 100)) : 0;
    return {
      score: S.score, win: !!win, level: S.level + 1, tier: S.tier || 1,
      startStage: S.startStage || 1, stagesCleared: S.stagesCleared || 0,
      plane: S.planeName,
      kills: S.kills, bosses: S.bossesDown, maxCombo: S.maxCombo,
      accuracy: acc, bestWave: Math.min(20, S.bestWave),
      coop: coop.enabled,
      wingmanName: coop.wing ? coop.wing.callsign : ''
    };
  }

  function barrelRoll(dirOverride){
    if (!S.on || S.paused || S.phase !== 'play') return;
    if (S.rollCharges <= 0 || S.rollT > 0) return;
    const left = !!(keys.arrowleft || keys.a);
    const right = !!(keys.arrowright || keys.d);
    S.rollDir = dirOverride || (right && !left ? 1 : (left && !right ? -1 : (S.px < 0 ? 1 : -1)));
    S.rollT = S.rollDur;
    S.rollCharges -= 1;
    if (S.rollCd <= 0) S.rollCd = S.rollCdMax;
    sfx.roll();
    comms.say('roll');
  }

  function bestTarget(){
    let best = null, bd = 1e9;
    for (const e of enemies){
      if (e.y < S.py) continue;
      const d = Math.hypot(e.x - S.px, e.y - S.py);
      if (d < bd){ bd = d; best = e; }
    }
    return best;
  }

  function toggleLock(){
    if (!S.on || S.paused) return;
    if (S.lock && enemies.indexOf(S.lock) >= 0){ S.lock = null; sfx.lock(); return; }
    S.lock = bestTarget();
    sfx.lock();
  }

  function triggerStealth(){
    if (!S.on || S.paused || S.phase !== 'play') return false;
    if (S.stealthT > 0 || S.stealthCd > 0) return false;
    const sp = activePlane.special || { id: 'overdrive', name: 'OVERDRIVE CORE', dur: 6.5, cd: 16, hex: 0xFFB347 };
    S.stealthT = S.isChopper ? (activePlane.stealthDur || 8.0) : (sp.dur || 6.0);
    addRing(S.px, S.py, 42, sp.hex || 0xC46BFF);
    if (sp.id === 'overdrive'){
      S.hp = Math.min(S.hpMax, S.hp + 20);
      S.rollCharges = S.rollChargesMax; S.rollCd = 0;
    } else if (sp.id === 'blink'){
      S.inv = Math.max(S.inv || 0, 1.4);
      for (let i = eshots.length - 1; i >= 0; i--){
        if (Math.hypot(eshots[i].x - S.px, eshots[i].y - S.py) < 90){
          dropShot(eshots, i);
        }
      }
    } else if (sp.id === 'aegis'){
      S.hp = Math.min(S.hpMax, S.hp + 25);
    } else if (sp.id === 'salvo'){
      S.missiles = Math.min(S.mslCap, S.missiles + 2);
      S.mCool = 0;
      fireMissile();
    } else if (sp.id === 'flak'){
      S.hp = Math.min(S.hpMax, S.hp + 20);
      for (let i = eshots.length - 1; i >= 0; i--){
        if (Math.hypot(eshots[i].x - S.px, eshots[i].y - S.py) < 155){
          dropShot(eshots, i);
        }
      }
      for (const e of enemies){
        if (Math.hypot(e.x - S.px, e.y - S.py) < 165) e.hp -= 8;
      }
      sfx.flak();
    } else if (sp.id === 'emp'){
      S.inv = Math.max(S.inv || 0, 1.0);
      for (let i = eshots.length - 1; i >= 0; i--){
        if (Math.hypot(eshots[i].x - S.px, eshots[i].y - S.py) < 185){
          dropShot(eshots, i);
        }
      }
      for (const e of enemies){ e.hp -= 6; }
    } else if (sp.id === 'swarm'){
      S.missiles = Math.min(S.mslCap, S.missiles + 2);
      S.mCool = 0; fireMissile();
      S.mCool = 0; fireMissile();
    }
    if (coop.enabled && coop.p2p) coop.p2p.sendEvent('coopSpec', { x: Math.round(S.px), y: Math.round(S.py), hex: sp.hex || 0x63E0FF });
    S.waveBanner = sp.name + ' ACTIVE // ' + Math.round(S.stealthT) + 'S';
    S.waveBannerT = 2.0;
    sfx.lock();
    return true;
  }

  function fireMissile(){
    if (!S.on || S.paused || S.phase !== 'play') return;
    if (S.missiles <= 0 || S.mCool > 0) return;
    S.missiles -= 1;
    S.mCool = S.isChopper ? 0.22 : 0.34;
    // Lv 2+ fires a twin homing salvo for the cost of 1 rack slot when locked!
    const twin = S.mslLv >= 2 && (S.lock || S.boss);
    let offsets;
    if (twin){
      offsets = S.isChopper ? [-13, 13] : [-10, 10];
    } else if (S.isChopper){
      S.mslSide = -S.mslSide;
      offsets = [S.mslSide * 13];
    } else {
      offsets = [0];
    }
    for (const ox of offsets){
      S.shotsFired += 1;
      const s = sprite(rocketSpriteTex, 24, false);
      s.scale.set(12, 28, 1);
      const fl = sprite(mzlTex, 14, true);
      fl.material.color.setHex(0xFFB347);
      missiles.push({ x: S.px + ox, y: S.py + 10, vx: ox * 4, vy: 205, s, fl, t: 0 });
    }
    sfx.rocket();
    if (coop.enabled && coop.p2p) coop.p2p.sendEvent('coopMsl', { x: Math.round(S.px), y: Math.round(S.py) });
    comms.say('missile', { index: 0 });
  }

  const HOMER_LOCK = 1.15;
  function fireHomer(e, xOff){
    const s = sprite(homerSpriteTex, 22, false);
    s.scale.set(11, 26, 1);
    const fl = sprite(mzlTex, 11, true);
    fl.material.color.setHex(0xFF6040);
    const lv = LEVELS[S.level] || LEVELS[0];
    const sp = Math.min(200, lv.shotSpd * 0.96);
    const ox = e.x + (xOff || 0), oy = e.y - 6;
    const dx = S.px - ox, dy = S.py - oy, d = Math.hypot(dx, dy) || 1;
    homers.push({ x: ox, y: oy, vx: dx/d*sp, vy: dy/d*sp, t: 0, s, fl });
    sfx.rocket();
  }

  function spawnDrop(x, y, kind){
    const isHeal = kind === 'health';
    const glow = sprite(ringTex, 32, true);
    glow.material.color.setHex(isHeal ? 0x6CE08A : 0x63E0FF);
    glow.material.opacity = 0.52;
    const s = sprite(isHeal ? healTex : pickupTex, 24, false);
    drops.push({ x, y, kind: isHeal ? 'health' : 'missile', s, glow, t: Math.random()*3, phase: Math.random()*6.28 });
  }

  function damagePlayer(amount){
    if (S.inv > 0 || S.rollT > 0 || S.reviveT > 0 || S.phase !== 'play') return;
    const dmg = S.stealthT > 0 ? Math.max(1, Math.round(amount * 0.5)) : amount; // 50% less damage during [R] Stealth!
    S.hp -= dmg; S.inv = 0.72; S.dmgFlash = 1.0; S.combo = 0; S.comboT = 0;
    addShake(0.55); addSparks(S.px, S.py, 7, 100); sfx.thud();
    if (S.hp <= 0) hitPlayer();
    else if (S.hp <= S.hpMax * 0.35){ sfx.lowHull(); comms.say('low_hp'); }
  }

  function hitPlayer(){
    S.hp = S.hpMax; S.lives -= 1; S.inv = 1.7; S.dmgFlash = 1.3; S.hitStop = 0.045;
    addShake(1.1); boom(S.px, S.py, 48); sfx.boom(220);
    if (S.lives <= 0){
      if (coop.enabled && coop.wing && coop.wing.alive){
        S.lives = 1;
        S.reviveT = 10.0;
        S.msg = 'WINGMAN COVERING!';
        S.msgSub = 'AUTO-REVIVING IN 10S';
        S.msgKind = 'info';
        S.msgT = 2.6;
        return;
      }
      S.phase = 'over'; S.endT = 2.6; S.win = false;
      S.msg = 'AIRFRAME DESTROYED'; S.msgSub = 'SORTIE TERMINATED'; S.msgKind = 'fail'; S.msgT = 3.0;
      comms.say('fail', { force: true, prio: 3 });
    } else {
      comms.say('death', { force: true, prio: 3 });
    }
  }

  function drawSprites(){
    for (const b of pshots){
      if (!b.s){
        b.s = sprite(b.heavy ? heavyShotTex : shotTex, 10, true);
        b.s.scale.set(b.heavy ? 7 : 6, b.heavy ? 20 : 18, 1);
        if (b.rot) b.s.material.rotation = -b.rot;
      }
      b.s.position.set(b.x, 2, -b.y);
    }
    for (const b of eshots){
      if (!b.s){
        const tex = b.kind === 'mine' ? eMineTex : (b.kind === 'flak' ? eFlakTex : eBulletTex);
        b.s = sprite(tex, b.kind === 'mine' ? 12 : (b.kind === 'flak' ? 11 : 9.5), false);
      }
      b.s.position.set(b.x, 2.2, -b.y);
    }
    player.group.position.set(S.px, 1.2, -S.py);
    const vis = S.rollT > 0 || !(S.inv > 0 && Math.floor(S.inv * 12) % 2 === 0);
    player.group.visible = vis && S.phase !== 'over';
    playerShadow.position.set(S.px + 12, -14, -S.py + 12);
    playerShadow.visible = player.group.visible;

    const showMuzzle = S.muzzleT > 0 && player.group.visible;
    muzzles[0].visible = muzzles[1].visible = showMuzzle;
    if (showMuzzle){
      const sc = 10 + Math.random() * 5;
      muzzles[0].position.set(S.px - 6, 2.5, -(S.py + 14));
      muzzles[1].position.set(S.px + 6, 2.5, -(S.py + 14));
      muzzles[0].scale.set(sc, sc, 1); muzzles[1].scale.set(sc, sc, 1);
    }

    if (S.shake > 0){
      const amp = S.shake * 7.5;
      camera.position.set(CAM_BASE_X + (Math.random()-0.5)*amp, CAM_BASE_Y, CAM_BASE_Z + (Math.random()-0.5)*amp);
    } else {
      camera.position.set(CAM_BASE_X, CAM_BASE_Y, CAM_BASE_Z);
    }
  }

  /* ---------------- RETRO PIXEL ARCADE HUD (640x360) ---------------- */
  function drawHUD(){
    const g = hud.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, W, H);
    const SH = '#05080E';

    // 0. World-synced boss signature attack danger lanes, beams, mines & shockwave rings
    if (bosses.length > 0 || bossHazards.length > 0) drawBossSpecialsHUD(g);

    g.fillStyle = 'rgba(255,179,71,0.22)';
    g.fillRect(6, 29, 10, 1); g.fillRect(6, 29, 1, 10);
    g.fillRect(W - 16, 29, 10, 1); g.fillRect(W - 7, 29, 1, 10);

    // 1. TOP ARCADE HEADER BAR
    g.fillStyle = 'rgba(7,12,18,0.92)'; g.fillRect(0, 0, W, 24);
    g.fillStyle = '#1E2C3A'; g.fillRect(0, 23, W, 1);
    g.fillStyle = '#FFB347'; g.fillRect(0, 24, 152, 1); g.fillRect(W - 152, 24, 152, 1);

    g.fillStyle = '#FFB347'; g.fillRect(6, 5, 22, 13);
    drawPixelText(g, '1UP', 9, 8, 1, '#080C12');
    drawPixelText(g, String(S.dispScore).padStart(6, '0'), 34, 5, 2, '#FFE08A', SH);

    if (S.combo >= 2){
      const cx = 114, pulse = Math.floor(S.t * 10) % 2 === 0;
      drawPanel(g, cx, 3, 52, 17, 'rgba(18,36,52,0.92)', pulse ? '#63E0FF' : '#FFB347');
      drawPixelText(g, 'X' + S.combo + ' HIT', cx + 4, 6, 1, pulse ? '#FFFFFF' : '#63E0FF', SH);
      const pct = Math.max(0, Math.min(1, S.comboT / 3.2));
      g.fillStyle = '#0D1720'; g.fillRect(cx + 3, 15, 46, 3);
      g.fillStyle = S.combo >= 5 ? '#63E0FF' : '#FFB347'; g.fillRect(cx + 3, 15, Math.round(46 * pct), 3);
    }

    const stgTxt = (S.tier > 1 ? ('L' + String(S.tier).padStart(2, '0') + ' ') : '') + 'STAGE ' + (S.level + 1) + '/10';
    const wavTxt = bosses.length
      ? (S.bossTotal > 1 ? ('BOSS ' + (S.bossDefeated + 1) + '/' + S.bossTotal) : 'BOSS FIGHT')
      : ('WAVE ' + String(Math.min(20, S.waveIdx)).padStart(2, '0') + '/20');
    const cLabel = stgTxt + '  ' + wavTxt;
    const cw = textWidth(cLabel, 1);
    const cMid = Math.round(W/2) - 22;
    drawPixelText(g, stgTxt, Math.round(cMid - cw/2), 5, 1, S.tier >= 20 ? '#FF6254' : '#FFB347', SH);
    drawPixelText(g, wavTxt, Math.round(cMid - cw/2) + textWidth(stgTxt + '  ', 1), 5, 1, bosses.length ? '#FF6254' : '#9FB3C8', SH);
    const barW = 104, barX = Math.round(cMid - barW/2);
    g.fillStyle = '#121C26'; g.fillRect(barX, 15, barW, 4);
    const prog = bosses.length ? 1 : Math.min(1, S.t / 96);
    g.fillStyle = bosses.length ? '#E0574C' : '#3E8EC4'; g.fillRect(barX + 1, 16, Math.round((barW - 2) * prog), 2);
    g.fillStyle = '#FFB347'; g.fillRect(barX + 1 + Math.round((barW - 3) * prog), 15, 2, 4);

    const pShort = (S.planeName || activePlane.name || 'KESTREL').split(' ')[0];
    drawPixelText(g, pShort, 456 - textWidth(pShort, 1), 8, 1, activePlane.accent || '#63E0FF', SH);
    drawPixelText(g, 'JET', 466, 8, 1, '#6A7C8E', SH);
    for (let i = 0; i < 3; i++) drawMiniJet(g, 488 + i * 16, 6, i < S.lives);
    drawPanel(g, 556, 4, 78, 15, 'rgba(18,28,38,0.95)', '#384C5E', '#FFB347');
    drawPixelText(g, '[ESC] PAUSE', 562, 8, 1, '#D8E6F4', SH);

    if (S.camZoom < 0.96){
      const zTxt = 'CAM ZOOM ' + Math.round(S.camZoom * 100) + '%';
      const zw = textWidth(zTxt, 1) + 12;
      drawPanel(g, 8, 30, zw, 14, 'rgba(8,14,22,0.82)', '#2D4458', '#63E0FF');
      drawPixelText(g, zTxt, 14, 34, 1, '#63E0FF', SH);
    }

    // 2. MULTI-BOSS ENCOUNTER BAR + PER-BOSS FLOATING HP BARS + TELEGRAPHS
    const liveBosses = bosses.filter(bo => bo.dying <= 0);
    if (liveBosses.length > 0){
      const bw = S.bossTotal > 1 ? 336 : 286, bx = Math.round(W/2 - bw/2), by = 30;
      const anyWindup = liveBosses.some(bo => bo.windup > 0);
      const anyEnraged = liveBosses.some(bo => bo.phase >= 1);
      const borderCol = anyWindup ? '#FFF3C4' : (anyEnraged ? '#FF5244' : '#E0574C');
      drawPanel(g, bx, by, bw, 22, 'rgba(14,8,10,0.88)', borderCol, '#FFB347');

      const shortBoss = (S.bossName || 'FLAGSHIP').split(' ')[0];
      const titleTxt = S.bossTotal > 1
        ? (shortBoss + '  ' + liveBosses.length + ' LIVE  ' + (S.bossTotal - S.bossDefeated) + '/' + S.bossTotal + ' LEFT')
        : (S.bossName || 'FLAGSHIP');
      drawPixelText(g, titleTxt, bx + 6, by + 4, 1, '#FFE8C2', SH);

      const aliveWT = liveBosses.reduce((acc, bo) => acc + (bo.turrets ? bo.turrets.filter(w => w.alive).length : 0), 0);
      const totWT = liveBosses.reduce((acc, bo) => acc + (bo.turrets ? bo.turrets.length : 0), 0);
      const statusTxt = anyWindup ? '! FIRING !'
        : (S.bossTotal > 1 && S.bossSpawned < S.bossTotal ? ('NEXT 50%')
        : (totWT > 0 ? ('TURRETS ' + aliveWT + '/' + totWT) : (anyEnraged ? 'ENRAGED' : 'HOSTILE')));
      drawPixelText(g, statusTxt, bx + bw - 6 - textWidth(statusTxt, 1), by + 4, 1,
        anyWindup ? '#FFF3C4' : (S.bossSpawned < S.bossTotal ? '#63E0FF' : (anyEnraged ? '#FF5244' : '#FFB347')), SH);

      const lvRef = LEVELS[S.level] || LEVELS[0];
      let pct = 0;
      if (S.bossTotal === 1 || liveBosses.length === 1){
        const lead = liveBosses[0];
        pct = Math.max(0, lead.hp / lead.maxHp);
      } else {
        const unspawned = Math.max(0, S.bossTotal - S.bossSpawned);
        const remHp = liveBosses.reduce((acc, bo) => acc + Math.max(0, bo.hp), 0) + unspawned * lvRef.hp;
        pct = Math.max(0, remHp / (S.bossTotal * lvRef.hp));
      }
      const ix = bx + 6, iy = by + 13, iw = bw - 12, ih = 6;
      g.fillStyle = '#1C0D10'; g.fillRect(ix, iy, iw, ih);
      const fillW = Math.round(iw * pct);
      g.fillStyle = anyEnraged ? '#FF4238' : '#E0574C'; g.fillRect(ix, iy, fillW, ih);
      g.fillStyle = anyEnraged ? '#FFB347' : '#FF8268'; g.fillRect(ix, iy, fillW, 2);
      g.fillStyle = 'rgba(10,6,8,0.55)';
      for (let sx = ix + 20; sx < ix + iw; sx += 20) g.fillRect(sx, iy, 1, ih);
      // 50% reinforcement trigger notch when a single boss is active with reinforcements queued
      if (liveBosses.length === 1 && S.bossSpawned < S.bossTotal){
        const mx = ix + Math.round(iw * 0.5);
        g.fillStyle = '#63E0FF'; g.fillRect(mx - 1, iy - 1, 2, ih + 2);
      }

      // Per-boss floating HP bars (when >1 live), wing turret bars, and firing telegraphs
      for (const bo of liveBosses){
        const bPos = worldToHud(bo.mesh.position.x, -bo.mesh.position.z);
        if (liveBosses.length > 1){
          const mw = 48, mx = bPos.x - Math.round(mw / 2), my = bPos.y - 30;
          g.fillStyle = 'rgba(10,8,12,0.88)'; g.fillRect(mx, my, mw, 6);
          const mp = Math.max(0, bo.hp / bo.maxHp);
          g.fillStyle = bo.phase >= 1 ? '#FF4238' : '#E0574C';
          g.fillRect(mx + 1, my + 1, Math.max(1, Math.round((mw - 2) * mp)), 4);
          if (!bo.spawnedNext && S.bossSpawned < S.bossTotal){
            g.fillStyle = '#63E0FF'; g.fillRect(mx + Math.round(mw * 0.5), my, 1, 6);
          }
          drawPixelText(g, 'B' + bo.idx, mx - 16, my, 1, '#FFE08A', SH);
        }
        if (bo.turrets && bo.turrets.length){
          for (const wt of bo.turrets){
            if (!wt.alive) continue;
            const tp = bossTurretPos(wt, bo);
            const sp = worldToHud(tp.x, tp.y);
            const sx = sp.x, sy = sp.y - 16;
            g.fillStyle = 'rgba(10,12,18,0.86)'; g.fillRect(sx - 12, sy, 24, 5);
            g.fillStyle = '#FFB347'; g.fillRect(sx - 11, sy + 1, Math.max(1, Math.round(22 * (wt.hp / wt.maxHp))), 3);
          }
        }
        if (bo.windup > 0){
          const r = Math.round((18 + (bo.windup / 0.60) * 32) * S.camZoom);
          g.strokeStyle = Math.floor(bo.windup * 24) % 2 === 0 ? '#FFF3C4' : '#FF4238';
          g.lineWidth = 2; g.beginPath(); g.arc(bPos.x, bPos.y, Math.max(8, r), 0, Math.PI * 2); g.stroke();
        }
      }

      // Active Boss Signature Attack Warning / Callout Bar directly below Boss HP Bar
      const sigBoss = liveBosses.find(bo => bo.sigState !== 'idle');
      if (sigBoss && sigBoss.sigSpec){
        const spc = sigBoss.sigSpec;
        const isTele = sigBoss.sigState === 'tele';
        const blink = Math.floor(S.t * 14) % 2 === 0;
        const sigTxt = isTele
          ? ('! ' + spc.name + ' // ' + spc.hint + ' !')
          : (spc.name + ' ACTIVE');
        const sw = textWidth(sigTxt, 1) + 20;
        const sx = Math.round(W / 2 - sw / 2), sy = 54;
        drawPanel(g, sx, sy, sw, 15, isTele ? 'rgba(34,8,12,0.92)' : 'rgba(12,16,26,0.90)',
          (isTele && blink) ? '#FFFFFF' : spc.col, spc.col);
        drawPixelText(g, sigTxt, sx + 10, sy + 4, 1, (isTele && blink) ? '#FFFFFF' : spc.col, SH);
      }
    }

    if (S.waveBannerT > 0){
      const a = Math.min(1, S.waveBannerT * 2, (2.8 - S.waveBannerT) * 4 + 0.2);
      g.globalAlpha = Math.max(0, Math.min(1, a));
      const tw = textWidth(S.waveBanner, 1), px = Math.round(W/2 - tw/2 - 10);
      const anySig = liveBosses.some(bo => bo.sigState !== 'idle');
      const wy = anySig ? 72 : (liveBosses.length > 0 ? 55 : 30);
      const isReinf = S.waveBanner.indexOf('REINFORCEMENT') === 0;
      drawPanel(g, px, wy, tw + 20, 15, isReinf ? 'rgba(34,10,12,0.9)' : 'rgba(8,14,22,0.82)',
        isReinf ? '#FF5244' : '#2D4458', isReinf ? '#FFB347' : '#63E0FF');
      drawPixelText(g, S.waveBanner, px + 10, wy + 4, 1, isReinf ? '#FFE08A' : '#CFE8FF', SH);
      g.globalAlpha = 1;
    }

    // Elite HP bars & Target Lock Reticle
    for (const e of enemies){
      if (e.elite){
        const sp = worldToHud(e.x, e.y);
        const sx = sp.x, sy = sp.y - 21;
        g.fillStyle = '#090E14'; g.fillRect(sx - 18, sy, 36, 4);
        g.fillStyle = '#6CE08A'; g.fillRect(sx - 17, sy + 1, Math.round(34 * Math.max(0, e.hp / e.maxHp)), 2);
      }
    }
    if (S.lock && enemies.indexOf(S.lock) >= 0){
      const sp = worldToHud(S.lock.x, S.lock.y);
      const sx = sp.x, sy = sp.y;
      const r = 15 + Math.round(Math.sin(S.t * 12) * 2);
      g.strokeStyle = '#FFB347'; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(sx-r, sy-r+5); g.lineTo(sx-r, sy-r); g.lineTo(sx-r+5, sy-r);
      g.moveTo(sx+r-5, sy-r); g.lineTo(sx+r, sy-r); g.lineTo(sx+r, sy-r+5);
      g.moveTo(sx-r, sy+r-5); g.lineTo(sx-r, sy+r); g.lineTo(sx-r+5, sy+r);
      g.moveTo(sx+r-5, sy+r); g.lineTo(sx+r, sy+r); g.lineTo(sx+r, sy+r-5);
      g.stroke();
      g.fillStyle = '#FF5244'; g.fillRect(sx - 1, sy - 1, 2, 2);
      drawPixelText(g, 'LOCK', sx - 11, sy - r - 9, 1, '#FFB347', SH);
    }

    for (const n of nums){
      const sp = worldToHud(n.x, n.y);
      const sx = sp.x, sy = Math.round(sp.y - n.t * 28);
      g.globalAlpha = Math.max(0, 1 - n.t / 0.78);
      drawPixelText(g, n.txt, sx - Math.round(textWidth(n.txt, n.scale) / 2), sy, n.scale, n.col, SH);
      g.globalAlpha = 1;
    }

    // 6. BOTTOM-LEFT COCKPIT PANEL: HULL, MULTI-CHARGE ROLL, GUN LV
    const blX = 6, blY = H - 42, blW = 186, blH = 36;
    const lowHull = S.hp <= S.hpMax * 0.30;
    const hullBorder = lowHull && Math.floor(S.t * 8) % 2 === 0 ? '#FF4238' : '#26384A';
    drawPanel(g, blX, blY, blW, blH, 'rgba(7,12,18,0.82)', hullBorder, lowHull ? '#FF4238' : '#FFB347');

    const hpPct = Math.max(0, S.hp / S.hpMax);
    drawPixelText(g, 'HULL', blX + 6, blY + 5, 1, lowHull ? '#FF6254' : '#9FB3C8', SH);
    const hbx = blX + 36, hby = blY + 5, hbw = 106, hbh = 7;
    g.fillStyle = '#0D151D'; g.fillRect(hbx, hby, hbw, hbh);
    const hCol = hpPct > 0.55 ? '#6CE08A' : (hpPct > 0.25 ? '#FFB347' : '#FF483E');
    const hHi  = hpPct > 0.55 ? '#A8FFC0' : (hpPct > 0.25 ? '#FFE08A' : '#FF8A80');
    const hFill = Math.round((hbw - 2) * hpPct);
    g.fillStyle = hCol; g.fillRect(hbx + 1, hby + 1, hFill, hbh - 2);
    g.fillStyle = hHi;  g.fillRect(hbx + 1, hby + 1, hFill, 2);
    g.fillStyle = 'rgba(7,12,18,0.6)';
    for (let sx = hbx + 11; sx < hbx + hbw - 1; sx += 11) g.fillRect(sx, hby + 1, 1, hbh - 2);
    drawPixelText(g, String(Math.max(0, Math.round(S.hp))).padStart(3, ' '), blX + 148, blY + 5, 1, hCol, SH);

    const rollReady = S.rollCharges > 0;
    const rollPct = S.rollCharges >= S.rollChargesMax ? 1 : (1 - S.rollCd / S.rollCdMax);
    drawPixelText(g, 'ROLL', blX + 6, blY + 16, 1, rollReady ? '#63E0FF' : '#9FB3C8', SH);
    const rbx = blX + 36, rby = blY + 17, rbw = 74, rbh = 5;
    g.fillStyle = '#0D151D'; g.fillRect(rbx, rby, rbw, rbh);
    g.fillStyle = rollReady ? '#63E0FF' : '#FFB347';
    g.fillRect(rbx + 1, rby + 1, Math.round((rbw - 2) * rollPct), rbh - 2);
    const rTag = S.rollChargesMax > 1 ? (S.rollCharges + '/' + S.rollChargesMax + ' SHF') : (rollReady ? '[SHIFT]' : (Math.ceil(S.rollCd) + 'S'));
    drawPixelText(g, rTag, blX + 116, blY + 16, 1, rollReady ? '#63E0FF' : '#FFB347', SH);

    const rpmPct = 50 + (S.fireRateLv || 0) * 10;
    drawPixelText(g, (S.isChopper ? 'GAT L' : 'GUN L') + S.gunLv + ' ' + rpmPct + '%', blX + 6, blY + 26, 1, '#FFB347', SH);
    drawPixelText(g, S.autoFire ? 'AUTO [SPC]' : 'MANUAL', blX + 74, blY + 26, 1, S.autoFire ? '#7FD08B' : '#7A8694', SH);
    if (padConnected) drawPixelText(g, 'PAD', blX + 158, blY + 26, 1, '#7FD08B', SH);

    // Signature [R] Special Ability badge directly above bottom-left cockpit panel (all 7 vehicles!)
    const sp = activePlane.special;
    if (sp){
      const stAct = S.stealthT > 0, stRdy = !stAct && S.stealthCd <= 0;
      const stTxt = stAct
        ? (sp.name + ' ' + S.stealthT.toFixed(1) + 'S')
        : (stRdy ? ('[R] ' + sp.name + ' READY') : (sp.name.split(' ')[0] + ' CD ' + Math.ceil(S.stealthCd) + 'S'));
      const stCol = stAct ? '#FFFFFF' : (stRdy ? (sp.col || '#63E0FF') : '#8FA3B8');
      drawPanel(g, blX, blY - 17, blW, 14, 'rgba(10,16,26,0.88)', stAct ? (sp.col || '#FFD666') : (stRdy ? (sp.col || '#63E0FF') : '#26384A'), stCol);
      drawPixelText(g, stTxt, blX + 6, blY - 13, 1, stCol, SH);
    }

    // 6B. BOTTOM-CENTER PILOT RADIO COMMS BAY
    drawCommsHUD(g, 196, H - 42, S.t);

    // 7. BOTTOM-RIGHT ORDNANCE & RADAR LOCK PANEL
    const brW = 178, brH = 36, brX = W - brW - 6, brY = H - 42;
    drawPanel(g, brX, brY, brW, brH, 'rgba(7,12,18,0.82)', '#26384A', S.isChopper ? '#C46BFF' : '#63E0FF');
    drawPixelText(g, (S.isChopper ? 'PODS LV' : 'MSL LV') + S.mslLv + ' [E]', brX + 6, brY + 5, 1, '#7FD0FF', SH);
    const cntStr = S.missiles + '/' + S.mslCap;
    drawPixelText(g, cntStr, brX + brW - 6 - textWidth(cntStr, 1), brY + 5, 1, S.missiles > 0 ? '#FFE08A' : '#FF5244', SH);
    if (S.isChopper || S.mslCap > 9){
      // Compact 2-row Left/Right Wing-Pod / Heavy Rack Missile indicators (fits cleanly beside SCAN [F])
      const halfCap = Math.ceil(S.mslCap / 2);
      const showCols = Math.min(12, halfCap);
      const leftMsl = Math.ceil(S.missiles / 2), rightMsl = Math.floor(S.missiles / 2);
      const topCol = S.isChopper ? '#C46BFF' : '#FFB347';
      for (let i = 0; i < showCols; i++){
        const px = brX + 6 + i * 7;
        g.fillStyle = i < leftMsl ? topCol : '#1E2A35';
        g.fillRect(px, brY + 16, 4, 5);
        g.fillStyle = i < leftMsl ? '#FFE08A' : '#1E2A35';
        g.fillRect(px + 1, brY + 15, 2, 1);
        g.fillStyle = i < rightMsl ? '#63E0FF' : '#1E2A35';
        g.fillRect(px, brY + 25, 4, 5);
        g.fillStyle = i < rightMsl ? '#FFE08A' : '#1E2A35';
        g.fillRect(px + 1, brY + 24, 2, 1);
      }
    } else {
      for (let i = 0; i < S.mslCap; i++) drawMiniMissile(g, brX + 6 + i * 9, brY + 15, i < S.missiles);
    }
    const locked = !!(S.lock && enemies.indexOf(S.lock) >= 0);
    drawPixelText(g, locked ? 'LOCK [F]' : 'SCAN [F]', brX + 98, brY + 17, 1, locked ? '#FFB347' : '#6A7C8E', SH);
    drawPixelText(g, locked ? 'TGT ACQ' : 'NO TGT', brX + 98, brY + 26, 1, locked ? '#7FD08B' : '#4E5D6C', SH);

    // 8. CENTER BANNERS
    if (S.msgT > 0 && S.phase === 'play'){
      const isWarn = S.msgKind === 'warn', by = H / 2 - 42, bw = 340, bx = Math.round(W/2 - bw/2);
      const border = isWarn ? (Math.floor(S.t * 12) % 2 === 0 ? '#FF4238' : '#FFB347') : '#FFB347';
      drawPanel(g, bx, by, bw, 44, isWarn ? 'rgba(28,6,8,0.88)' : 'rgba(7,12,20,0.86)', border, border);
      if (isWarn){
        g.fillStyle = '#FFB347';
        for (let sx = bx + 6; sx < bx + bw - 10; sx += 14){ g.fillRect(sx, by + 2, 7, 2); g.fillRect(sx, by + 40, 7, 2); }
      }
      drawPixelText(g, S.msg, Math.round(W/2 - textWidth(S.msg, 1)/2), by + 10, 1, isWarn ? '#FF6254' : '#FFB347', SH);
      if (S.msgSub){
        const sc = textWidth(S.msgSub, 2) > bw - 20 ? 1 : 2;
        drawPixelText(g, S.msgSub, Math.round(W/2 - textWidth(S.msgSub, sc)/2), by + (sc === 2 ? 21 : 25), sc, '#FFFFFF', SH);
      }
    }

    if (S.dmgFlash > 0){
      const a = Math.min(0.45, S.dmgFlash * 0.35) * fx.flash;
      g.fillStyle = 'rgba(224,52,42,' + a.toFixed(2) + ')';
      g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8); g.fillRect(0, 8, 8, H - 16); g.fillRect(W - 8, 8, 8, H - 16);
      if (S.dmgFlash > 0.78 && fx.flash > 0){ g.fillStyle = 'rgba(255,220,200,' + (0.16 * fx.flash).toFixed(2) + ')'; g.fillRect(0, 0, W, H); }
    }

    // 2P Co-Op Wingman Callsign + Hull Bar + Revive Banner
    if (coop.enabled && coop.wing && coop.wing.alive){
      const wp = worldToHud(coop.wing.x, coop.wing.y + 18);
      if (wp.x > 16 && wp.x < W - 16 && wp.y > 14 && wp.y < H - 46){
        const tag = 'WING ' + coop.wing.callsign.slice(0, 9);
        const tw = textWidth(tag, 1);
        drawPixelText(g, tag, Math.round(wp.x - tw / 2), wp.y - 10, 1, '#63E0FF', SH);
        g.fillStyle = 'rgba(8,14,22,0.85)'; g.fillRect(wp.x - 16, wp.y - 2, 32, 3);
        g.fillStyle = '#6CE08A'; g.fillRect(wp.x - 16, wp.y - 2, Math.round(32 * Math.max(0, Math.min(1, coop.wing.hp / (coop.wing.hpMax || 100)))), 3);
      }
    }
    if (coop.enabled && S.reviveT > 0){
      const rt = 'WINGMAN COVERING · REVIVING IN ' + Math.ceil(S.reviveT) + 'S';
      const rw = textWidth(rt, 1);
      drawPanel(g, Math.round(W/2 - rw/2 - 12), Math.round(H/2 - 14), rw + 24, 24, 'rgba(8,16,28,0.92)', '#63E0FF', '#FFD666');
      drawPixelText(g, rt, Math.round(W/2 - rw/2), Math.round(H/2 - 6), 1, '#63E0FF', SH);
    }

    if (S.phase === 'over' || S.phase === 'clear'){
      g.fillStyle = 'rgba(4,7,12,0.58)'; g.fillRect(0, 0, W, H);
      const cleared = S.phase === 'clear', pw = 320, ph = 92, px = Math.round(W/2 - pw/2), py = Math.round(H/2 - ph/2);
      drawPanel(g, px, py, pw, ph, 'rgba(8,13,20,0.94)', cleared ? '#7FD08B' : '#FF5244', '#FFB347');
      const title = cleared ? 'STAGE CLEAR' : 'MISSION FAILED';
      drawPixelText(g, title, Math.round(W/2 - textWidth(title, 2)/2), py + 14, 2, cleared ? '#7FD08B' : '#FF5244', SH);
      const scTxt = 'SCORE ' + String(S.score).padStart(6, '0');
      drawPixelText(g, scTxt, Math.round(W/2 - textWidth(scTxt, 1)/2), py + 42, 1, '#FFE08A', SH);
      const sub = cleared
        ? (S.level < LEVELS.length - 1 ? 'PREPARING STAGE ' + (S.level + 2) + ' / 10...' : 'ALL 10 FLAGSHIPS DESTROYED!')
        : ('KILLS ' + S.kills + '  //  MAX COMBO X' + Math.max(1, S.maxCombo));
      drawPixelText(g, sub, Math.round(W/2 - textWidth(sub, 1)/2), py + 62, 1, '#9FB3C8', SH);
    }
  }

  function frame(ts){
    if (!S.on) return;
    pollArcadePad();
    const dt = Math.max(0.001, Math.min(0.05, (ts - last) / 1000 || 0.016));
    last = ts;
    if (!S.paused){ update(dt); drawSprites(); }
    renderer.render(scene, camera);
    drawHUD();
    raf = requestAnimationFrame(frame);
  }

  if (window.__gw) window.__arcadeDebug = {
    scene, camera, S, bosses, bossHazards, BOSS_SPECIALS, playerGroup: player.group, homers, drops,
    spawnDrop: (x, y, kind) => spawnDrop(x, y, kind || 'missile'),
    spawnHealth: (x, y) => spawnDrop(x, y, 'health'),
    spawnStealth: (x, y) => spawnEnemy('stealth', x, y, { speed: 40 }),
    spawnGunship: (x, y) => spawnEnemy('gunship', x, y, { speed: 24 }),
    spawnEnemy: (kind, x, y) => spawnEnemy(kind, x, y, { speed: 40 }),
    spawnBoss: () => spawnBoss(),
    startStage: (idx) => {
      const i = Math.max(0, Math.min(LEVELS.length - 1, idx | 0));
      startLevel(i);
      S.waveIdx = PLAN.length;
      const bo = spawnBoss();
      if (bo && bo.mesh){ bo.mesh.position.set(bo.homeX, 4, -bo.homeY); if (bo.shadow) bo.shadow.position.set(bo.homeX + 16, -15, -bo.homeY + 18); }
      return bo;
    },
    triggerBossSpecial: (idx) => {
      const bo = bosses[idx || 0];
      if (!bo || bo.dying > 0) return null;
      startBossSpecial(bo, halfW(), halfH());
      return { bossKey: bo.bossKey, name: bo.sigSpec.name, state: bo.sigState };
    },
    damageBoss: (idx, dmg) => { const bo = bosses[idx || 0]; if (bo) damageBossHull(bo, dmg); },
    triggerStealth,
    damagePlayer,
    setPlane: (id) => mountPlayerPlane(id),
    setPaused
  };

  return {
    start(runCfg){
      clearAll();
      const rc = runCfg || {};
      activeUpgrades = Object.assign({ gun: 0, firerate: 0, missiles: 0, armour: 0, burn: 0, bombs: 0 }, rc.upgrades || {});
      mountPlayerPlane(rc.planeId || 'kestrel');

      S.planeId = activePlane.id;
      S.planeName = activePlane.name;
      S.isChopper = !!activePlane.isChopper;
      S.tier = Math.max(1, Math.min(20, Math.round(rc.tier || 1)));
      S.gunLv = Math.min(3, activeUpgrades.gun || 0);
      S.fireRateLv = Math.min(5, activeUpgrades.firerate || 0);
      S.mslLv = Math.min(3, activeUpgrades.missiles || 0);
      S.hpMax = activePlane.maxHp + Math.min(3, activeUpgrades.armour || 0) * 15;
      S.hp = S.hpMax;
      S.mslCap = activePlane.heavy
        ? (12 + S.mslLv)
        : (S.isChopper
          ? (24 + S.mslLv * 2 + Math.min(3, activeUpgrades.bombs || 0) * 2)
          : (6 + S.mslLv));
      S.missiles = (S.isChopper || activePlane.heavy) ? S.mslCap : Math.min(S.mslCap, activePlane.startMissiles + S.mslLv);
      S.stealthT = 0; S.stealthCd = 0; S.mslSide = 1; S.gunYaw = 0;
      if (player && player.group) setStealthVisual(player.group, false, 0);
      S.rollChargesMax = activePlane.rollCharges;
      S.rollCharges = S.rollChargesMax;
      S.rollCdMax = +(activePlane.rollCd * (1 - Math.min(3, activeUpgrades.burn || 0) * 0.12)).toFixed(2);
      S.rollDur = activePlane.rollDur;

      S.on = true; S.paused = false; S.t = 0; S.score = 0; S.dispScore = 0; S.lives = 3; S.reviveT = 0;
      S.phase = 'play'; S.waveIdx = 0;
      coop.enabled = !!(rc.coop && rc.coop.p2p);
      coop.p2p = coop.enabled ? rc.coop.p2p : null;
      coop.isHost = coop.enabled ? !!rc.coop.isHost : true;
      coop.myId = coop.enabled ? (rc.coop.myId || 'p1') : '';
      coop.myCallsign = coop.enabled ? (rc.coop.myCallsign || 'PILOT') : 'PILOT';
      coop.sendAcc = 0;
      clearWingman();
      if (coop.enabled && rc.coop.wingman) mountWingman(rc.coop.wingman);
      bindCoopNet();
      S.px = coop.enabled ? (coop.isHost ? -48 : 48) : 0;
      S.py = -102; S.cool = 0; S.inv = 1.2; S.win = false; S.msgT = 0;
      if (coop.enabled && coop.p2p){
        coop.p2p.sendState({
          coop: 1, x: Math.round(S.px), y: Math.round(S.py), bank: 0,
          hp: Math.round(S.hp), hpMax: S.hpMax, alive: true, firing: S.autoFire,
          stealth: false, plane: S.planeId, cs: coop.myCallsign, score: 0
        });
      }
      S.waveBanner = ''; S.waveBannerT = 0; S.mCool = 0; S.bank = 0;
      S.autoFire = (opts && typeof opts.autoFireDefault === 'function') ? opts.autoFireDefault() : true;
      S.lock = null; S.rollT = 0; S.rollCd = 0; S.spin = 0; S.rollDir = 1;
      S.shake = 0; S.hitStop = 0; S.slowMo = 0; S.dmgFlash = 0; S.muzzleT = 0;
      S.combo = 0; S.comboT = 0; S.maxCombo = 0;
      S.kills = 0; S.bossesDown = 0; S.shotsFired = 0; S.shotsHit = 0; S.bestWave = 0;
      S.stagesCleared = 0;
      const startIdx = Math.max(0, Math.min(LEVELS.length - 1, rc.startLevel || 0));
      S.startStage = startIdx + 1;
      startLevel(startIdx);
      window.addEventListener('keydown', kd);
      window.addEventListener('keyup', ku);
      window.addEventListener('blur', onBlur);
      document.addEventListener('visibilitychange', onVis);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    restartLevel(){
      if (!S.on) return;
      S.paused = false; S.hp = S.hpMax; S.inv = 1.2; S.combo = 0; S.comboT = 0;
      S.px = 0; S.py = -102;
      startLevel(S.level);
      if (opts && opts.onPauseChange) opts.onPauseChange(false);
      last = performance.now();
    },
    setPaused,
    isPaused(){ return S.paused; },
    setTouchMove(x, y){ touchAx = Math.max(-1, Math.min(1, x || 0)); touchAy = Math.max(-1, Math.min(1, y || 0)); },
    triggerAction(act){
      if (!S.on) return;
      if (act === 'pause'){ if (S.phase === 'play') setPaused(!S.paused); return; }
      if (S.paused) return;
      if (act === 'missile') fireMissile();
      else if (act === 'roll') barrelRoll();
      else if (act === 'lock') toggleLock();
      else if (act === 'autofire'){ S.autoFire = !S.autoFire; sfx.lock(); }
      else if (act === 'stealth'){ triggerStealth(); }
    },
    stop(){
      S.on = false; S.paused = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      onBlur();
      coop.unsubs.forEach(u => u()); coop.unsubs = [];
      clearWingman();
      coop.enabled = false; coop.p2p = null;
      comms.clear();
      clearAll();
    },
    coopState(){
      return {
        coop: coop.enabled,
        wingmanConnected: !!(coop.wing && coop.wing.rig),
        wingmanName: coop.wing ? coop.wing.callsign : null,
        wingmanPlane: coop.wing ? coop.wing.planeId : null,
        wingmanX: coop.wing ? Math.round(coop.wing.x) : 0,
        wingmanY: coop.wing ? Math.round(coop.wing.y) : 0
      };
    },
    state(){ return getSummary(S.win); },
    debugHull(){ return { hp: Math.round(S.hp), hpMax: S.hpMax }; },
    debugInfo(){ return { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
      programs: renderer.info.programs ? renderer.info.programs.length : -1,
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; }
  };
}
