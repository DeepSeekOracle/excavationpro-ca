/* GLITCHWING Competitive Esports PVP Arena Maps (v1.9.0).
   Three hand-crafted, point-rotationally symmetrical battle maps modeled on competitive
   vehicular/tank arena level design (broken spawn sightlines, 3-lane flow, solid 3D
   tiered mountain cover, flanking escape corridors, Slipstream Boost Gates, and contested cores):
     1. IRON ANVIL     — MEDIUM (4.8x4.8 KM)  · 1v1 / 2v2 Fast Basalt Crucible
     2. REDLINE CANYON — LARGE  (7.2x7.2 KM)  · 2v2 / 3v3 Classic 3-Lane Canyon Warfare
     3. SALTFLAT TITAN — VERY LARGE (10.8x10.8 KM) · 3v3 / 6P Grand Supersonic Theater */

export const PVP_MAP_ORDER = ['anvil', 'canyon', 'titan'];

export const PVP_MAPS = {
  anvil: {
    id: 'anvil',
    name: 'IRON ANVIL',
    sizeLabel: 'MEDIUM · 4.8 KM',
    shortLabel: 'IRON ANVIL (MED)',
    desc: '1v1 / 2v2 tight basalt crucible · 8 cover pillars · 2 flank boost gates · fast respawns',
    arenaR: 2400,
    fogColor: 0x7E6B60,
    fogNear: 1050,
    fogFar: 3000,
    biomeNum: 1, // dark volcanic basalt mesas
    theme: 'basalt',
    kotcR: 540,
    pickupRespawn: 16,
    spawns: [
      { x: -240, z: -1820, h:  0.22 },
      { x:  240, z:  1820, h:  Math.PI + 0.22 },
      { x: -1650, z: -850, h:  Math.PI * 0.34 },
      { x:  1650, z:  850, h: -Math.PI * 0.66 },
      { x:  1650, z: -850, h: -Math.PI * 0.34 },
      { x: -1650, z:  850, h:  Math.PI * 0.66 },
    ],
    // 8 Solid Basalt Pillars: 2 spawn sightline baffles + 4 central crucible pillars + 2 outer flank walls
    mesas: [
      // Spawn baffles (prevent cross-map spawn sniping; split exits left/right!)
      [0, -1240, 230, 212], [0, 1240, 230, 212],
      // 4 Central Crucible Pillars forming tight turning ring around core
      [-640, -560, 200, 224], [640, -560, 200, 174],
      [-640,  560, 200, 174], [640,  560, 200, 224],
      // Outer East/West flank walls creating sheltered repair/boost escape lanes
      [-1520, 0, 250, 234], [1520, 0, 250, 234],
    ],
    boostGates: [
      { id: 'w_chute', name: 'WEST SLIPSTREAM', x: -1160, z: 0, ang: 0 },
      { id: 'e_chute', name: 'EAST SLIPSTREAM', x:  1160, z: 0, ang: 0 },
    ],
    pickups: [
      { x: -1860, z:     0, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  1860, z:     0, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  -880, z: -1240, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:   880, z:  1240, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:   880, z: -1240, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:  -880, z:  1240, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:     0, z:     0, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -1850, accent: '#63E0FF' },
      { z:  1850, accent: '#FF6254' }
    ],
    outposts: [],
    landmarks: [
      { kind: 'radar', x:  150, z: -1850, w: 42, d: 42, seed: 21 },
      { kind: 'wh',    x: -145, z: -1850, w: 84, d: 56, h: 32, seed: 41 },
      { kind: 'radar', x: -150, z:  1850, w: 42, d: 42, seed: 22 },
      { kind: 'wh',    x:  145, z:  1850, w: 84, d: 56, h: 32, seed: 42 },
      { kind: 'fuel',  x: -1680, z: -420, w: 60, d: 60, seed: 71 },
      { kind: 'fuel',  x:  1680, z:  420, w: 60, d: 60, seed: 72 },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 580) return 'ANVIL CRUCIBLE';
      if (z < -1450) return 'NORTH FOUNDRY';
      if (z >  1450) return 'SOUTH FOUNDRY';
      if (x < -1050) return 'WEST SLIPSTREAM';
      if (x >  1050) return 'EAST SLIPSTREAM';
      return 'INNER RING';
    }
  },

  canyon: {
    id: 'canyon',
    name: 'REDLINE CANYON',
    sizeLabel: 'LARGE · 7.2 KM',
    shortLabel: 'REDLINE CANYON (LRG)',
    desc: '2v2 / 3v3 classic 3-lane canyon · 16 mountains · 4 escape boost gates · 10 pickups',
    arenaR: 3600,
    fogColor: 0xB86A4C,
    fogNear: 1300,
    fogFar: 3800,
    biomeNum: 3, // rich terracotta red rock
    theme: 'canyon',
    kotcR: 760,
    pickupRespawn: 20,
    spawns: [
      { x: 0, z: -2750, h: 0 },
      { x: 0, z:  2750, h: Math.PI },
      { x: -2450, z: -1350, h:  Math.PI * 0.32 },
      { x:  2450, z:  1350, h: -Math.PI * 0.68 },
      { x:  2450, z: -1350, h: -Math.PI * 0.32 },
      { x: -2450, z:  1350, h:  Math.PI * 0.68 },
    ],
    mesas: [
      // Inner canyon ring peaks (alternating 172 / 215 heights)
      [-1040, -1040, 230, 172], [1040, -1040, 240, 215], [-1040, 1040, 240, 215], [1040, 1040, 230, 172],
      // Towering escape valley walls framing 4 diagonal high-speed chutes
      [-2080, -760, 265, 228],  [2080, -760, 265, 228],  [-2080, 760, 265, 228],  [2080, 760, 265, 228],
      [-760, -2060, 245, 170],  [760, -2060, 245, 170],  [-760, 2060, 245, 170],  [760, 2060, 245, 170],
      // Outer flank mountain massifs
      [-2520, -2120, 280, 238], [2520, -2120, 280, 238], [-2520, 2120, 280, 238], [2520, 2120, 280, 238],
    ],
    boostGates: [
      { id: 'nw', name: 'NW ESCAPE GATE', x: -1620, z: -1620, ang:  Math.PI * 0.25 },
      { id: 'ne', name: 'NE ESCAPE GATE', x:  1620, z: -1620, ang: -Math.PI * 0.25 },
      { id: 'sw', name: 'SW ESCAPE GATE', x: -1620, z:  1620, ang: -Math.PI * 0.25 },
      { id: 'se', name: 'SE ESCAPE GATE', x:  1620, z:  1620, ang:  Math.PI * 0.25 },
    ],
    pickups: [
      { x: -1450, z: -2250, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  1450, z:  2250, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x: -2420, z:     0, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:  2420, z:     0, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:  -920, z:     0, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:   920, z:     0, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:     0, z: -1420, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:     0, z:  1420, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:  -460, z:  -460, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
      { x:   460, z:   460, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -2800, accent: '#63E0FF' },
      { z:  2800, accent: '#FF6254' }
    ],
    outposts: [
      { x:  2420, z: 0, col: '#FFB347' },
      { x: -2420, z: 0, col: '#63E0FF' }
    ],
    landmarks: [
      { kind: 'radar', x:  170, z: -2800, w: 46, d: 46, seed: 2821 },
      { kind: 'wh',    x: -155, z: -2920, w: 92, d: 64, h: 34, seed: 2841 },
      { kind: 'fuel',  x: -155, z: -2660, w: 64, d: 64, seed: 2873 },
      { kind: 'radar', x:  170, z:  2800, w: 46, d: 46, seed: 2822 },
      { kind: 'wh',    x: -155, z:  2680, w: 92, d: 64, h: 34, seed: 2842 },
      { kind: 'fuel',  x: -155, z:  2940, w: 64, d: 64, seed: 2874 },
      { kind: 'plant', x:  2480, z: -110, w: 110, d: 96, seed: 305 },
      { kind: 'fuel',  x:  2440, z:  125, w: 78, d: 78, seed: 319 },
      { kind: 'radar', x: -2460, z:  -90, w: 58, d: 58, seed: 411 },
      { kind: 'wh',    x: -2440, z:  115, w: 100, d: 70, h: 38, seed: 427 },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 840) return 'CENTRAL GORGE';
      if (z < -2250 && Math.abs(x) < 900) return 'NORTH AIRBASE';
      if (z >  2250 && Math.abs(x) < 900) return 'SOUTH AIRBASE';
      if (x >  1950 && Math.abs(z) < 950) return 'EAST REFINERY';
      if (x < -1950 && Math.abs(z) < 950) return 'WEST OUTPOST';
      if (x < 0 && z < 0) return 'NW ESCAPE VALLEY';
      if (x > 0 && z < 0) return 'NE ESCAPE VALLEY';
      if (x < 0 && z > 0) return 'SW ESCAPE VALLEY';
      return 'SE ESCAPE VALLEY';
    }
  },

  titan: {
    id: 'titan',
    name: 'SALTFLAT TITAN',
    sizeLabel: 'VERY LARGE · 10.8 KM',
    shortLabel: 'SALTFLAT TITAN (XL)',
    desc: '3v3 / 6P grand supersonic theater · 26 mountains · 6 boost gates · orbital flank loops',
    arenaR: 5400,
    fogColor: 0xCBBFA8,
    fogNear: 1550,
    fogFar: 4600,
    biomeNum: 3, // dramatic terracotta ridges rising out of bright alkali salt flats!
    theme: 'saltflat',
    kotcR: 920,
    pickupRespawn: 22,
    spawns: [
      { x: -280, z: -4250, h:  0.18 },
      { x:  280, z:  4250, h:  Math.PI + 0.18 },
      { x: -3700, z: -2100, h:  Math.PI * 0.34 },
      { x:  3700, z:  2100, h: -Math.PI * 0.66 },
      { x:  3700, z: -2100, h: -Math.PI * 0.34 },
      { x: -3700, z:  2100, h:  Math.PI * 0.66 },
    ],
    // 26 Solid Mountains forming Twin Central Ridge Spines, Spawn Baffles, Mid Cover Clusters & Outer Orbital Ring!
    mesas: [
      // Spawn baffles (broken long-range sightlines)
      [0, -3250, 270, 224], [0, 3250, 270, 224],
      // 4 Inner Citadel Spire Bastions
      [-1320, -1320, 255, 226], [1320, -1320, 245, 174],
      [-1320,  1320, 245, 174], [1320,  1320, 255, 226],
      // Twin East & West Spine Ridges (create distinct 3-lane corridors!)
      [-2350, -900, 285, 242], [-2350,  900, 285, 242],
      [ 2350, -900, 285, 242], [ 2350,  900, 285, 242],
      // North & South Valley Gatekeepers
      [-1150, -2850, 260, 178], [ 1150, -2850, 260, 178],
      [-1150,  2850, 260, 178], [ 1150,  2850, 260, 178],
      // Mid-diagonal flanking islands
      [-2850, -2550, 290, 248], [ 2850, -2550, 290, 248],
      [-2850,  2550, 290, 248], [ 2850,  2550, 290, 248],
      // Outer Orbital Rim Sentinels (create huge supersonic stealth flanking highway around perimeter!)
      [-4100, -1350, 310, 258], [-4100,  1350, 310, 258],
      [ 4100, -1350, 310, 258], [ 4100,  1350, 310, 258],
      [-2100, -4050, 295, 232], [ 2100, -4050, 295, 232],
      [-2100,  4050, 295, 232], [ 2100,  4050, 295, 232],
    ],
    // 6 Slipstream Boost Gates (4 inner diagonal escape chutes + 2 outer supersonic orbital highways!)
    boostGates: [
      { id: 'nw',   name: 'NW CANYON GATE',   x: -2050, z: -2050, ang:  Math.PI * 0.25 },
      { id: 'ne',   name: 'NE CANYON GATE',   x:  2050, z: -2050, ang: -Math.PI * 0.25 },
      { id: 'sw',   name: 'SW CANYON GATE',   x: -2050, z:  2050, ang: -Math.PI * 0.25 },
      { id: 'se',   name: 'SE CANYON GATE',   x:  2050, z:  2050, ang:  Math.PI * 0.25 },
      { id: 'worb', name: 'WEST ORBITAL GATE', x: -3450, z: 0, ang: 0 },
      { id: 'eorb', name: 'EAST ORBITAL GATE', x:  3450, z: 0, ang: 0 },
    ],
    pickups: [
      { x: -2000, z: -3200, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  2000, z:  3200, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  2000, z: -3200, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x: -2000, z:  3200, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x: -3950, z:     0, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:  3950, z:     0, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z: -2250, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z:  2250, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x: -1680, z:     0, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:  1680, z:     0, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:     0, z: -1520, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:     0, z:  1520, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:  -560, z:  -560, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
      { x:   560, z:   560, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -4300, accent: '#63E0FF' },
      { z:  4300, accent: '#FF6254' }
    ],
    outposts: [
      { x:  3950, z: 0, col: '#FFB347' },
      { x: -3950, z: 0, col: '#63E0FF' }
    ],
    landmarks: [
      { kind: 'radar', x:  185, z: -4300, w: 52, d: 52, seed: 4321 },
      { kind: 'wh',    x: -175, z: -4420, w: 105, d: 72, h: 38, seed: 4341 },
      { kind: 'fuel',  x: -175, z: -4140, w: 72, d: 72, seed: 4373 },
      { kind: 'radar', x:  185, z:  4300, w: 52, d: 52, seed: 4322 },
      { kind: 'wh',    x: -175, z:  4180, w: 105, d: 72, h: 38, seed: 4342 },
      { kind: 'fuel',  x: -175, z:  4460, w: 72, d: 72, seed: 4374 },
      { kind: 'plant', x:  4020, z: -130, w: 120, d: 102, seed: 505 },
      { kind: 'fuel',  x:  3960, z:  140, w: 84, d: 84, seed: 519 },
      { kind: 'radar', x: -4000, z: -120, w: 62, d: 62, seed: 611 },
      { kind: 'wh',    x: -3960, z:  130, w: 112, d: 76, h: 40, seed: 627 },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 960) return 'TITAN SALT CORE';
      if (z < -3500 && Math.abs(x) < 1200) return 'NORTH STRATEGIC HQ';
      if (z >  3500 && Math.abs(x) < 1200) return 'SOUTH STRATEGIC HQ';
      if (x >  3100 && Math.abs(z) < 1400) return 'EAST ORBITAL FLANK';
      if (x < -3100 && Math.abs(z) < 1400) return 'WEST ORBITAL FLANK';
      if (x < 0 && z < 0) return 'NW ALKALI CORRIDOR';
      if (x > 0 && z < 0) return 'NE ALKALI CORRIDOR';
      if (x < 0 && z > 0) return 'SW ALKALI CORRIDOR';
      return 'SE ALKALI CORRIDOR';
    }
  }
};

export function getPvpMap(id){
  return PVP_MAPS[id] || PVP_MAPS.canyon;
}
