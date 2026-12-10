/* GLITCHWING Competitive Esports PVP Arena Maps (v2.5.0 — Expanded Arenas & Spread-Out Tactical Buffs).
   Four symmetrical, large-scale battle arenas engineered for drawn-out tactical dogfighting,
   flanking maneuvers, LOS island/mountain cover, and earned (widely spaced) strategic buffs:
     1. STORM ARCHIPELAGO — 14.4 KM · 1v1..8v8 Tropical Ocean & Sheer Cliff Jungle Islands
     2. IRON ANVIL        —  6.4 KM · 1v1..4v4 Industrial Foundry & Skyscraper Crucible
     3. REDLINE CANYON    —  9.6 KM · 1v1..6v6 Red-Rock Canyon & Skyline Command Core
     4. SALTFLAT TITAN    — 13.6 KM · 2v2..8v8 Supersonic Metropolis & Alkali Peak Theater */

export const PVP_MAP_ORDER = ['archipelago', 'anvil', 'canyon', 'titan'];

export const PVP_MAPS = {
  anvil: {
    id: 'anvil',
    name: 'IRON ANVIL',
    sizeLabel: 'MEDIUM · 6.4 KM',
    shortLabel: 'IRON ANVIL (6.4KM)',
    desc: '6.4 KM foundry crucible · central citadel · 4 skyscrapers · 4 basalt peaks · 2 boost gates · 5 spread buffs',
    arenaR: 3200,
    fogColor: 0x7E6B60,
    fogNear: 1450,
    fogFar: 4200,
    biomeNum: 1,
    theme: 'basalt',
    skyTheme: 'basalt',
    kotcR: 720,
    pickupRespawn: 26,
    spawns: [
      { x: -320, z: -2420, h:  0.22 }, { x:  320, z:  2420, h:  Math.PI + 0.22 },
      { x: -2200, z: -1120, h:  Math.PI * 0.34 }, { x:  2200, z:  1120, h: -Math.PI * 0.66 },
      { x:  2200, z: -1120, h: -Math.PI * 0.34 }, { x: -2200, z:  1120, h:  Math.PI * 0.66 },
      { x: -1150, z: -2250, h:  0.18 }, { x:  1150, z:  2250, h:  Math.PI + 0.18 },
      { x:  1150, z: -2250, h: -0.18 }, { x: -1150, z:  2250, h:  Math.PI - 0.18 },
      { x: -2550, z:  -420, h:  Math.PI * 0.45 }, { x:  2550, z:   420, h: -Math.PI * 0.55 },
      { x:  2550, z:  -420, h: -Math.PI * 0.45 }, { x: -2550, z:   420, h:  Math.PI * 0.55 },
      { x:  -520, z: -2600, h:  0.10 }, { x:   520, z:  2600, h:  Math.PI + 0.10 },
    ],
    mesas: [
      [0, 0, 220, 265, 'citadel', 'sky_c'],
      [-860, -760, 205, 240, 'skyscraper', 'sky_a'],
      [ 860, -760, 205, 208, 'skyscraper', 'sky_b'],
      [-860,  760, 205, 208, 'skyscraper', 'sky_d'],
      [ 860,  760, 205, 240, 'skyscraper', 'sky_e'],
      [0, -1660, 280, 225, 'mountain'], [0, 1660, 280, 225, 'mountain'],
      [-2040, 0, 305, 248, 'mountain'], [2040, 0, 305, 248, 'mountain'],
    ],
    boostGates: [
      { id: 'w_chute', name: 'WEST SLIPSTREAM', x: -1520, z: 0, ang: 0 },
      { id: 'e_chute', name: 'EAST SLIPSTREAM', x:  1520, z: 0, ang: 0 },
    ],
    // 5 widely spaced strategic buffs (no cluttered stacks!)
    pickups: [
      { x: -2480, z:  -220, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x:  2480, z:   220, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x: -1280, z: -1720, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x:  1280, z:  1720, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z:  -460, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -2480, accent: '#63E0FF' },
      { z:  2480, accent: '#FF6254' }
    ],
    outposts: [],
    landmarks: [
      { kind: 'hangar_dome', x:  210, z: -2480, w: 86, h: 54, rotY: 0 },
      { kind: 'hangar_a',    x: -200, z: -2480, w: 128, h: 60, rotY: Math.PI / 2 },
      { kind: 'hangar_dome', x: -210, z:  2480, w: 86, h: 54, rotY: Math.PI },
      { kind: 'hangar_a',    x:  200, z:  2480, w: 128, h: 60, rotY: -Math.PI / 2 },
      { kind: 'ind_refinery',x: -2260, z: -620, w: 145, h: 84, rotY: 0.4 },
      { kind: 'ind_refinery',x:  2260, z:  620, w: 145, h: 84, rotY: -2.7 },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 760) return 'FOUNDRY CITADEL';
      if (z < -1900) return 'NORTH FOUNDRY';
      if (z >  1900) return 'SOUTH FOUNDRY';
      if (x < -1400) return 'WEST SLIPSTREAM';
      if (x >  1400) return 'EAST SLIPSTREAM';
      return 'SKYSCRAPER RING';
    }
  },

  canyon: {
    id: 'canyon',
    name: 'REDLINE CANYON',
    sizeLabel: 'LARGE · 9.6 KM',
    shortLabel: 'REDLINE CANYON (9.6KM)',
    desc: '9.6 KM red-rock canyon & skyline · central tower · 4 skyscrapers · 12 mountains · 4 gates · 6 spread buffs',
    arenaR: 4800,
    fogColor: 0xB86A4C,
    fogNear: 1750,
    fogFar: 5200,
    biomeNum: 3,
    theme: 'canyon',
    skyTheme: 'canyon',
    kotcR: 920,
    pickupRespawn: 28,
    spawns: [
      { x: 0, z: -3650, h: 0 }, { x: 0, z:  3650, h: Math.PI },
      { x: -3250, z: -1800, h:  Math.PI * 0.32 }, { x:  3250, z:  1800, h: -Math.PI * 0.68 },
      { x:  3250, z: -1800, h: -Math.PI * 0.32 }, { x: -3250, z:  1800, h:  Math.PI * 0.68 },
      { x: -1250, z: -3450, h:  0.16 }, { x:  1250, z:  3450, h:  Math.PI + 0.16 },
      { x:  1250, z: -3450, h: -0.16 }, { x: -1250, z:  3450, h:  Math.PI - 0.16 },
      { x: -3650, z:  -650, h:  Math.PI * 0.44 }, { x:  3650, z:   650, h: -Math.PI * 0.56 },
      { x:  3650, z:  -650, h: -Math.PI * 0.44 }, { x: -3650, z:   650, h:  Math.PI * 0.56 },
      { x:  -520, z: -3750, h:  0.08 }, { x:   520, z:  3750, h:  Math.PI + 0.08 },
    ],
    mesas: [
      [0, 0, 240, 295, 'citadel', 'sky_b'],
      [-1380, -1380, 225, 236, 'skyscraper', 'sky_a'],
      [ 1380, -1380, 230, 258, 'skyscraper', 'sky_d'],
      [-1380,  1380, 230, 258, 'skyscraper', 'sky_c'],
      [ 1380,  1380, 225, 236, 'skyscraper', 'sky_e'],
      [-2760, -1020, 320, 242, 'mountain'], [2760, -1020, 320, 242, 'mountain'],
      [-2760,  1020, 320, 242, 'mountain'], [2760,  1020, 320, 242, 'mountain'],
      [-1020, -2740, 295, 198, 'mountain'], [ 1020, -2740, 295, 198, 'mountain'],
      [-1020,  2740, 295, 198, 'mountain'], [ 1020,  2740, 295, 198, 'mountain'],
      [-3350, -2820, 340, 258, 'mountain'], [3350, -2820, 340, 258, 'mountain'],
      [-3350,  2820, 340, 258, 'mountain'], [3350,  2820, 340, 258, 'mountain'],
    ],
    boostGates: [
      { id: 'nw', name: 'NW ESCAPE GATE', x: -2150, z: -2150, ang:  Math.PI * 0.25 },
      { id: 'ne', name: 'NE ESCAPE GATE', x:  2150, z: -2150, ang: -Math.PI * 0.25 },
      { id: 'sw', name: 'SW ESCAPE GATE', x: -2150, z:  2150, ang: -Math.PI * 0.25 },
      { id: 'se', name: 'SE ESCAPE GATE', x:  2150, z:  2150, ang:  Math.PI * 0.25 },
    ],
    // 6 widely spread strategic buffs (no mid-cluster spam!)
    pickups: [
      { x: -2050, z: -3050, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x:  2050, z:  3050, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x:  3480, z:     0, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x: -3480, z:     0, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z: -2100, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:     0, z:  2100, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -3720, accent: '#63E0FF' },
      { z:  3720, accent: '#FF6254' }
    ],
    outposts: [
      { x:  3280, z: 0, col: '#FFB347' },
      { x: -3280, z: 0, col: '#63E0FF' }
    ],
    landmarks: [
      { kind: 'hangar_dome',  x:  220, z: -3720, w: 92, h: 60, rotY: 0 },
      { kind: 'hangar_a',     x: -210, z: -3860, w: 142, h: 66, rotY: Math.PI / 2 },
      { kind: 'hangar_dome',  x:  220, z:  3720, w: 92, h: 60, rotY: Math.PI },
      { kind: 'hangar_a',     x: -210, z:  3580, w: 142, h: 66, rotY: Math.PI / 2 },
      { kind: 'ind_refinery', x:  3300, z: -150, w: 165, h: 98, rotY: 0 },
      { kind: 'ind_factory',  x: -3300, z: -120, w: 160, h: 92, rotY: Math.PI },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 1050) return 'SKYLINE CITADEL';
      if (z < -2900 && Math.abs(x) < 1100) return 'NORTH AIRBASE';
      if (z >  2900 && Math.abs(x) < 1100) return 'SOUTH AIRBASE';
      if (x >  2600 && Math.abs(z) < 1200) return 'EAST REFINERY';
      if (x < -2600 && Math.abs(z) < 1200) return 'WEST OUTPOST';
      if (x < 0 && z < 0) return 'NW ESCAPE VALLEY';
      if (x > 0 && z < 0) return 'NE ESCAPE VALLEY';
      if (x < 0 && z > 0) return 'SW ESCAPE VALLEY';
      return 'SE ESCAPE VALLEY';
    }
  },

  titan: {
    id: 'titan',
    name: 'SALTFLAT TITAN',
    sizeLabel: 'XL · 13.6 KM',
    shortLabel: 'SALTFLAT TITAN (13.6KM)',
    desc: '13.6 KM supersonic metropolis · apex mega-tower · 8 skyscrapers · 18 peaks · 6 gates · 6 spread buffs',
    arenaR: 6800,
    fogColor: 0xCBBFA8,
    fogNear: 2150,
    fogFar: 6400,
    biomeNum: 3,
    theme: 'saltflat',
    skyTheme: 'saltflat',
    kotcR: 1120,
    pickupRespawn: 32,
    spawns: [
      { x: -350, z: -5350, h:  0.18 }, { x:  350, z:  5350, h:  Math.PI + 0.18 },
      { x: -4650, z: -2650, h:  Math.PI * 0.34 }, { x:  4650, z:  2650, h: -Math.PI * 0.66 },
      { x:  4650, z: -2650, h: -Math.PI * 0.34 }, { x: -4650, z:  2650, h:  Math.PI * 0.66 },
      { x: -1650, z: -5050, h:  0.16 }, { x:  1650, z:  5050, h:  Math.PI + 0.16 },
      { x:  1650, z: -5050, h: -0.16 }, { x: -1650, z:  5050, h:  Math.PI - 0.16 },
      { x: -5200, z:  -950, h:  Math.PI * 0.44 }, { x:  5200, z:   950, h: -Math.PI * 0.56 },
      { x:  5200, z:  -950, h: -Math.PI * 0.44 }, { x: -5200, z:   950, h:  Math.PI * 0.56 },
      { x:  -920, z: -5400, h:  0.10 }, { x:   920, z:  5400, h:  Math.PI + 0.10 },
    ],
    mesas: [
      [0, 0, 280, 330, 'citadel', 'sky_d'],
      [-1680, -1680, 250, 268, 'skyscraper', 'sky_b'],
      [ 1680, -1680, 240, 228, 'skyscraper', 'sky_a'],
      [-1680,  1680, 240, 228, 'skyscraper', 'sky_e'],
      [ 1680,  1680, 250, 268, 'skyscraper', 'sky_c'],
      [-2980, -1140, 245, 272, 'skyscraper', 'sky_c'],
      [-2980,  1140, 245, 252, 'skyscraper', 'sky_a'],
      [ 2980, -1140, 245, 252, 'skyscraper', 'sky_e'],
      [ 2980,  1140, 245, 272, 'skyscraper', 'sky_b'],
      [0, -4100, 325, 248, 'mountain'], [0, 4100, 325, 248, 'mountain'],
      [-1460, -3580, 310, 206, 'mountain'], [ 1460, -3580, 310, 206, 'mountain'],
      [-1460,  3580, 310, 206, 'mountain'], [ 1460,  3580, 310, 206, 'mountain'],
      [-3600, -3200, 345, 268, 'mountain'], [ 3600, -3200, 345, 268, 'mountain'],
      [-3600,  3200, 345, 268, 'mountain'], [ 3600,  3200, 345, 268, 'mountain'],
      [-5150, -1720, 360, 275, 'mountain'], [-5150,  1720, 360, 275, 'mountain'],
      [ 5150, -1720, 360, 275, 'mountain'], [ 5150,  1720, 360, 275, 'mountain'],
      [-2650, -5080, 340, 250, 'mountain'], [ 2650, -5080, 340, 250, 'mountain'],
      [-2650,  5080, 340, 250, 'mountain'], [ 2650,  5080, 340, 250, 'mountain'],
    ],
    boostGates: [
      { id: 'nw',   name: 'NW CANYON GATE',    x: -2580, z: -2580, ang:  Math.PI * 0.25 },
      { id: 'ne',   name: 'NE CANYON GATE',    x:  2580, z: -2580, ang: -Math.PI * 0.25 },
      { id: 'sw',   name: 'SW CANYON GATE',    x: -2580, z:  2580, ang: -Math.PI * 0.25 },
      { id: 'se',   name: 'SE CANYON GATE',    x:  2580, z:  2580, ang:  Math.PI * 0.25 },
      { id: 'worb', name: 'WEST ORBITAL GATE', x: -4350, z: 0, ang: 0 },
      { id: 'eorb', name: 'EAST ORBITAL GATE', x:  4350, z: 0, ang: 0 },
    ],
    // 6 widely spaced strategic buffs across 13.6 KM
    pickups: [
      { x: -2650, z: -4100, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x:  2650, z:  4100, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x: -4980, z:     0, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x:  4980, z:     0, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z: -2850, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:     0, z:  2850, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -5400, accent: '#63E0FF' },
      { z:  5400, accent: '#FF6254' }
    ],
    outposts: [
      { x:  4950, z: 0, col: '#FFB347' },
      { x: -4950, z: 0, col: '#63E0FF' }
    ],
    landmarks: [
      { kind: 'hangar_dome',  x:  240, z: -5400, w: 100, h: 66, rotY: 0 },
      { kind: 'hangar_a',     x: -230, z: -5540, w: 155, h: 72, rotY: Math.PI / 2 },
      { kind: 'hangar_dome',  x:  240, z:  5400, w: 100, h: 66, rotY: Math.PI },
      { kind: 'hangar_a',     x: -230, z:  5260, w: 155, h: 72, rotY: Math.PI / 2 },
      { kind: 'ind_refinery', x:  5050, z: -170, w: 185, h: 112, rotY: 0 },
      { kind: 'ind_factory',  x: -5050, z: -150, w: 180, h: 105, rotY: Math.PI },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 1200) return 'TITAN APEX CORE';
      if (z < -4400 && Math.abs(x) < 1500) return 'NORTH STRATEGIC HQ';
      if (z >  4400 && Math.abs(x) < 1500) return 'SOUTH STRATEGIC HQ';
      if (x >  3900 && Math.abs(z) < 1700) return 'EAST ORBITAL FLANK';
      if (x < -3900 && Math.abs(z) < 1700) return 'WEST ORBITAL FLANK';
      if (x < 0 && z < 0) return 'NW ALKALI CORRIDOR';
      if (x > 0 && z < 0) return 'NE ALKALI CORRIDOR';
      if (x < 0 && z > 0) return 'SW ALKALI CORRIDOR';
      return 'SE ALKALI CORRIDOR';
    }
  },

  archipelago: {
    id: 'archipelago',
    name: 'STORM ARCHIPELAGO',
    sizeLabel: 'GRAND · 14.4 KM',
    shortLabel: 'STORM ARCHIPELAGO (14.4KM)',
    desc: '14.4 KM grand ocean theater · 1v1 to 8v8 · 15 terraced cliff jungle islands · 4 coral gates · 6 spread buffs',
    arenaR: 7200,
    fogColor: 0x9AD2F8,
    fogNear: 2450,
    fogFar: 7400,
    biomeNum: 2,
    theme: 'tropical',
    skyTheme: 'tropical',
    isOcean: true,
    kotcR: 1150,
    pickupRespawn: 30,
    // 16 carrier-fleet launch slots spaced cleanly for 1v1 up to 8v8
    spawns: [
      { x:  -950, z: -5350, h:  0.14 }, { x:   950, z:  5350, h: Math.PI + 0.14 },
      { x:   950, z: -5350, h: -0.14 }, { x:  -950, z:  5350, h: Math.PI - 0.14 },
      { x: -2550, z: -4650, h:  0.34 }, { x:  2550, z:  4650, h: Math.PI + 0.34 },
      { x:  2550, z: -4650, h: -0.34 }, { x: -2550, z:  4650, h: Math.PI - 0.34 },
      { x:  -380, z: -5650, h:  0.04 }, { x:   380, z:  5650, h: Math.PI + 0.04 },
      { x:   380, z: -5650, h: -0.04 }, { x:  -380, z:  5650, h: Math.PI - 0.04 },
      { x: -4150, z: -3350, h:  0.52 }, { x:  4150, z:  3350, h: Math.PI + 0.52 },
      { x:  4150, z: -3350, h: -0.52 }, { x: -4150, z:  3350, h: Math.PI - 0.52 },
    ],
    // Grand 14.4 KM tropical island chain with wide dramatic ocean straits for drawn-out dogfights!
    mesas: [
      [0, 0, 440, 195, 'island_citadel', 'sky_c'],
      [-1820, -1680, 560, 165, 'island'], [ 1820, -1680, 540, 152, 'island'],
      [-1820,  1680, 540, 152, 'island'], [ 1820,  1680, 560, 165, 'island'],
      [-3750,     0, 640, 185, 'island'], [ 3750,     0, 640, 185, 'island'],
      [    0, -3550, 580, 156, 'island'], [    0,  3550, 580, 156, 'island'],
      [-4450, -2650, 600, 170, 'island'], [ 4450, -2650, 600, 170, 'island'],
      [-4450,  2650, 600, 170, 'island'], [ 4450,  2650, 600, 170, 'island'],
      [-2250, -4550, 500, 138, 'island'], [ 2250,  4550, 500, 138, 'island'],
    ],
    boostGates: [
      { id: 'nw_strait', name: 'NW CORAL STRAIT',  x: -2750, z: -2750, ang:  Math.PI * 0.25 },
      { id: 'ne_strait', name: 'NE CORAL STRAIT',  x:  2750, z: -2750, ang: -Math.PI * 0.25 },
      { id: 'sw_strait', name: 'SW CORAL STRAIT',  x: -2750, z:  2750, ang: -Math.PI * 0.25 },
      { id: 'se_strait', name: 'SE CORAL STRAIT',  x:  2750, z:  2750, ang:  Math.PI * 0.25 },
    ],
    // Only 6 strategic widely spread-out buffs across the 14.4 KM ocean (2,500u–5,200u apart!)
    pickups: [
      { x: -3350, z: -1350, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x:  3350, z:  1350, kind: 'repair',     label: '+160 REPAIR', col: 0x6CE08A, hex: '#6CE08A' },
      { x:  3350, z: -1350, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x: -3350, z:  1350, kind: 'shield',     label: '+120 SHIELD', col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z: -2350, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:     0, z:  2350, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [],
    outposts: [],
    landmarks: [],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 1250) return 'STORM ATOLL CORE';
      if (z < -4100) return 'NORTH CARRIER FLEET';
      if (z >  4100) return 'SOUTH CARRIER FLEET';
      if (x < -3100) return 'WEST EMERALD CLIFFS';
      if (x >  3100) return 'EAST EMERALD CLIFFS';
      return 'CORAL STRAITS';
    }
  }
};

export function getPvpMap(id){
  return PVP_MAPS[id] || PVP_MAPS.archipelago;
}
