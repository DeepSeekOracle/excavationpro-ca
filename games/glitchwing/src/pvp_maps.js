/* GLITCHWING Competitive Esports PVP Arena Maps (v2.1.0 — Real 3D Skyscrapers, Craggy Mountains & Citadels).
   Three hand-crafted, point-rotationally symmetrical battle maps modeled on competitive
   vehicular/tank arena level design (broken spawn sightlines, 3-lane flow, iconic solid 3D
   centerpiece citadel towers, urban skyscraper racing corridors, craggy mountain massifs,
   Slipstream Boost Gate arches, and contested powerup timings):
     1. IRON ANVIL     — MEDIUM (4.8x4.8 KM)  · 1v1 / 2v2 Industrial Foundry & Skyscraper Crucible
     2. REDLINE CANYON — LARGE  (7.2x7.2 KM)  · 2v2 / 3v3 Canyon Mountains & Skyline Command Core
     3. SALTFLAT TITAN — VERY LARGE (10.8x10.8 KM) · 3v3 / 6P Grand Metropolis & Alkali Peak Theater */

export const PVP_MAP_ORDER = ['archipelago', 'anvil', 'canyon', 'titan'];

export const PVP_MAPS = {
  anvil: {
    id: 'anvil',
    name: 'IRON ANVIL',
    sizeLabel: 'MEDIUM · 4.8 KM',
    shortLabel: 'IRON ANVIL (MED)',
    desc: '1v1 / 2v2 foundry crucible · central citadel tower · 4 skyscrapers · 4 basalt peaks · 2 boost gates',
    arenaR: 2400,
    fogColor: 0x7E6B60,
    fogNear: 1150,
    fogFar: 3200,
    biomeNum: 1,
    theme: 'basalt',
    skyTheme: 'desert',
    kotcR: 580,
    pickupRespawn: 16,
    spawns: [
      { x: -240, z: -1820, h:  0.22 },
      { x:  240, z:  1820, h:  Math.PI + 0.22 },
      { x: -1650, z: -850, h:  Math.PI * 0.34 },
      { x:  1650, z:  850, h: -Math.PI * 0.66 },
      { x:  1650, z: -850, h: -Math.PI * 0.34 },
      { x: -1650, z:  850, h:  Math.PI * 0.66 },
    ],
    // [x, z, width, height, kind ('citadel' | 'skyscraper' | 'mountain'), modelKey]
    mesas: [
      // Iconic solid Centerpiece Citadel Tower (replaces flat placeholder!)
      [0, 0, 195, 255, 'citadel', 'sky_c'],
      // 4 Central Crucible High-Rise Skyscrapers (fast urban weaving & missile cover!)
      [-640, -560, 185, 232, 'skyscraper', 'sky_a'],
      [ 640, -560, 185, 198, 'skyscraper', 'sky_b'],
      [-640,  560, 185, 198, 'skyscraper', 'sky_d'],
      [ 640,  560, 185, 232, 'skyscraper', 'sky_e'],
      // 2 Basalt Mountain Spawn Baffles (prevent cross-map spawn sniping)
      [0, -1240, 240, 215, 'mountain'], [0, 1240, 240, 215, 'mountain'],
      // 2 Outer Basalt Flank Massifs sheltering repair & boost chutes
      [-1520, 0, 265, 238, 'mountain'], [1520, 0, 265, 238, 'mountain'],
    ],
    boostGates: [
      { id: 'w_chute', name: 'WEST SLIPSTREAM', x: -1140, z: 0, ang: 0 },
      { id: 'e_chute', name: 'EAST SLIPSTREAM', x:  1140, z: 0, ang: 0 },
    ],
    pickups: [
      { x: -1860, z:     0, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  1860, z:     0, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  -880, z: -1240, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:   880, z:  1240, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:   880, z: -1240, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:  -880, z:  1240, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:     0, z:  -310, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
      { x:     0, z:   310, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -1850, accent: '#63E0FF' },
      { z:  1850, accent: '#FF6254' }
    ],
    outposts: [],
    landmarks: [
      { kind: 'hangar_dome', x:  165, z: -1850, w: 82, h: 52, rotY: 0 },
      { kind: 'hangar_a',    x: -160, z: -1850, w: 120, h: 58, rotY: Math.PI / 2 },
      { kind: 'hangar_dome', x: -165, z:  1850, w: 82, h: 52, rotY: Math.PI },
      { kind: 'hangar_a',    x:  160, z:  1850, w: 120, h: 58, rotY: -Math.PI / 2 },
      { kind: 'ind_refinery',x: -1680, z: -460, w: 130, h: 78, rotY: 0.4 },
      { kind: 'ind_tank',    x: -1660, z: -310, w: 68, h: 48, rotY: 0 },
      { kind: 'ind_refinery',x:  1680, z:  460, w: 130, h: 78, rotY: -2.7 },
      { kind: 'ind_tank',    x:  1660, z:  310, w: 68, h: 48, rotY: 0 },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 600) return 'FOUNDRY CITADEL';
      if (z < -1450) return 'NORTH FOUNDRY';
      if (z >  1450) return 'SOUTH FOUNDRY';
      if (x < -1050) return 'WEST SLIPSTREAM';
      if (x >  1050) return 'EAST SLIPSTREAM';
      return 'SKYSCRAPER RING';
    }
  },

  canyon: {
    id: 'canyon',
    name: 'REDLINE CANYON',
    sizeLabel: 'LARGE · 7.2 KM',
    shortLabel: 'REDLINE CANYON (LRG)',
    desc: '2v2 / 3v3 canyon & skyline · central command tower · 4 skyscrapers · 12 red-rock mountains · 4 gates',
    arenaR: 3600,
    fogColor: 0xB86A4C,
    fogNear: 1450,
    fogFar: 4100,
    biomeNum: 3,
    theme: 'canyon',
    skyTheme: 'canyon',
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
      // Iconic Centerpiece Skyline Command Tower!
      [0, 0, 220, 285, 'citadel', 'sky_b'],
      // 4 Inner Skyline Skyscraper Towers framing the core dogfight raceway!
      [-1040, -1040, 210, 224, 'skyscraper', 'sky_a'],
      [ 1040, -1040, 215, 248, 'skyscraper', 'sky_d'],
      [-1040,  1040, 215, 248, 'skyscraper', 'sky_c'],
      [ 1040,  1040, 210, 224, 'skyscraper', 'sky_e'],
      // 8 Towering Red-Rock Canyon Mountain Walls framing 4 diagonal high-speed escape chutes
      [-2080, -760, 280, 232, 'mountain'], [2080, -760, 280, 232, 'mountain'],
      [-2080,  760, 280, 232, 'mountain'], [2080,  760, 280, 232, 'mountain'],
      [-760, -2060, 260, 185, 'mountain'], [ 760, -2060, 260, 185, 'mountain'],
      [-760,  2060, 260, 185, 'mountain'], [ 760,  2060, 260, 185, 'mountain'],
      // 4 Outer Canyon Mountain Massifs
      [-2520, -2120, 300, 246, 'mountain'], [2520, -2120, 300, 246, 'mountain'],
      [-2520,  2120, 300, 246, 'mountain'], [2520,  2120, 300, 246, 'mountain'],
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
      { x:  2550, z:     0, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x: -2550, z:     0, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z: -1620, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:     0, z:  1620, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x: -1150, z:     0, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:  1150, z:     0, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:  -380, z:  -380, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
      { x:   380, z:   380, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [
      { z: -2800, accent: '#63E0FF' },
      { z:  2800, accent: '#FF6254' }
    ],
    outposts: [
      { x:  2460, z: 0, col: '#FFB347' },
      { x: -2460, z: 0, col: '#63E0FF' }
    ],
    landmarks: [
      { kind: 'hangar_dome',  x:  180, z: -2800, w: 86, h: 56, rotY: 0 },
      { kind: 'hangar_a',     x: -170, z: -2920, w: 132, h: 62, rotY: Math.PI / 2 },
      { kind: 'ind_tank',     x: -170, z: -2660, w: 74, h: 52, rotY: 0 },
      { kind: 'hangar_dome',  x:  180, z:  2800, w: 86, h: 56, rotY: Math.PI },
      { kind: 'hangar_a',     x: -170, z:  2680, w: 132, h: 62, rotY: Math.PI / 2 },
      { kind: 'ind_tank',     x: -170, z:  2940, w: 74, h: 52, rotY: 0 },
      { kind: 'ind_refinery', x:  2480, z: -120, w: 155, h: 92, rotY: 0 },
      { kind: 'ind_chimney',  x:  2460, z:  125, w: 62, h: 120, rotY: 0 },
      { kind: 'ind_factory',  x: -2460, z: -100, w: 150, h: 86, rotY: Math.PI },
      { kind: 'hangar_dome',  x: -2440, z:  125, w: 88, h: 58, rotY: 0 },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 840) return 'SKYLINE CITADEL';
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
    desc: '3v3 / 6P supersonic metropolis · apex mega-tower · 8 skyscrapers · 18 alkali mountains · 6 boost gates',
    arenaR: 5400,
    fogColor: 0xCBBFA8,
    fogNear: 1650,
    fogFar: 4900,
    biomeNum: 3,
    theme: 'saltflat',
    skyTheme: 'saltflat',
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
    mesas: [
      // Colossal Titan Apex Mega-Tower at center!
      [0, 0, 250, 315, 'citadel', 'sky_d'],
      // 4 Inner Metropolis Skyscraper Bastions
      [-1320, -1320, 230, 252, 'skyscraper', 'sky_b'],
      [ 1320, -1320, 220, 212, 'skyscraper', 'sky_a'],
      [-1320,  1320, 220, 212, 'skyscraper', 'sky_e'],
      [ 1320,  1320, 230, 252, 'skyscraper', 'sky_c'],
      // 4 Twin-Spine High-Rise Towers flanking East & West main avenues
      [-2350, -900, 225, 258, 'skyscraper', 'sky_c'],
      [-2350,  900, 225, 240, 'skyscraper', 'sky_a'],
      [ 2350, -900, 225, 240, 'skyscraper', 'sky_e'],
      [ 2350,  900, 225, 258, 'skyscraper', 'sky_b'],
      // 2 Spawn Baffle Mountains (break long-range cross-map sightlines)
      [0, -3250, 285, 232, 'mountain'], [0, 3250, 285, 232, 'mountain'],
      // 4 North & South Valley Gatekeeper Peaks
      [-1150, -2850, 275, 192, 'mountain'], [ 1150, -2850, 275, 192, 'mountain'],
      [-1150,  2850, 275, 192, 'mountain'], [ 1150,  2850, 275, 192, 'mountain'],
      // 4 Mid-Diagonal Mountain Islands
      [-2850, -2550, 305, 252, 'mountain'], [ 2850, -2550, 305, 252, 'mountain'],
      [-2850,  2550, 305, 252, 'mountain'], [ 2850,  2550, 305, 252, 'mountain'],
      // 8 Outer Orbital Rim Mountain Sentinels framing supersonic perimeter highways
      [-4100, -1350, 325, 262, 'mountain'], [-4100,  1350, 325, 262, 'mountain'],
      [ 4100, -1350, 325, 262, 'mountain'], [ 4100,  1350, 325, 262, 'mountain'],
      [-2100, -4050, 310, 240, 'mountain'], [ 2100, -4050, 310, 240, 'mountain'],
      [-2100,  4050, 310, 240, 'mountain'], [ 2100,  4050, 310, 240, 'mountain'],
    ],
    boostGates: [
      { id: 'nw',   name: 'NW CANYON GATE',    x: -2050, z: -2050, ang:  Math.PI * 0.25 },
      { id: 'ne',   name: 'NE CANYON GATE',    x:  2050, z: -2050, ang: -Math.PI * 0.25 },
      { id: 'sw',   name: 'SW CANYON GATE',    x: -2050, z:  2050, ang: -Math.PI * 0.25 },
      { id: 'se',   name: 'SE CANYON GATE',    x:  2050, z:  2050, ang:  Math.PI * 0.25 },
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
      { kind: 'hangar_dome',  x:  195, z: -4300, w: 96, h: 64, rotY: 0 },
      { kind: 'hangar_a',     x: -185, z: -4420, w: 145, h: 68, rotY: Math.PI / 2 },
      { kind: 'ind_tank',     x: -185, z: -4140, w: 82, h: 56, rotY: 0 },
      { kind: 'hangar_dome',  x:  195, z:  4300, w: 96, h: 64, rotY: Math.PI },
      { kind: 'hangar_a',     x: -185, z:  4180, w: 145, h: 68, rotY: Math.PI / 2 },
      { kind: 'ind_tank',     x: -185, z:  4460, w: 82, h: 56, rotY: 0 },
      { kind: 'ind_refinery', x:  4020, z: -140, w: 175, h: 105, rotY: 0 },
      { kind: 'ind_chimney',  x:  3960, z:  145, w: 68, h: 135, rotY: 0 },
      { kind: 'ind_factory',  x: -4000, z: -125, w: 170, h: 98, rotY: Math.PI },
      { kind: 'hangar_dome',  x: -3960, z:  140, w: 96, h: 64, rotY: 0 },
    ],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 960) return 'TITAN APEX CORE';
      if (z < -3500 && Math.abs(x) < 1200) return 'NORTH STRATEGIC HQ';
      if (z >  3500 && Math.abs(x) < 1200) return 'SOUTH STRATEGIC HQ';
      if (x >  3100 && Math.abs(z) < 1400) return 'EAST ORBITAL FLANK';
      if (x < -3100 && Math.abs(z) < 1400) return 'WEST ORBITAL FLANK';
      if (x < 0 && z < 0) return 'NW ALKALI CORRIDOR';
      if (x > 0 && z < 0) return 'NE ALKALI CORRIDOR';
      if (x < 0 && z > 0) return 'SW ALKALI CORRIDOR';
      return 'SE ALKALI CORRIDOR';
    }
  },

  archipelago: {
    id: 'archipelago',
    name: 'STORM ARCHIPELAGO',
    sizeLabel: '8v8 · 9.2 KM',
    shortLabel: 'STORM ARCHIPELAGO (8v8)',
    desc: '8v8 tropical island dogfight · sparkling cobalt ocean · 14 sheer cliff jungle islands · 3rd & 1st person air war',
    arenaR: 4600,
    fogColor: 0x9AD2F8,
    fogNear: 2050,
    fogFar: 5900,
    biomeNum: 2,
    theme: 'tropical',
    skyTheme: 'tropical',
    isOcean: true,
    kotcR: 880,
    pickupRespawn: 18,
    // 16 balanced 8v8 carrier-fleet launch slots (Blue North vs Red South)
    spawns: [
      { x:  -900, z: -3400, h:  0.14 }, { x:   900, z:  3400, h: Math.PI + 0.14 },
      { x:   900, z: -3400, h: -0.14 }, { x:  -900, z:  3400, h: Math.PI - 0.14 },
      { x: -1850, z: -2950, h:  0.34 }, { x:  1850, z:  2950, h: Math.PI + 0.34 },
      { x:  1850, z: -2950, h: -0.34 }, { x: -1850, z:  2950, h: Math.PI - 0.34 },
      { x:  -320, z: -3550, h:  0.04 }, { x:   320, z:  3550, h: Math.PI + 0.04 },
      { x:   320, z: -3550, h: -0.04 }, { x:  -320, z:  3550, h: Math.PI - 0.04 },
      { x: -2750, z: -2100, h:  0.52 }, { x:  2750, z:  2100, h: Math.PI + 0.52 },
      { x:  2750, z: -2100, h: -0.52 }, { x: -2750, z:  2100, h: Math.PI - 0.52 },
    ],
    // Central Citadel Atoll + 13 lush terraced tropical cliff islands with sheer rock walls & jungle canopies!
    mesas: [
      [0, 0, 340, 175, 'island_citadel', 'sky_c'],
      [-1180, -1080, 440, 148, 'island'], [ 1180, -1080, 420, 136, 'island'],
      [-1180,  1080, 420, 136, 'island'], [ 1180,  1080, 440, 148, 'island'],
      [-2350,     0, 510, 162, 'island'], [ 2350,     0, 510, 162, 'island'],
      [    0, -2250, 460, 140, 'island'], [    0,  2250, 460, 140, 'island'],
      [-2850, -1650, 480, 152, 'island'], [ 2850, -1650, 480, 152, 'island'],
      [-2850,  1650, 480, 152, 'island'], [ 2850,  1650, 480, 152, 'island'],
      [-1450, -2900, 390, 122, 'island'], [ 1450,  2900, 390, 122, 'island'],
    ],
    boostGates: [
      { id: 'nw_strait', name: 'NW CORAL STRAIT',  x: -1750, z: -1750, ang:  Math.PI * 0.25 },
      { id: 'ne_strait', name: 'NE CORAL STRAIT',  x:  1750, z: -1750, ang: -Math.PI * 0.25 },
      { id: 'sw_strait', name: 'SW CORAL STRAIT',  x: -1750, z:  1750, ang: -Math.PI * 0.25 },
      { id: 'se_strait', name: 'SE CORAL STRAIT',  x:  1750, z:  1750, ang:  Math.PI * 0.25 },
    ],
    pickups: [
      { x: -1650, z:  -520, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  1650, z:   520, kind: 'repair',     label: '+80 REPAIR',  col: 0x6CE08A, hex: '#6CE08A' },
      { x:  1650, z:  -520, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x: -1650, z:   520, kind: 'shield',     label: '+55 SHIELD',  col: 0x63E0FF, hex: '#63E0FF' },
      { x:     0, z: -1250, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x:     0, z:  1250, kind: 'missile',    label: '+3 MISSILES', col: 0xFFB347, hex: '#FFB347' },
      { x: -1020, z:     0, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:  1020, z:     0, kind: 'flare',      label: '+3 FLARES',   col: 0xFFD666, hex: '#FFD666' },
      { x:  -520, z:  -520, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
      { x:   520, z:   520, kind: 'overcharge', label: 'OVERCHARGE',  col: 0xE070FF, hex: '#E070FF' },
    ],
    airbases: [],
    outposts: [],
    landmarks: [],
    sectorAt(x, z){
      const r = Math.hypot(x, z);
      if (r < 920) return 'STORM ATOLL CORE';
      if (z < -2600) return 'NORTH CARRIER FLEET';
      if (z >  2600) return 'SOUTH CARRIER FLEET';
      if (x < -1900) return 'WEST EMERALD CLIFFS';
      if (x >  1900) return 'EAST EMERALD CLIFFS';
      return 'CORAL STRAITS';
    }
  }
};

export function getPvpMap(id){
  return PVP_MAPS[id] || PVP_MAPS.canyon;
}
