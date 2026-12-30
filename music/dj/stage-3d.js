/* Excavationpro Studio v2.4.0 — Live DJ Stage 3D Venue (Three.js)
   Complete festival mainstage looking out over an 80,000-person stadium:
   elevated stage deck & LED booth riser, box-truss portal roof & header banner,
   moving-head fixtures, grounded LED video walls & subwoofers, flown J-curve
   line-array PA hangs, full sculpted 3D DJ character with 2-bone analytical arm IK,
   3 rock-steady camera modes (Stage / Booth POV / Wide), pro CDJ-3000 & DJM-A9
   booth, animated crowd, volumetric lasers, flame towers, CO2 cryo jets & fireworks. */

import * as THREE from './vendor/three/three.module.min.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

const VIBE_PALETTES = {
  edm: {
    skyTop: 0x050718, skyMid: 0x1e1342, skyHorizon: 0xd9487a,
    primary: 0x2be8ff, secondary: 0xff4fd8, accent: 0xffd15c,
    cssPrimary: '#2be8ff', cssSecondary: '#ff4fd8', cssAccent: '#ffd15c'
  },
  rnb: {
    skyTop: 0x0b0518, skyMid: 0x2f1233, skyHorizon: 0xeb6b4c,
    primary: 0xffa85c, secondary: 0xd966ff, accent: 0xffe4a8,
    cssPrimary: '#ffb066', cssSecondary: '#e072ff', cssAccent: '#ffe4a8'
  },
  hiphop: {
    skyTop: 0x090612, skyMid: 0x2a1426, skyHorizon: 0xe66a2e,
    primary: 0xffb847, secondary: 0xff4d3b, accent: 0xfff0a3,
    cssPrimary: '#ffb847', cssSecondary: '#ff4d3b', cssAccent: '#fff0a3'
  },
  rock: {
    skyTop: 0x0a0408, skyMid: 0x2f0c18, skyHorizon: 0xe03d24,
    primary: 0xff5a30, secondary: 0xffcf40, accent: 0xffffff,
    cssPrimary: '#ff5a30', cssSecondary: '#ffcf40', cssAccent: '#ffffff'
  },
  chill: {
    skyTop: 0x050918, skyMid: 0x1f224d, skyHorizon: 0xf28d52,
    primary: 0x61f2d5, secondary: 0xffa873, accent: 0xffe4b8,
    cssPrimary: '#61f2d5', cssSecondary: '#ffa873', cssAccent: '#ffe4b8'
  },
  country: {
    skyTop: 0x0e0a16, skyMid: 0x38201e, skyHorizon: 0xe6843c,
    primary: 0xffc872, secondary: 0xff8a3d, accent: 0xfff5d8,
    cssPrimary: '#ffc872', cssSecondary: '#ff8a3d', cssAccent: '#fff5d8'
  }
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createWindowTexture(seed = 1, style = 0) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  // Base architectural facade tone.
  const baseCols = ['#0b1020', '#120f1c', '#0d1424'];
  ctx.fillStyle = baseCols[style % 3];
  ctx.fillRect(0, 0, c.width, c.height);
  const rand = seededRand(seed);

  if (style === 0) {
    // Modern glass office curtain wall: sleek horizontal floor bands + cool cyan/white & warm offices.
    ctx.fillStyle = 'rgba(120,165,220,0.06)';
    for (let x = 0; x < 256; x += 16) ctx.fillRect(x, 0, 2, 512);
    for (let y = 10; y < 502; y += 16) {
      const litFloor = rand() > 0.36;
      const isMech = (y % 128 === 10);
      if (isMech) {
        ctx.fillStyle = '#070a14';
        ctx.fillRect(0, y - 4, 256, 14);
        continue;
      }
      if (!litFloor) continue;
      const cool = rand() > 0.42;
      for (let x = 8; x < 248; x += 16) {
        if (rand() > 0.35) {
          const alpha = 0.28 + rand() * 0.56;
          ctx.fillStyle = cool
            ? `rgba(${155 + Math.floor(rand() * 65)}, ${215 + Math.floor(rand() * 40)}, 255, ${alpha})`
            : `rgba(255, ${198 + Math.floor(rand() * 42)}, ${128 + Math.floor(rand() * 55)}, ${alpha})`;
          ctx.fillRect(x, y, 12, 7);
        }
      }
    }
  } else if (style === 1) {
    // Warm residential / hotel tower: fine apartment grid with golden lit rooms.
    for (let y = 10; y < 500; y += 14) {
      if (y % 140 === 10) continue; // Dark mechanical divider band
      for (let x = 8; x < 248; x += 14) {
        if (rand() > 0.54) {
          const alpha = 0.36 + rand() * 0.55;
          ctx.fillStyle = rand() > 0.16
            ? `rgba(255, ${178 + Math.floor(rand() * 58)}, ${98 + Math.floor(rand() * 68)}, ${alpha})`
            : `rgba(195, 225, 255, ${alpha * 0.7})`;
          ctx.fillRect(x, y, 8, 8);
        }
      }
    }
  } else {
    // Art-deco / tech skyscraper: glowing vertical accent mullions + staggered lit bays.
    ctx.fillStyle = 'rgba(255,205,120,0.08)';
    for (let x = 16; x < 256; x += 48) ctx.fillRect(x, 0, 3, 512);
    for (let y = 12; y < 500; y += 18) {
      for (let x = 10; x < 246; x += 24) {
        if (rand() > 0.52) {
          const warm = rand() > 0.4;
          const alpha = 0.34 + rand() * 0.54;
          ctx.fillStyle = warm
            ? `rgba(255, ${192 + Math.floor(rand() * 50)}, ${112 + Math.floor(rand() * 58)}, ${alpha})`
            : `rgba(98, ${195 + Math.floor(rand() * 55)}, 255, ${alpha})`;
          ctx.fillRect(x, y, 16, 8);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createStadiumTierTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  // Deep architectural concrete bowl backdrop (NO wall of random blurry dots!).
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, '#181e30');
  bg.addColorStop(0.55, '#121626');
  bg.addColorStop(1.0, '#090c16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Ordered stepped bleacher concrete rows + subtle seat rhythm.
  for (let row = 0; row < 16; row += 1) {
    const y = 8 + row * 15;
    ctx.fillStyle = row % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, 512, 5);
    ctx.fillStyle = 'rgba(130,155,195,0.09)';
    ctx.fillRect(0, y + 5, 512, 1.5);
    // Individual muted architectural seat dividers.
    ctx.fillStyle = 'rgba(30, 38, 60, 0.55)';
    for (let sx = 0; sx < 512; sx += 8) {
      ctx.fillRect(sx, y + 6, 5, 7);
    }
  }

  // Crisp glowing warm amber aisle staircases & illuminated concourse vomitory arches.
  const aisles = [64, 192, 320, 448];
  aisles.forEach((ax) => {
    // Dark stairwell channel.
    ctx.fillStyle = 'rgba(6, 8, 15, 0.85)';
    ctx.fillRect(ax - 7, 6, 14, 244);
    // Illuminated amber step treads.
    for (let row = 0; row < 16; row += 1) {
      const y = 10 + row * 15;
      ctx.fillStyle = 'rgba(255, 190, 96, 0.55)';
      ctx.fillRect(ax - 5, y, 10, 2);
    }
    // Concourse tunnel vomitory portal midway up the tier.
    ctx.fillStyle = '#05070e';
    ctx.fillRect(ax - 18, 178, 36, 46);
    ctx.strokeStyle = 'rgba(255, 200, 120, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ax - 18, 178, 36, 46);
    // Subtle warm interior concourse glow.
    const vg = ctx.createLinearGradient(0, 178, 0, 224);
    vg.addColorStop(0, 'rgba(255, 178, 92, 0.32)');
    vg.addColorStop(1, 'rgba(255, 140, 62, 0.04)');
    ctx.fillStyle = vg;
    ctx.fillRect(ax - 16, 180, 32, 42);
  });

  // Top brushed-steel safety rail highlight.
  ctx.fillStyle = 'rgba(180, 205, 240, 0.28)';
  ctx.fillRect(0, 0, 512, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(10, 1);
  return tex;
}

function createBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, 'rgba(255,255,255,0.88)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.42)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.12)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowDotTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlagTexture(variant) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 80;
  const ctx = c.getContext('2d');
  const modes = [
    () => {
      // 0: Excavationpro Gold Emblem
      ctx.fillStyle = '#0d1522'; ctx.fillRect(0, 0, 128, 80);
      ctx.strokeStyle = '#ffcf5c'; ctx.lineWidth = 4; ctx.strokeRect(5, 5, 118, 70);
      ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(64, 14); ctx.lineTo(106, 40); ctx.lineTo(64, 66); ctx.lineTo(22, 40); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#ffda66';
      ctx.font = '900 28px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('EP', 64, 42);
    },
    () => {
      // 1: Neon Equalizer Bars
      ctx.fillStyle = '#111621'; ctx.fillRect(0, 0, 128, 80);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.strokeRect(3, 3, 122, 74);
      const heights = [22, 42, 60, 36, 54, 64, 40, 26];
      heights.forEach((h, i) => {
        ctx.fillStyle = i % 2 === 0 ? '#2be8ff' : '#ffcf5c';
        ctx.fillRect(14 + i * 13, 70 - h, 8, h);
      });
    },
    () => {
      // 2: Resonance Ring / Sonic Wave
      ctx.fillStyle = '#0e1624'; ctx.fillRect(0, 0, 128, 80);
      ctx.strokeStyle = '#38f0da'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(64, 40, 28, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffcf5c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(64, 40, 17, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(64, 40, 6, 0, Math.PI * 2); ctx.fill();
    },
    () => {
      // 3: Bass Drop Lightning Bolt
      ctx.fillStyle = '#1a0f18'; ctx.fillRect(0, 0, 128, 80);
      ctx.strokeStyle = '#ff6a38'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, 120, 72);
      ctx.fillStyle = '#ffd15c';
      ctx.beginPath();
      ctx.moveTo(72, 10); ctx.lineTo(44, 42); ctx.lineTo(64, 42);
      ctx.lineTo(56, 70); ctx.lineTo(86, 36); ctx.lineTo(66, 36);
      ctx.closePath(); ctx.fill();
    },
    () => {
      // 4: Monochrome Soundcheck Checkered Banner
      ctx.fillStyle = '#12151c'; ctx.fillRect(0, 0, 128, 80);
      for (let r = 0; r < 4; r += 1) {
        for (let col = 0; col < 6; col += 1) {
          if ((r + col) % 2 === 0) {
            ctx.fillStyle = '#dce4f0';
            ctx.fillRect(8 + col * 18.6, 8 + r * 16, 18.6, 16);
          }
        }
      }
      ctx.strokeStyle = '#ffcf5c'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, 120, 72);
    }
  ];
  modes[variant % modes.length]();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConsoleTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111620';
  ctx.fillRect(0, 0, 512, 256);
  // Brushed anodized aluminum micro-grain.
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 512, 1);
  }
  // Subtle hardware deck seam lines & edge accent piping.
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(196, 10); ctx.lineTo(196, 246);
  ctx.moveTo(316, 10); ctx.lineTo(316, 246);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(56,232,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 504, 248);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJogTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const cx = 128, cy = 128;
  ctx.fillStyle = '#11151d';
  ctx.beginPath(); ctx.arc(cx, cy, 128, 0, Math.PI * 2); ctx.fill();
  // Vinyl/CDJ concentric micro-grooves.
  for (let r = 34; r < 118; r += 4) {
    ctx.strokeStyle = r % 12 === 0 ? 'rgba(130,220,255,0.22)' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  // Strobe timing dots around outer rim.
  for (let i = 0; i < 36; i += 1) {
    const a = (i / 36) * Math.PI * 2;
    ctx.fillStyle = i % 3 === 0 ? '#ffd15c' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116, i % 3 === 0 ? 3.2 : 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Center CDJ hub disc.
  ctx.fillStyle = '#090c12';
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#eef5ff';
  ctx.font = '800 13px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('EP-1200', cx, cy);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPadLabelTexture(label, hexColor) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#' + hexColor.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 128, 96);
  // Subtle backlit bevel gradient.
  const g = ctx.createRadialGradient(64, 48, 8, 64, 48, 72);
  g.addColorStop(0, 'rgba(255,255,255,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 120, 88);
  ctx.font = '900 26px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(5,8,14,0.88)';
  ctx.fillText(label, 64, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCdjDeckTexture(side = 'left') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  // Brushed dark gunmetal chassis.
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#1c222e');
  grad.addColorStop(1, '#0e1219');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.strokeStyle = 'rgba(130,195,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 496);
  ctx.fillStyle = '#d8e6f8';
  ctx.font = '800 18px ui-monospace, monospace';
  ctx.fillText(side === 'left' ? 'EP CDJ-3000 · DECK A' : 'EP XY-FX · DECK B', 26, 36);
  ctx.fillStyle = '#73e4ff';
  ctx.font = '700 12px ui-monospace, monospace';
  ctx.fillText(side === 'left' ? 'MASTER TEMPO · BEAT SYNC · QUANTIZE' : 'GLASS RISER · BEAT FX · DROP ENGINE', 26, 56);
  // Subtle tempo scale ticks on far right of CDJ deck.
  if (side === 'left') {
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    for (let i = 0; i <= 10; i += 1) {
      const y = 140 + i * 24;
      ctx.fillRect(466, y, i === 5 ? 18 : 10, 2);
    }
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText('TEMPO', 446, 126);
    ctx.fillStyle = '#38f59a';
    ctx.fillRect(464, 259, 6, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMixerFaceplateTexture() {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 1024;
  const ctx = c.getContext('2d');
  // Pro brushed black anodized DJM-A9 faceplate.
  const grad = ctx.createLinearGradient(0, 0, 768, 0);
  grad.addColorStop(0, '#141922');
  grad.addColorStop(0.5, '#1d2432');
  grad.addColorStop(1, '#141922');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 1024);
  for (let y = 0; y < 1024; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, 768, 1);
  }
  ctx.strokeStyle = 'rgba(255,207,92,0.3)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 748, 1004);

  // Header badge.
  ctx.fillStyle = '#ffcf5c';
  ctx.font = '800 22px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DJM-A9 · 4-CH BATTLE MIXER', 384, 48);

  const rowLabels = ['TRIM', 'HI', 'MID', 'COLOR'];
  const rowYs = [138, 252, 366, 480];
  for (let ch = 0; ch < 4; ch += 1) {
    const cx = 112 + ch * 182;
    // Vertical channel separator.
    if (ch > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - 91, 76); ctx.lineTo(cx - 91, 830); ctx.stroke();
    }
    ctx.fillStyle = '#89d8ff';
    ctx.font = '800 18px ui-monospace, monospace';
    ctx.fillText(`CH ${ch + 1}`, cx, 88);

    // Rotary dial tick arcs around each of 4 knobs per channel.
    rowYs.forEach((ry, ri) => {
      ctx.strokeStyle = ri === 3 ? 'rgba(56,232,255,0.55)' : 'rgba(255,255,255,0.36)';
      ctx.lineWidth = 2;
      for (let t = 0; t <= 10; t += 1) {
        const ang = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 32, ry + Math.sin(ang) * 32);
        ctx.lineTo(cx + Math.cos(ang) * 40, ry + Math.sin(ang) * 40);
        ctx.stroke();
      }
      ctx.fillStyle = ri === 3 ? '#61efff' : 'rgba(220,232,248,0.72)';
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.fillText(rowLabels[ri], cx, ry + 54);
    });

    // Fader slot dB scale ticks.
    ctx.fillStyle = 'rgba(235,242,255,0.68)';
    ctx.textAlign = 'right';
    ctx.font = '700 12px ui-monospace, monospace';
    for (let s = 0; s <= 10; s += 1) {
      const sy = 574 + s * 22;
      ctx.fillRect(cx - 26, sy, s % 2 === 0 ? 16 : 9, 2);
      ctx.fillRect(cx + 12, sy, s % 2 === 0 ? 16 : 9, 2);
      if (s % 2 === 0) ctx.fillText(String(10 - s), cx - 32, sy + 4);
    }
    ctx.textAlign = 'center';
  }

  // Horizontal Crossfader ticks.
  ctx.fillStyle = 'rgba(255,207,92,0.82)';
  ctx.font = '700 14px ui-monospace, monospace';
  ctx.fillText('A  <  MAGVEL CROSSFADER  >  B', 384, 886);
  for (let i = 0; i <= 12; i += 1) {
    const x = 184 + i * 33.3;
    ctx.fillStyle = i === 6 ? '#ffcf5c' : 'rgba(255,255,255,0.45)';
    ctx.fillRect(x, 902, 2, i % 3 === 0 ? 18 : 10);
    ctx.fillRect(x, 954, 2, i % 3 === 0 ? 18 : 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSilhouetteCrowdGeometry() {
  return null;
}

function mergeNonIndexedGeos(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  for (const g of parts) totalVerts += g.attributes.position.count;
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  let off = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, off);
    norm.set(g.attributes.normal.array, off);
    off += g.attributes.position.array.length;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  return merged;
}

function mergeColoredGeos(partSpecs) {
  const parts = partSpecs.map(({ geo, color }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    geo.dispose();
    return { g, color: color || [1, 1, 1] };
  });
  let totalVerts = 0;
  for (const p of parts) totalVerts += p.g.attributes.position.count;
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  let off = 0;
  for (const { g, color } of parts) {
    const pArr = g.attributes.position.array;
    const nArr = g.attributes.normal.array;
    pos.set(pArr, off);
    norm.set(nArr, off);
    const cr = color[0], cg = color[1], cb = color[2];
    for (let i = 0; i < pArr.length; i += 3) {
      col[off + i] = cr;
      col[off + i + 1] = cg;
      col[off + i + 2] = cb;
    }
    off += pArr.length;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return merged;
}

function makeLimbGeo(a, b, r0, r1, segs = 5) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = Math.max(0.01, dir.length());
  dir.normalize();
  const geo = new THREE.CylinderGeometry(r1, r0, len, segs);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  geo.applyQuaternion(q);
  const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
  geo.translate(mid.x, mid.y, mid.z);
  return geo;
}

function mergeTexturedGeos(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  for (const g of parts) totalVerts += g.attributes.position.count;
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let off3 = 0;
  let off2 = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, off3);
    norm.set(g.attributes.normal.array, off3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, off2);
    off3 += g.attributes.position.array.length;
    off2 += g.attributes.position.count * 2;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return merged;
}

function createMaleTorsoGeo(segments = 14) {
  // Sculpted athletic male torso: waist -> ribcage -> broad rounded shoulders -> tapered neck.
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.165, 0.01),
    new THREE.Vector2(0.155, 0.16),
    new THREE.Vector2(0.185, 0.36),
    new THREE.Vector2(0.215, 0.49),
    new THREE.Vector2(0.18, 0.56),
    new THREE.Vector2(0.075, 0.60),
    new THREE.Vector2(0.068, 0.66),
    new THREE.Vector2(0.01, 0.665)
  ];
  const g = new THREE.LatheGeometry(pts, segments);
  g.scale(1.06, 1.0, 0.66);
  return g;
}

function createFemaleTorsoGeo(segments = 14) {
  // Sculpted feminine torso: curved hips -> cinched waist -> bust -> slender rounded shoulders -> neck.
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.165, 0.02),
    new THREE.Vector2(0.17, 0.11),
    new THREE.Vector2(0.118, 0.23),
    new THREE.Vector2(0.152, 0.38),
    new THREE.Vector2(0.168, 0.48),
    new THREE.Vector2(0.135, 0.54),
    new THREE.Vector2(0.058, 0.58),
    new THREE.Vector2(0.054, 0.64),
    new THREE.Vector2(0.01, 0.645)
  ];
  const g = new THREE.LatheGeometry(pts, segments);
  g.scale(1.04, 1.0, 0.68);
  return g;
}

function createMaleSilhouetteGeo(handsUp = false) {
  const pantsCol = [0.24, 0.27, 0.35];
  const soleCol = [0.78, 0.80, 0.86];
  const shirtCol = [1.0, 1.0, 1.0];
  const skinCol = [0.96, 0.84, 0.75];
  const hairCol = [0.22, 0.18, 0.17];

  const legL = new THREE.CylinderGeometry(0.068, 0.056, 0.58, 6);
  legL.translate(-0.08, -0.30, 0);
  const legR = new THREE.CylinderGeometry(0.068, 0.056, 0.58, 6);
  legR.translate(0.08, -0.30, 0);
  const shoeL = new THREE.BoxGeometry(0.095, 0.055, 0.155);
  shoeL.translate(-0.08, -0.60, 0.028);
  const shoeR = new THREE.BoxGeometry(0.095, 0.055, 0.155);
  shoeR.translate(0.08, -0.60, 0.028);
  const t = createMaleTorsoGeo(8);
  const h = new THREE.SphereGeometry(0.112, 7, 5);
  h.scale(0.92, 1.09, 0.96);
  h.translate(0, 0.77, 0);
  const hairCap = new THREE.SphereGeometry(0.116, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairCap.scale(0.94, 1.08, 1.0);
  hairCap.translate(0, 0.79, -0.01);

  const specs = [
    { geo: legL, color: pantsCol },
    { geo: legR, color: pantsCol },
    { geo: shoeL, color: soleCol },
    { geo: shoeR, color: soleCol },
    { geo: t, color: shirtCol },
    { geo: h, color: skinCol },
    { geo: hairCap, color: hairCol }
  ];
  [-1, 1].forEach((side) => {
    const sh = [side * 0.21, 0.50, 0.01];
    const el = handsUp ? [side * 0.28, 0.72, 0.03] : [side * 0.24, 0.27, 0.02];
    const ha = handsUp ? [side * 0.31, 0.98, 0.06] : [side * 0.21, 0.07, 0.08];
    const shoulder = new THREE.SphereGeometry(0.044, 5, 4);
    shoulder.translate(sh[0], sh[1], sh[2]);
    const upper = makeLimbGeo(sh, el, 0.042, 0.035, 5);
    const fore = makeLimbGeo(el, ha, 0.034, 0.026, 5);
    const hand = new THREE.SphereGeometry(0.034, 5, 4);
    hand.translate(ha[0], ha[1], ha[2]);
    specs.push(
      { geo: shoulder, color: shirtCol },
      { geo: upper, color: shirtCol },
      { geo: fore, color: skinCol },
      { geo: hand, color: skinCol }
    );
  });
  return mergeColoredGeos(specs);
}

function createFemaleSilhouetteGeo(handsUp = false) {
  const pantsCol = [0.24, 0.27, 0.35];
  const soleCol = [0.78, 0.80, 0.86];
  const shirtCol = [1.0, 1.0, 1.0];
  const skinCol = [0.96, 0.84, 0.75];
  const hairCol = [0.22, 0.18, 0.17];

  const legL = new THREE.CylinderGeometry(0.06, 0.048, 0.56, 6);
  legL.translate(-0.072, -0.29, 0);
  const legR = new THREE.CylinderGeometry(0.06, 0.048, 0.56, 6);
  legR.translate(0.072, -0.29, 0);
  const shoeL = new THREE.BoxGeometry(0.084, 0.050, 0.145);
  shoeL.translate(-0.072, -0.58, 0.026);
  const shoeR = new THREE.BoxGeometry(0.084, 0.050, 0.145);
  shoeR.translate(0.072, -0.58, 0.026);
  const t = createFemaleTorsoGeo(8);
  const h = new THREE.SphereGeometry(0.105, 7, 5);
  h.scale(0.90, 1.08, 0.95);
  h.translate(0, 0.74, 0);
  const hairCrown = new THREE.SphereGeometry(0.11, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hairCrown.scale(0.94, 1.08, 1.02);
  hairCrown.translate(0, 0.76, -0.012);
  const hairBack = new THREE.CylinderGeometry(0.108, 0.148, 0.34, 6);
  hairBack.scale(1.06, 1.0, 0.56);
  hairBack.translate(0, 0.61, -0.058);

  const specs = [
    { geo: legL, color: pantsCol },
    { geo: legR, color: pantsCol },
    { geo: shoeL, color: soleCol },
    { geo: shoeR, color: soleCol },
    { geo: t, color: shirtCol },
    { geo: h, color: skinCol },
    { geo: hairCrown, color: hairCol },
    { geo: hairBack, color: hairCol }
  ];
  [-1, 1].forEach((side) => {
    const sh = [side * 0.165, 0.47, 0.01];
    const el = handsUp ? [side * 0.23, 0.68, 0.03] : [side * 0.195, 0.25, 0.02];
    const ha = handsUp ? [side * 0.26, 0.92, 0.06] : [side * 0.17, 0.08, 0.07];
    const shoulder = new THREE.SphereGeometry(0.036, 5, 4);
    shoulder.translate(sh[0], sh[1], sh[2]);
    const upper = makeLimbGeo(sh, el, 0.035, 0.028, 5);
    const fore = makeLimbGeo(el, ha, 0.028, 0.021, 5);
    const hand = new THREE.SphereGeometry(0.028, 5, 4);
    hand.translate(ha[0], ha[1], ha[2]);
    specs.push(
      { geo: shoulder, color: shirtCol },
      { geo: upper, color: shirtCol },
      { geo: fore, color: skinCol },
      { geo: hand, color: skinCol }
    );
  });
  return mergeColoredGeos(specs);
}

const CAMERA_PRESETS = {
  stage: { pos: [0.35, 2.40, 2.42], yaw: 0.05, pitch: -0.15, fov: 68, label: 'Stage' },
  band:  { dynamic: true, pos: [0.0, 2.25, -4.55], target: [0, 1.85, 2.3], fov: 56, label: 'Band' },
  drone: { dynamic: true, pos: [4.5, 4.8, -14.8], target: [0, 2.6, -1.2], fov: 58, label: 'Drone' },
  crane: { dynamic: true, pos: [8.5, 4.8, -5.5], target: [0, 1.9, -2.6], fov: 60, label: 'Crane' },
  rail:  { dynamic: true, pos: [0.0, 1.55, -7.6], target: [0, 2.3, -1.0], fov: 62, label: 'Rail' },
  pov:   { pos: [0.0,  1.84, 0.22], yaw: 0.0,  pitch: -0.175, fov: 62, label: 'POV' },
  wide:  { pos: [-1.45, 2.46, 2.45], yaw: -0.20, pitch: -0.14, fov: 68, label: 'Wide' }
};

function createBassDrumHeadTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;
  ctx.fillStyle = '#0c0f16';
  ctx.fillRect(0, 0, 512, 512);
  const rad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 248);
  rad.addColorStop(0.0, '#1e2433');
  rad.addColorStop(0.75, '#0e1119');
  rad.addColorStop(1.0, '#05070a');
  ctx.fillStyle = rad;
  ctx.beginPath(); ctx.arc(cx, cy, 248, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffcf5c';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(cx, cy, 232, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 208, 0, Math.PI * 2); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('EXCAVATIONPRO', cx, cy - 26);
  ctx.fillStyle = '#ffcf5c';
  ctx.font = '800 34px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText('L I V E', cx, cy + 28);

  // Ported kick vent ring lower-right.
  ctx.fillStyle = '#030407';
  ctx.beginPath(); ctx.arc(cx + 108, cy + 114, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#cfd8e8';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx + 108, cy + 114, 34, 0, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStageDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  // Deep touring matte slate decking.
  ctx.fillStyle = '#131824';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle recessed modular steel deck tiles (4x4 grid).
  const step = 128;
  for (let gx = 0; gx < 4; gx += 1) {
    for (let gy = 0; gy < 4; gy += 1) {
      const shade = ((gx + gy) % 2 === 0) ? '#151b29' : '#121722';
      ctx.fillStyle = shade;
      ctx.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);
      // Soft diagonal sheen highlight inside each deck plate.
      const g = ctx.createLinearGradient(gx * step, gy * step, (gx + 1) * step, (gy + 1) * step);
      g.addColorStop(0, 'rgba(255,255,255,0.035)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.005)');
      g.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = g;
      ctx.fillRect(gx * step + 4, gy * step + 4, step - 8, step - 8);
      // Bevel seam groove.
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(gx * step + 1.5, gy * step + 1.5, step - 3, step - 3);
      ctx.strokeStyle = 'rgba(130,165,215,0.09)';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx * step + 4.5, gy * step + 4.5, step - 9, step - 9);
    }
  }

  // Fine anti-slip diamond-grip micro-pattern.
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 12; y < 512; y += 24) {
    for (let x = 12; x < 512; x += 24) {
      ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.fillRect(x + 11, y + 11, 2, 2);
    }
  }

  // Subtle brushed aluminum cable-run channel strip accents.
  ctx.fillStyle = 'rgba(100,126,168,0.12)';
  ctx.fillRect(0, 250, 512, 12);
  ctx.fillStyle = 'rgba(56,232,255,0.08)';
  ctx.fillRect(0, 255, 512, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.35);
  return tex;
}

function createStageHeaderTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, c.width, c.height);
  const grad = ctx.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0, 'rgba(43,232,255,0.28)');
  grad.addColorStop(0.5, 'rgba(255,207,92,0.34)');
  grad.addColorStop(1, 'rgba(255,79,216,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#ffcf5c';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXCAVATIONPRO', c.width / 2, c.height / 2 + 2);
  ctx.fillStyle = '#38e8ff';
  ctx.fillRect(46, 76, 86, 8);
  ctx.fillRect(c.width - 132, 76, 86, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDjBackBadgeTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 384;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Subtle dark shadow for crisp readability on dark hoodie fabric.
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 10;

  // Stacked clean typography: EXCAVATIONPRO / rule / MUSIC / STUDIO.
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText('EXCAVATIONPRO', c.width / 2, 108);

  // Subtle thin gold horizontal rule.
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffcf5c';
  ctx.fillRect(108, 152, c.width - 216, 4);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 10;

  // Wide-tracked MUSIC line in warm gold.
  ctx.fillStyle = '#ffcf5c';
  ctx.font = '800 58px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText('M U S I C', c.width / 2, 212);

  // Wide-tracked STUDIO line in crisp ice-white.
  ctx.fillStyle = '#e6f2ff';
  ctx.font = '700 46px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText('S T U D I O', c.width / 2, 280);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHolodeckDiscTexture(coreHex, gridHex, rimHex) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;

  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.clip();

  // Bright constant luminous radial plasma glow across the entire holodeck top.
  const rad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 252);
  rad.addColorStop(0.0, coreHex);
  rad.addColorStop(0.32, gridHex);
  rad.addColorStop(0.76, rimHex);
  rad.addColorStop(1.0, coreHex);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp subtle holodeck energy panel tint so grid lines pop with depth.
  const darken = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
  darken.addColorStop(0.0, 'rgba(255,255,255,0.22)');
  darken.addColorStop(0.65, 'rgba(8,14,24,0.22)');
  darken.addColorStop(1.0, 'rgba(8,14,24,0.12)');
  ctx.fillStyle = darken;
  ctx.fillRect(0, 0, 512, 512);

  // Glowing Holodeck Cartesian grid lines (soft bloom pass + razor-sharp core pass).
  const step = 36;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.beginPath();
  for (let p = cx % step; p < 512; p += step) {
    ctx.moveTo(p, 0); ctx.lineTo(p, 512);
    ctx.moveTo(0, p); ctx.lineTo(512, p);
  }
  ctx.stroke();

  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  for (let p = cx % step; p < 512; p += step) {
    ctx.moveTo(p, 0); ctx.lineTo(p, 512);
    ctx.moveTo(0, p); ctx.lineTo(512, p);
  }
  ctx.stroke();

  // Concentric calibration rings.
  [85, 165, 228].forEach((r, idx) => {
    ctx.lineWidth = idx === 2 ? 5 : 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  });

  // 16 short radial perimeter calibration tick marks.
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffffff';
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
    ctx.lineTo(cx + Math.cos(a) * 240, cy + Math.sin(a) * 240);
    ctx.stroke();
  }

  // White-hot outer rim highlight.
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy, 244, 0, Math.PI * 2); ctx.stroke();

  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MOON_CYCLE_SECONDS = 1440; // 24-min full loop: ~20 min visible slow drift, ~4 min dark interval.

const WALL_VISUALIZERS = [
  { id: 'neon-prism-tunnel', name: 'Neon Prism Tunnel' },
  { id: 'solar-corona', name: 'Solar Corona' },
  { id: 'cyber-horizon', name: 'Cyber Horizon' },
  { id: 'liquid-aurora', name: 'Liquid Aurora' },
  { id: 'fractal-kaleidoscope', name: 'Fractal Kaleidoscope' },
  { id: 'hyper-matrix', name: 'Hyper Spectrum Matrix' },
  { id: 'starfield-warp', name: 'Warp Speed Nebula' },
  { id: 'soundwave-cathedral', name: 'Soundwave Cathedral' }
];

function createMoonTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;

  // Bright luminous ivory-silver lunar sphere base.
  const base = ctx.createRadialGradient(cx - 28, cy - 28, 12, cx, cy, 256);
  base.addColorStop(0.0, '#ffffff');
  base.addColorStop(0.45, '#f6f2e8');
  base.addColorStop(0.84, '#e5dfd2');
  base.addColorStop(1.0, '#d2ccc2');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dark basalt maria (organic overlapping pools like Mare Imbrium / Tranquillitatis).
  const maria = [
    [182, 168, 74, 58, -0.3, 0.24],
    [138, 224, 54, 46, 0.4, 0.20],
    [248, 198, 44, 34, 0.1, 0.19],
    [298, 214, 62, 48, -0.2, 0.24],
    [332, 276, 48, 36, 0.25, 0.22],
    [214, 294, 52, 32, -0.1, 0.16],
    [176, 128, 38, 28, 0.15, 0.18],
    [308, 148, 34, 24, -0.4, 0.17]
  ];
  maria.forEach(([x, y, rx, ry, rot, a]) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const mg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    mg.addColorStop(0.0, `rgba(148, 146, 152, ${a})`);
    mg.addColorStop(0.65, `rgba(170, 168, 172, ${a * 0.65})`);
    mg.addColorStop(1.0, 'rgba(182, 178, 170, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Seeded subtle crater rings with lit rims & soft interiors.
  const rand = seededRand(1969);
  for (let i = 0; i < 42; i += 1) {
    const x = 40 + rand() * 432;
    const y = 40 + rand() * 432;
    const r = 4 + rand() * 19;
    ctx.fillStyle = `rgba(150, 146, 142, ${0.07 + rand() * 0.11})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + rand() * 0.25})`;
    ctx.lineWidth = Math.max(1, r * 0.14);
    ctx.beginPath(); ctx.arc(x - r * 0.08, y - r * 0.08, r * 0.94, 0, Math.PI * 2); ctx.stroke();
  }

  // Faint bright Tycho-style ray highlight in lower hemisphere.
  const tycho = ctx.createRadialGradient(236, 376, 2, 236, 376, 90);
  tycho.addColorStop(0, 'rgba(255,255,255,0.42)');
  tycho.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = tycho;
  ctx.fillRect(140, 280, 192, 192);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTrussSegment(len, width, axis, mat) {
  const hw = width * 0.5;
  const chordR = Math.max(0.024, width * 0.055);
  const braceR = chordR * 0.65;
  const corners = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]];
  const geos = [];
  const pushGeo = (geo, px, py, pz, rx = 0, ry = 0, rz = 0) => {
    const g = geo.clone();
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(px, py, pz);
    geos.push(g);
  };
  const chordGeo = new THREE.CylinderGeometry(chordR, chordR, len, 6);
  corners.forEach(([cx, cz]) => {
    if (axis === 'x') pushGeo(chordGeo, 0, cx, cz, 0, 0, Math.PI / 2);
    else if (axis === 'z') pushGeo(chordGeo, cx, cz, 0, Math.PI / 2, 0, 0);
    else pushGeo(chordGeo, cx, 0, cz);
  });
  const bays = Math.max(2, Math.round(len / Math.max(0.75, width * 1.45)));
  const step = len / bays;
  const diagLen = Math.hypot(width, step);
  const diagGeo = new THREE.CylinderGeometry(braceR, braceR, diagLen, 5);
  const ringGeo = new THREE.BoxGeometry(width, braceR * 2, braceR * 2);
  for (let i = 0; i < bays; i += 1) {
    const p0 = -len * 0.5 + (i + 0.5) * step;
    const flip = i % 2 === 0 ? 1 : -1;
    const ang = Math.atan2(width, step) * flip;
    if (axis === 'y') {
      pushGeo(diagGeo, 0, p0, hw, 0, 0, ang);
      pushGeo(diagGeo, 0, p0, -hw, 0, 0, -ang);
      pushGeo(ringGeo, 0, -len * 0.5 + i * step, hw);
    } else if (axis === 'x') {
      pushGeo(diagGeo, p0, 0, hw, 0, 0, Math.PI / 2 + ang);
      pushGeo(diagGeo, p0, 0, -hw, 0, 0, Math.PI / 2 - ang);
    } else {
      pushGeo(diagGeo, hw, 0, p0, Math.PI / 2 + ang, 0, 0);
      pushGeo(diagGeo, -hw, 0, p0, Math.PI / 2 - ang, 0, 0);
    }
  }
  chordGeo.dispose(); diagGeo.dispose(); ringGeo.dispose();
  const merged = mergeNonIndexedGeos(geos);
  geos.forEach((g) => g.dispose());
  return new THREE.Mesh(merged, mat);
}

function createFlameHaloTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,248,200,1.0)');
  g.addColorStop(0.22, 'rgba(255,180,70,0.88)');
  g.addColorStop(0.55, 'rgba(255,95,20,0.32)');
  g.addColorStop(1.0, 'rgba(255,40,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class DJStage3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.reducedFlash = !!opts.reducedFlash;
    this.density = opts.density || 'high';
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.raycaster = new THREE.Raycaster();
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();

    // Camera look / zoom / preset state (zero automatic bounce or shake!).
    this.cameraMode = 'stage';
    const defCam = CAMERA_PRESETS.stage;
    this.curCamPos = new THREE.Vector3(...defCam.pos);
    this.targetCamPos = new THREE.Vector3(...defCam.pos);
    this.baseYaw = defCam.yaw;
    this.targetBaseYaw = defCam.yaw;
    this.basePitch = defCam.pitch;
    this.targetBasePitch = defCam.pitch;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.baseFov = defCam.fov;
    this.targetFov = defCam.fov;
    this._camQuat = new THREE.Quaternion();
    this._targetQuat = new THREE.Quaternion();
    this._camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._camLookMat = new THREE.Matrix4();
    this._camTargetVec = new THREE.Vector3();
    this._camDynPos = new THREE.Vector3();
    this._camUp = new THREE.Vector3(0, 1, 0);
    this._camOffsetQuat = new THREE.Quaternion();

    // Interactive targets for raycasting.
    this.interactables = [];
    this.padMeshes = {};
    this.faderCapMeshes = [];
    this.vuSegments = [];
    this.speakerCones = [];
    this.speakerRings = [];
    this.speakerStacks = [];
    this.djBackCanvas = null;
    this.djBackCtx = null;
    this.djBackTex = null;
    this.djBackTrimMats = [];
    this.djBackGlowLight = null;
    this.flankingWallSpeakers = [];
    this.flankingWallConeInst = null;
    this.flankingWallCapInst = null;
    this.flankingWallLedInst = null;
    this._wallConeMat4 = new THREE.Matrix4();
    this._wallCapMat4 = new THREE.Matrix4();
    this._wallTmpPos = new THREE.Vector3();
    this.mixerKnobs = [];
    this.masterVuL = [];
    this.masterVuR = [];
    this.boothFrontLedMats = [];
    this.stageLipLedMat = null;
    this.stadiumRibbonMat = null;
    this.headerGlowMat = null;
    this.movingHeads = [];
    this.crossfaderCap = null;
    this.handLeftKnobIdx = -1;
    this.handLeftKnobUntil = 0;
    this.laserBeams = [];
    this.flameGroups = [];
    this.co2Columns = [];
    this.flags = [];
    this.frontFans = [];
    this.midPairs = [];
    this.midMat = null;
    this.crowdWristbandMat = null;
    this.midActiveScale = 1.0;
    this.midHandsUpRatio = 0.04;
    this.midJumpAge = 99;
    this.midJumpAmp = 0;
    this.lastCrowdKickId = 0;
    this.lastCrowdSnareId = 0;
    this.crowdBeatImpulse = 0;
    this.crowdSnareImpulse = 0;
    this.lastMaxFrontJumpY = 0;
    this.lastAvgFrontJumpY = 0;
    this.lastMaxMidJumpY = 0;
    this.lastFrontArmsCrossed = 0;
    this.fireworks = [];
    this.confetti = null;
    this.confettiData = [];
    this.lastWallRedraw = 0;
    this.lastScreenRedraw = 0;
    this.lastFireworkAt = 0;
    this.lastDropSeen = null;
    this.wallVisIdx = 0;
    this.lastWallTrackKey = '';
    this.tvFeed = null;
    this.tvBlend = 0;
    this.rearTvBlend = 0;
    this.sideTvBlend = 0;
    this.tvState = { mode: 'mix', layout: 'rear-tv', active: false, channelTitle: '', channelUrl: '', poolSize: 0, status: 'idle', muted: true };
    this.rearWallCanvas = null;
    this.rearWallCtx = null;
    this.rearWallTex = null;
    this.ribbonCanvas = null;
    this.ribbonCtx = null;
    this.ribbonTex = null;
    this._ribbonKey = '';
    this.qualitySetting = 'auto';
    this.activeQuality = 'high';
    this.nextRareFireworkAt = performance.now() + 26000 + Math.random() * 24000;
    this.moonStartMs = performance.now();
    this.moonPhaseOffset = 0.26;
    this.moonManualPhase = null;
    this.moonGroup = null;
    this.moonMesh = null;
    this.moonHaloInner = null;
    this.moonHaloOuter = null;
    this.moonLight = null;
    this.moonPhase = this.moonPhaseOffset;
    this.moonVisibility = 1;
    this.starMat = null;
    this.wallStarSeeds = Array.from({ length: 140 }, (_, i) => {
      const r = seededRand(9001 + i * 37);
      return { a: r() * Math.PI * 2, d: 0.08 + r() * 0.92, spd: 0.35 + r() * 0.85, sz: 1 + r() * 2.5 };
    });
    this.handLeftPress = { x: -0.5, z: -1.16, timer: 0 };
    this.handRightTarget = { x: 0.56, y: 1.07, z: -1.14 };

    // Active Visual FX Module renderer (draws live module art directly onto the 3D mix board glass!).
    this.activeModuleEntry = null;
    this.activeModuleMeta = null;

    // Balanced Style/Tempo Light FX & High-Detail Rigged Stage Dancers.
    this.laserPower = 0;
    this.showStyle = 'warm';
    this.showSection = 'intro';
    this.lightingCue = 'intimate-fan';
    this.autoDropCount = 0;
    this.autoDjHypeArmUntil = 0;
    this.autoDropShowcaseUntil = 0;
    this.autoBlinderBoostUntil = 0;
    this.stageFloorPools = [];
    this.stageGroundHaze = [];
    this.precisionLasers = [];
    this.precisionLaserMats = [];
    this.warmStringBulbs = [];
    this.warmFloodLight = null;
    this.blinders = [];
    this.coldSparks = null;
    this.sparkData = [];
    this.coldSparkUntil = 0;
    this.coldSparkCooldown = 0;
    this.warmEmbers = null;
    this.warmEmberMeta = [];
    this.trussUplights = [];
    this.stageDancers = [];
    this.dancerRisers = [];
    this.dancersLoaded = 0;
    this.dancerClips = [];

    // Working 3-piece live Air Band on expanded rear mainstage!
    this.bandLoaded = 0;
    this.bandInstrumentsLoaded = 0;
    this.bandDrummer = null;
    this.bandGuitarist = null;
    this.bandSinger = null;
    this.bandDrumKit = null;
    this.bandDrumParts = {};
    this.bandRiserLedMat = null;
    this.bandDrumKickPulse = 0;
    this.lastBandKickId = 0;
    this.bandDrumSnarePulse = 0;
    this.bandCymbalTilt = 0;
    this.bandCymbalVel = 0;
    this.bandTomPulseL = 0;
    this.bandTomPulseR = 0;
    this.bandSingerMouthOpen = 0;
    this.bandGuitarAmpLed = null;
    this.bandLastAudibleMs = 0;
    this.bandPlayingLatch = false;
    this.bandDrummerHipsY = 0;
    this.bandDrummerTimeScale = 0;
    this.bandSingerMaxArmDeltaDeg = 0;
    this.bandGuitaristMaxYawStepDeg = 0;
    this.bandThroneGroup = null;
    this.rearScreenPos = [0, 5.75, 4.95];

    // Smooth human DJ movement state (zero beat bouncing!).
    this.djCurYaw = 0;
    this.djCurRoll = 0;
    this.djCurLean = -0.15;
    this.djHeadCurX = 0.11;
    this.djHeadCurY = 0;

    // Reusable IK scratch vectors (zero per-frame allocations).
    this._ikUp = new THREE.Vector3(0, 1, 0);
    this._ikFallback = new THREE.Vector3(1, 0, 0);
    this._ikTmpA = new THREE.Vector3();
    this._ikTmpB = new THREE.Vector3();
    this._ikTmpC = new THREE.Vector3();
    this._ikDir = new THREE.Vector3();
    this._ikOrtho = new THREE.Vector3();
    this._ikElbow = new THREE.Vector3();
    this._ikShL = new THREE.Vector3();
    this._ikShR = new THREE.Vector3();
    this._ikHintL = new THREE.Vector3(-0.56, 0.80, -0.48);
    this._ikHintR = new THREE.Vector3(0.56, 0.80, -0.48);
    this._ikPovBaseL = new THREE.Vector3(-0.76, 0.84, -0.32);
    this._ikPovBaseR = new THREE.Vector3(0.76, 0.84, -0.32);
    this._ikTgtL = new THREE.Vector3();
    this._ikTgtR = new THREE.Vector3();
    this._ikWristQuat = new THREE.Quaternion();
    this._ikHandEuler = new THREE.Euler();

    // Smooth palette colors.
    this.curSkyTop = new THREE.Color(VIBE_PALETTES.edm.skyTop);
    this.curSkyMid = new THREE.Color(VIBE_PALETTES.edm.skyMid);
    this.curSkyHor = new THREE.Color(VIBE_PALETTES.edm.skyHorizon);
    this.curPrimary = new THREE.Color(VIBE_PALETTES.edm.primary);
    this.curSecondary = new THREE.Color(VIBE_PALETTES.edm.secondary);

    this.initRenderer();
    this.initScene();
    this.resize();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x160f24, 0.0082);

    this.camera = new THREE.PerspectiveCamera(this.baseFov, this.width / Math.max(1, this.height), 0.1, 280);
    this.camera.position.copy(this.curCamPos);
    this.camera.rotation.order = 'YXZ';

    // Base dusk lighting tuned for cinematic twilight contrast.
    this.hemi = new THREE.HemisphereLight(0x7c8fe8, 0x261420, 0.72);
    this.scene.add(this.hemi);

    this.sunRim = new THREE.DirectionalLight(0xff8c5a, 1.25);
    this.sunRim.position.set(0, 16, -75);
    this.scene.add(this.sunRim);

    // Warm crowd fill light so sculpted male & female front-row fans read crisply at night!
    this.boothKey = new THREE.PointLight(0xffcfa0, 3.0, 8.5, 1.35);
    this.boothKey.position.set(0, 2.25, -0.45);
    this.scene.add(this.boothKey);

    this.crowdFrontFill = new THREE.DirectionalLight(0xffc9a3, 0.62);
    this.crowdFrontFill.position.set(0, 5.5, 3.5);
    this.scene.add(this.crowdFrontFill);

    this.boothRim = new THREE.PointLight(0x6bdcff, 1.2, 5.5, 1.5);
    this.boothRim.position.set(-0.9, 1.7, -0.65);
    this.scene.add(this.boothRim);

    // Front DJ & booth key light so Crowd Drone / Crane / Rail shots illuminate the DJ crisply!
    this.djFrontKey = new THREE.PointLight(0xffe1c2, 2.6, 14, 1.3);
    this.djFrontKey.position.set(0, 3.2, -4.6);
    this.scene.add(this.djFrontKey);

    this.stageWashL = new THREE.PointLight(0x2be8ff, 22, 48, 1.4);
    this.stageWashL.position.set(-14, 7, -12);
    this.scene.add(this.stageWashL);

    this.stageWashR = new THREE.PointLight(0xff4fd8, 22, 48, 1.4);
    this.stageWashR.position.set(14, 7, -12);
    this.scene.add(this.stageWashR);

    this.pyroLightL = new THREE.PointLight(0xff7722, 0, 32, 1.5);
    this.pyroLightL.position.set(-5.5, 5.2, -4.5);
    this.scene.add(this.pyroLightL);

    this.pyroLightR = new THREE.PointLight(0xff7722, 0, 32, 1.5);
    this.pyroLightR.position.set(5.5, 5.2, -4.5);
    this.scene.add(this.pyroLightR);

    // Lightweight procedural dusk/stage environment map so PBR materials on high-detail dancers gleam!
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const envGeo = new THREE.SphereGeometry(20, 16, 12);
      const envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0); vec3 c = mix(vec3(0.14,0.10,0.18), vec3(0.95,0.62,0.42), smoothstep(0.28,0.52,h)); c = mix(c, vec3(0.28,0.48,0.88), smoothstep(0.58,0.92,h)); gl_FragColor = vec4(c, 1.0); }'
      });
      envScene.add(new THREE.Mesh(envGeo, envMat));
      this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
      envGeo.dispose(); envMat.dispose(); pmrem.dispose();
    } catch (e) { /* graceful fallback without IBL */ }

    this.buildSkyAndCity();
    this.buildStageDeck();
    this.buildStadiumAndWalls();
    this.buildSpeakers();
    this.buildFlankingSpeakerWalls();
    this.buildCrowd();
    this.buildLasers();
    this.buildAdvancedLightingFX();
    this.buildPyroAndFX();
    this.buildBoothAndHands();
    this.buildDJCharacter();
    this.buildStageDancerRisers();
    this.loadStageDancers();
    this.buildStageBandRigs();
    this.loadStageBand();
    this.setQuality('auto');
    this.setCameraMode('stage', true);
  }

  buildAdvancedLightingFX() {
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x161b26, metalness: 0.78, roughness: 0.34 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x455066, metalness: 0.85, roughness: 0.25 });
    const glowTex = createGlowDotTexture();
    const beamTex = createBeamTexture();

    // 1. Precision Laser Show Banks (3 truss-mounted housings × 10 razor-thin beams = 30 additive lasers).
    const bankDefs = [
      { x: -5.5, y: 9.4, z: -4.2, side: -1 },
      { x:  5.5, y: 9.4, z: -4.2, side:  1 },
      { x:  0.0, y: 8.75, z: -4.25, side: 0 }
    ];
    const thinBeamGeo = new THREE.CylinderGeometry(0.014, 0.14, 38, 6, 1, true);
    thinBeamGeo.translate(0, -19, 0);
    bankDefs.forEach((bk, bi) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.36), housingMat);
      box.position.set(bk.x, bk.y, bk.z);
      this.scene.add(box);
      for (let i = 0; i < 10; i += 1) {
        const u = (i / 9) - 0.5;
        const mat = new THREE.MeshBasicMaterial({
          color: bi === 2 ? 0x38f5d5 : (bk.side < 0 ? 0x2be8ff : 0xff4fd8),
          map: beamTex,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const beam = new THREE.Mesh(thinBeamGeo, mat);
        beam.position.set(bk.x + u * 0.52, bk.y - 0.12, bk.z);
        this.scene.add(beam);
        this.precisionLasers.push({ mesh: beam, mat, bank: bi, side: bk.side, idx: i, u });
        this.precisionLaserMats.push(mat);
      }
    });

    // 2. Warm Edison String Lights catenary arc across the front portal truss (Country / Chill / R&B).
    const bulbGeo = new THREE.SphereGeometry(0.068, 8, 6);
    const bulbCount = 24;
    const cordPts = [];
    for (let i = 0; i < bulbCount; i += 1) {
      const u = i / (bulbCount - 1);
      const bx = -5.9 + u * 11.8;
      const sag = Math.sin(u * Math.PI) * 0.72;
      const by = 9.32 - sag;
      const bz = -4.0;
      cordPts.push(new THREE.Vector3(bx, by + 0.06, bz));
      const bMat = new THREE.MeshBasicMaterial({ color: 0xffd280, transparent: true, opacity: 0.25 });
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.set(bx, by, bz);
      const haloMat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xffc668, transparent: true, opacity: 0.08,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(0.68, 0.68, 1);
      bulb.add(halo);
      this.scene.add(bulb);
      this.warmStringBulbs.push({ mesh: bulb, mat: bMat, haloMat, phase: i * 0.5 });
    }
    const cordGeo = new THREE.BufferGeometry().setFromPoints(cordPts);
    this.scene.add(new THREE.Line(cordGeo, new THREE.LineBasicMaterial({ color: 0x222630 })));

    this.warmFloodLight = new THREE.PointLight(0xffd699, 0, 28, 1.25);
    this.warmFloodLight.position.set(0, 6.8, -5.2);
    this.scene.add(this.warmFloodLight);

    // 3. 4-Lite Audience Blinders along front truss (chorus hits & drops).
    [-4.2, -1.6, 1.6, 4.2].forEach((bx) => {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.22), housingMat);
      pod.position.set(bx, 9.95, -4.38);
      const faceMat = new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0.12 });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.32), faceMat);
      face.position.set(0, 0, -0.115);
      face.rotation.y = Math.PI;
      const flareMat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xffe49e, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      const flare = new THREE.Sprite(flareMat);
      flare.scale.set(3.2, 3.2, 1);
      flare.position.set(0, 0, -0.25);
      pod.add(face, flare);
      this.scene.add(pod);
      this.blinders.push({ faceMat, flareMat });
    });

    // 4. Stage-Lip Cold-Spark Gerb Fountains (6 emitters sharing 180 cascading gold spark particles).
    this.sparkEmitters = [-4.6, -2.8, -1.4, 1.4, 2.8, 4.6];
    this.sparkEmitters.forEach((sx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.10, 10), trimMat);
      cup.position.set(sx, 0.08, -2.32);
      this.scene.add(cup);
    });
    const spCount = 180;
    const spPos = new Float32Array(spCount * 3);
    for (let i = 0; i < spCount; i += 1) {
      spPos[i * 3] = 0; spPos[i * 3 + 1] = -10; spPos[i * 3 + 2] = 0;
      this.sparkData.push({
        em: i % this.sparkEmitters.length,
        x: 0, y: -10, z: -2.32, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.7 + Math.random() * 0.55
      });
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    this.coldSparkMat = new THREE.PointsMaterial({
      color: 0xffe49e, size: 0.34, map: glowTex, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.coldSparks = new THREE.Points(spGeo, this.coldSparkMat);
    this.scene.add(this.coldSparks);

    // 5. Warm Floating Bokeh / Firefly Embers (Country / Chill / R&B atmosphere).
    const emCount = 120;
    const emPos = new Float32Array(emCount * 3);
    const rand = seededRand(5150);
    for (let i = 0; i < emCount; i += 1) {
      const x = (rand() * 2 - 1) * 14.5;
      const y = 0.6 + rand() * 8.2;
      const z = -2.0 - rand() * 16.0;
      emPos[i * 3] = x; emPos[i * 3 + 1] = y; emPos[i * 3 + 2] = z;
      this.warmEmberMeta.push({ x, y, z, spd: 0.25 + rand() * 0.45, ph: rand() * Math.PI * 2 });
    }
    const emGeo = new THREE.BufferGeometry();
    emGeo.setAttribute('position', new THREE.BufferAttribute(emPos, 3));
    this.warmEmberMat = new THREE.PointsMaterial({
      color: 0xffcf78, size: 0.48, map: glowTex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.warmEmbers = new THREE.Points(emGeo, this.warmEmberMat);
    this.scene.add(this.warmEmbers);

    // 6. Portal Truss Architectural Uplights inside all 4 mainstage truss towers.
    const upGeo = new THREE.CylinderGeometry(0.18, 0.24, 10.6, 8, 1, true);
    [[-6.4, -4.2], [6.4, -4.2], [-6.4, 4.4], [6.4, 4.4]].forEach(([ux, uz]) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38e8ff, map: beamTex, transparent: true, opacity: 0.14,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const m = new THREE.Mesh(upGeo, mat);
      m.position.set(ux, 4.7, uz);
      this.scene.add(m);
      this.trussUplights.push(mat);
    });
  }

  buildStageDancerRisers() {
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x161c28, roughness: 0.36, metalness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b4456, roughness: 0.25, metalness: 0.88 });
    const glowTex = createGlowDotTexture();
    const specs = [
      { x: -3.35, z: -1.22, col: 0x38e8ff, coreHex: '#e6ffff', gridHex: '#4ff4ff', rimHex: '#16b8ff', keyCol: 0xfff0dd, rimCol: 0x38e8ff },
      { x:  3.35, z: -1.22, col: 0xffcf5c, coreHex: '#fff7d6', gridHex: '#ffd262', rimHex: '#ff8e2b', keyCol: 0xfff4e6, rimCol: 0xff9d42 }
    ];
    specs.forEach((sp) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.90, 0.96, 0.24, 28), deckMat);
      base.position.set(sp.x, 0.16, sp.z); // Bottom at y=0.04 (stage deck), top flush at y=0.28!
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.91, 0.025, 8, 32), trimMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(sp.x, 0.275, sp.z);
      const ledMat = new THREE.MeshBasicMaterial({ color: sp.col, transparent: true, opacity: 0.9, toneMapped: false });
      const led = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.018, 8, 32), ledMat);
      led.rotation.x = Math.PI / 2;
      led.position.set(sp.x, 0.285, sp.z);
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.012, 8, 32), ledMat);
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.set(sp.x, 0.284, sp.z);
      // Constantly glowing Holodeck energy platform top!
      const holoTex = createHolodeckDiscTexture(sp.coreHex, sp.gridHex, sp.rimHex);
      const holoMat = new THREE.MeshBasicMaterial({ map: holoTex, color: 0xffffff, toneMapped: false });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.87, 36), holoMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(sp.x, 0.282, sp.z);
      // Additive holodeck floor-bloom halo overlay.
      const holoGlowMat = new THREE.MeshBasicMaterial({
        map: glowTex, color: sp.col, transparent: true, opacity: 0.34,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const holoGlow = new THREE.Mesh(new THREE.CircleGeometry(0.93, 36), holoGlowMat);
      holoGlow.rotation.x = -Math.PI / 2;
      holoGlow.position.set(sp.x, 0.286, sp.z);
      // Soft upward under-glow illuminating dancers' boots & legs from the Holodeck pad.
      const underLt = new THREE.PointLight(sp.col, 2.2, 4.0, 1.35);
      underLt.position.set(sp.x, 0.56, sp.z);
      // Dedicated warm key light in front of dancer + colorful back rim light so PBR detail pops!
      const keyLt = new THREE.PointLight(sp.keyCol, 3.8, 7.5, 1.3);
      keyLt.position.set(sp.x, 2.35, sp.z - 1.45);
      const rimLt = new THREE.PointLight(sp.rimCol, 2.6, 6.0, 1.4);
      rimLt.position.set(sp.x, 2.1, sp.z + 1.15);
      this.scene.add(base, bezel, led, innerRing, disc, holoGlow, underLt, keyLt, rimLt);
      this.dancerRisers.push({ ledMat, holoMat, holoGlowMat, underLt, keyLt, rimLt, x: sp.x, z: sp.z, baseCol: sp.col });
    });
  }

  pickDancerClip(clips, vibe, mood, isDrop, altIdx = 0) {
    const has = (name) => clips.find((c) => c.name === name);
    if (isDrop && has('backflip')) return 'backflip';
    const sets = {
      chill: ['idle-a', 'dance-body-roll', 'dance-simple'],
      country: ['guitar-playing', 'dance-simple', 'dance-body-roll', 'dance-reach-hip'],
      rnb: ['dance-body-roll', 'dance-reach-hip', 'moonwalk'],
      hiphop: ['moonwalk', 'dance-reach-hip', 'dance-body-roll', 'dab'],
      rock: ['guitar-playing', 'dance-arm-pump', 'cheer-two-arms', 'jumping-jacks'],
      edm: mood === 'peak' || mood === 'hype'
        ? ['dance-arm-pump', 'dance-charleston', 'cheer-two-arms', 'moonwalk', 'jumping-jacks']
        : ['dance-simple', 'dance-body-roll', 'dance-charleston', 'dance-reach-hip']
    };
    const pool = (sets[vibe] || sets.edm).filter((n) => has(n));
    if (pool.length) return pool[altIdx % pool.length];
    return clips[0] ? clips[0].name : null;
  }

  loadStageDancers() {
    const loader = new GLTFLoader();
    const defs = [
      { url: '/music/dj/models/dancer-left.glb?v=3.2.0', x: -3.35, z: -1.22, rotY: Math.PI + 0.28, height: 1.72, delay: 0 },
      { url: '/music/dj/models/dancer-right.glb?v=3.2.0', x:  3.35, z: -1.22, rotY: Math.PI - 0.28, height: 1.78, delay: 5.5 }
    ];
    defs.forEach((def, idx) => {
      loader.load(
        def.url,
        (gltf) => {
          const root = gltf.scene;
          // Normalize scale & ground soles 100% flush on riser top (y = 0.28).
          root.scale.setScalar(1);
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const sizeY = Math.max(0.1, box.max.y - box.min.y);
          const sc = def.height / sizeY;
          root.scale.setScalar(sc);
          root.updateMatrixWorld(true);
          const box2 = new THREE.Box3().setFromObject(root);
          const footOffset = 0.28 - box2.min.y;
          root.position.set(def.x, footOffset, def.z);
          root.rotation.y = def.rotY;

          root.traverse((obj) => {
            if (obj.isMesh && obj.material) {
              obj.frustumCulled = false;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => { if ('envMapIntensity' in m) m.envMapIntensity = 1.25; });
            }
          });
          this.scene.add(root);

          const clips = gltf.animations || [];
          const mixer = new THREE.AnimationMixer(root);
          const actions = {};
          clips.forEach((c) => {
            const act = mixer.clipAction(c);
            act.enabled = true;
            actions[c.name] = act;
          });
          const startClip = this.pickDancerClip(clips, 'edm', 'groove', false, idx);
          const curAct = startClip && actions[startClip] ? actions[startClip] : null;
          if (curAct) curAct.play();

          this.stageDancers.push({
            idx, root, mixer, clips, actions,
            curClip: startClip,
            curAction: curAct,
            nextSwitchAt: performance.now() + 9000 + def.delay * 1000,
            clipCounter: idx,
            dropActiveUntil: 0,
            baseY: footOffset
          });
          this.dancersLoaded = this.stageDancers.length;
          this.dancerClips = this.stageDancers.map((d) => d.clips.map((c) => c.name));
        },
        undefined,
        (err) => { console.warn('[DJ Stage] dancer GLB load failed', def.url, err); }
      );
    });
  }

  buildStageBandRigs() {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x151a25, roughness: 0.48, metalness: 0.68 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x455066, roughness: 0.26, metalness: 0.88 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x1a2030, roughness: 0.62, metalness: 0.35 });
    const poolTex = createGlowDotTexture();

    // 1. Elevated LED-trimmed drum riser centered behind the DJ booth (top flush at y = 0.34).
    const riser = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.30, 1.75), deckMat);
    riser.position.set(0, 0.19, 2.85);
    const rTrim = new THREE.Mesh(new THREE.BoxGeometry(2.61, 0.045, 1.81), trimMat);
    rTrim.position.set(0, 0.325, 2.85);
    this.bandRiserLedMat = new THREE.MeshBasicMaterial({ color: 0x2be8ff, transparent: true, opacity: 0.88, toneMapped: false });
    const rLed = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.032, 0.032), this.bandRiserLedMat);
    rLed.position.set(0, 0.315, 1.96);
    const rGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.3, 2.3),
      new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffcf5c, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    rGlow.rotation.x = -Math.PI / 2;
    rGlow.position.set(0, 0.346, 2.85);
    this.scene.add(riser, rTrim, rLed, rGlow);

    // 1b. Grounded padded drum throne directly beneath the drummer on the riser (y = 0.34).
    const throne = new THREE.Group();
    throne.position.set(0, 0.34, 3.24);
    const vinylMat = new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.72, metalness: 0.14 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd8, roughness: 0.22, metalness: 0.92 });
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.085, 20), vinylMat);
    cushion.position.y = 0.4175; // Top default at local 0.46 (synced cleanly to drummer Hips on load).
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.44, 10), chromeMat);
    spindle.position.y = 0.22;
    throne.add(cushion, spindle);
    for (let i = 0; i < 3; i += 1) {
      const ang = (i * Math.PI * 2) / 3 + 0.52;
      const legLen = 0.29;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, legLen, 8), chromeMat);
      const rMid = 0.12;
      leg.position.set(Math.sin(ang) * rMid, 0.09, Math.cos(ang) * rMid);
      leg.rotation.order = 'YXZ';
      leg.rotation.y = ang;
      leg.rotation.x = -0.82;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.02, 8), vinylMat);
      foot.position.set(Math.sin(ang) * 0.22, 0.01, Math.cos(ang) * 0.22);
      throne.add(leg, foot);
    }
    throne.userData = { cushion, spindle };
    this.bandThroneGroup = throne;
    this.scene.add(throne);

    // 2. Guitar Amp Half-Stack (4x12 cab + gold-faceplate tube head) behind the guitarist!
    const ampGrp = new THREE.Group();
    ampGrp.position.set(-4.25, 0.04, 3.45);
    ampGrp.rotation.y = Math.PI + 0.32;
    const tolexMat = new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.78, metalness: 0.22 });
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.92, metalness: 0.08 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4aa55, roughness: 0.28, metalness: 0.86 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.44), tolexMat);
    cab.position.y = 0.43;
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), grilleMat);
    grille.position.set(0, 0.43, 0.225);
    const piping = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.018, 0.016), goldMat);
    piping.position.set(0, 0.82, 0.224);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.30, 0.34), tolexMat);
    head.position.set(0, 1.01, -0.02);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.11, 0.02), goldMat);
    face.position.set(0, 0.98, 0.155);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff5a28, toneMapped: false });
    const pwrLed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), ledMat);
    pwrLed.position.set(0.31, 0.98, 0.168);
    this.bandGuitarAmpLed = ledMat;
    ampGrp.add(cab, grille, piping, head, face, pwrLed);
    this.scene.add(ampGrp);

    // 3. Vocalist floor monitor wedge angled up toward the singer.
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.30, 0.42), steelMat);
    wedge.position.set(2.75, 0.18, 1.72);
    wedge.rotation.x = 0.48;
    wedge.rotation.y = Math.PI - 0.16;
    const wGrill = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.22), grilleMat);
    wGrill.position.set(0, 0.01, 0.215);
    wedge.add(wGrill);
    this.scene.add(wedge);

    // 4. Dedicated warm band lighting so PBR instruments & performers pop cleanly from every camera!
    const drumKey = new THREE.PointLight(0xffdfa8, 4.6, 10, 1.3);
    drumKey.position.set(0, 3.65, 2.25);
    const gtrKey = new THREE.PointLight(0xffe6cc, 4.0, 9.5, 1.3);
    gtrKey.position.set(-2.95, 3.15, 1.65);
    const sngKey = new THREE.PointLight(0xfff0dd, 4.2, 9.5, 1.3);
    sngKey.position.set(2.85, 3.15, 1.55);
    this.scene.add(drumKey, gtrKey, sngKey);
  }

  normalizeGlbModel(sceneRoot, targetSpan, mode = 'max') {
    // KernelCAD GLBs already bake Y-up meters (root matrix has rotX -90° & scale 0.001) — DO NOT rotate again!
    const wrap = new THREE.Group();
    wrap.add(sceneRoot);
    wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(wrap);
    const size = new THREE.Vector3();
    box.getSize(size);
    const metric = mode === 'height' ? size.y : Math.max(size.x, size.y, size.z);
    const s = targetSpan / Math.max(0.001, metric);
    sceneRoot.scale.setScalar(s);
    wrap.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(wrap);
    const c2 = new THREE.Vector3();
    b2.getCenter(c2);
    sceneRoot.position.set(-c2.x, -b2.min.y, -c2.z);
    wrap.updateMatrixWorld(true);
    return wrap;
  }

  smoothCyclicClipQuaternions(clip, defaultPasses = 1, bonePassOverrides = {}) {
    if (!clip || !Array.isArray(clip.tracks)) return;
    const qPrev = new THREE.Quaternion();
    const qNext = new THREE.Quaternion();
    const qMid = new THREE.Quaternion();
    const radToDeg = 180 / Math.PI;

    clip.tracks.forEach((track) => {
      if (!(track instanceof THREE.QuaternionKeyframeTrack)) return;
      const boneName = String(track.name || '').split('.')[0];
      const passes = bonePassOverrides[boneName] !== undefined ? bonePassOverrides[boneName] : defaultPasses;
      const vals = track.values;
      const n = Math.floor(vals.length / 4);
      if (passes <= 0 || n < 4) return;
      const m = n - 1; // Cyclic unique frames; frame n-1 mirrors frame 0.

      const quats = new Array(m);
      for (let i = 0; i < m; i += 1) {
        quats[i] = new THREE.Quaternion(vals[i * 4], vals[i * 4 + 1], vals[i * 4 + 2], vals[i * 4 + 3]).normalize();
      }
      // Hemisphere-align consecutive frames so slerp always takes the shortest arc.
      for (let i = 1; i < m; i += 1) {
        if (quats[i - 1].dot(quats[i]) < 0) {
          quats[i].set(-quats[i].x, -quats[i].y, -quats[i].z, -quats[i].w);
        }
      }

      // Circular geodesic [0.25, 0.50, 0.25] smoothing passes.
      for (let p = 0; p < passes; p += 1) {
        const nextArr = new Array(m);
        for (let i = 0; i < m; i += 1) {
          qPrev.copy(quats[(i - 1 + m) % m]);
          qNext.copy(quats[(i + 1) % m]);
          if (qPrev.dot(qNext) < 0) qNext.set(-qNext.x, -qNext.y, -qNext.z, -qNext.w);
          qMid.copy(qPrev).slerp(qNext, 0.5);
          const cur = quats[i].clone();
          if (cur.dot(qMid) < 0) qMid.set(-qMid.x, -qMid.y, -qMid.z, -qMid.w);
          nextArr[i] = cur.slerp(qMid, 0.5).normalize();
        }
        for (let i = 0; i < m; i += 1) quats[i] = nextArr[i];
      }

      // Extra spike clamp for extreme baked keyframe glitches (e.g., drummer 122.9 deg RightHand flip).
      if (passes >= 4) {
        for (let p = 0; p < 2; p += 1) {
          for (let i = 0; i < m; i += 1) {
            qPrev.copy(quats[(i - 1 + m) % m]);
            qNext.copy(quats[(i + 1) % m]);
            if (quats[i].angleTo(qPrev) * radToDeg > 16) {
              if (qPrev.dot(qNext) < 0) qNext.set(-qNext.x, -qNext.y, -qNext.z, -qNext.w);
              qMid.copy(qPrev).slerp(qNext, 0.5);
              if (quats[i].dot(qMid) < 0) qMid.set(-qMid.x, -qMid.y, -qMid.z, -qMid.w);
              quats[i].slerp(qMid, 0.5).normalize();
            }
          }
        }
      }

      // Write back with exact cyclic closure q[n-1] === q[0].
      for (let i = 0; i < m; i += 1) {
        vals[i * 4] = quats[i].x;
        vals[i * 4 + 1] = quats[i].y;
        vals[i * 4 + 2] = quats[i].z;
        vals[i * 4 + 3] = quats[i].w;
      }
      vals[m * 4] = quats[0].x;
      vals[m * 4 + 1] = quats[0].y;
      vals[m * 4 + 2] = quats[0].z;
      vals[m * 4 + 3] = quats[0].w;
    });
  }

  loadStageBand() {
    const loader = new GLTFLoader();
    const pickClip = (clips, name) => clips.find((c) => c.name === name) || clips[0];

    // 1. Drummer (humanoid-robot.glb, CC0, permanently seated on drum throne behind kit on riser y = 0.34).
    loader.load(
      '/music/dj/models/band-drummer.glb?v=3.7.1',
      (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = 1.80 / Math.max(0.1, size.y);
        root.scale.setScalar(scale);
        const b2 = new THREE.Box3().setFromObject(root);
        const wrap = new THREE.Group();
        root.position.y = -b2.min.y;
        wrap.position.set(0, 0.34, 3.24);
        wrap.rotation.y = Math.PI; // Faces -Z (toward crowd & DJ)!
        wrap.add(root);
        this.scene.add(wrap);

        // Attach sculpted tapered hickory drumsticks to LeftHand & RightHand bones.
        const stickMat = new THREE.MeshStandardMaterial({ color: 0xe0b984, roughness: 0.52 });
        const tipMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.42 });
        ['LeftHand', 'RightHand'].forEach((bName) => {
          const bone = root.getObjectByName(bName);
          if (!bone) return;
          const sg = new THREE.Group();
          const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.38, 6), stickMat);
          stick.position.y = 0.16;
          const tip = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), tipMat);
          tip.position.y = 0.35;
          sg.add(stick, tip);
          sg.rotation.x = Math.PI * 0.44;
          bone.add(sg);
        });

        // Smooth baked keyframe spikes (frames 71-80 RightHand 122.9 deg flip) before building mixer action.
        const drumClip = pickClip(gltf.animations, 'drumming');
        this.smoothCyclicClipQuaternions(drumClip, 2, {
          RightHand: 6,
          LeftHand: 4,
          RightUpperArm: 4,
          LeftUpperArm: 3,
          RightLowerArm: 3,
          LeftLowerArm: 2
        });

        const mixer = new THREE.AnimationMixer(root);
        const startAct = mixer.clipAction(drumClip);
        startAct.setLoop(THREE.LoopRepeat, Infinity);
        startAct.play();
        // Evaluate frame 0 immediately so drummer starts seated (NEVER standing idle-a!).
        mixer.timeScale = 1;
        mixer.update(0);
        mixer.timeScale = 0;
        wrap.updateMatrixWorld(true);

        const hipsBone = root.getObjectByName('Hips');
        if (hipsBone) {
          const hipsWorld = new THREE.Vector3();
          hipsBone.getWorldPosition(hipsWorld);
          this.bandDrummerHipsY = hipsBone.position.y;
          if (this.bandThroneGroup && this.bandThroneGroup.userData?.cushion) {
            const topLocal = clamp(hipsWorld.y - 0.34 - 0.08, 0.34, 0.56);
            const { cushion, spindle } = this.bandThroneGroup.userData;
            cushion.position.y = topLocal - 0.0425;
            const h = Math.max(0.20, topLocal - 0.08);
            spindle.scale.y = h / 0.44;
            spindle.position.y = h * 0.5;
          }
        }

        this.bandDrummer = {
          wrap, root, mixer, hipsBone,
          curClip: drumClip.name,
          curAction: startAct
        };
        this.bandDrummerTimeScale = 0;
        this.bandLoaded += 1;
      },
      undefined,
      (err) => console.warn('[DJ Stage] drummer load failed', err)
    );

    // 2. Working 22-part Concert Drum Kit (inst-drum-kit.glb, CC0, bass head faces -Z toward crowd!).
    loader.load(
      '/music/dj/models/inst-drum-kit.glb?v=3.7.1',
      (gltf) => {
        const kit = this.normalizeGlbModel(gltf.scene, 1.75, 'max');
        kit.position.set(0, 0.34, 2.58);
        this.scene.add(kit);

        const kickHeadTex = createBassDrumHeadTexture();
        const shellMat = new THREE.MeshStandardMaterial({ color: 0x8d1b2d, roughness: 0.28, metalness: 0.72 });
        const cymbalMat = new THREE.MeshStandardMaterial({ color: 0xe6bf68, roughness: 0.22, metalness: 0.94 });
        const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcad3e0, roughness: 0.18, metalness: 0.95 });
        const skinHeadMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.52, metalness: 0.05 });
        const logoHeadMat = new THREE.MeshStandardMaterial({ map: kickHeadTex, roughness: 0.35, metalness: 0.15 });

        const animateNames = new Set([
          'bass-drum', 'bass-head-front', 'snare', 'snare-head',
          'floor-tom', 'rack-tom-left', 'rack-tom-right', 'cymbal-one', 'cymbal-two'
        ]);
        const meshesToPivot = [];
        gltf.scene.traverse((node) => {
          if (!node.isMesh) return;
          const nm = node.name || '';
          if (nm === 'stool-seat' || nm === 'stool-post') {
            node.visible = false; // Replaced by grounded drum throne centered under drummer.
            return;
          }
          if (nm === 'bass-head-front') node.material = logoHeadMat;
          else if (/head/.test(nm)) node.material = skinHeadMat;
          else if (/cymbal-one|cymbal-two/.test(nm)) node.material = cymbalMat;
          else if (/stand|post|foot|support/.test(nm)) node.material = chromeMat;
          else node.material = shellMat;
          if (animateNames.has(nm)) meshesToPivot.push(node);
        });

        // Wrap each animated drum/cymbal in a local pivot at its own center so recoil/wobble never drifts!
        this.bandDrumParts = {};
        meshesToPivot.forEach((m) => {
          const parent = m.parent;
          if (!parent) return;
          m.geometry.computeBoundingBox();
          const bb = m.geometry.boundingBox;
          const center = new THREE.Vector3();
          bb.getCenter(center);
          const pivot = new THREE.Group();
          pivot.position.copy(center);
          m.position.sub(center);
          parent.remove(m);
          pivot.add(m);
          parent.add(pivot);
          this.bandDrumParts[m.name] = { pivot, basePos: pivot.position.clone() };
          if (m.name === 'bass-head-front') {
            // KernelCAD GLB lacks TEXCOORD_0 UVs, so mount a UV-mapped EXCAVATIONPRO drumhead disc on the front (-Z world / +Y raw) face.
            const logoDisc = new THREE.Mesh(
              new THREE.CircleGeometry(81, 40),
              new THREE.MeshStandardMaterial({ map: kickHeadTex, roughness: 0.34, metalness: 0.14 })
            );
            logoDisc.position.set(0, 2.8, 0);
            logoDisc.rotation.set(-Math.PI / 2, 0, Math.PI);
            pivot.add(logoDisc);
          }
        });

        this.bandDrumKit = kit;
        this.bandInstrumentsLoaded += 1;
      },
      undefined,
      (err) => console.warn('[DJ Stage] drum kit load failed', err)
    );

    // 3. Guitarist (samurai-warrior-character.glb, CC0) + attached Electric Guitar (inst-guitar.glb, CC0).
    loader.load(
      '/music/dj/models/band-guitarist.glb?v=3.7.1',
      (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = 1.78 / Math.max(0.1, size.y);
        root.scale.setScalar(scale);
        const b2 = new THREE.Box3().setFromObject(root);
        const wrap = new THREE.Group();
        root.position.y = -b2.min.y;
        const baseRotY = Math.PI + 0.24;
        wrap.position.set(-2.95, 0.04, 2.78);
        wrap.rotation.y = baseRotY; // Angled slightly inward toward stage center.
        wrap.add(root);
        this.scene.add(wrap);

        const gtrClip = pickClip(gltf.animations, 'guitar-playing');
        this.smoothCyclicClipQuaternions(gtrClip, 1, { RightLowerArm: 2, RightHand: 2 });

        const mixer = new THREE.AnimationMixer(root);
        const actions = {};
        gltf.animations.forEach((clip) => {
          const act = mixer.clipAction(clip);
          act.setLoop(THREE.LoopRepeat, Infinity);
          actions[clip.name] = act;
        });
        const startAct = actions[gtrClip.name];
        if (startAct) startAct.play();

        this.bandGuitarist = {
          wrap, root, mixer, actions,
          clips: gltf.animations.map((c) => c.name),
          curClip: gtrClip.name,
          curAction: startAct,
          chestBone: root.getObjectByName('Chest') || root.getObjectByName('Spine') || root,
          guitarWrap: null,
          baseRotY,
          swayPhase: 0,
          smoothSwayRate: 0.6,
          smoothSwayAmp: 0,
          curYaw: baseRotY,
          lastClipSwitchMs: 0
        };
        this.bandLoaded += 1;

        // Attach high-detail Electric Guitar across guitarist's torso once loaded!
        loader.load(
          '/music/dj/models/inst-guitar.glb?v=3.7.1',
          (gg) => {
            const gtr = this.normalizeGlbModel(gg.scene, 1.02, 'height');
            const bodyMat = new THREE.MeshStandardMaterial({ color: 0xa61d2e, roughness: 0.20, metalness: 0.65 });
            const neckMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.62, metalness: 0.1 });
            const metalMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf5, roughness: 0.16, metalness: 0.95 });
            gg.scene.traverse((n) => {
              if (!n.isMesh) return;
              if (/body|head/.test(n.name)) n.material = bodyMat;
              else if (/neck|fingerboard/.test(n.name)) n.material = neckMat;
              else n.material = metalMat;
            });
            // Position centered diagonally across chest in local bone coordinates (facing outward).
            gtr.position.set(-0.02, -0.36, 0.22);
            gtr.rotation.set(0.12, 0.06, -1.04);
            // Compensate for character root uniform scale so guitar stays true 1.02 m!
            gtr.scale.multiplyScalar(1 / scale);
            if (this.bandGuitarist && this.bandGuitarist.chestBone) {
              this.bandGuitarist.chestBone.add(gtr);
              this.bandGuitarist.guitarWrap = gtr;
            }
            this.bandInstrumentsLoaded += 1;
          },
          undefined,
          (err) => console.warn('[DJ Stage] guitar load failed', err)
        );
      },
      undefined,
      (err) => console.warn('[DJ Stage] guitarist load failed', err)
    );

    // 4. Lead Singer (readyplayer.me.glb, MIT, full realistic human + mouthOpen/mouthSmile lip-sync!).
    loader.load(
      '/music/dj/models/band-singer.glb?v=3.7.1',
      (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = 1.76 / Math.max(0.1, size.y);
        root.scale.setScalar(scale);
        const b2 = new THREE.Box3().setFromObject(root);
        const wrap = new THREE.Group();
        root.position.y = -b2.min.y;
        const baseRotY = Math.PI - 0.22;
        wrap.position.set(2.85, 0.04, 2.74);
        wrap.rotation.y = baseRotY; // Faces -Z angled slightly toward stage center.
        wrap.add(root);
        this.scene.add(wrap);

        // Save rest quaternions for relative-quaternion singing choreography (never invert RPM bones!).
        const boneNames = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand'];
        const bones = {};
        const rest = {};
        boneNames.forEach((bn) => {
          const b = root.getObjectByName(bn);
          if (b) { bones[bn] = b; rest[bn] = b.quaternion.clone(); }
        });
        const morphMeshes = [];
        root.traverse((n) => {
          if (n.isMesh && n.morphTargetDictionary && n.morphTargetInfluences) {
            if ('mouthOpen' in n.morphTargetDictionary || 'mouthSmile' in n.morphTargetDictionary) {
              morphMeshes.push(n);
            }
          }
        });

        const qTmp = new THREE.Quaternion();
        const eTmp = new THREE.Euler(0, 0, 0, 'XYZ');
        const snapIdle = (nm, rx, ry, rz) => {
          if (!bones[nm] || !rest[nm]) return;
          eTmp.set(rx, ry, rz, 'XYZ');
          qTmp.setFromEuler(eTmp);
          bones[nm].quaternion.copy(rest[nm]).multiply(qTmp);
        };
        // Snap immediately to calm idle pose so he never flashes a T/A-pose on frame 0!
        snapIdle('RightArm', 0.38, 0, -0.08);
        snapIdle('RightForeArm', 0, 0, -0.35);
        snapIdle('LeftArm', 0.38, 0, 0.08);
        snapIdle('LeftForeArm', 0, 0, 0.35);

        this.bandSinger = {
          wrap, root, bones, rest, morphMeshes,
          baseRotY,
          mode: 'idle',
          modeChangedMs: 0,
          swayPhase: 0,
          armPhase: 0,
          smoothActive: 0,
          smoothWave: 0,
          smoothBeat: 0,
          smoothSwayRate: 0.85,
          smoothArmRate: 1.1,
          curYaw: baseRotY,
          _qTarget: new THREE.Quaternion(),
          _qPrev: new THREE.Quaternion(),
          _eTmp: new THREE.Euler(0, 0, 0, 'XYZ')
        };
        this.bandLoaded += 1;
      },
      undefined,
      (err) => console.warn('[DJ Stage] singer load failed', err)
    );

    // 5. Boom Microphone Stand in front of singer (inst-mic-stand.glb, CC0).
    loader.load(
      '/music/dj/models/inst-mic-stand.glb?v=3.7.1',
      (gltf) => {
        const mic = this.normalizeGlbModel(gltf.scene, 1.52, 'height');
        const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1c212d, roughness: 0.32, metalness: 0.85 });
        const grilleMat = new THREE.MeshStandardMaterial({ color: 0xdce4f2, roughness: 0.22, metalness: 0.94 });
        gltf.scene.traverse((n) => {
          if (!n.isMesh) return;
          n.material = /grille/.test(n.name) ? grilleMat : darkMetal;
        });
        // Rotate -PI/2 so +X boom aims cleanly toward +Z (straight to singer's mouth!).
        mic.position.set(2.74, 0.04, 2.28);
        mic.rotation.y = -Math.PI / 2 - 0.18;
        this.scene.add(mic);
        this.bandInstrumentsLoaded += 1;
      },
      undefined,
      (err) => console.warn('[DJ Stage] mic stand load failed', err)
    );
  }

  updateStageBand(t, dt, sec) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
    const damp = (rate) => 1 - Math.exp(-rate * safeDt);
    const nowMs = performance.now();

    const audioActive = t.audioActive !== undefined ? t.audioActive : (t.playing && (t.rms || 0) > 0.04 ? 1 : 0);
    const beatPresence = t.beatPresence !== undefined ? t.beatPresence : 0;
    const waveEnergy = t.waveEnergy !== undefined ? t.waveEnergy : audioActive;
    const isWarm = t.vibe === 'country' || t.vibe === 'rnb' || t.vibe === 'chill';
    const isPeak = (t.crowdHype || 0) >= 0.70 && beatPresence >= 0.50;
    const isAudible = t.playing && audioActive > 0.12;
    const bpmRate = clamp((t.bpm || 115) / 115, 0.65, 1.42);

    // Shared hysteresis-gated playing latch (prevents rapid mode/clip flapping on quiet phrases).
    if (t.playing && audioActive > 0.16) {
      this.bandLastAudibleMs = nowMs;
      this.bandPlayingLatch = true;
    } else if (!t.playing) {
      this.bandPlayingLatch = false;
      this.bandLastAudibleMs = 0;
    } else if (audioActive <= 0.08 && (nowMs - this.bandLastAudibleMs) > 2200) {
      this.bandPlayingLatch = false;
    }
    const bandActive = this.bandPlayingLatch;

    // Drum riser accent LED tracks real beat energy.
    if (this.bandRiserLedMat) {
      this.bandRiserLedMat.color.copy(t.dropState === 'wait' || t.dropState === 'build' ? this.tmpColor.setHex(0xffcf54) : this.curPrimary);
      this.bandRiserLedMat.opacity = clamp(0.45 + audioActive * 0.30 + this.crowdBeatImpulse * 0.25, 0.4, 1.0);
    }
    if (this.bandGuitarAmpLed) {
      this.bandGuitarAmpLed.color.setHex(bandActive ? 0xff7038 : 0x552211);
    }

    // 1. Drummer — stays permanently on smoothed seated 'drumming' clip (NEVER pops up into standing idle-a!).
    if (this.bandDrummer) {
      const dr = this.bandDrummer;
      const targetSpd = !bandActive
        ? 0.0
        : (beatPresence < 0.25
          ? 0.26 + clamp(waveEnergy, 0, 1) * 0.14
          : clamp(bpmRate * (0.66 + clamp(waveEnergy, 0, 1) * 0.28), 0.56, 1.12));
      dr.mixer.timeScale += (targetSpd - dr.mixer.timeScale) * damp(2.4);
      if (Math.abs(dr.mixer.timeScale) < 0.005 && !bandActive) dr.mixer.timeScale = 0;
      dr.mixer.update(safeDt);
      this.bandDrummerTimeScale = dr.mixer.timeScale;
      if (dr.hipsBone) this.bandDrummerHipsY = dr.hipsBone.position.y;
    }

    // 2. Working Drum Kit physics (kick punch, snare snap, tom bounce, damped cymbal rock!).
    const hasNewKick = isAudible && t.kickPulseId && t.kickPulseId !== this.lastBandKickId;
    if (hasNewKick) {
      this.lastBandKickId = t.kickPulseId;
      this.bandDrumKickPulse = clamp(0.82 + (t.kickPunch || 0) * 0.18, 0.82, 1.0);
      this.bandCymbalVel += (Math.random() > 0.5 ? 1 : -1) * 0.95 * Math.max(t.kickPunch || 0, 0.6);
    } else if (isAudible && ((t.kickHit || 0) > 0.38 || this.crowdBeatImpulse > 0.45)) {
      this.bandDrumKickPulse = Math.max(this.bandDrumKickPulse, clamp(Math.max(t.kickHit || 0, this.crowdBeatImpulse), 0.55, 1.0));
      this.bandCymbalVel += (Math.random() > 0.5 ? 1 : -1) * 0.9 * Math.max(t.kickHit || 0, 0.5);
    }
    if (isAudible && (t.snareHit || 0) > 0.40) {
      this.bandDrumSnarePulse = Math.max(this.bandDrumSnarePulse, clamp(t.snareHit, 0.5, 1.0));
      this.bandCymbalVel += (Math.random() > 0.5 ? 1 : -1) * 1.45 * t.snareHit;
      if ((t.lowMid || 0) > 0.28) this.bandTomPulseL = 0.85;
    }
    if (isAudible && (t.high || 0) > 0.30 && Math.abs(this.bandCymbalTilt) < 0.04) {
      this.bandCymbalVel += (Math.random() > 0.5 ? 1 : -1) * 0.45 * t.high;
    }
    if (isAudible && (t.lowMid || 0) > 0.38 && this.bandTomPulseR < 0.2) {
      this.bandTomPulseR = clamp((t.lowMid || 0) * 0.9, 0.25, 0.75);
    }

    this.bandDrumKickPulse *= Math.pow(0.06, safeDt);
    this.bandDrumSnarePulse *= Math.pow(0.008, safeDt);
    this.bandTomPulseL *= Math.pow(0.006, safeDt);
    this.bandTomPulseR *= Math.pow(0.006, safeDt);
    // Damped spring oscillator for cymbals.
    const cAcc = -48.0 * this.bandCymbalTilt - 4.2 * this.bandCymbalVel;
    this.bandCymbalVel += cAcc * safeDt;
    this.bandCymbalTilt = clamp(this.bandCymbalTilt + this.bandCymbalVel * safeDt, -0.22, 0.22);

    const dp = this.bandDrumParts;
    if (dp['bass-drum']) {
      const p = this.bandDrumKickPulse;
      dp['bass-drum'].pivot.scale.set(1 + p * 0.06, 1 + p * 0.04, 1 + p * 0.12);
    }
    if (dp['bass-head-front']) {
      const p = this.bandDrumKickPulse;
      dp['bass-head-front'].pivot.scale.set(1 + p * 0.08, 1 + p * 0.08, 1 + p * 0.18);
    }
    ['snare', 'snare-head'].forEach((k) => {
      if (dp[k]) {
        dp[k].pivot.position.y = dp[k].basePos.y - this.bandDrumSnarePulse * 0.014;
        dp[k].pivot.scale.y = 1 + this.bandDrumSnarePulse * 0.10;
      }
    });
    if (dp['rack-tom-left']) dp['rack-tom-left'].pivot.position.y = dp['rack-tom-left'].basePos.y - this.bandTomPulseL * 0.012;
    if (dp['rack-tom-right']) dp['rack-tom-right'].pivot.position.y = dp['rack-tom-right'].basePos.y - this.bandTomPulseR * 0.012;
    if (dp['floor-tom']) dp['floor-tom'].pivot.position.y = dp['floor-tom'].basePos.y - (this.bandDrumKickPulse * 0.008 + this.bandTomPulseR * 0.01);
    if (dp['cymbal-one']) {
      dp['cymbal-one'].pivot.rotation.x = this.bandCymbalTilt;
      dp['cymbal-one'].pivot.rotation.z = this.bandCymbalTilt * 0.45;
    }
    if (dp['cymbal-two']) {
      dp['cymbal-two'].pivot.rotation.x = -this.bandCymbalTilt * 0.85;
      dp['cymbal-two'].pivot.rotation.z = this.bandCymbalTilt * 0.55;
    }

    // 3. Guitarist — grounded continuous-phase sway, strictly guitar-playing <-> idle-a (no cheer-two-arms snaps!).
    if (this.bandGuitarist) {
      const gt = this.bandGuitarist;
      const wantClip = bandActive ? 'guitar-playing' : 'idle-a';
      if (wantClip !== gt.curClip && gt.actions[wantClip] && (!bandActive || nowMs - gt.lastClipSwitchMs > 1500)) {
        const nextAct = gt.actions[wantClip];
        nextAct.enabled = true;
        nextAct.setEffectiveTimeScale(1);
        nextAct.setEffectiveWeight(1);
        nextAct.reset().play();
        if (gt.curAction && gt.curAction !== nextAct) {
          gt.curAction.crossFadeTo(nextAct, 0.70, false);
        }
        gt.curClip = wantClip;
        gt.curAction = nextAct;
        gt.lastClipSwitchMs = nowMs;
      }
      const gSpd = !bandActive
        ? 0.35
        : ((isWarm || beatPresence < 0.30)
          ? clamp(0.54 + clamp(waveEnergy, 0, 1) * 0.18, 0.52, 0.74)
          : clamp(bpmRate * (isPeak ? 1.02 : 0.88), 0.74, 1.10));
      gt.mixer.timeScale += (gSpd - gt.mixer.timeScale) * damp(2.0);
      gt.mixer.update(safeDt);

      const targetSwayRate = isWarm ? 0.55 : (isPeak ? 0.95 : 0.75);
      gt.smoothSwayRate += (targetSwayRate - gt.smoothSwayRate) * damp(1.6);
      gt.swayPhase += safeDt * gt.smoothSwayRate;
      const targetSwayAmp = !bandActive ? 0.0 : (isWarm ? 0.045 : (isPeak ? 0.095 : 0.070));
      gt.smoothSwayAmp += (targetSwayAmp - gt.smoothSwayAmp) * damp(1.8);
      const targetYaw = gt.baseRotY + Math.sin(gt.swayPhase) * gt.smoothSwayAmp;
      const prevYaw = gt.curYaw;
      gt.curYaw += (targetYaw - gt.curYaw) * damp(4.0);
      gt.wrap.rotation.y = gt.curYaw;
      this.bandGuitaristMaxYawStepDeg = Math.abs(gt.curYaw - prevYaw) * (180 / Math.PI);
    }

    // 4. Lead Singer — damped envelopes, 2.5 s mode hysteresis, and max-step-clamped quaternion slerp!
    if (this.bandSinger) {
      const sg = this.bandSinger;
      const rawMode = !bandActive
        ? 'idle'
        : ((isWarm || beatPresence < 0.30)
          ? 'warm'
          : ((isPeak || nowMs < this.autoDropShowcaseUntil) ? 'peak' : 'groove'));

      if (rawMode !== sg.mode) {
        const allowImmediate = (rawMode === 'idle' && !t.playing) || (sg.mode === 'idle' && rawMode !== 'idle');
        if (allowImmediate || (nowMs - sg.modeChangedMs) >= 2500) {
          sg.mode = rawMode;
          sg.modeChangedMs = nowMs;
        }
      }

      sg.smoothActive += ((bandActive ? 1 : 0) - sg.smoothActive) * damp(2.2);
      sg.smoothWave += (clamp(waveEnergy, 0, 1) - sg.smoothWave) * damp(2.8);
      const rawBeat = isAudible ? clamp(this.crowdBeatImpulse, 0, 1) : 0;
      sg.smoothBeat += (rawBeat - sg.smoothBeat) * damp(rawBeat > sg.smoothBeat ? 5.0 : 2.4);

      const targetMouth = isAudible ? clamp((t.vocal || 0) * 1.45 + (t.rms || 0) * 0.45, 0, 1) : 0;
      this.bandSingerMouthOpen += (targetMouth - this.bandSingerMouthOpen) * damp(targetMouth > this.bandSingerMouthOpen ? 7.0 : 4.5);
      sg.morphMeshes.forEach((m) => {
        const mi = m.morphTargetDictionary.mouthOpen;
        if (mi !== undefined) m.morphTargetInfluences[mi] = this.bandSingerMouthOpen;
        const si = m.morphTargetDictionary.mouthSmile;
        if (si !== undefined) m.morphTargetInfluences[si] = sg.smoothActive * (sg.mode === 'warm' ? 0.36 : 0.20) + (1 - sg.smoothActive) * 0.08;
      });

      const targetSwayRate = sg.mode === 'warm' ? 0.72 : (sg.mode === 'peak' ? 1.35 : 1.05);
      sg.smoothSwayRate += (targetSwayRate - sg.smoothSwayRate) * damp(1.4);
      sg.swayPhase += safeDt * sg.smoothSwayRate;
      const targetArmRate = sg.mode === 'peak' ? 1.75 : (sg.mode === 'groove' ? 1.25 : 0.85);
      sg.smoothArmRate += (targetArmRate - sg.smoothArmRate) * damp(1.4);
      sg.armPhase += safeDt * sg.smoothArmRate;

      const slerpRel = (name, rx, ry, rz, rate = 4.0) => {
        const bone = sg.bones[name];
        const restQ = sg.rest[name];
        if (!bone || !restQ) return 0;
        sg._qPrev.copy(bone.quaternion);
        sg._eTmp.set(rx, ry, rz, 'XYZ');
        sg._qTarget.setFromEuler(sg._eTmp);
        sg._qTarget.premultiply(restQ); // restQ * qDelta
        const alpha = damp(rate);
        const angle = bone.quaternion.angleTo(sg._qTarget);
        const maxStep = 0.157; // <= 9 deg per frame so mode switches never snap!
        const tStep = angle > 1e-4 ? Math.min(alpha, maxStep / angle) : 1;
        bone.quaternion.slerp(sg._qTarget, tStep);
        return sg._qPrev.angleTo(bone.quaternion) * (180 / Math.PI);
      };

      const breath = Math.sin(sg.swayPhase * 0.85) * 0.018;
      const nod = sg.smoothBeat * 0.055 * sg.smoothActive;
      const sw = Math.sin(sg.swayPhase) * (0.045 + sg.smoothWave * 0.04) * sg.smoothActive;
      let dL = 0;
      let dR = 0;

      if (sg.mode === 'idle') {
        slerpRel('Spine', breath, 0, 0, 3.0);
        slerpRel('Neck', 0, Math.sin(sg.swayPhase * 0.35) * 0.04, 0, 2.5);
        slerpRel('Head', 0.02, 0, 0, 2.5);
        dR = slerpRel('RightArm', 0.38, 0, -0.08, 3.2);
        slerpRel('RightForeArm', 0, 0, -0.35, 3.2);
        dL = slerpRel('LeftArm', 0.38, 0, 0.08, 3.2);
        slerpRel('LeftForeArm', 0, 0, 0.35, 3.2);
      } else if (sg.mode === 'warm') {
        slerpRel('Spine', 0.06 + breath, sw * 0.55, sw * 0.35, 3.0);
        slerpRel('Neck', -0.03, sw * 0.4, 0, 3.0);
        slerpRel('Head', 0.04 + this.bandSingerMouthOpen * 0.07, -sw * 0.35, sw * 0.25, 3.5);
        dR = slerpRel('RightArm', 0.18, 0, -0.78, 3.6);
        slerpRel('RightForeArm', 0, 0, -1.20, 3.6);
        dL = slerpRel('LeftArm', 0.34, 0, 0.24 + Math.sin(sg.armPhase) * 0.10 * sg.smoothWave, 3.2);
        slerpRel('LeftForeArm', 0, 0, 0.62 + this.bandSingerMouthOpen * 0.18, 3.2);
      } else if (sg.mode === 'peak') {
        slerpRel('Spine', 0.05 + nod * 0.55, sw * 0.9, sw * 0.30, 3.8);
        slerpRel('Neck', -0.04, -sw * 0.35, 0, 3.6);
        slerpRel('Head', -0.07 - this.bandSingerMouthOpen * 0.06 + nod, sw * 0.45, sw * 0.18, 4.0);
        dR = slerpRel('RightArm', 0.18, 0, -0.82, 4.0);
        slerpRel('RightForeArm', 0, 0, -1.20, 4.0);
        dL = slerpRel('LeftArm', 0.24 + Math.sin(sg.armPhase) * 0.08, 0, 2.08 + Math.sin(sg.armPhase) * 0.16, 3.6);
        slerpRel('LeftForeArm', 0, 0, 0.42, 3.6);
      } else {
        // groove
        slerpRel('Spine', 0.06 + nod * 0.5, sw * 0.65, sw * 0.22, 3.6);
        slerpRel('Neck', 0, sw * 0.35, 0, 3.4);
        slerpRel('Head', 0.03 + nod * 0.85, -sw * 0.3, 0, 4.0);
        dR = slerpRel('RightArm', 0.18, 0, -0.82, 3.8);
        slerpRel('RightForeArm', 0, 0, -1.22, 3.8);
        dL = slerpRel('LeftArm', 0.30, 0, 0.40 + Math.sin(sg.armPhase) * 0.10 + sg.smoothBeat * 0.08, 3.6);
        slerpRel('LeftForeArm', 0, 0, 0.82 + sg.smoothBeat * 0.10, 3.6);
      }
      this.bandSingerMaxArmDeltaDeg = Math.max(dL, dR);

      const targetYaw = sg.baseRotY + Math.sin(sg.swayPhase) * 0.045 * sg.smoothActive;
      sg.curYaw += (targetYaw - sg.curYaw) * damp(2.2);
      sg.wrap.rotation.y = sg.curYaw;
    }
  }

  triggerShowCue(cue = {}) {
    if (!cue || !cue.type) return;
    const nowMs = performance.now();
    const sec = nowMs * 0.001;
    if (cue.type === 'auto-drop') {
      this.autoDropCount += 1;
      this.autoDjHypeArmUntil = nowMs + 2600;
      this.autoDropShowcaseUntil = nowMs + 2800;
      this.autoBlinderBoostUntil = nowMs + 1400;
      this.coldSparkUntil = Math.max(this.coldSparkUntil, sec + 3.8);
      this.coldSparkCooldown = sec + 14.0;
      if (cue.peak && !this.reducedFlash) {
        this.burstConfetti();
      }
    } else if (cue.type === 'warm-swell') {
      this.autoDropCount += 1;
      this.autoBlinderBoostUntil = nowMs + 1600;
      this.coldSparkUntil = Math.max(this.coldSparkUntil, sec + 2.4);
      this.coldSparkCooldown = sec + 16.0;
    }
  }

  updateAdvancedFXAndDancers(t, dt, sec, pal) {
    const nowMs = performance.now();
    const mood = t.crowdMood || 'groove';
    const hype = t.crowdHype !== undefined ? t.crowdHype : 0.35;
    const audioActive = t.audioActive !== undefined ? t.audioActive : (t.playing && (t.rms || 0) > 0.04 ? 1 : 0);
    const beatPresence = t.beatPresence !== undefined ? t.beatPresence : 0;
    const isWarmStyle = t.vibe === 'country' || t.vibe === 'chill' || t.vibe === 'rnb';
    const isAutoDrop = nowMs < this.autoDropShowcaseUntil;
    const isDropHit = Boolean(t.lastDropResult) || isAutoDrop;
    this.showStyle = t.vibe === 'country' ? 'country-warm' : (isWarmStyle ? 'warm-intimate' : (this.laserPower > 0.25 ? 'laser-show' : 'club-wash'));

    // 1. Balanced Precision Laser Show (OFF on country/chill/rnb/wait/paused; tasteful ON on energetic EDM/fast/rock!).
    const laserQualifies = t.playing && t.dropState !== 'wait' && !isWarmStyle && (
      (t.vibe === 'edm' && hype >= 0.40) ||
      (t.bpm >= 122 && hype >= 0.54) ||
      (t.vibe === 'rock' && hype >= 0.64) ||
      isDropHit
    );
    const targetLaser = laserQualifies
      ? clamp((0.45 + hype * 0.50 + (isDropHit ? 0.25 : 0)) * (this.reducedFlash ? 0.45 : 1.0), 0, 0.95)
      : 0;
    this.laserPower += (targetLaser - this.laserPower) * Math.min(1, dt * (targetLaser > this.laserPower ? 1.4 : 1.6));

    const pattern = Math.floor(sec / 12) % 3;
    this.precisionLasers.forEach((l) => {
      const col = l.bank === 2
        ? (t.dropState === 'build' ? 0xffcf54 : pal.primary)
        : (l.idx % 2 === 0 ? pal.primary : pal.secondary);
      l.mat.color.setHex(col);
      l.mat.opacity = this.laserPower * (0.28 + t.bass * 0.14);
      l.mesh.visible = this.laserPower > 0.015;
      if (!l.mesh.visible) return;
      if (pattern === 0) {
        // Sweeping overhead ceiling fan sheet.
        l.mesh.rotation.z = l.u * 1.15 + Math.sin(sec * 0.85 + l.bank * 1.2) * 0.28;
        l.mesh.rotation.x = 0.62 + Math.cos(sec * 0.55 + l.bank) * 0.16;
      } else if (pattern === 1) {
        // Crisscrossing X-beams over crowd.
        l.mesh.rotation.z = (l.side * -0.45) + l.u * 0.85 + Math.sin(sec * 1.1 + l.idx * 0.2) * 0.18;
        l.mesh.rotation.x = 0.48 + Math.sin(sec * 0.7 + l.bank) * 0.22;
      } else {
        // Rotating prism cone canopy.
        l.mesh.rotation.z = Math.sin(sec * 0.9 + l.u * 5.0 + l.bank) * 0.75;
        l.mesh.rotation.x = 0.54 + Math.cos(sec * 0.9 + l.u * 5.0 + l.bank) * 0.24;
      }
    });

    // 2. Warm Edison String Lights & Golden Acoustic Flood (cozy bright on Country/Chill/R&B!).
    const warmTarget = isWarmStyle ? (t.vibe === 'country' ? 1.0 : 0.78) : (0.18 + (1 - this.laserPower) * 0.22);
    this.warmStringBulbs.forEach((b) => {
      const flick = 0.88 + Math.sin(sec * 2.1 + b.phase) * 0.12;
      b.mat.opacity = clamp(warmTarget * flick, 0.14, 1.0);
      b.haloMat.opacity = clamp(warmTarget * 0.58 * flick, 0.04, 0.68);
    });
    if (this.warmFloodLight) {
      const fTarget = isWarmStyle ? (t.vibe === 'country' ? 28 : 18) : 4;
      this.warmFloodLight.intensity += (fTarget - this.warmFloodLight.intensity) * Math.min(1, dt * 1.8);
    }

    // 3. 4-Lite Audience Blinders (chorus swells, rock/country warmth, drop hits & autonomous cues).
    const blinderBoost = nowMs < this.autoBlinderBoostUntil ? 0.92 : 0;
    const blindRaw = Math.max(
      blinderBoost,
      isDropHit ? 0.95 : (t.playing && (hype >= 0.72 || (t.vibe === 'country' && t.snareHit > 0.6)) ? clamp(t.kickHit * 0.45 + t.snareHit * 0.35 + (isWarmStyle ? 0.2 : 0.05), 0, 0.72) : 0.05)
    );
    const blindLevel = blindRaw * (this.reducedFlash ? 0.35 : 1.0);
    this.blinders.forEach((bl) => {
      bl.faceMat.opacity += (clamp(0.12 + blindLevel * 0.85, 0.1, 0.98) - bl.faceMat.opacity) * Math.min(1, dt * 10);
      bl.flareMat.opacity += (clamp(blindLevel * 0.65, 0, 0.72) - bl.flareMat.opacity) * Math.min(1, dt * 9);
    });

    // 4. Cold-Spark Gerb Fountains (drop hits, fire pad, and energetic chorus bursts with cooldown!).
    if ((isDropHit || t.fireAmount > 0.5) && sec > this.coldSparkCooldown - 10) {
      this.coldSparkUntil = sec + 3.8;
      this.coldSparkCooldown = sec + 14.0;
    } else if (t.playing && hype >= 0.72 && !isWarmStyle && sec > this.coldSparkCooldown) {
      this.coldSparkUntil = sec + 4.0;
      this.coldSparkCooldown = sec + 14.0;
    }
    if (this.coldSparks) {
      const emitting = sec < this.coldSparkUntil;
      const attr = this.coldSparks.geometry.attributes.position;
      for (let i = 0; i < this.sparkData.length; i += 1) {
        const s = this.sparkData[i];
        if (s.life > 0) {
          s.life -= dt;
          s.vy -= 9.5 * dt;
          s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
          if (s.y < 0.05) s.life = 0;
        } else if (emitting && Math.random() < dt * 7) {
          s.x = this.sparkEmitters[s.em] + (Math.random() - 0.5) * 0.08;
          s.y = 0.14;
          s.z = -2.32 + (Math.random() - 0.5) * 0.08;
          s.vx = (Math.random() - 0.5) * 1.1;
          s.vy = 4.6 + Math.random() * 2.8;
          s.vz = (Math.random() - 0.5) * 0.9;
          s.life = s.maxLife;
        } else {
          s.y = -10;
        }
        attr.array[i * 3] = s.x; attr.array[i * 3 + 1] = s.y; attr.array[i * 3 + 2] = s.z;
      }
      attr.needsUpdate = true;
    }

    // 5. Warm Floating Bokeh / Firefly Embers (Country / Chill / R&B).
    if (this.warmEmbers) {
      const targetEm = isWarmStyle ? (t.vibe === 'country' ? 0.78 : 0.58) : 0;
      this.warmEmberMat.opacity += (targetEm - this.warmEmberMat.opacity) * Math.min(1, dt * 1.5);
      if (this.warmEmberMat.opacity > 0.02) {
        const attr = this.warmEmbers.geometry.attributes.position;
        for (let i = 0; i < this.warmEmberMeta.length; i += 1) {
          const em = this.warmEmberMeta[i];
          attr.array[i * 3] = em.x + Math.sin(sec * 0.55 + em.ph) * 0.65;
          attr.array[i * 3 + 1] = 0.5 + ((em.y + sec * em.spd) % 8.4);
          attr.array[i * 3 + 2] = em.z + Math.cos(sec * 0.4 + em.ph) * 0.35;
        }
        attr.needsUpdate = true;
      }
    }

    // 6. Truss Architectural Uplights.
    this.trussUplights.forEach((mat, i) => {
      mat.color.copy(i % 2 === 0 ? this.curPrimary : this.curSecondary);
      mat.opacity = clamp((isWarmStyle ? 0.08 : 0.14) + t.snareHit * 0.18 + t.bass * 0.14, 0.06, 0.48);
    });

    // 7. Illuminated Holodeck Dancer Risers & High-Detail Rigged GLB Dancers (AnimationMixer + BPM sync!).
    this.dancerRisers.forEach((r, i) => {
      const holoBoost = clamp(0.88 + t.kickHit * 0.12 + t.bass * 0.04, 0.86, 1.06);
      r.ledMat.color.copy(i === 0 ? this.curPrimary : this.curSecondary);
      r.ledMat.opacity = clamp(0.84 + t.kickHit * 0.16, 0.82, 1.0);
      if (r.holoMat) r.holoMat.color.setScalar(holoBoost);
      if (r.holoGlowMat) {
        r.holoGlowMat.opacity = clamp(0.30 + t.kickHit * 0.14 + t.bass * 0.05, 0.28, 0.50);
      }
      if (r.underLt) {
        r.underLt.intensity = 2.1 + t.kickHit * 0.65 + t.bass * 0.22;
      }
      r.rimLt.color.copy(i === 0 ? this.curPrimary : this.curSecondary);
      r.rimLt.intensity = 2.2 + t.bass * 1.8;
    });

    this.stageDancers.forEach((d) => {
      const targetScale = (!t.playing || audioActive < 0.12)
        ? 0.25
        : (beatPresence < 0.25 ? 0.58 : clamp((t.bpm || 115) / 115, 0.78, 1.32));
      d.mixer.timeScale += (targetScale - d.mixer.timeScale) * Math.min(1, dt * 3.0);
      d.mixer.update(dt);

      let wantClip = null;
      if (isDropHit && nowMs > d.dropActiveUntil && d.actions.backflip) {
        d.dropActiveUntil = nowMs + 2600;
        wantClip = 'backflip';
        d.nextSwitchAt = nowMs + 2700;
      } else if (nowMs >= d.nextSwitchAt) {
        d.clipCounter += 1;
        wantClip = this.pickDancerClip(d.clips, t.vibe, mood, false, d.clipCounter);
        d.nextSwitchAt = nowMs + 10500 + d.idx * 2500;
      }
      if (wantClip && wantClip !== d.curClip && d.actions[wantClip]) {
        const nextAct = d.actions[wantClip];
        nextAct.reset().setEffectiveWeight(1).play();
        if (d.curAction) d.curAction.crossFadeTo(nextAct, 0.45, false);
        d.curClip = wantClip;
        d.curAction = nextAct;
      }
    });
  }

  buildSkyAndCity() {
    // Rich dusk-to-night gradient dome with Milky Way nebula, twilight clouds & moonlight scatter.
    const skyGeo = new THREE.SphereGeometry(210, 32, 20);
    this.skyUniforms = {
      uTop: { value: this.curSkyTop.clone() },
      uMid: { value: this.curSkyMid.clone() },
      uHor: { value: this.curSkyHor.clone() },
      uGlow: { value: 0.2 },
      uTime: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(-0.22, 0.26, -0.94).normalize() },
      uMoonVis: { value: 1.0 }
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHor;
        uniform float uGlow;
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform float uMoonVis;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHor * 1.18, uMid, smoothstep(0.0, 0.34, h));
          col = mix(col, uTop, smoothstep(0.26, 0.80, h));
          float sunsetBand = exp(-pow((h - 0.095) * 5.8, 2.0));
          col += mix(uHor, vec3(1.0, 0.56, 0.24), 0.52) * sunsetBand * (0.72 + uGlow * 0.38);

          // Subtle diagonal Milky Way cosmic nebula band across the upper night sky.
          float mwAxis = dir.x * 0.62 + dir.y * 0.52 - dir.z * 0.58;
          float mwBand = exp(-pow((mwAxis - 0.14) * 5.4, 2.0)) * smoothstep(0.18, 0.78, h);
          float mwSwirl = 0.55 + 0.45 * sin(dir.x * 9.0 + dir.z * 7.5 + sin(dir.y * 14.0) * 1.4);
          vec3 mwCol = mix(vec3(0.18, 0.28, 0.64), vec3(0.46, 0.24, 0.62), mwSwirl);
          col += mwCol * mwBand * 0.26;

          // Layered high-altitude wispy sunset/night clouds.
          float cx = atan(dir.x, -dir.z);
          float cloudA = sin(cx * 5.5 + uTime * 0.03) * 0.5 + 0.5;
          float cloudB = cos(cx * 11.0 - h * 26.0 + uTime * 0.02) * 0.5 + 0.5;
          float cloudBand = exp(-pow((h - 0.16) * 9.5, 2.0)) * smoothstep(0.32, 0.85, cloudA * cloudB);
          col += mix(vec3(1.0, 0.45, 0.32), uHor, 0.4) * cloudBand * 0.44;

          // Soft atmospheric silver moonlight scatter glow around the rising/setting Moon.
          float moonDot = max(0.0, dot(dir, normalize(uMoonDir)));
          float moonScatter = smoothstep(0.70, 0.995, moonDot);
          float moonWide = pow(moonDot, 8.0) * 0.18;
          col += vec3(0.76, 0.86, 1.0) * (moonScatter * 0.28 + moonWide) * uMoonVis;
          col += vec3(0.88, 0.94, 1.0) * cloudBand * moonScatter * 0.42 * uMoonVis;

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Upgraded multi-tint 360° twinkling starfield (ice-white, faint blue-white & soft gold).
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    const rand = seededRand(101);
    const starPal = [0xffffff, 0xcfe6ff, 0xfff0c8, 0xe2ecff];
    for (let i = 0; i < starCount; i += 1) {
      const th = rand() * Math.PI * 2;
      const phi = 0.06 + rand() * Math.PI * 0.42;
      const r = 192;
      starPos[i * 3] = Math.cos(th) * Math.cos(phi) * r;
      starPos[i * 3 + 1] = 24 + Math.sin(phi) * r * 0.78;
      starPos[i * 3 + 2] = Math.sin(th) * Math.cos(phi) * r;
      this.tmpColor.setHex(starPal[Math.floor(rand() * starPal.length)]).multiplyScalar(0.65 + rand() * 0.35);
      starCols[i * 3] = this.tmpColor.r;
      starCols[i * 3 + 1] = this.tmpColor.g;
      starCols[i * 3 + 2] = this.tmpColor.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 1.75,
      map: createGlowDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.80,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.scene.add(new THREE.Points(starGeo, this.starMat));

    // Big bright slow-moving Full Moon (glacially drifts across the sky over ~20 min visible / 24 min loop!).
    const moonGlowTex = createGlowDotTexture();
    const moonTex = createMoonTexture();
    this.moonGroup = new THREE.Group();
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(13.5, 32, 24),
      new THREE.MeshBasicMaterial({ map: moonTex, color: 0xfff9ee, transparent: true, opacity: 1, fog: false, toneMapped: false })
    );
    this.moonHaloInner = new THREE.Sprite(new THREE.SpriteMaterial({
      map: moonGlowTex, color: 0xf4f8ff, transparent: true, opacity: 0.50,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    this.moonHaloInner.scale.set(52, 52, 1);
    this.moonHaloOuter = new THREE.Sprite(new THREE.SpriteMaterial({
      map: moonGlowTex, color: 0x9ec4ff, transparent: true, opacity: 0.24,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    this.moonHaloOuter.scale.set(110, 110, 1);
    this.moonGroup.add(this.moonHaloOuter, this.moonHaloInner, this.moonMesh);
    this.scene.add(this.moonGroup);

    this.moonLight = new THREE.DirectionalLight(0xdceaff, 0.35);
    this.scene.add(this.moonLight);
    this.updateMoonAndSky(0);

    // Complete 360° multi-ring metropolitan skyline wrapping around the entire stadium horizon!
    const cityGroup = new THREE.Group();
    cityGroup.position.set(0, -0.78, -24);
    const cRand = seededRand(2026);
    const styleBuckets = [[], [], []];
    const roofSpireGeos = [];
    const beaconPos = [];

    const pushBoxWithScaledUv = (bucket, w, h, d, x, y, z, rotY) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const uv = g.attributes.uv;
      // Scale UVs proportionally to building dimensions so lit windows stay crisp & unstretched!
      const uScale = Math.max(0.55, w / 9.5);
      const vScale = Math.max(0.65, h / 24.0);
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
      }
      g.rotateY(rotY);
      g.translate(x, y, z);
      bucket.push(g);
    };

    const pushSolidBoxOrCyl = (geo, x, y, z, rotY = 0) => {
      if (rotY) geo.rotateY(rotY);
      geo.translate(x, y, z);
      roofSpireGeos.push(geo);
    };

    const addCityRing = (count, rMin, rMax, hBaseMin, hBaseMax) => {
      for (let i = 0; i < count; i += 1) {
        const ang = (i / count) * Math.PI * 2 + (cRand() - 0.5) * 0.045;
        const rad = rMin + cRand() * (rMax - rMin);
        const x = Math.sin(ang) * rad;
        const z = -Math.cos(ang) * rad * 0.90;
        const forwardWeight = Math.max(0, Math.cos(ang)); // Tallest downtown core directly ahead (-Z)
        const flankWeight = Math.abs(Math.sin(ang)) * 0.35;
        const w = 6.5 + cRand() * 7.5;
        const d = w * (0.72 + cRand() * 0.42);
        const bh = hBaseMin + cRand() * (hBaseMax - hBaseMin) + forwardWeight * 8 + flankWeight * 4;
        const style = Math.floor(cRand() * 3);
        const rotY = -ang + (cRand() - 0.5) * 0.16;

        pushBoxWithScaledUv(styleBuckets[style], w, bh, d, x, bh * 0.5, z, rotY);

        // Architectural stepped setback + rooftop penthouse + broadcast spire on taller towers.
        if (bh > 22 && cRand() > 0.32) {
          const topH = 4 + cRand() * 7.5;
          const topW = w * (0.58 + cRand() * 0.18);
          const topD = d * (0.58 + cRand() * 0.18);
          pushBoxWithScaledUv(styleBuckets[style], topW, topH, topD, x, bh + topH * 0.5, z, rotY);
          const roofTopY = bh + topH;
          if (bh > 29 && cRand() > 0.42) {
            const spireH = 5.5 + cRand() * 10.5;
            pushSolidBoxOrCyl(new THREE.CylinderGeometry(0.08, 0.28, spireH, 6), x, roofTopY + spireH * 0.5, z);
            beaconPos.push(x, roofTopY + spireH + 0.3, z);
          } else {
            pushSolidBoxOrCyl(new THREE.BoxGeometry(topW * 0.46, 1.4, topD * 0.46), x, roofTopY + 0.7, z, rotY);
          }
        } else if (cRand() > 0.45) {
          pushSolidBoxOrCyl(new THREE.BoxGeometry(w * 0.52, 1.3, d * 0.52), x, bh + 0.65, z, rotY);
        }
      }
    };

    addCityRing(68, 92, 114, 11, 22);
    addCityRing(76, 118, 152, 10, 19);

    // Build 3 merged textured skyscraper facade meshes (just 3 draw calls for 144+ buildings!).
    styleBuckets.forEach((geos, styleIdx) => {
      if (!geos.length) return;
      const winTex = createWindowTexture(77 + styleIdx * 31, styleIdx);
      const bldgMat = new THREE.MeshStandardMaterial({
        color: 0x0c1020,
        emissive: 0xffffff,
        emissiveMap: winTex,
        emissiveIntensity: styleIdx === 0 ? 0.68 : 0.60,
        roughness: 0.78,
        metalness: styleIdx === 0 ? 0.48 : 0.28
      });
      const merged = mergeTexturedGeos(geos);
      cityGroup.add(new THREE.Mesh(merged, bldgMat));
    });

    if (roofSpireGeos.length) {
      const spireMat = new THREE.MeshStandardMaterial({ color: 0x161b2a, roughness: 0.65, metalness: 0.55 });
      cityGroup.add(new THREE.Mesh(mergeNonIndexedGeos(roofSpireGeos), spireMat));
    }

    // Subtle crisp red aviation warning beacons ONLY on the tallest skyscraper antenna tips.
    if (beaconPos.length) {
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(beaconPos, 3));
      const bMat = new THREE.PointsMaterial({
        color: 0xff3b3b, size: 1.45, map: createGlowDotTexture(),
        transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
      });
      cityGroup.add(new THREE.Points(bGeo, bMat));
    }
    this.scene.add(cityGroup);

    // 360° Distant rolling mountain/horizon ridge behind the city ring.
    const ridgeGeo = new THREE.CylinderGeometry(188, 192, 1, 96, 1, true);
    const rAttr = ridgeGeo.attributes.position;
    for (let i = 0; i < rAttr.count; i += 1) {
      const y = rAttr.getY(i);
      if (y > 0) {
        const vx = rAttr.getX(i);
        const vz = rAttr.getZ(i);
        const ang = Math.atan2(vx, vz);
        const h = 8.5 + Math.sin(ang * 4.0) * 4.2 + Math.cos(ang * 9.0 + 1.2) * 2.6 + Math.sin(ang * 17.0) * 1.4;
        rAttr.setY(i, Math.max(3.5, h));
      } else {
        rAttr.setY(i, -1.5);
      }
    }
    ridgeGeo.computeVertexNormals();
    const ridge = new THREE.Mesh(
      ridgeGeo,
      new THREE.MeshBasicMaterial({ color: 0x161224, side: THREE.BackSide })
    );
    ridge.position.set(0, -0.78, -24);
    this.scene.add(ridge);

    // Warm urban horizon haze collar separating stadium crown from skyline glow.
    const hazeCollarTex = createBeamTexture();
    const hazeCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(82, 82, 18, 64, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff8552, map: hazeCollarTex, transparent: true, opacity: 0.14,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide
      })
    );
    hazeCollar.scale.z = 0.88;
    hazeCollar.position.set(0, 7.2, -26);
    this.scene.add(hazeCollar);

    // Full 360° circular ground horizon (no rectangular edge clipping on pan!).
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(225, 48),
      new THREE.MeshStandardMaterial({ color: 0x0e121e, roughness: 0.9, metalness: 0.14 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.78, -24);
    this.scene.add(ground);

    const railMat = new THREE.MeshStandardMaterial({ color: 0x3b4456, metalness: 0.85, roughness: 0.28 });
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 18.5, 10), railMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 0.08, -2.92);
    this.scene.add(topBar);
    const midBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 18.5, 8), railMat);
    midBar.rotation.z = Math.PI / 2;
    midBar.position.set(0, -0.34, -2.92);
    this.scene.add(midBar);
    for (let px = -9; px <= 9; px += 2.25) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.06), railMat);
      post.position.set(px, -0.34, -2.92);
      this.scene.add(post);
    }
  }

  buildStageDeck() {
    const deckTex = createStageDeckTexture();
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.52, metalness: 0.42 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x455066, roughness: 0.28, metalness: 0.85 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x11151f, roughness: 0.48, metalness: 0.65 });

    // Elevated mainstage platform extended to z = -2.45 .. +4.25 (depth 6.70) to fit DJ + 3-piece live band!
    const deck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.82, 6.70), deckMat);
    deck.position.set(0, -0.37, 0.90);
    this.scene.add(deck);

    // Subtle non-slip deck panel seam lines.
    const seamMat = new THREE.MeshBasicMaterial({ color: 0x252d3e, transparent: true, opacity: 0.55 });
    for (let sx = -4.6; sx <= 4.61; sx += 2.3) {
      const seam = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 6.60), seamMat);
      seam.rotation.x = -Math.PI / 2;
      seam.position.set(sx, 0.042, 0.90);
      this.scene.add(seam);
    }

    // Dynamic additive stage-floor light wash pools beneath DJ booth & dancer risers.
    const poolTex = createGlowDotTexture();
    this.stageFloorPools = [];
    [
      { x: 0, z: -1.24, s: 5.4, role: 'center' },
      { x: -3.35, z: -1.22, s: 4.1, role: 'left' },
      { x: 3.35, z: -1.22, s: 4.1, role: 'right' }
    ].forEach((pd) => {
      const pMat = new THREE.MeshBasicMaterial({
        map: poolTex, color: pd.role === 'right' ? 0xff4fd8 : 0x2be8ff,
        transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false
      });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(pd.s, pd.s * 0.72), pMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(pd.x, 0.046, pd.z);
      this.scene.add(pool);
      this.stageFloorPools.push({ mesh: pool, mat: pMat, role: pd.role });
    });

    // Soft low-lying volumetric stage ground haze billboards (automatically hidden in Eco mode).
    this.stageGroundHaze = [];
    [
      { x: -3.6, y: 0.42, z: -2.9, w: 8.5, h: 2.1, sp: 0.14, ph: 0.0 },
      { x: 3.4, y: 0.48, z: -3.4, w: 8.8, h: 2.2, sp: 0.11, ph: 1.7 },
      { x: -1.6, y: 0.62, z: -4.6, w: 9.6, h: 2.4, sp: 0.09, ph: 3.1 },
      { x: 2.0, y: 0.70, z: -5.6, w: 10.2, h: 2.6, sp: 0.08, ph: 4.6 }
    ].forEach((hd, idx) => {
      const hMat = new THREE.MeshBasicMaterial({
        map: poolTex, color: idx % 2 === 0 ? 0x2be8ff : 0x9b6cff,
        transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const hm = new THREE.Mesh(new THREE.PlaneGeometry(hd.w, hd.h), hMat);
      hm.position.set(hd.x, hd.y, hd.z);
      this.scene.add(hm);
      this.stageGroundHaze.push({ mesh: hm, mat: hMat, baseX: hd.x, sp: hd.sp, ph: hd.ph, idx });
    });

    // Brushed aluminum stage-lip nosing & bass-reactive LED edge strip facing crowd & camera rim.
    const nosing = new THREE.Mesh(new THREE.BoxGeometry(11.66, 0.09, 0.09), trimMat);
    nosing.position.set(0, 0.01, -2.45);
    this.scene.add(nosing);
    this.stageLipLedMat = new THREE.MeshBasicMaterial({ color: 0x2be8ff, transparent: true, opacity: 0.75 });
    const frontLed = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.036, 0.03), this.stageLipLedMat);
    frontLed.position.set(0, -0.02, -2.49);
    this.scene.add(frontLed);
    [-1, 1].forEach((side) => {
      const sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 6.60), this.stageLipLedMat);
      sideLed.position.set(side * 5.81, -0.01, 0.90);
      this.scene.add(sideLed);
    });

    // Rear & side steel safety handrails enclosing expanded band deck (z = -2.45 .. +4.25).
    const rearTop = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 11.52, 8), trimMat);
    rearTop.rotation.z = Math.PI / 2;
    rearTop.position.set(0, 1.0, 4.18);
    const rearMid = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 11.52, 8), trimMat);
    rearMid.rotation.z = Math.PI / 2;
    rearMid.position.set(0, 0.56, 4.18);
    this.scene.add(rearTop, rearMid);
    for (let px = -5.76; px <= 5.77; px += 1.92) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.98, 6), darkSteel);
      post.position.set(px, 0.53, 4.18);
      this.scene.add(post);
    }
    [-1, 1].forEach((side) => {
      const sTop = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 5.42, 8), trimMat);
      sTop.rotation.x = Math.PI / 2;
      sTop.position.set(side * 5.76, 1.0, 1.47);
      const sMid = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 5.42, 8), trimMat);
      sMid.rotation.x = Math.PI / 2;
      sMid.position.set(side * 5.76, 0.56, 1.47);
      this.scene.add(sTop, sMid);
      [-1.24, 0.56, 2.36, 4.16].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.98, 6), darkSteel);
        post.position.set(side * 5.76, 0.53, pz);
        this.scene.add(post);
      });
      // Stage side access steps down to festival floor y = -0.78.
      for (let st = 0; st < 3; st += 1) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.88), darkSteel);
        step.position.set(side * (6.08 + st * 0.26), -0.07 - st * 0.26, -1.68);
        this.scene.add(step);
      }
    });

    // Solid LED DJ Booth Pedestal supporting the tilted flight-case booth (y = 0.04..0.88).
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.84, 0.94), darkSteel);
    pedestal.position.set(0, 0.46, -1.24);
    this.scene.add(pedestal);
    // Brushed steel corner extrusions & base kick-plate.
    const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.08, 1.02), trimMat);
    kickPlate.position.set(0, 0.08, -1.24);
    this.scene.add(kickPlate);
    [-1.44, 1.44].forEach((cx) => {
      [-0.47, 0.47].forEach((cz) => {
        const extr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.90, 0.06), trimMat);
        extr.position.set(cx, 0.49, -1.24 + cz);
        this.scene.add(extr);
      });
    });

    // Crowd-facing reactive LED EQ front panel on booth pedestal.
    const frontFrame = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.66, 0.04), new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 0.4 }));
    frontFrame.position.set(0, 0.48, -1.72);
    this.scene.add(frontFrame);
    this.boothFrontLedMats = [];
    for (let i = 0; i < 12; i += 1) {
      const m = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x2be8ff : 0xffcf5c, transparent: true, opacity: 0.72 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.50, 0.025), m);
      bar.position.set(-1.12 + i * 0.204, 0.48, -1.745);
      this.scene.add(bar);
      this.boothFrontLedMats.push({ mesh: bar, mat: m });
    }

    // DJ-side glowing live visualizer & illuminated LED console bay (facing +Z toward Stage & Wide cameras!).
    const djBackBezel = new THREE.Mesh(
      new THREE.BoxGeometry(2.74, 0.66, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x070a12, roughness: 0.4, metalness: 0.72 })
    );
    djBackBezel.position.set(0, 0.47, -0.752);
    this.scene.add(djBackBezel);

    this.djBackCanvas = document.createElement('canvas');
    this.djBackCanvas.width = 512;
    this.djBackCanvas.height = 128;
    this.djBackCtx = this.djBackCanvas.getContext('2d');
    this.djBackTex = new THREE.CanvasTexture(this.djBackCanvas);
    this.djBackTex.colorSpace = THREE.SRGBColorSpace;
    const djBackScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.64, 0.56),
      new THREE.MeshBasicMaterial({ map: this.djBackTex, toneMapped: false })
    );
    djBackScreen.position.set(0, 0.47, -0.730);
    this.scene.add(djBackScreen);

    this.djBackTrimMats = [];
    const trimSpecs = [
      { w: 2.70, h: 0.022, d: 0.02, x: 0, y: 0.785, z: -0.732, col: 0x2be8ff },
      { w: 2.70, h: 0.022, d: 0.02, x: 0, y: 0.155, z: -0.732, col: 0xffcf5c },
      { w: 0.024, h: 0.65, d: 0.02, x: -1.355, y: 0.47, z: -0.732, col: 0x2be8ff },
      { w: 0.024, h: 0.65, d: 0.02, x:  1.355, y: 0.47, z: -0.732, col: 0xff4fd8 }
    ];
    trimSpecs.forEach((ts) => {
      const m = new THREE.MeshBasicMaterial({ color: ts.col, transparent: true, opacity: 0.9, toneMapped: false });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(ts.w, ts.h, ts.d), m);
      bar.position.set(ts.x, ts.y, ts.z);
      this.scene.add(bar);
      this.djBackTrimMats.push(m);
    });
    this.djBackGlowLight = new THREE.PointLight(0x2be8ff, 1.5, 3.6, 1.5);
    this.djBackGlowLight.position.set(0, 0.48, -0.45);
    this.scene.add(this.djBackGlowLight);

    // Dual angled wedge floor monitors set cleanly back behind the booth (zero clipping with dancer risers!).
    const monCabMat = new THREE.MeshStandardMaterial({ color: 0x121620, roughness: 0.55, metalness: 0.42 });
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0x2b3344, roughness: 0.38, metalness: 0.8 });
    [-1, 1].forEach((side) => {
      const mon = new THREE.Group();
      mon.position.set(side * 1.82, 0.04, -0.34);
      mon.rotation.y = side * -1.70;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.30, 0.44), monCabMat);
      body.position.y = 0.16;
      body.rotation.x = -0.46;
      const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 0.03, 16), grilleMat);
      woofer.rotation.x = Math.PI / 2 - 0.46;
      woofer.position.set(-0.13, 0.22, 0.18);
      const wTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.118, 0.008, 6, 18),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0x2be8ff : 0xffcf5c, transparent: true, opacity: 0.82 })
      );
      wTrim.rotation.x = -0.46;
      wTrim.position.set(-0.13, 0.225, 0.194);
      const horn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.03), grilleMat);
      horn.rotation.x = -0.46;
      horn.position.set(0.14, 0.23, 0.18);
      mon.add(body, woofer, wTrim, horn);
      this.scene.add(mon);
    });

    // Stage-lip CO2 cryo jet nozzles & pyro mortar housings bolted flush on deck.
    [-2.8, 0, 2.8].forEach((nx) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.24), darkSteel);
      base.position.set(nx, 0.08, -2.28);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.18, 10), trimMat);
      nozzle.position.set(nx, 0.19, -2.28);
      this.scene.add(base, nozzle);
    });
    [-4.5, 4.5].forEach((mx) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.32), darkSteel);
      housing.position.set(mx, 0.11, -2.28);
      [-0.1, 0.1].forEach((ox) => {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.24, 10), trimMat);
        tube.position.set(mx + ox, 0.24, -2.28);
        this.scene.add(tube);
      });
      this.scene.add(housing);
    });
  }

  buildStadiumAndWalls() {
    // Complete 360° stepped architectural stadium bowl (real bleachers, vomitories, ribbon LED & floodlights!).
    const bowlGroup = new THREE.Group();
    bowlGroup.position.set(0, -0.78, -26);
    bowlGroup.scale.z = 0.86;

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x161b2a, roughness: 0.88, metalness: 0.15, side: THREE.BackSide });
    const tierTex = createStadiumTierTexture();
    const tierMat = new THREE.MeshStandardMaterial({
      map: tierTex,
      emissive: 0xffffff,
      emissiveMap: tierTex,
      emissiveIntensity: 0.42,
      roughness: 0.82,
      metalness: 0.14,
      side: THREE.BackSide
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a3348, roughness: 0.45, metalness: 0.65, side: THREE.DoubleSide });

    // Field-level concrete retaining wall (y = 0..2.6).
    const retainWall = new THREE.Mesh(new THREE.CylinderGeometry(55.2, 55.2, 2.6, 64, 1, true), concreteMat);
    retainWall.position.y = 1.3;
    bowlGroup.add(retainWall);

    // Lower stepped bleacher seating bowl (r = 55.2 -> 62.5, y = 2.6 -> 8.2).
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(62.5, 55.2, 5.6, 64, 1, true), tierMat);
    tier1.position.y = 5.4;
    bowlGroup.add(tier1);

    // Continuous live scrolling 360° Stadium Ribbon LED Ticker wrapping mid-bowl!
    this.ribbonCanvas = document.createElement('canvas');
    this.ribbonCanvas.width = 1024;
    this.ribbonCanvas.height = 64;
    this.ribbonCtx = this.ribbonCanvas.getContext('2d');
    this.ribbonTex = new THREE.CanvasTexture(this.ribbonCanvas);
    this.ribbonTex.colorSpace = THREE.SRGBColorSpace;
    this.ribbonTex.wrapS = THREE.RepeatWrapping;
    this.ribbonTex.wrapT = THREE.ClampToEdgeWrapping;
    this.ribbonTex.repeat.set(-14, 1); // Flip X on BackSide cylinder so ticker text reads left-to-right!
    this.stadiumRibbonMat = new THREE.MeshBasicMaterial({
      map: this.ribbonTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      toneMapped: false,
      side: THREE.BackSide
    });
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(62.4, 62.4, 0.92, 64, 1, true), this.stadiumRibbonMat);
    ribbon.position.y = 8.62;
    bowlGroup.add(ribbon);
    this.redrawStadiumRibbon('init', 'EXCAVATIONPRO', 120, 'LIVE', '', VIBE_PALETTES.edm);

    // Upper stepped bleacher seating bowl (r = 62.6 -> 71.0, y = 9.05 -> 16.0).
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(71.0, 62.6, 6.95, 64, 1, true), tierMat);
    tier2.position.y = 12.52;
    bowlGroup.add(tier2);

    // Upper concrete stadium rim & crisp crown lip silhouetted against the skyline!
    const upperRim = new THREE.Mesh(new THREE.CylinderGeometry(71.3, 71.0, 1.1, 64, 1, true), concreteMat);
    upperRim.position.y = 16.55;
    const crownRing = new THREE.Mesh(new THREE.RingGeometry(70.5, 73.8, 64), trimMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 17.05;
    bowlGroup.add(upperRim, crownRing);

    // 8 Tall Stadium Perimeter Floodlight Pylons evenly spaced around the 360° rim!
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x2a3346, metalness: 0.78, roughness: 0.30 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff0c9 });
    const basePlateMat = new THREE.MeshStandardMaterial({ color: 0x161b26, metalness: 0.72, roughness: 0.42 });
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.sin(ang) * 72.2;
      const pz = -Math.cos(ang) * 72.2;
      const pylon = new THREE.Group();
      pylon.position.set(px, 16.4, pz);
      pylon.lookAt(0, 12, 0);
      const mast = createTrussSegment(10.5, 0.78, 'y', trussMat);
      mast.position.y = 5.25;
      const head = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.45, 0.7), basePlateMat);
      head.position.set(0, 10.6, 0.25);
      head.rotation.x = 0.28;
      const bulbs = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.15), lampMat);
      bulbs.position.set(0, 10.55, 0.62);
      bulbs.rotation.x = 0.28;
      pylon.add(mast, head, bulbs);
      bowlGroup.add(pylon);
    }

    this.scene.add(bowlGroup);

    // Mainstage Box-Truss Portal Arch + Acoustic Canopy Roof (expanded for 3-piece live band!).
    const portalCoords = [
      [-6.4, -4.2], [6.4, -4.2],
      [-6.4,  4.4], [6.4,  4.4]
    ];
    portalCoords.forEach(([x, z]) => {
      const seg = createTrussSegment(11.18, 0.62, 'y', trussMat);
      seg.position.set(x, 4.81, z);
      this.scene.add(seg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 1.1), basePlateMat);
      foot.position.set(x, -0.69, z);
      this.scene.add(foot);
    });
    const frontSpan = createTrussSegment(12.8, 0.62, 'x', trussMat);
    frontSpan.position.set(0, 10.4, -4.2);
    const rearSpan = createTrussSegment(12.8, 0.62, 'x', trussMat);
    rearSpan.position.set(0, 10.4, 4.4);
    const leftSpan = createTrussSegment(8.6, 0.62, 'z', trussMat);
    leftSpan.position.set(-6.4, 10.4, 0.1);
    const rightSpan = createTrussSegment(8.6, 0.62, 'z', trussMat);
    rightSpan.position.set(6.4, 10.4, 0.1);
    this.scene.add(frontSpan, rearSpan, leftSpan, rightSpan);

    // Acoustic stage canopy roof.
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(13.8, 0.24, 9.4),
      new THREE.MeshStandardMaterial({ color: 0x0d1018, roughness: 0.85, metalness: 0.25 })
    );
    roof.position.set(0, 10.85, 0.1);
    this.scene.add(roof);

    // Glowing EXCAVATIONPRO header banner suspended on front portal truss (double-sided for DJ & crowd).
    const headerTex = createStageHeaderTexture();
    const headerMat = new THREE.MeshBasicMaterial({ map: headerTex, side: THREE.DoubleSide, toneMapped: false });
    const headerBanner = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.38), headerMat);
    headerBanner.position.set(0, 9.65, -4.2);
    const headerFrame = new THREE.Mesh(new THREE.BoxGeometry(8.98, 1.5, 0.14), basePlateMat);
    headerFrame.position.set(0, 9.65, -4.2);
    const headerFaceBack = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.38), headerMat);
    headerFaceBack.position.set(0, 9.65, -4.11);
    const headerFaceFront = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.38), headerMat);
    headerFaceFront.position.set(0, 9.65, -4.29);
    headerFaceFront.rotation.y = Math.PI;
    this.headerGlowMat = headerMat;
    this.scene.add(headerFrame, headerFaceBack, headerFaceFront, headerBanner);

    // Field delay truss towers across the stadium floor (2 sleek forward delay towers, grounded to y = -0.78).
    const towerCoords = [[-22, -32], [22, -32]];
    towerCoords.forEach(([x, z]) => {
      const t = createTrussSegment(15.2, 0.85, 'y', trussMat);
      t.position.set(x, 6.82, z);
      this.scene.add(t);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 1.4), basePlateMat);
      foot.position.set(x, -0.67, z);
      this.scene.add(foot);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.7), lampMat);
      lamp.position.set(x, 14.55, z);
      this.scene.add(lamp);
    });

    // Giant flanking LED Video Walls (high-res 768x768 live rotating concert visualizers!) + grounded steel legs!
    this.wallCanvas = document.createElement('canvas');
    this.wallCanvas.width = 768;
    this.wallCanvas.height = 768;
    this.wallCtx = this.wallCanvas.getContext('2d');
    this.wallTex = new THREE.CanvasTexture(this.wallCanvas);
    this.wallTex.colorSpace = THREE.SRGBColorSpace;
    const wallMat = new THREE.MeshBasicMaterial({ map: this.wallTex, toneMapped: false });

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0e15, metalness: 0.6, roughness: 0.3 });
    [-1, 1].forEach((side) => {
      const wallGroup = new THREE.Group();
      wallGroup.position.set(side * 10.8, 6.2, -13.4);
      wallGroup.rotation.y = side * -0.44;
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(9.6, 11.4, 0.5), frameMat);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 10.6), wallMat);
      screen.position.z = 0.27;
      // Crowd-facing LED reverse panel so Drone / Crane views show glowing screens from both sides!
      const screenBack = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 10.6), wallMat);
      screenBack.position.z = -0.27;
      screenBack.rotation.y = Math.PI;
      // Twin structural steel legs & cross-bracing down to festival floor y = -0.78 (local y = -6.98).
      [-3.4, 3.4].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.32, 0.58), trussMat);
        leg.position.set(lx, -6.34, 0);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 1.2), basePlateMat);
        foot.position.set(lx, -6.90, 0);
        wallGroup.add(leg, foot);
      });
      const brace = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.24, 0.26), trussMat);
      brace.position.set(0, -6.28, 0);
      wallGroup.add(bezel, screen, screenBack, brace);
      this.scene.add(wallGroup);
    });

    // Mainstage Rear LED Backdrop Wall facing -Z — independent 768x768 canvas for Split Broadcast mode!
    this.rearWallCanvas = document.createElement('canvas');
    this.rearWallCanvas.width = 768;
    this.rearWallCanvas.height = 768;
    this.rearWallCtx = this.rearWallCanvas.getContext('2d');
    this.rearWallTex = new THREE.CanvasTexture(this.rearWallCanvas);
    this.rearWallTex.colorSpace = THREE.SRGBColorSpace;
    const rearWallMat = new THREE.MeshBasicMaterial({ map: this.rearWallTex, toneMapped: false, side: THREE.FrontSide });
    const rearScreen = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 8.4), rearWallMat);
    rearScreen.position.set(0, 5.75, 4.95);
    rearScreen.rotation.y = Math.PI;
    this.scene.add(rearScreen);
    [-5.85, 5.85].forEach((rx) => {
      const post = createTrussSegment(10.75, 0.38, 'y', trussMat);
      post.position.set(rx, 4.60, 4.95);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.85), basePlateMat);
      foot.position.set(rx, -0.69, 4.95);
      this.scene.add(post, foot);
    });
    const rearTopBar = createTrussSegment(12.1, 0.38, 'x', trussMat);
    rearTopBar.position.set(0, 10.10, 4.95);
    this.scene.add(rearTopBar);

    // Grounded Overhead Lighting Gantry + Twin Vertical Truss Support Towers!
    const gantry = createTrussSegment(24.4, 0.58, 'x', trussMat);
    gantry.position.set(0, 11.8, -11.0);
    this.scene.add(gantry);
    [-12.2, 12.2].forEach((gx) => {
      const gTower = createTrussSegment(12.58, 0.65, 'y', trussMat);
      gTower.position.set(gx, 5.51, -11.0);
      const gFoot = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 1.3), basePlateMat);
      gFoot.position.set(gx, -0.68, -11.0);
      this.scene.add(gTower, gFoot);
    });
  }

  buildSpeakers() {
    // Grounded festival subwoofer stacks (excursion + pulsing LED acoustic rings + steel plinths!)
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x0f131b, roughness: 0.48, metalness: 0.56 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.52, metalness: 0.68 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x6b7892, roughness: 0.22, metalness: 0.9 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x202736, roughness: 0.38, metalness: 0.45 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0e121a, roughness: 0.28, metalness: 0.72 });

    [-1, 1].forEach((side) => {
      const stack = new THREE.Group();
      stack.position.set(side * 3.55, 0.12, -3.25);
      stack.rotation.y = side * -0.44;
      stack.scale.setScalar(0.82);

      // Heavy steel plinth grounding the subwoofer stack solidly down to y = -0.78!
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.77, 0.74), plinthMat);
      plinth.position.set(0, -0.715, 0);
      stack.add(plinth);

      const stripMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0x2be8ff : 0xffcf5c, transparent: true, opacity: 0.78 });
      for (let row = 0; row < 3; row += 1) {
        const y = row * 0.72;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.66, 0.68), cabMat);
        cab.position.y = y;
        stack.add(cab);
        // Vertical accent corner strips on both sides.
        const backStripB = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.52, 0.03), stripMat);
        backStripB.position.set(-side * 0.45, y, -0.345);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.58, 0.045), stripMat);
        strip.position.set(-side * 0.45, y, 0.34);
        stack.add(backStripB, strip);

        // DJ-facing (+Z) woofer rim, glowing LED ring, excursion cone & dust cap.
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 12, 26), ringMat);
        rim.position.set(0, y, 0.35);
        stack.add(rim);
        const ledRingMat = new THREE.MeshBasicMaterial({
          color: side < 0 ? 0x38e8ff : 0xffcf5c,
          transparent: true, opacity: 0.45
        });
        const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.011, 8, 28), ledRingMat);
        ledRing.position.set(0, y, 0.365);
        stack.add(ledRing);
        this.speakerRings.push({ mesh: ledRing, mat: ledRingMat, row, side });

        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.06, 0.09, 24), coneMat);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(0, y, 0.32);
        const dustCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), capMat);
        dustCap.position.set(0, 0.04, 0);
        cone.add(dustCap);
        stack.add(cone);
        this.speakerCones.push({ mesh: cone, dir: 1 });

        // Crowd-facing (-Z) mirrored animated woofer rim, glowing LED ring, excursion cone & dust cap!
        const rimBack = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 12, 26), ringMat);
        rimBack.position.set(0, y, -0.35);
        stack.add(rimBack);
        const ledRingBackMat = new THREE.MeshBasicMaterial({
          color: side < 0 ? 0x38e8ff : 0xffcf5c,
          transparent: true, opacity: 0.45
        });
        const ledRingBack = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.011, 8, 28), ledRingBackMat);
        ledRingBack.position.set(0, y, -0.365);
        stack.add(ledRingBack);
        this.speakerRings.push({ mesh: ledRingBack, mat: ledRingBackMat, row, side });

        const coneBack = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.06, 0.09, 24), coneMat);
        coneBack.rotation.x = -Math.PI / 2;
        coneBack.position.set(0, y, -0.32);
        const dustCapBack = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), capMat);
        dustCapBack.position.set(0, 0.04, 0);
        coneBack.add(dustCapBack);
        stack.add(coneBack);
        this.speakerCones.push({ mesh: coneBack, dir: -1 });
      }
      this.scene.add(stack);
      this.speakerStacks.push({ group: stack, baseScale: 0.82, stripMat });

      // Flown 6-Box J-Curved Line-Array PA Hang suspended by steel rigging straps!
      const arrayGrp = new THREE.Group();
      arrayGrp.position.set(side * 6.15, 8.4, -4.8);
      arrayGrp.rotation.y = side * -0.28;
      // Steel outrigger arm back to front truss column at (side*6.4, 10.4, -4.2).
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.86), plinthMat);
      bumper.position.set(0, 0.22, 0);
      arrayGrp.add(bumper);
      [-0.4, 0.4].forEach((cx) => {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.0, 6), ringMat);
        cable.position.set(cx, 1.22, 0);
        arrayGrp.add(cable);
      });
      const grilleStripMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0x2be8ff : 0xffcf5c, transparent: true, opacity: 0.4 });
      for (let b = 0; b < 6; b += 1) {
        const curveZ = -Math.pow(b / 5, 1.6) * 0.42;
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.44, 0.62), cabMat);
        box.position.set(0, -b * 0.50, curveZ);
        box.rotation.x = 0.06 + b * 0.075;
        const face = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.03), new THREE.MeshStandardMaterial({ color: 0x202836, roughness: 0.45, metalness: 0.72 }));
        face.position.set(0, 0, -0.32);
        box.add(face);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.04), grilleStripMat);
        led.position.set(-side * 0.49, 0, -0.30);
        box.add(led);
        arrayGrp.add(box);
      }
      this.scene.add(arrayGrp);
    });
  }

  buildFlankingSpeakerWalls() {
    // Twin monumental 10-wide x 10-tall animated speaker walls flanking the stage beside the crowd (200 total!).
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x0f131c, roughness: 0.48, metalness: 0.56 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x161c28, roughness: 0.52, metalness: 0.70 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x6b7892, roughness: 0.24, metalness: 0.88 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x202838, roughness: 0.38, metalness: 0.45 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0d111a, roughness: 0.28, metalness: 0.72 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

    const cols = 10;
    const rows = 10;
    const total = cols * rows * 2;
    const colStep = 0.82;
    const rowStep = 0.66;
    const floorY = -0.78;
    const plinthH = 0.44;
    const row0LocalY = plinthH + 0.30; // Bottom of row 0 sits flush on plinth top!

    const cabGeo = new THREE.BoxGeometry(0.76, 0.60, 0.52);
    const rimGeo = new THREE.TorusGeometry(0.215, 0.022, 10, 20);
    const ledGeo = new THREE.TorusGeometry(0.248, 0.013, 8, 22);
    const coneGeo = new THREE.CylinderGeometry(0.205, 0.055, 0.08, 16);
    coneGeo.rotateX(Math.PI / 2); // Open wide face toward local +Z (outward toward crowd).
    const capGeo = new THREE.SphereGeometry(0.06, 10, 8);

    const cabInst = new THREE.InstancedMesh(cabGeo, cabMat, total);
    const rimInst = new THREE.InstancedMesh(rimGeo, ringMat, total);
    const ledInst = new THREE.InstancedMesh(ledGeo, ledMat, total);
    const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, total);
    const capInst = new THREE.InstancedMesh(capGeo, capMat, total);
    coneInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    capInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.flankingWallSpeakers = [];
    let idx = 0;

    [-1, 1].forEach((side) => {
      const wallX = side * 10.95;
      const wallZ = -2.2;
      const rotY = Math.PI + side * 0.28; // Faces inward-forward toward center crowd & Drone camera!
      const sinR = Math.sin(rotY);
      const cosR = Math.cos(rotY);
      const normalDir = new THREE.Vector3(sinR, 0, cosR).normalize();

      // Grounded steel plinth, framing rails, top cap & vertical edge LED accent strips.
      const frameGrp = new THREE.Group();
      frameGrp.position.set(wallX, floorY, wallZ);
      frameGrp.rotation.y = rotY;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.56, plinthH, 0.72), plinthMat);
      plinth.position.set(0, plinthH * 0.5, 0);
      const topY = plinthH + rows * rowStep;
      const topCap = new THREE.Mesh(new THREE.BoxGeometry(8.62, 0.16, 0.62), plinthMat);
      topCap.position.set(0, topY + 0.08, 0);
      const railH = rows * rowStep;
      const railGeo = new THREE.BoxGeometry(0.18, railH, 0.60);
      const railL = new THREE.Mesh(railGeo, plinthMat);
      railL.position.set(-4.22, plinthH + railH * 0.5, 0);
      const railR = new THREE.Mesh(railGeo, plinthMat);
      railR.position.set(4.22, plinthH + railH * 0.5, 0);
      const stripMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0x2be8ff : 0xffcf5c, transparent: true, opacity: 0.78, toneMapped: false });
      const stripGeo = new THREE.BoxGeometry(0.04, railH - 0.12, 0.04);
      const sL = new THREE.Mesh(stripGeo, stripMat); sL.position.set(-4.22, plinthH + railH * 0.5, 0.31);
      const sR = new THREE.Mesh(stripGeo, stripMat); sR.position.set(4.22, plinthH + railH * 0.5, 0.31);
      frameGrp.add(plinth, topCap, railL, railR, sL, sR);
      this.scene.add(frameGrp);

      const wallPos = new THREE.Vector3(wallX, floorY, wallZ);
      const wallQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      const localVec = new THREE.Vector3();

      for (let col = 0; col < cols; col += 1) {
        // Map inner column = 0 (closest to stage) to outer column = 9.
        const lx = side < 0 ? (col - 4.5) * colStep : (4.5 - col) * colStep;
        for (let row = 0; row < rows; row += 1) {
          const ly = row0LocalY + row * rowStep;
          const basePos = localVec.set(lx, ly, 0).applyQuaternion(wallQuat).add(wallPos).clone();

          // Static cabinet, rim, and LED ring matrices.
          this.dummy.position.copy(basePos);
          this.dummy.rotation.set(0, rotY, 0);
          this.dummy.scale.setScalar(1);
          this.dummy.updateMatrix();
          cabInst.setMatrixAt(idx, this.dummy.matrix);

          this.dummy.position.copy(basePos).addScaledVector(normalDir, 0.265);
          this.dummy.updateMatrix();
          rimInst.setMatrixAt(idx, this.dummy.matrix);

          this.dummy.position.copy(basePos).addScaledVector(normalDir, 0.282);
          this.dummy.updateMatrix();
          ledInst.setMatrixAt(idx, this.dummy.matrix);

          this.tmpColor.setHex(side < 0 ? 0x2be8ff : 0xff4fd8).multiplyScalar(0.35);
          ledInst.setColorAt(idx, this.tmpColor);

          // Initial cone & dust cap matrices.
          this.dummy.position.copy(basePos).addScaledVector(normalDir, 0.24);
          this.dummy.updateMatrix();
          coneInst.setMatrixAt(idx, this.dummy.matrix);

          this.dummy.position.copy(basePos).addScaledVector(normalDir, 0.28);
          this.dummy.updateMatrix();
          capInst.setMatrixAt(idx, this.dummy.matrix);

          this.flankingWallSpeakers.push({ side, col, row, basePos, normalDir, rotY });
          idx += 1;
        }
      }
    });

    cabInst.instanceMatrix.needsUpdate = true;
    rimInst.instanceMatrix.needsUpdate = true;
    ledInst.instanceMatrix.needsUpdate = true;
    ledInst.instanceColor.needsUpdate = true;
    coneInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    this.flankingWallConeInst = coneInst;
    this.flankingWallCapInst = capInst;
    this.flankingWallLedInst = ledInst;
    this.scene.add(cabInst, rimInst, ledInst, coneInst, capInst);
  }

  updateFlankingSpeakerWalls(t, sec) {
    if (!this.flankingWallConeInst || !this.flankingWallSpeakers.length) return;
    const isDrop = t.dropState === 'wait' || t.dropState === 'build';
    const hasFft = t.fft && t.fft.length > 0;
    const goldColor = this._wallGoldCol || (this._wallGoldCol = new THREE.Color(0xffcf5c));
    const ledCol = this._wallLedCol || (this._wallLedCol = new THREE.Color());

    for (let i = 0; i < this.flankingWallSpeakers.length; i += 1) {
      const sp = this.flankingWallSpeakers[i];
      const fftAmp = hasFft
        ? t.fft[Math.min(t.fft.length - 1, 2 + sp.col * 5)] / 255
        : (0.28 + 0.18 * Math.sin(sec * 3.2 + sp.col * 0.7));
      const bandBlend = sp.row < 4 ? (t.sub * 0.65 + fftAmp * 0.35) : fftAmp;
      const colLevel = clamp(0.24 + fftAmp * 0.95 + t.kickHit * 0.28, 0.18, 1.0);
      const rowNorm = sp.row / 9;

      // LED ring matrix spectrum glow (stays faintly lit in standby so all 10x10 units read clearly!).
      const baseCol = sp.side < 0 ? this.curPrimary : this.curSecondary;
      if (rowNorm <= colLevel) {
        if (sp.row >= 7 || isDrop) ledCol.copy(goldColor).lerp(baseCol, isDrop ? 0.25 : 0.35);
        else ledCol.copy(baseCol);
        ledCol.multiplyScalar(0.88 + t.kickHit * 0.32);
      } else {
        ledCol.copy(baseCol).multiplyScalar(0.22);
      }
      this.flankingWallLedInst.setColorAt(i, ledCol);

      // Animated cone & dust-cap excursion outward along wall normal.
      const exc = 0.24 + bandBlend * 0.055 + t.kickHit * 0.065;
      this.dummy.position.copy(sp.basePos).addScaledVector(sp.normalDir, exc);
      this.dummy.rotation.set(0, sp.rotY, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.flankingWallConeInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.copy(sp.basePos).addScaledVector(sp.normalDir, exc + 0.04);
      this.dummy.updateMatrix();
      this.flankingWallCapInst.setMatrixAt(i, this.dummy.matrix);
    }
    this.flankingWallLedInst.instanceColor.needsUpdate = true;
    this.flankingWallConeInst.instanceMatrix.needsUpdate = true;
    this.flankingWallCapInst.instanceMatrix.needsUpdate = true;
  }

  buildCrowd() {
    const rand = seededRand(888);
    // Realistic concert wardrobe palettes (no bright blocky neon cubes!).
    const maleWardrobe = [0x1c2536, 0x2b3242, 0x3f242c, 0x263832, 0x453528, 0x161922, 0x3a4258, 0x5c3c2e, 0x2c4054, 0x6c2d3a];
    const femaleWardrobe = [0x8c2e54, 0x29596b, 0x994a3c, 0x5a346e, 0x2b2d3b, 0xa86c3e, 0x3c6b58, 0xb85b7c, 0x444c7a, 0xd4a472];
    const midColors = maleWardrobe.concat(femaleWardrobe);
    const skinColors = [0xf2c29b, 0xdba078, 0xb97d56, 0x7d5035, 0xe8b896, 0x5a3824];
    const hairColors = [0x161210, 0x2e1f16, 0x4f3220, 0x7a4e2c, 0xb88c52, 0x1b1921, 0x5e2b1d];
    const hatColors = [0x181c26, 0x3f2228, 0x22382f, 0xd8d2c6, 0x4c3a2c];
    const flameHaloTex = createFlameHaloTexture();
    this.flameHaloTex = flameHaloTex;

    // Shared sculpted anatomical geometries (smooth curves, proper proportions, high FPS!).
    const maleTorsoGeo = createMaleTorsoGeo();
    const femaleTorsoGeo = createFemaleTorsoGeo();
    const headGeo = new THREE.SphereGeometry(0.112, 14, 12);
    headGeo.scale(0.91, 1.09, 0.96);
    const upperArmGeo = new THREE.CapsuleGeometry(0.035, 0.22, 4, 8);
    upperArmGeo.translate(0, -0.12, 0); // Pivots DOWN from shoulder naturally!
    const sleeveCapGeo = new THREE.CapsuleGeometry(0.039, 0.11, 4, 8);
    sleeveCapGeo.translate(0, -0.06, 0);
    const forearmGeo = new THREE.CapsuleGeometry(0.029, 0.20, 4, 8);
    forearmGeo.translate(0, -0.11, 0);
    const handGeo = new THREE.SphereGeometry(0.033, 8, 6);
    handGeo.scale(0.9, 1.15, 0.72);
    const glassGeo = new THREE.BoxGeometry(0.118, 0.026, 0.02);
    const noseGeo = new THREE.ConeGeometry(0.014, 0.032, 5);
    noseGeo.rotateX(Math.PI / 2);
    const eyeGeo = new THREE.SphereGeometry(0.0092, 6, 5);
    const browGeo = new THREE.BoxGeometry(0.026, 0.006, 0.01);
    const earGeo = new THREE.SphereGeometry(0.019, 6, 5);
    const phoneBodyGeo = new THREE.BoxGeometry(0.056, 0.098, 0.012);
    const phoneGlowGeo = new THREE.PlaneGeometry(0.048, 0.086);
    const wristbandGeo = new THREE.TorusGeometry(0.036, 0.009, 5, 10);
    wristbandGeo.rotateX(Math.PI / 2);
    const hoodGeo = new THREE.SphereGeometry(0.115, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.56);
    hoodGeo.scale(1.06, 0.65, 0.82);

    const lighterBodyMat = new THREE.MeshStandardMaterial({ color: 0xc5ccd8, metalness: 0.85, roughness: 0.25 });
    const lighterOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7b1f, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    const lighterInnerMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x10131d, roughness: 0.12, metalness: 0.9 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x261d18 });
    const phoneCaseMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.3, metalness: 0.7 });
    this.crowdWristbandMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.92 });
    const pantsPalette = [0x2a354a, 0x212430, 0x181b22, 0x31382d, 0x3c342e];

    // Shared vertex-colored merged leg geometries: distinct pants + dark sneaker upper + crisp off-white sole in 1 draw call!
    const buildMergedLegGeo = (isFem) => {
      const calf = new THREE.CylinderGeometry(isFem ? 0.06 : 0.068, isFem ? 0.048 : 0.056, 0.64, 7);
      calf.translate(0, -0.32, 0);
      const shoe = new THREE.BoxGeometry(isFem ? 0.088 : 0.10, 0.06, 0.18);
      shoe.translate(0, -0.64, 0.032);
      const sole = new THREE.BoxGeometry(isFem ? 0.092 : 0.104, 0.022, 0.188);
      sole.translate(0, -0.675, 0.032);
      return mergeColoredGeos([
        { geo: calf, color: [0.85, 0.88, 0.96] },
        { geo: shoe, color: [0.22, 0.24, 0.30] },
        { geo: sole, color: [1.0, 1.0, 1.0] }
      ]);
    };
    const maleLegGeo = buildMergedLegGeo(false);
    const femaleLegGeo = buildMergedLegGeo(true);

    // Tier 1: 90 sculpted male & female front-row fans in 3 staggered rows facing the DJ (+Z).
    const frontCount = 90;
    const danceStyles = ['fistpump', 'clap', 'sway', 'twohand'];
    for (let i = 0; i < frontCount; i += 1) {
      const row = Math.floor(i / 30);
      const idx = i % 30;
      const span = 14.4 + row * 1.4;
      const x = ((idx / 29) - 0.5) * span + (rand() - 0.5) * 0.35;
      const z = -3.62 - row * 1.12 - rand() * 0.55;
      const isFemale = (i % 2 === 1) ? (rand() > 0.18) : (rand() < 0.18);
      const heightScale = isFemale ? (0.91 + rand() * 0.09) : (0.98 + rand() * 0.11);

      const g = new THREE.Group();
      const sCol = isFemale
        ? femaleWardrobe[Math.floor(rand() * femaleWardrobe.length)]
        : maleWardrobe[Math.floor(rand() * maleWardrobe.length)];
      const skCol = skinColors[Math.floor(rand() * skinColors.length)];
      const hCol = hairColors[Math.floor(rand() * hairColors.length)];
      const pCol = pantsPalette[Math.floor(rand() * pantsPalette.length)];
      const clothMat = new THREE.MeshStandardMaterial({ color: sCol, roughness: 0.72, metalness: isFemale ? 0.12 : 0.04 });
      const skinMat = new THREE.MeshStandardMaterial({ color: skCol, roughness: 0.58 });
      const hairMat = new THREE.MeshStandardMaterial({ color: hCol, roughness: 0.88 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: pCol, vertexColors: true, roughness: 0.82 });
      const pelvisMat = new THREE.MeshStandardMaterial({ color: pCol, roughness: 0.85 });

      // Merged lower legs + dark shoes + white soles (1 mesh per leg, 3 distinct colors!).
      const legGeo = isFemale ? femaleLegGeo : maleLegGeo;
      const legL = new THREE.Mesh(legGeo, pantsMat); legL.position.set(isFemale ? -0.072 : -0.082, 0, 0);
      const legR = new THREE.Mesh(legGeo, pantsMat); legR.position.set(isFemale ? 0.072 : 0.082, 0, 0);
      g.add(legL, legR);

      // Articulated waist/hip pivot so torso dips, twists, sways & nods naturally without sliding feet!
      const bodyPivot = new THREE.Group();
      g.add(bodyPivot);

      const torso = new THREE.Mesh(isFemale ? femaleTorsoGeo : maleTorsoGeo, clothMat);
      bodyPivot.add(torso);
      const pelvis = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.145 : 0.14, 8, 6), pelvisMat);
      pelvis.scale.set(1.08, 0.68, 0.74);
      pelvis.position.set(0, -0.01, 0);
      bodyPivot.add(pelvis);

      // Collar trim + draped hoodie hood on ~30% of nearest row fans!
      if (row === 0) {
        const collarRing = new THREE.Mesh(
          new THREE.TorusGeometry(isFemale ? 0.068 : 0.08, 0.012, 6, 12),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })
        );
        collarRing.rotation.x = Math.PI / 2;
        collarRing.position.set(0, isFemale ? 0.56 : 0.585, 0.008);
        collarRing.material.color.setHex(sCol).offsetHSL(0, 0, 0.14);
        bodyPivot.add(collarRing);
        if (rand() < 0.30) {
          const hood = new THREE.Mesh(hoodGeo, clothMat);
          hood.position.set(0, isFemale ? 0.52 : 0.545, -0.082);
          hood.rotation.x = -0.35;
          bodyPivot.add(hood);
        }
      }

      // Head group with natural sculpted face (micro features on row 0, crisp clean silhouette behind!).
      const headGroup = new THREE.Group();
      headGroup.position.set(0, isFemale ? 0.74 : 0.77, 0.01);
      const head = new THREE.Mesh(headGeo, skinMat);
      headGroup.add(head);

      if (row === 0) {
        const nose = new THREE.Mesh(noseGeo, skinMat);
        nose.position.set(0, -0.01, 0.105);
        headGroup.add(nose);
        [-1, 1].forEach((side) => {
          const ear = new THREE.Mesh(earGeo, skinMat);
          ear.position.set(side * 0.10, 0.005, -0.005);
          headGroup.add(ear);
        });
      }
      if (rand() < 0.14) {
        const shades = new THREE.Mesh(glassGeo, glassMat);
        shades.position.set(0, 0.015, 0.098);
        headGroup.add(shades);
      } else {
        [-1, 1].forEach((side) => {
          const eye = new THREE.Mesh(eyeGeo, eyeMat);
          eye.position.set(side * 0.034, 0.013, 0.094);
          headGroup.add(eye);
          if (row === 0) {
            const brow = new THREE.Mesh(browGeo, hairMat);
            brow.position.set(side * 0.034, 0.034, 0.095);
            headGroup.add(brow);
          }
        });
      }

      // Gender-distinct sculpted hairstyles & hats!
      const style = Math.floor(rand() * 4);
      if (isFemale) {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.114, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
        crown.scale.set(0.95, 1.08, 1.02);
        crown.position.set(0, 0.015, -0.012);
        headGroup.add(crown);
        if (style === 0) {
          const back = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.15, 0.36, 10), hairMat);
          back.scale.set(1.1, 1.0, 0.56);
          back.position.set(0, -0.14, -0.06);
          const sideL = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.24, 4, 6), hairMat);
          sideL.position.set(-0.095, -0.11, 0.01);
          const sideR = sideL.clone(); sideR.position.x = 0.095;
          headGroup.add(back, sideL, sideR);
        } else if (style === 1) {
          const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.24, 4, 7), hairMat);
          tail.position.set(0, -0.03, -0.13);
          tail.rotation.x = 0.42;
          headGroup.add(tail);
        } else if (style === 2) {
          const bL = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 7), hairMat);
          bL.position.set(-0.088, 0.095, -0.025);
          const bR = bL.clone(); bR.position.x = 0.088;
          headGroup.add(bL, bR);
        } else {
          const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.132, 0.20, 10), hairMat);
          bob.scale.set(1.04, 1.0, 0.88);
          bob.position.set(0, -0.055, -0.035);
          headGroup.add(bob);
        }
      } else {
        if (style === 0) {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
          cap.scale.set(0.93, 1.06, 0.98);
          cap.position.set(0, 0.024, -0.008);
          headGroup.add(cap);
        } else if (style === 1) {
          const hatMat = new THREE.MeshStandardMaterial({ color: hatColors[Math.floor(rand() * hatColors.length)], roughness: 0.78 });
          const dome = new THREE.Mesh(new THREE.SphereGeometry(0.116, 11, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
          dome.position.set(0, 0.022, -0.006);
          const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9), hatMat);
          const backward = rand() > 0.5;
          brim.position.set(0, 0.032, backward ? -0.095 : 0.095);
          brim.rotation.y = backward ? Math.PI : 0;
          brim.rotation.x = backward ? -0.12 : 0.12;
          headGroup.add(dome, brim);
        } else if (style === 2) {
          const bMat = new THREE.MeshStandardMaterial({ color: hatColors[Math.floor(rand() * hatColors.length)], roughness: 0.95 });
          const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), bMat);
          beanie.scale.set(0.96, 1.12, 0.98);
          beanie.position.set(0, 0.03, -0.008);
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 14), bMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(0, 0.04, 0);
          headGroup.add(beanie, cuff);
        } else {
          const top = new THREE.Mesh(new THREE.SphereGeometry(0.118, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
          top.scale.set(0.98, 1.24, 1.0);
          top.position.set(0, 0.034, -0.005);
          headGroup.add(top);
        }
      }
      bodyPivot.add(headGroup);

      // Sleeve variety: ~45% short-sleeve tees, ~35% long-sleeve hoodies/jackets, ~20% sleeveless!
      const sleeveRoll = rand();
      const sleeveMode = sleeveRoll < 0.45 ? 'short' : (sleeveRoll < 0.80 ? 'long' : 'none');
      const shoulderX = isFemale ? 0.165 : 0.215;
      const shoulderY = isFemale ? 0.495 : 0.525;
      const makeRigArm = (side) => {
        const sh = new THREE.Group();
        sh.position.set(side * shoulderX, shoulderY, 0.01);
        const upperMat = sleeveMode === 'none' ? skinMat : (sleeveMode === 'short' ? skinMat : clothMat);
        const upper = new THREE.Mesh(upperArmGeo, upperMat);
        sh.add(upper);
        if (sleeveMode === 'short') {
          const cap = new THREE.Mesh(sleeveCapGeo, clothMat);
          sh.add(cap);
        }
        const el = new THREE.Group();
        el.position.set(0, -0.25, 0);
        const fore = new THREE.Mesh(forearmGeo, sleeveMode === 'long' ? clothMat : skinMat);
        const hand = new THREE.Mesh(handGeo, skinMat);
        hand.position.set(0, -0.23, 0);
        el.add(fore, hand);
        sh.add(el);
        bodyPivot.add(sh);
        return { sh, el, hand };
      };
      const armL = makeRigArm(-1);
      const armR = makeRigArm(1);

      // Subtle glowing festival LED wristband on ~30% of row 0-1 fans!
      if (row <= 1 && rand() < 0.30) {
        const wb = new THREE.Mesh(wristbandGeo, this.crowdWristbandMat);
        wb.position.set(0, -0.19, 0);
        armR.el.add(wb);
      }

      // Popping flickering lighter (~34%) OR glowing smartphone screen (~22% of remaining fans)!
      let lighter = null;
      let phone = null;
      const propRoll = rand();
      if (propRoll < 0.34) {
        const lg = new THREE.Group();
        lg.position.set(0, -0.02, 0.028);
        const metal = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.05, 0.016), lighterBodyMat);
        const flameOut = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.072, 7), lighterOuterMat.clone());
        flameOut.position.y = 0.062;
        const flameIn = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.044, 6), lighterInnerMat.clone());
        flameIn.position.y = 0.05;
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: flameHaloTex, color: 0xffc864, transparent: true, opacity: 0,
          blending: THREE.AdditiveBlending, depthWrite: false
        }));
        halo.scale.set(0.42, 0.42, 1);
        halo.position.y = 0.065;
        lg.add(metal, flameOut, flameIn, halo);
        lg.visible = false;
        armR.hand.add(lg);
        lighter = { group: lg, flameOut, flameIn, halo, seed: rand() * 100, speed: 0.45 + rand() * 0.55 };
      } else if (propRoll < 0.56) {
        const pg = new THREE.Group();
        pg.position.set(0, -0.01, 0.032);
        const pBody = new THREE.Mesh(phoneBodyGeo, phoneCaseMat);
        const pGlowMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
        const pScreen = new THREE.Mesh(phoneGlowGeo, pGlowMat);
        pScreen.position.z = 0.008;
        pg.add(pBody, pScreen);
        pg.visible = false;
        armR.hand.add(pg);
        phone = { group: pg, mat: pGlowMat, seed: rand() * 100, speed: 0.3 + rand() * 0.4 };
      }

      // Feet planted cleanly ON the raised festival floor (y = -0.78) facing the DJ booth!
      const baseY = -0.10 + row * 0.04 + (rand() - 0.5) * 0.05;
      g.scale.setScalar(heightScale);
      g.position.set(x, baseY, z);
      g.rotation.y = Math.atan2(-x, -1.2 - z) + (rand() - 0.5) * 0.24;
      this.scene.add(g);

      this.frontFans.push({
        group: g, bodyPivot, legL, legR, headGroup, armL, armR, lighter, phone, isFemale, row,
        baseY, baseRotY: g.rotation.y, x, z,
        phase: rand() * Math.PI * 2,
        waveSeed: rand(),
        swayAmp: 0.085 + rand() * 0.065,
        armBias: rand(),
        danceStyle: danceStyles[i % danceStyles.length],
        jumpProb: 0.35 + rand() * 0.65,
        reactionDelay: rand() * 0.06,
        pendingJumpAt: -1,
        pendingJumpVel: 0,
        jumpY: 0,
        jumpVel: 0,
        currentJump: 0,
        armRaiseL: 0,
        armRaiseR: 0
      });
    }

    // Tier 2: Disjoint Reverse-Index Male & Female Mid-Field Instanced Crowds (zero overlap/gaps, vertex-colored!).
    const mult = this.density === 'ultra' ? 1.3 : (this.density === 'medium' ? 0.6 : 1.0);
    const perGender = Math.round(980 * mult);
    this.midCount = perGender * 2;
    this.midMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.08,
      emissive: new THREE.Color(0x181c2c),
      emissiveIntensity: 0.10
    });
    const maleUpGeo = createMaleSilhouetteGeo(true);
    const maleDownGeo = createMaleSilhouetteGeo(false);
    const femUpGeo = createFemaleSilhouetteGeo(true);
    const femDownGeo = createFemaleSilhouetteGeo(false);

    const buildMidPair = (upGeo, downGeo, pal) => {
      const upMesh = new THREE.InstancedMesh(upGeo, this.midMat, perGender);
      const downMesh = new THREE.InstancedMesh(downGeo, this.midMat, perGender);
      upMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      downMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const slots = [];
      for (let i = 0; i < perGender; i += 1) {
        const z = -6.6 - Math.pow(rand(), 0.76) * 36;
        const halfSpan = 9.5 + Math.abs(z) * 0.72;
        const x = (rand() * 2 - 1) * halfSpan;
        const dist = Math.hypot(x, z);
        const facingY = Math.atan2(-x, -1.2 - z) + (rand() - 0.5) * 0.25;
        const y = -0.18 + Math.min(0.16, Math.abs(z) * 0.004) + (rand() - 0.5) * 0.08;
        const scale = 0.86 + rand() * 0.28;
        const depthFade = clamp(1 - Math.abs(z) / 56, 0.36, 0.94);
        const hex = pal[Math.floor(rand() * pal.length)];
        slots.push({ x, y, z, dist, facingY, phase: rand() * Math.PI * 2, scale, sway: 0.09 + rand() * 0.075, hex, depthFade });
      }
      // Assign colors: upMesh uses slots[0..N-1], downMesh uses EXACT reverse slots[N-1..0]!
      for (let i = 0; i < perGender; i += 1) {
        const sUp = slots[i];
        this.tmpColor.setHex(sUp.hex).multiplyScalar(sUp.depthFade);
        upMesh.setColorAt(i, this.tmpColor);
        this.dummy.position.set(sUp.x, sUp.y, sUp.z);
        this.dummy.rotation.set(0, sUp.facingY, 0);
        this.dummy.scale.setScalar(sUp.scale);
        this.dummy.updateMatrix();
        upMesh.setMatrixAt(i, this.dummy.matrix);

        const sDn = slots[perGender - 1 - i];
        this.tmpColor.setHex(sDn.hex).multiplyScalar(sDn.depthFade);
        downMesh.setColorAt(i, this.tmpColor);
        this.dummy.position.set(sDn.x, sDn.y, sDn.z);
        this.dummy.rotation.set(0, sDn.facingY, 0);
        this.dummy.scale.setScalar(sDn.scale);
        this.dummy.updateMatrix();
        downMesh.setMatrixAt(i, this.dummy.matrix);
      }
      upMesh.instanceColor.needsUpdate = true;
      downMesh.instanceColor.needsUpdate = true;
      const initK = Math.max(1, Math.round(perGender * this.midHandsUpRatio));
      upMesh.count = initK;
      downMesh.count = perGender - initK;
      this.scene.add(upMesh, downMesh);
      return { upMesh, downMesh, slots, N: perGender };
    };

    this.midPairs = [
      buildMidPair(maleUpGeo, maleDownGeo, maleWardrobe.concat(midColors.slice(0, 4))),
      buildMidPair(femUpGeo, femDownGeo, femaleWardrobe.concat(midColors.slice(4, 8)))
    ];

    // Dedicated Mid-Field Popping Warm Lighters layer (randomly twinkle & sway during R&B/chill!).
    this.lighterPointCount = Math.round(420 * mult);
    const lPos = new Float32Array(this.lighterPointCount * 3);
    const lCol = new Float32Array(this.lighterPointCount * 3);
    this.lighterMeta = [];
    for (let i = 0; i < this.lighterPointCount; i += 1) {
      const z = -6.0 - Math.pow(rand(), 0.78) * 35;
      const x = (rand() * 2 - 1) * (8.5 + Math.abs(z) * 0.7);
      const y = 0.68 + rand() * 0.24;
      lPos[i * 3] = x; lPos[i * 3 + 1] = y; lPos[i * 3 + 2] = z;
      lCol[i * 3] = 0; lCol[i * 3 + 1] = 0; lCol[i * 3 + 2] = 0;
      this.lighterMeta.push({ baseX: x, baseY: y, phase: rand() * 100, speed: 0.35 + rand() * 0.55 });
    }
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
    lGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
    this.midLightersMat = new THREE.PointsMaterial({
      size: 0.72,
      map: flameHaloTex,
      transparent: true,
      opacity: 0.95,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.midLightersPoints = new THREE.Points(lGeo, this.midLightersMat);
    this.scene.add(this.midLightersPoints);

    // Tier 3: Distant floor crowd accents & twinkling phone-flashlight galaxy (ZERO floating stand-wall dots!).
    this.lightCount = Math.round(2800 * mult);
    const lightPos = new Float32Array(this.lightCount * 3);
    const lightColors = new Float32Array(this.lightCount * 3);
    this.lightSeeds = new Float32Array(this.lightCount);
    for (let i = 0; i < this.lightCount; i += 1) {
      const z = -9 - rand() * 41;
      const halfSpan = 12 + Math.abs(z) * 0.76;
      const x = (rand() * 2 - 1) * halfSpan;
      const y = 0.25 + rand() * 0.45;
      lightPos[i * 3] = x;
      lightPos[i * 3 + 1] = y;
      lightPos[i * 3 + 2] = z;
      const c = midColors[Math.floor(rand() * midColors.length)];
      this.tmpColor.setHex(c);
      lightColors[i * 3] = this.tmpColor.r;
      lightColors[i * 3 + 1] = this.tmpColor.g;
      lightColors[i * 3 + 2] = this.tmpColor.b;
      this.lightSeeds[i] = rand();
    }
    const seaGeo = new THREE.BufferGeometry();
    seaGeo.setAttribute('position', new THREE.BufferAttribute(lightPos, 3));
    seaGeo.setAttribute('color', new THREE.BufferAttribute(lightColors, 3));
    this.phoneBaseMat = new THREE.PointsMaterial({
      size: 0.48,
      map: createGlowDotTexture(),
      transparent: true,
      opacity: 0.16,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.crowdColorPoints = new THREE.Points(seaGeo, this.phoneBaseMat);
    this.scene.add(this.crowdColorPoints);

    // Instanced Seated Bleacher Crowd Silhouettes populating the stepped 360° lower stadium bowl!
    const standCrowdCount = Math.round(720 * mult);
    const standMatCrowd = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.05 });
    this.standCrowd = new THREE.InstancedMesh(createMaleSilhouetteGeo(), standMatCrowd, standCrowdCount);
    let si = 0;
    const rows = 6;
    const perRow = Math.floor(standCrowdCount / rows);
    for (let r = 0; r < rows; r += 1) {
      const frac = (r + 0.5) / rows;
      const rad = 55.6 + frac * 6.1;
      const sy = -0.78 + 2.6 + frac * 5.2;
      for (let c = 0; c < perRow && si < standCrowdCount; c += 1) {
        const ang = (c / perRow) * Math.PI * 2 + (rand() - 0.5) * 0.02;
        const sx = Math.sin(ang) * rad;
        const sz = -26 - Math.cos(ang) * rad * 0.86;
        this.dummy.position.set(sx, sy, sz);
        this.dummy.rotation.set(0, ang, 0);
        const sc = 0.88 + rand() * 0.22;
        this.dummy.scale.set(sc, sc, sc);
        this.dummy.updateMatrix();
        this.standCrowd.setMatrixAt(si, this.dummy.matrix);
        this.tmpColor.setHex(midColors[Math.floor(rand() * midColors.length)]).multiplyScalar(0.32);
        this.standCrowd.setColorAt(si, this.tmpColor);
        si += 1;
      }
    }
    this.standCrowd.instanceColor.needsUpdate = true;
    this.scene.add(this.standCrowd);

    // Dedicated white phone-flashlight layer (soars bright on SING IT & chill vibes!).
    const phoneGeo = new THREE.BufferGeometry();
    phoneGeo.setAttribute('position', new THREE.BufferAttribute(lightPos.slice(), 3));
    this.phoneFlashMat = new THREE.PointsMaterial({
      size: 0.85,
      color: 0xfff8e8,
      map: createGlowDotTexture(),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.phonePoints = new THREE.Points(phoneGeo, this.phoneFlashMat);
    this.scene.add(this.phonePoints);

    // Crowd waving flags removed per user preference (keep crowd view completely clean).
    this.flags = [];

    // Subtle atmospheric stage haze layer so lasers pop with volumetric depth.
    const hazeTex = createGlowDotTexture();
    const hazeMat = new THREE.MeshBasicMaterial({
      map: hazeTex, color: 0x8b6eff, transparent: true, opacity: 0.09,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    [-10, 0, 10].forEach((hx, hi) => {
      const haze = new THREE.Mesh(new THREE.PlaneGeometry(24, 9), hazeMat);
      haze.position.set(hx, 3.2, -16 - hi * 5);
      this.scene.add(haze);
    });
  }

  buildLasers() {
    const beamTex = createBeamTexture();
    const beamGeo = new THREE.ConeGeometry(1.35, 34, 14, 1, true);
    beamGeo.translate(0, -17, 0);
    const fixBaseMat = new THREE.MeshStandardMaterial({ color: 0x19202e, metalness: 0.78, roughness: 0.34 });
    const fixTrimMat = new THREE.MeshStandardMaterial({ color: 0x424d64, metalness: 0.85, roughness: 0.28 });
    for (let i = 0; i < 16; i += 1) {
      const side = i < 8 ? -1 : 1;
      const idx = i % 8;
      const fx = side * (3.5 + idx * 1.9);
      const fy = 11.42;
      const fz = -11.0;

      // Grounded moving-head lighting fixture base clamped under gantry.
      const clampBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.32), fixBaseMat);
      clampBase.position.set(fx, 11.58, fz);
      this.scene.add(clampBase);

      const mat = new THREE.MeshBasicMaterial({
        color: side < 0 ? 0x2be8ff : 0xff4fd8,
        map: beamTex,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.position.set(fx, fy, fz);
      // Moving-head yoke & lens housing mounted at beam origin so lasers fire from real lamps!
      const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.08), fixTrimMat);
      yoke.position.set(0, 0.02, 0);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.34, 10), fixBaseMat);
      barrel.position.set(0, -0.10, 0);
      const lensMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0x2be8ff : 0xff4fd8 });
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, -0.275, 0);
      mesh.add(yoke, barrel, lens);
      this.scene.add(mesh);
      this.laserBeams.push({ mesh, mat, lensMat, side, idx, baseX: side * (0.14 + idx * 0.08) });
    }
  }

  buildPyroAndFX() {
    const glowTex = createGlowDotTexture();
    const podMat = new THREE.MeshStandardMaterial({ color: 0x161b26, metalness: 0.72, roughness: 0.42 });
    const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x455066, metalness: 0.85, roughness: 0.28 });

    // Twin flame towers (FIRE) + grounded steel mortar pods down to festival floor y = -0.78!
    [-5.8, 5.8].forEach((x) => {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.72, 0.76), podMat);
      pod.position.set(x, 0.08, -9.2);
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.28, 12), nozzleMat);
      emitter.position.set(x, 1.02, -9.2);
      this.scene.add(pod, emitter);

      const fg = new THREE.Group();
      fg.position.set(x, 0.9, -9.2);
      const outer = new THREE.Mesh(
        new THREE.ConeGeometry(1.28, 10.5, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      outer.position.y = 5.25;
      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 8.2, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      inner.position.y = 4.1;
      fg.add(outer, inner);
      this.scene.add(fg);
      this.flameGroups.push({ group: fg, outer, inner });
    });

    // CO2 cryo columns + grounded steel floor cryo pods down to y = -0.78!
    [-4.2, 0, 4.2].forEach((x) => {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.94, 0.56), podMat);
      pod.position.set(x, -0.31, -7.2);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.26, 10), nozzleMat);
      nozzle.position.set(x, 0.24, -7.2);
      this.scene.add(pod, nozzle);

      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 0.2, 9.0, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xdff8ff, map: createBeamTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      mesh.rotation.x = Math.PI;
      mesh.position.set(x, 4.4, -7.2);
      this.scene.add(mesh);
      this.co2Columns.push(mesh);
    });

    // Confetti cannon quads.
    const confCount = 260;
    const confGeo = new THREE.PlaneGeometry(0.14, 0.08);
    const confMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.confetti = new THREE.InstancedMesh(confGeo, confMat, confCount);
    this.confetti.visible = false;
    const cColors = [0xff4fd8, 0x38e8ff, 0xffd15c, 0x61ffae, 0xffffff, 0xff7043];
    const rand = seededRand(4242);
    for (let i = 0; i < confCount; i += 1) {
      this.confettiData.push({
        x: 0, y: -10, z: -6, vx: 0, vy: 0, vz: 0,
        rx: rand() * 6, ry: rand() * 6, vr: (rand() - 0.5) * 9, active: 0
      });
      this.tmpColor.setHex(cColors[i % cColors.length]);
      this.confetti.setColorAt(i, this.tmpColor);
    }
    this.confetti.instanceColor.needsUpdate = true;
    this.scene.add(this.confetti);

    this.fireworkTex = glowTex;
  }

  spawnFireworkBurst(x, y, z) {
    // Default coordinates target the open sky visible from the ACTIVE camera!
    const lookingBack = this.cameraMode === 'drone' || this.cameraMode === 'crane' || this.cameraMode === 'rail';
    const fSide = Math.random() < 0.5 ? -1 : 1;
    const bx = x !== undefined ? x : (lookingBack ? fSide * (14 + Math.random() * 14) : (Math.random() - 0.5) * 30);
    const by = y !== undefined ? y : (lookingBack ? 15.5 + Math.random() * 8 : 18 + Math.random() * 8);
    const bz = z !== undefined ? z : (lookingBack ? 24 + Math.random() * 18 : -56 - Math.random() * 16);

    const count = 120;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const vel = [];
    const palette = [0x38e8ff, 0xff5fd8, 0xffd15c, 0x68ffbe, 0xff824c, 0x9c82ff];
    const outerCol = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
    const coreCol = new THREE.Color(0xfff4cf);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = bx; pos[i * 3 + 1] = by; pos[i * 3 + 2] = bz;
      const isCore = i < 36;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const sp = isCore ? (2.8 + Math.random() * 4.5) : (6.8 + Math.random() * 9.8);
      vel.push(Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp);
      const c = isCore ? coreCol : outerCol;
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.85,
      map: this.fireworkTex,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.fireworks.push({ pts, geo, mat, vel, age: 0, life: 1.85 });
  }

  burstConfetti() {
    this.confetti.visible = true;
    for (let i = 0; i < this.confettiData.length; i += 1) {
      const d = this.confettiData[i];
      const side = i % 2 === 0 ? -1 : 1;
      d.x = side * (2.5 + Math.random() * 2.2);
      d.y = 0.8 + Math.random() * 0.8;
      d.z = -3.8 - Math.random() * 2.2;
      d.vx = side * (1.2 + Math.random() * 3.8) + (Math.random() - 0.5) * 4;
      d.vy = 4.5 + Math.random() * 6.5;
      d.vz = -1.5 - Math.random() * 6.0;
      d.active = 1;
    }
  }

  buildBoothAndHands() {
    // Touring flight-case booth anchored as a tilted surface group so EVERY control sits 100% flush!
    const booth = new THREE.Group();
    booth.position.set(0, 1.0, -1.24);
    booth.rotation.x = 0.17;
    this.scene.add(booth);
    this.boothGroup = booth;

    // Chamfered flight-case base + glowing under-lip trim.
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.45, metalness: 0.68 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b4456, roughness: 0.25, metalness: 0.88 });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.14, 1.12), baseMat);
    desk.position.set(0, -0.07, 0);
    booth.add(desk);
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.032, 0.04), trimMat);
    frontRail.position.set(0, -0.005, 0.56);
    booth.add(frontRail);
    const underLedMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.55 });
    const underLed = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.012, 0.014), underLedMat);
    underLed.position.set(0, -0.028, 0.57);
    booth.add(underLed);
    this.boothLedMat = underLedMat;

    // Braided rear audio cables tucked behind the decks.
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.72, metalness: 0.2 });
    [-0.78, -0.62, 0.42, 0.60].forEach((cx) => {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8), cableMat);
      cable.rotation.x = Math.PI / 2;
      cable.position.set(cx, 0.015, -0.54);
      booth.add(cable);
    });

    // Helper: sculpted pro rotary knob with brushed collar + dark knurled barrel + colored pointer!
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x6c7a91, roughness: 0.22, metalness: 0.9 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.46, metalness: 0.35 });
    const makeKnob = (x, z, ptrColor = 0xffffff, scale = 1) => {
      const g = new THREE.Group();
      g.position.set(x, 0.044, z);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.021 * scale, 0.024 * scale, 0.008 * scale, 14), collarMat);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0165 * scale, 0.019 * scale, 0.032 * scale, 14), barrelMat);
      barrel.position.y = 0.018 * scale;
      const ptr = new THREE.Mesh(new THREE.BoxGeometry(0.0045 * scale, 0.008 * scale, 0.016 * scale), new THREE.MeshBasicMaterial({ color: ptrColor }));
      ptr.position.set(0, 0.035 * scale, -0.006 * scale);
      g.add(collar, barrel, ptr);
      booth.add(g);
      return g;
    };

    // ==== LEFT DECK: EP CDJ-3000 ====
    const deckSideMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.4, metalness: 0.72 });
    const cdjTopMat = new THREE.MeshStandardMaterial({ map: createCdjDeckTexture('left'), roughness: 0.34, metalness: 0.62 });
    const leftChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.044, 0.86),
      [deckSideMat, deckSideMat, cdjTopMat, deckSideMat, deckSideMat, deckSideMat]
    );
    leftChassis.position.set(-0.78, 0.022, 0.02);
    booth.add(leftChassis);

    // Multi-tier knurled jog platter with glowing LED ring & center LCD hub!
    const jogGroup = new THREE.Group();
    jogGroup.position.set(-0.72, 0.056, -0.02);
    const jogOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.195, 0.21, 0.034, 36),
      new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.28, metalness: 0.86 })
    );
    const jogTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.178, 0.012, 36),
      new THREE.MeshStandardMaterial({ map: createJogTexture(), roughness: 0.22, metalness: 0.75 })
    );
    jogTop.position.y = 0.02;
    const jogRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.178, 0.01, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x2be8ff })
    );
    jogRing.rotation.x = Math.PI / 2;
    jogRing.position.y = 0.024;
    const jogMark = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.01, 0.092), new THREE.MeshBasicMaterial({ color: 0xffd15c }));
    jogMark.position.set(0, 0.029, -0.108);
    jogOuter.userData = { control: 'jog' };
    this.interactables.push(jogOuter);
    jogGroup.add(jogOuter, jogTop, jogRing, jogMark);
    booth.add(jogGroup);
    this.jogGroup = jogGroup;
    this.jogRingMat = jogRing.material;

    // Tempo/Pitch Fader rail on right edge of left CDJ.
    const pitchSlot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, 0.24), new THREE.MeshBasicMaterial({ color: 0x05070b }));
    pitchSlot.position.set(-0.42, 0.047, 0.03);
    const pitchCap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.02, 0.026), new THREE.MeshStandardMaterial({ color: 0xdce4ef, roughness: 0.25, metalness: 0.5 }));
    pitchCap.position.set(-0.42, 0.056, 0.03);
    booth.add(pitchSlot, pitchCap);

    // Chrome-bezel circular PLAY & CUE buttons bottom-left of jog wheel!
    const playCueDefs = [
      { x: -1.11, z: 0.34, col: 0x29f58f },
      { x: -1.11, z: 0.22, col: 0xffb338 }
    ];
    playCueDefs.forEach((b) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.049, 0.014, 20), trimMat);
      collar.position.set(b.x, 0.048, b.z);
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.038, 0.02, 20),
        new THREE.MeshStandardMaterial({ color: b.col, emissive: b.col, emissiveIntensity: 0.65, roughness: 0.24 })
      );
      btn.position.set(b.x, 0.054, b.z);
      booth.add(collar, btn);
    });

    // Recessed Tactile Pro Pad Matrix (labeled 3D backlit rubber pads!).
    const padDefs = [
      { id: 'echo', label: '1 ECHO', x: -0.87, z: 0.23, color: 0x38e8ff, w: 0.135 },
      { id: 'roll', label: '2 ROLL', x: -0.71, z: 0.23, color: 0xffc44d, w: 0.135 },
      { id: 'sweep', label: '3 SWP', x: -0.55, z: 0.23, color: 0xc278ff, w: 0.135 },
      { id: 'kick', label: 'A KICK', x: -0.92, z: 0.36, color: 0xe4ae61, w: 0.11 },
      { id: 'snare', label: 'D SNR', x: -0.79, z: 0.36, color: 0x61d5ce, w: 0.11 },
      { id: 'crowd', label: 'F CRWD', x: -0.66, z: 0.36, color: 0xff8f70, w: 0.11 },
      { id: 'hey', label: 'G HEY', x: -0.53, z: 0.36, color: 0xffd15c, w: 0.11 },
      { id: 'co2', label: 'Q CO2', x: -1.03, z: 0.04, color: 0x99f0ff, w: 0.115 },
      { id: 'fire', label: 'E FIRE', x: -1.03, z: 0.14, color: 0xff6229, w: 0.115 }
    ];
    const padBezelMat = new THREE.MeshStandardMaterial({ color: 0x070a0f, roughness: 0.6 });
    padDefs.forEach((pd) => {
      const bz = new THREE.Mesh(new THREE.BoxGeometry(pd.w + 0.016, 0.012, 0.102), padBezelMat);
      bz.position.set(pd.x, 0.045, pd.z);
      booth.add(bz);
      const labelTex = createPadLabelTexture(pd.label, pd.color);
      const sideMat = new THREE.MeshStandardMaterial({
        color: pd.color, emissive: pd.color, emissiveIntensity: 0.38, roughness: 0.3, metalness: 0.22
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: labelTex, emissiveMap: labelTex, emissive: pd.color, emissiveIntensity: 0.42, roughness: 0.24, metalness: 0.18
      });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(pd.w, 0.022, 0.088),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
      );
      mesh.position.set(pd.x, 0.056, pd.z);
      mesh.userData = { control: 'pad', id: pd.id };
      this.interactables.push(mesh);
      booth.add(mesh);
      this.padMeshes[pd.id] = { mesh, mat: topMat, baseY: mesh.position.y, flash: 0 };
    });

    // ==== CENTER: EP DJM-A9 4-CHANNEL BATTLE MIXER ====
    const mixerTopMat = new THREE.MeshStandardMaterial({ map: createMixerFaceplateTexture(), roughness: 0.32, metalness: 0.65 });
    const mixerChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.048, 0.88),
      [deckSideMat, deckSideMat, mixerTopMat, deckSideMat, deckSideMat, deckSideMat]
    );
    mixerChassis.position.set(0, 0.024, 0.02);
    booth.add(mixerChassis);

    const knobRowZ = [-0.30, -0.20, -0.10, 0.00];
    const knobRowCols = [0xffcf5c, 0xffffff, 0xffffff, 0x38e8ff];
    this.mixerKnobs = [];
    for (let ch = 0; ch < 4; ch += 1) {
      const cx = -0.225 + ch * 0.15;
      // 4 sculpted rotary knobs per channel (TRIM, HI, MID, COLOR)!
      for (let r = 0; r < 4; r += 1) {
        const k = makeKnob(cx, knobRowZ[r], knobRowCols[r], r === 3 ? 1.12 : 0.96);
        this.mixerKnobs.push({ group: k, ch, row: r, baseRot: (Math.sin(ch * 1.7 + r) * 0.35), curRot: 0 });
      }
      // Pro recessed T-bar vertical fader!
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.22), new THREE.MeshBasicMaterial({ color: 0x05070b }));
      slot.position.set(cx, 0.049, 0.17);
      booth.add(slot);
      const fCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.046, 0.026, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.22, metalness: 0.35 })
      );
      const fLine = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.005, 0.006), new THREE.MeshBasicMaterial({ color: 0x0b0e14 }));
      fLine.position.y = 0.014;
      fCap.add(fLine);
      fCap.position.set(cx, 0.06, 0.17);
      fCap.userData = { control: 'fader', channel: ch };
      this.interactables.push(fCap);
      booth.add(fCap);
      this.faderCapMeshes.push(fCap);

      // 10-segment high-density LED VU meter beside each channel fader!
      const segs = [];
      for (let s = 0; s < 10; s += 1) {
        const col = s >= 8 ? 0xff4050 : (s >= 6 ? 0xffc64b : 0x2df5a8);
        const sm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14 });
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.006, 0.015), sm);
        seg.position.set(cx + 0.038, 0.05, 0.265 - s * 0.021);
        booth.add(seg);
        segs.push(sm);
      }
      this.vuSegments.push(segs);

      // Backlit CUE pill below each channel fader.
      const cueMat = new THREE.MeshStandardMaterial({ color: 0xffc24d, emissive: 0xffa020, emissiveIntensity: 0.35, roughness: 0.3 });
      const cueBtn = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.014, 0.024), cueMat);
      cueBtn.position.set(cx, 0.052, 0.315);
      booth.add(cueBtn);
    }

    // Horizontal Magvel Battle Crossfader at bottom center of mixer!
    const xfSlot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.008, 0.014), new THREE.MeshBasicMaterial({ color: 0x05070b }));
    xfSlot.position.set(0, 0.049, 0.385);
    booth.add(xfSlot);
    const xfCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.028, 0.052),
      new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.22, metalness: 0.38 })
    );
    xfCap.position.set(0, 0.062, 0.385);
    booth.add(xfCap);
    this.crossfaderCap = xfCap;

    // Dual 10-segment Master Stereo VU bar between mixer center strips.
    this.masterVuL = []; this.masterVuR = [];
    for (let s = 0; s < 10; s += 1) {
      const col = s >= 8 ? 0xff4050 : (s >= 6 ? 0xffc64b : 0x38e8ff);
      const ml = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14 });
      const mr = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14 });
      const segL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.006, 0.014), ml);
      const segR = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.006, 0.014), mr);
      segL.position.set(-0.012, 0.05, -0.14 - s * 0.02);
      segR.position.set(0.012, 0.05, -0.14 - s * 0.02);
      booth.add(segL, segR);
      this.masterVuL.push(ml); this.masterVuR.push(mr);
    }

    // ==== RIGHT DECK: EP XY GLASS & FX MODULE ====
    const rightTopMat = new THREE.MeshStandardMaterial({ map: createCdjDeckTexture('right'), roughness: 0.34, metalness: 0.62 });
    const rightChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.044, 0.86),
      [deckSideMat, deckSideMat, rightTopMat, deckSideMat, deckSideMat, deckSideMat]
    );
    rightChassis.position.set(0.78, 0.022, 0.02);
    booth.add(rightChassis);

    // Top Beat-FX strip (4 illuminated division buttons + 2 sculpted knobs!).
    [0.48, 0.57, 0.66, 0.75].forEach((bx, bi) => {
      const col = bi === 3 ? 0xffcf5c : 0x38e8ff;
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.016, 0.038),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.25 })
      );
      b.position.set(bx, 0.052, -0.22);
      booth.add(b);
    });
    const fxKnob1 = makeKnob(0.92, -0.22, 0x38e8ff, 1.08);
    const fxKnob2 = makeKnob(1.06, -0.22, 0xffcf5c, 1.08);
    this.mixerKnobs.push({ group: fxKnob1, ch: 0, row: 3, baseRot: 0.2, curRot: 0 });
    this.mixerKnobs.push({ group: fxKnob2, ch: 3, row: 3, baseRot: -0.3, curRot: 0 });

    // Chamfered metallic bezel framing the high-DPI 512x512 XY Glass Touch Pad!
    const glassFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.018, 0.54), trimMat);
    glassFrame.position.set(0.76, 0.046, 0.14);
    booth.add(glassFrame);
    this.glassCanvas = document.createElement('canvas'); this.glassCanvas.width = 512; this.glassCanvas.height = 512;
    this.glassCtx = this.glassCanvas.getContext('2d');
    this.glassTex = new THREE.CanvasTexture(this.glassCanvas);
    this.glassTex.colorSpace = THREE.SRGBColorSpace;
    const glassPad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.50),
      new THREE.MeshBasicMaterial({ map: this.glassTex, toneMapped: false })
    );
    glassPad.rotation.x = -Math.PI / 2;
    glassPad.position.set(0.76, 0.057, 0.14);
    glassPad.userData = { control: 'glass' };
    this.interactables.push(glassPad);
    booth.add(glassPad);
    this.glassPadMesh = glassPad;

    // ==== ANGLED HIGH-DPI CDJ DISPLAY SCREENS (384x144!) ====
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x090c11, metalness: 0.82, roughness: 0.22 });
    this.cdjCanvasL = document.createElement('canvas'); this.cdjCanvasL.width = 384; this.cdjCanvasL.height = 144;
    this.cdjCtxL = this.cdjCanvasL.getContext('2d');
    this.cdjTexL = new THREE.CanvasTexture(this.cdjCanvasL);
    this.cdjTexL.colorSpace = THREE.SRGBColorSpace;
    this.cdjCanvasR = document.createElement('canvas'); this.cdjCanvasR.width = 384; this.cdjCanvasR.height = 144;
    this.cdjCtxR = this.cdjCanvasR.getContext('2d');
    this.cdjTexR = new THREE.CanvasTexture(this.cdjCanvasR);
    this.cdjTexR.colorSpace = THREE.SRGBColorSpace;

    [
      { x: -0.74, tex: this.cdjTexL },
      { x: 0.74, tex: this.cdjTexR }
    ].forEach((sc) => {
      const mount = new THREE.Group();
      mount.position.set(sc.x, 0.19, -0.44);
      mount.rotation.x = -0.48;
      const bz = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.285, 0.036), bezelMat);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.695, 0.298, 0.02), trimMat);
      trim.position.z = -0.008;
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.25), new THREE.MeshBasicMaterial({ map: sc.tex, toneMapped: false }));
      disp.position.z = 0.019;
      mount.add(trim, bz, disp);
      booth.add(mount);
    });

    // ==== SCULPTED PRO PROPS: DJ Headphones + Brushed Water Bottle ====
    const bottleMat = new THREE.MeshStandardMaterial({ color: 0x1c5973, roughness: 0.22, metalness: 0.65 });
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.22, 18), bottleMat);
    bottle.position.set(-1.32, 0.11, -0.04);
    const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.032, 14), trimMat);
    bCap.position.set(-1.32, 0.23, -0.04);
    booth.add(bottle, bCap);

    // Real 3D DJ Headphones with curved headband arch, swivel cups & cushions!
    const hpGroup = new THREE.Group();
    hpGroup.position.set(1.30, 0.075, 0.06);
    hpGroup.rotation.set(0.06, -0.42, 0.18);
    const hpBodyMat = new THREE.MeshStandardMaterial({ color: 0x181d26, roughness: 0.34, metalness: 0.72 });
    const hpPadMat = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.92, metalness: 0.05 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.016, 10, 26, Math.PI), hpBodyMat);
    arch.rotation.z = Math.PI * 0.5;
    arch.rotation.y = Math.PI * 0.5;
    arch.position.y = 0.04;
    hpGroup.add(arch);
    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.036, 18), hpBodyMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(0, 0.02, side * 0.115);
      const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.015, 8, 18), hpPadMat);
      cushion.rotation.y = Math.PI / 2;
      cushion.position.set(side * -0.016, 0.02, side * 0.115);
      const accentRing = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.004, 6, 18), new THREE.MeshBasicMaterial({ color: 0xffcf5c }));
      accentRing.rotation.y = Math.PI / 2;
      accentRing.position.set(0.019, 0.02, side * 0.115);
      hpGroup.add(cup, cushion, accentRing);
    });
    booth.add(hpGroup);
  }

  buildDJCharacter() {
    // Complete sculpted 3D DJ standing solidly on stage deck (y = 0.04, z = -0.58) facing booth (-Z)!
    // NOTE: None of these meshes are added to this.interactables so raycast clicking always hits booth controls.
    this.djChar = new THREE.Group();
    this.djChar.position.set(0, 0.04, -0.58);
    this.scene.add(this.djChar);

    const hoodieMat = new THREE.MeshStandardMaterial({ color: 0x181d2a, roughness: 0.78, metalness: 0.14 });
    const hoodieTrimMat = new THREE.MeshStandardMaterial({ color: 0x262e42, roughness: 0.68, metalness: 0.22 });
    const joggerMat = new THREE.MeshStandardMaterial({ color: 0x111520, roughness: 0.85, metalness: 0.08 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1b1f2b, roughness: 0.62, metalness: 0.22 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xd6dce8, roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf5c, emissive: 0xffa820, emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.75 });
    const cyanPipeMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18a, roughness: 0.58 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x181414, roughness: 0.86 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b0e16, roughness: 0.12, metalness: 0.92 });
    const hpMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.3, metalness: 0.76 });
    const hpPadMat = new THREE.MeshStandardMaterial({ color: 0x0d1016, roughness: 0.9 });

    // Lower body: high-top sneakers + dark tapered joggers + pelvis bridge.
    this.djLegs = new THREE.Group();
    [-1, 1].forEach((side) => {
      const lx = side * 0.115;
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.032, 0.26), soleMat);
      sole.position.set(lx, 0.016, -0.045);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.088, 0.23), shoeMat);
      upper.position.set(lx, 0.072, -0.035);
      const heelStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.026), goldMat);
      heelStripe.position.set(lx, 0.068, 0.075);
      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.42, 10), joggerMat);
      calf.position.set(lx, 0.30, 0.0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.070, 0.42, 10), joggerMat);
      thigh.position.set(lx, 0.68, -0.01);
      thigh.rotation.x = 0.05;
      this.djLegs.add(sole, upper, heelStripe, calf, thigh);
    });
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), joggerMat);
    pelvis.scale.set(1.16, 0.68, 0.78);
    pelvis.position.set(0, 0.88, -0.01);
    this.djLegs.add(pelvis);
    this.djChar.add(this.djLegs);

    // Grooving upper torso pivoted at waist (y = 0.88).
    this.djTorso = new THREE.Group();
    this.djTorso.position.set(0, 0.88, -0.01);
    this.djTorso.rotation.x = -0.16; // Lean slightly toward decks
    this.djChar.add(this.djTorso);

    this.djTorsoMesh = new THREE.Group();
    const torsoPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.185, 0.01),
      new THREE.Vector2(0.180, 0.16),
      new THREE.Vector2(0.210, 0.38),
      new THREE.Vector2(0.242, 0.50),
      new THREE.Vector2(0.205, 0.58),
      new THREE.Vector2(0.095, 0.63),
      new THREE.Vector2(0.085, 0.68),
      new THREE.Vector2(0.01, 0.685)
    ];
    const jacketGeo = new THREE.LatheGeometry(torsoPts, 16);
    jacketGeo.scale(1.06, 1.0, 0.68);
    const jacket = new THREE.Mesh(jacketGeo, hoodieMat);
    this.djTorsoMesh.add(jacket);

    // Collar + folded hood resting on back (+Z facing camera!).
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.032, 8, 18), hoodieTrimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.60, 0.01);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8), hoodieTrimMat);
    hood.scale.set(1.12, 0.72, 0.85);
    hood.position.set(0, 0.56, 0.115);
    hood.rotation.x = 0.25;
    this.djTorsoMesh.add(collar, hood);

    // Gold/cyan shoulder piping strips.
    [-1, 1].forEach((side) => {
      const pipe = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.20), side < 0 ? cyanPipeMat : goldMat);
      pipe.position.set(side * 0.165, 0.58, 0.0);
      pipe.rotation.z = side * -0.35;
      this.djTorsoMesh.add(pipe);
    });

    // Clean stacked EXCAVATIONPRO / MUSIC / STUDIO back print visible in Stage & Wide views!
    const badgeMat = new THREE.MeshBasicMaterial({ map: createDjBackBadgeTexture(), transparent: true, toneMapped: false });
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.24), badgeMat);
    badge.position.set(0, 0.36, 0.166);
    this.djTorsoMesh.add(badge);

    // Sculpted shoulder caps sitting over IK sockets.
    [-1, 1].forEach((side) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), hoodieTrimMat);
      cap.position.set(side * 0.24, 0.54, 0.0);
      this.djTorsoMesh.add(cap);
    });
    this.djTorso.add(this.djTorsoMesh);

    // IK shoulder anchor nodes inside torso (move naturally with groove & torso sway!).
    this.djShoulderL = new THREE.Object3D();
    this.djShoulderL.position.set(-0.24, 0.54, -0.01);
    this.djShoulderR = new THREE.Object3D();
    this.djShoulderR.position.set(0.24, 0.54, -0.01);
    this.djTorso.add(this.djShoulderL, this.djShoulderR);

    // Head & Over-Ear DJ Headphones (hidden in POV camera mode so nothing clips the lens!).
    this.djHead = new THREE.Group();
    this.djHead.position.set(0, 0.68, -0.01);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), skinMat);
    skull.scale.set(0.92, 1.12, 0.98);
    skull.position.y = 0.095;
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.124, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCrown.scale.set(0.95, 1.1, 1.03);
    hairCrown.position.set(0, 0.11, 0.01);
    const backFade = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.092, 0.12, 12), hairMat);
    backFade.position.set(0, 0.055, 0.025);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.036, 0.03), glassMat);
    shades.position.set(0, 0.105, -0.105);
    // Over-ear pro DJ headphones with glowing gold accent rings!
    const hpArch = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.018, 8, 22, Math.PI), hpMat);
    hpArch.position.set(0, 0.11, 0.0);
    this.djHead.add(skull, hairCrown, backFade, shades, hpArch);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 6), skinMat);
      ear.position.set(side * 0.105, 0.09, 0.0);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.052, 0.038, 16), hpMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.126, 0.09, 0.0);
      const pad = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.014, 7, 16), hpPadMat);
      pad.rotation.y = Math.PI / 2;
      pad.position.set(side * 0.112, 0.09, 0.0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 6, 18), new THREE.MeshBasicMaterial({ color: side < 0 ? 0x38e8ff : 0xffcf5c }));
      ring.rotation.y = Math.PI / 2;
      ring.position.set(side * 0.146, 0.09, 0.0);
      this.djHead.add(ear, cup, pad, ring);
    });
    this.djTorso.add(this.djHead);

    // 2-Bone Analytical IK Arms (world-space upperArm + forearm + hand with zero floating limbs!).
    const makeIKArm = (isRight) => {
      const L1 = 0.40;
      const L2 = 0.39;
      const upperGroup = new THREE.Group();
      const upperMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.058, L1, 10), hoodieMat);
      upperMesh.position.y = L1 * 0.5;
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), hoodieTrimMat);
      elbow.position.y = L1;
      upperGroup.add(upperMesh, elbow);

      const foreGroup = new THREE.Group();
      const foreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.049, L2, 10), hoodieMat);
      foreMesh.position.y = L2 * 0.5;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 6, 14), hoodieTrimMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = L2 - 0.045;
      const wristBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.040, 0.011, 6, 14),
        new THREE.MeshBasicMaterial({ color: isRight ? 0x38e8ff : 0xffd15c })
      );
      wristBand.rotation.x = Math.PI / 2;
      wristBand.position.y = L2 - 0.018;
      foreGroup.add(foreMesh, cuff, wristBand);

      const handGroup = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.024, 0.092), skinMat);
      palm.position.set(0, 0, -0.042);
      handGroup.add(palm);
      for (let f = 0; f < 4; f += 1) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.062, 4, 8), skinMat);
        finger.rotation.x = Math.PI / 2;
        finger.position.set(-0.030 + f * 0.020, -0.003, -0.114 - (f === 1 || f === 2 ? 0.008 : 0));
        handGroup.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.048, 4, 8), skinMat);
      thumb.rotation.x = Math.PI / 2;
      thumb.rotation.z = isRight ? 0.62 : -0.62;
      thumb.position.set(isRight ? -0.052 : 0.052, -0.003, -0.054);
      handGroup.add(thumb);

      this.scene.add(upperGroup, foreGroup, handGroup);
      return { upperGroup, foreGroup, foreMesh, cuff, wristBand, handGroup, L1, L2 };
    };
    this.ikArmL = makeIKArm(false);
    this.ikArmR = makeIKArm(true);
  }

  solveArmIK(arm, shoulderWorld, targetWorld, poleHintWorld, handEuler) {
    const L1 = arm.L1;
    const L2 = arm.L2;
    const toTarget = this._ikDir.subVectors(targetWorld, shoulderWorld);
    let dist = toTarget.length();
    if (!Number.isFinite(dist) || dist < 1e-4) {
      toTarget.set(0, -1, 0);
      dist = 0.2;
    } else {
      toTarget.divideScalar(dist);
    }
    const maxReach = L1 + L2 - 0.01;
    const d = clamp(dist, 0.14, maxReach);
    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const along = L1 * cosA;
    const perp = Math.sqrt(Math.max(0, L1 * L1 - along * along));

    // Stable perpendicular bend direction using outward-downward pole hint (zero NaN risk!).
    const hintVec = this._ikTmpA.subVectors(poleHintWorld, shoulderWorld);
    const proj = hintVec.dot(toTarget);
    const ortho = this._ikOrtho.copy(hintVec).addScaledVector(toTarget, -proj);
    if (ortho.lengthSq() < 1e-5) {
      ortho.crossVectors(toTarget, this._ikFallback);
      if (ortho.lengthSq() < 1e-5) ortho.set(0, -1, 0);
    }
    ortho.normalize();

    const elbow = this._ikElbow.copy(shoulderWorld)
      .addScaledVector(toTarget, along)
      .addScaledVector(ortho, perp);
    const wrist = this._ikTmpB.copy(shoulderWorld).addScaledVector(toTarget, d);

    // Orient upper arm (shoulder -> elbow).
    arm.upperGroup.visible = true;
    arm.upperGroup.position.copy(shoulderWorld);
    const uDir = this._ikTmpC.subVectors(elbow, shoulderWorld).normalize();
    arm.upperGroup.quaternion.setFromUnitVectors(this._ikUp, uDir);

    // Orient forearm (elbow -> wrist) at exact L2 length.
    arm.foreGroup.position.copy(elbow);
    const fDir = this._ikTmpC.subVectors(wrist, elbow).normalize();
    arm.foreGroup.quaternion.setFromUnitVectors(this._ikUp, fDir);
    arm.foreMesh.scale.y = 1;
    arm.foreMesh.position.y = L2 * 0.5;
    arm.cuff.position.y = L2 - 0.045;
    arm.wristBand.position.y = L2 - 0.018;

    // Position & orient hand cleanly at solved wrist point.
    arm.handGroup.position.copy(wrist);
    arm.handGroup.rotation.copy(handEuler);
  }

  solvePovArm(arm, sleeveOriginWorld, wristWorld, handEuler) {
    // In 1st-person POV mode, hide upper arms completely and stretch sleeved forearm smoothly
    // from off-screen bottom edge right up to the wrist (zero floating chopped cylinders!).
    arm.upperGroup.visible = false;
    const fVec = this._ikTmpC.subVectors(wristWorld, sleeveOriginWorld);
    const len = Math.max(0.15, fVec.length());
    fVec.divideScalar(len);
    arm.foreGroup.position.copy(sleeveOriginWorld);
    arm.foreGroup.quaternion.setFromUnitVectors(this._ikUp, fVec);
    arm.foreMesh.scale.y = len / arm.L2;
    arm.foreMesh.position.y = len * 0.5;
    arm.cuff.position.y = len - 0.045;
    arm.wristBand.position.y = len - 0.018;
    arm.handGroup.position.copy(wristWorld);
    arm.handGroup.rotation.copy(handEuler);
  }

  // ---- Input Helpers ----
  setCameraMode(mode, instant = false) {
    const preset = CAMERA_PRESETS[mode] ? mode : 'stage';
    this.cameraMode = preset;
    const p = CAMERA_PRESETS[preset];
    if (!p.dynamic) {
      this.targetCamPos.set(...p.pos);
      this.targetBaseYaw = p.yaw;
      this.targetBasePitch = p.pitch;
    } else {
      this.targetCamPos.set(...p.pos);
    }
    this.targetFov = p.fov;
    if (instant) {
      this.curCamPos.copy(this.targetCamPos);
      this.camera.position.copy(this.curCamPos);
      if (p.dynamic) {
        this._camTargetVec.set(...p.target);
        this._camLookMat.lookAt(this.curCamPos, this._camTargetVec, this._camUp);
        this.camera.quaternion.setFromRotationMatrix(this._camLookMat);
      } else {
        this.baseYaw = this.targetBaseYaw;
        this.basePitch = this.targetBasePitch;
        this._camEuler.set(this.basePitch, this.baseYaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(this._camEuler);
      }
      this.camera.fov = p.fov;
      this.camera.updateProjectionMatrix();
    }
    const showBody = preset !== 'pov';
    if (this.djHead) this.djHead.visible = showBody;
    if (this.djTorsoMesh) this.djTorsoMesh.visible = showBody;
    if (this.djLegs) this.djLegs.visible = showBody;
    return preset;
  }
  setLookOffset(yaw, pitch) {
    this.targetYaw = clamp(yaw, -0.95, 0.95);
    this.targetPitch = clamp(pitch, -0.45, 0.48);
  }

  resetLook() {
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  adjustZoom(deltaY) {
    this.targetFov = clamp(this.targetFov + deltaY * 0.035, 42, 76);
  }

  setReducedFlash(val) {
    this.reducedFlash = !!val;
  }

  setActiveModuleRenderer(modEntry, modMeta) {
    this.activeModuleEntry = modEntry || null;
    this.activeModuleMeta = modMeta || null;
  }

  setTvFeed(feed) {
    this.tvFeed = feed || null;
  }

  setQuality(mode = 'auto') {
    this.qualitySetting = ['auto', 'high', 'eco'].includes(mode) ? mode : 'auto';
    const autoEco = (window.innerWidth <= 768) || (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    const eff = this.qualitySetting === 'auto' ? (autoEco ? 'eco' : 'high') : this.qualitySetting;
    this.activeQuality = eff;
    const isEco = eff === 'eco';
    this.renderer.setPixelRatio(isEco ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.frontFans.forEach((f) => {
      if (f.row === 2) f.group.visible = !isEco;
    });
    this.midActiveScale = isEco ? 0.45 : 1.0;
    if (this.midPairs && this.midPairs.length) {
      this.midPairs.forEach((pair) => {
        const activeN = Math.max(40, Math.round(pair.N * this.midActiveScale));
        const k = clamp(Math.round(activeN * this.midHandsUpRatio), 0, activeN);
        pair.upMesh.count = k;
        pair.downMesh.count = activeN - k;
      });
    }
    if (this.crowdColorPoints && this.lightCount) {
      this.crowdColorPoints.geometry.setDrawRange(0, isEco ? Math.round(this.lightCount * 0.45) : this.lightCount);
    }
    if (this.phonePoints && this.lightCount) {
      this.phonePoints.geometry.setDrawRange(0, isEco ? Math.round(this.lightCount * 0.45) : this.lightCount);
    }
    if (this.stageGroundHaze && this.stageGroundHaze.length) {
      this.stageGroundHaze.forEach((h) => { h.mesh.visible = !isEco; });
    }
    return eff;
  }

  redrawStadiumRibbon(key, trackTitle, bpm, fxName, tvTitle, pal) {
    if (!this.ribbonCtx || !this.ribbonTex || key === this._ribbonKey) return;
    this._ribbonKey = key;
    const ctx = this.ribbonCtx;
    const W = 1024, H = 64;
    ctx.fillStyle = '#070b18';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pal.cssPrimary;
    ctx.fillRect(0, 0, W, 4);
    ctx.fillStyle = pal.cssSecondary;
    ctx.fillRect(0, H - 4, W, 4);

    const track = String(trackTitle || 'LIVE SHOW').toUpperCase().slice(0, 18);
    const tail = tvTitle ? `TV: ${String(tvTitle).toUpperCase().slice(0, 16)}` : `FX: ${String(fxName || 'LIVE').toUpperCase().slice(0, 14)}`;
    const text = `EXCAVATIONPRO LIVE   ★   ${track}   ★   ${Math.round(bpm || 120)} BPM   ★   ${tail}   ★   `;
    ctx.font = '900 28px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, W * 0.5, H * 0.5 + 1);
    this.ribbonTex.needsUpdate = true;
  }

  triggerHandPad(id) {
    const p = this.padMeshes[id];
    if (!p) return;
    p.flash = 1.0;
    if (id !== 'glass') {
      this.handLeftPress.x = p.mesh.position.x;
      this.handLeftPress.z = p.mesh.position.z + 0.08;
      this.handLeftPress.timer = 0.24;
    }
  }

  hitTest(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    if (!hits.length) return null;
    const hit = hits[0];
    const ud = hit.object.userData || {};
    if (ud.control === 'glass' && hit.uv) {
      return { control: 'glass', x: hit.uv.x, y: 1 - hit.uv.y };
    }
    return { control: ud.control, id: ud.id, channel: ud.channel, uv: hit.uv, point: hit.point };
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.height = Math.max(200, Math.round(rect.height || window.innerHeight));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / Math.max(1, this.height);
    this.camera.updateProjectionMatrix();
  }

  setWallVisualizer(idOrIdx) {
    if (typeof idOrIdx === 'number' && Number.isFinite(idOrIdx)) {
      this.wallVisIdx = ((Math.floor(idOrIdx) % WALL_VISUALIZERS.length) + WALL_VISUALIZERS.length) % WALL_VISUALIZERS.length;
    } else if (typeof idOrIdx === 'string') {
      const found = WALL_VISUALIZERS.findIndex((v) => v.id === idOrIdx);
      if (found >= 0) this.wallVisIdx = found;
    }
    const v = WALL_VISUALIZERS[this.wallVisIdx] || WALL_VISUALIZERS[0];
    return { index: this.wallVisIdx, id: v.id, name: v.name };
  }

  nextWallVisualizer(trackKey = '') {
    if (trackKey && trackKey === this.lastWallTrackKey) {
      const cur = WALL_VISUALIZERS[this.wallVisIdx] || WALL_VISUALIZERS[0];
      return { index: this.wallVisIdx, id: cur.id, name: cur.name };
    }
    this.lastWallTrackKey = trackKey;
    this.wallVisIdx = (this.wallVisIdx + 1) % WALL_VISUALIZERS.length;
    const v = WALL_VISUALIZERS[this.wallVisIdx] || WALL_VISUALIZERS[0];
    return { index: this.wallVisIdx, id: v.id, name: v.name };
  }

  getWallVisualizers() {
    return WALL_VISUALIZERS.map((v, i) => ({ index: i, id: v.id, name: v.name }));
  }

  setMoonPhase(phase) {
    this.moonManualPhase = (phase === null || phase === undefined) ? null : Number(phase);
    this.updateMoonAndSky(performance.now() * 0.001);
  }

  updateMoonAndSky(sec) {
    if (!this.moonGroup) return;
    const phase = this.moonManualPhase !== null
      ? (((this.moonManualPhase % 1) + 1) % 1)
      : ((((performance.now() - this.moonStartMs) / 1000) / MOON_CYCLE_SECONDS + this.moonPhaseOffset) % 1);
    this.moonPhase = phase;

    // 20 minutes visible out of 24-minute cycle (u in [0, 1)), 4 minutes dark interval.
    const u = phase / 0.8333;
    if (u >= 1.0) {
      this.moonVisibility = 0;
      this.moonGroup.visible = false;
      if (this.moonLight) this.moonLight.intensity = 0;
      if (this.skyUniforms) this.skyUniforms.uMoonVis.value = 0;
    } else {
      const fadeIn = clamp(u / 0.12, 0, 1);
      const fadeOut = clamp((1 - u) / 0.14, 0, 1);
      const vis = fadeIn * fadeIn * (3 - 2 * fadeIn) * fadeOut * fadeOut * (3 - 2 * fadeOut);
      this.moonVisibility = vis;
      this.moonGroup.visible = vis > 0.005;

      // Glacial arc across the skyline gap (cleanly above skyscrapers & inside Stage/Wide/Drone views!).
      const az = -0.36 + u * 0.72;
      const elev = 0.22 + Math.sin(u * Math.PI) * 0.12;
      const orbitR = 176;
      const mx = Math.sin(az) * Math.cos(elev) * orbitR;
      const my = -0.78 + Math.sin(elev) * orbitR;
      const mz = -24 - Math.cos(az) * Math.cos(elev) * orbitR;

      this.moonGroup.position.set(mx, my, mz);
      if (this.moonMesh) {
        this.moonMesh.lookAt(0, 10, 0);
        this.moonMesh.material.opacity = vis;
      }
      if (this.moonHaloInner) this.moonHaloInner.material.opacity = 0.50 * vis;
      if (this.moonHaloOuter) this.moonHaloOuter.material.opacity = 0.24 * vis;
      if (this.moonLight) {
        this.moonLight.position.set(mx, my, mz);
        this.moonLight.intensity = 0.38 * vis;
      }
      if (this.skyUniforms) {
        this.skyUniforms.uMoonDir.value.set(mx, my, mz).normalize();
        this.skyUniforms.uMoonVis.value = vis;
      }
    }
    if (this.starMat) {
      this.starMat.opacity = 0.74 + Math.sin(sec * 0.35) * 0.08;
    }
  }

  // ---- Dynamic Canvas Textures (Independent Side & Rear 768x768 LED Screens + Beat-Synced VJ TV!) ----
  drawConcertVisualizer(ctx, W, H, t, pal, sec, flash) {
    // Safety-net rotation if track title changed externally without firing the event.
    if (t.trackTitle && this.lastWallTrackKey && t.trackTitle !== this.lastWallTrackKey) {
      this.nextWallVisualizer(t.trackTitle);
    } else if (t.trackTitle && !this.lastWallTrackKey) {
      this.lastWallTrackKey = t.trackTitle;
    }

    const vis = WALL_VISUALIZERS[this.wallVisIdx] || WALL_VISUALIZERS[0];
    const fftVal = (i, total = 32) => {
      if (t.fft && t.fft.length) {
        const idx = Math.min(t.fft.length - 1, Math.floor(2 + (i / total) * (t.fft.length * 0.58)));
        return t.fft[idx] / 255;
      }
      return 0.25 + 0.18 * Math.sin(sec * 3.1 + i * 0.55);
    };
    const isGold = t.dropState === 'wait' || t.dropState === 'build';
    const colA = isGold ? '#ffcf54' : pal.cssPrimary;
    const colB = isGold ? '#ff8b3d' : pal.cssSecondary;
    const colC = pal.cssAccent || '#ffffff';

    ctx.save();
    ctx.fillStyle = '#050712';
    ctx.fillRect(0, 0, W, H);

    if (vis.id === 'neon-prism-tunnel') {
      // 14 depth-projected rotating glowing hexagonal/octagonal tunnel frames + radial kick beams.
      const cx = W * 0.5, cy = H * 0.5;
      const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, W * 0.62);
      bg.addColorStop(0, colB);
      bg.addColorStop(0.35, '#120a2c');
      bg.addColorStop(1, '#04060f');
      ctx.globalAlpha = 0.55 + flash * 0.35;
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;

      const speed = (t.bpm || 120) / 110;
      for (let i = 0; i < 14; i += 1) {
        const depth = ((i / 14) + sec * 0.22 * speed) % 1;
        const r = Math.pow(depth, 1.85) * W * 0.72 + 24;
        const rot = sec * 0.28 + depth * 1.15;
        const sides = 6;
        ctx.strokeStyle = i % 2 === 0 ? colA : colB;
        ctx.lineWidth = 1.5 + depth * 8.5 + t.kickHit * 2.5;
        ctx.globalAlpha = Math.sin(depth * Math.PI) * 0.92;
        ctx.beginPath();
        for (let s = 0; s <= sides; s += 1) {
          const ang = rot + (s / sides) * Math.PI * 2;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.55 + t.kickHit * 0.4;
      for (let b = 0; b < 12; b += 1) {
        const ang = (b / 12) * Math.PI * 2 + sec * 0.16;
        const len = 110 + fftVal(b, 12) * 320;
        ctx.strokeStyle = b % 2 === 0 ? colA : colC;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 48, cy + Math.sin(ang) * 48);
        ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 36; i += 1) {
        const a0 = (i / 36) * Math.PI * 2;
        const rArc = 265 + fftVal(i, 36) * 85;
        ctx.strokeStyle = i % 3 === 0 ? colC : (i % 2 === 0 ? colA : colB);
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(cx, cy, rArc, a0, a0 + 0.11); ctx.stroke();
      }
    } else if (vis.id === 'solar-corona') {
      // Radiant eclipse core + 84 radial FFT corona flares + 3 tilted glowing orbital ellipses.
      const cx = W * 0.5, cy = H * 0.5;
      const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, W * 0.56);
      g.addColorStop(0, colC);
      g.addColorStop(0.28, colA);
      g.addColorStop(0.62, colB);
      g.addColorStop(1, '#04050e');
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;

      const rays = 84;
      for (let i = 0; i < rays; i += 1) {
        const ang = (i / rays) * Math.PI * 2 + sec * 0.12;
        const amp = fftVal(i % 24, 24);
        const r0 = 135;
        const r1 = 165 + amp * 195 + t.kickHit * 38;
        ctx.strokeStyle = i % 3 === 0 ? colC : (i % 2 === 0 ? colA : colB);
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.stroke();
      }
      // Tilted glowing orbital ellipses.
      for (let o = 0; o < 3; o += 1) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(o * 1.05 + sec * (0.28 - o * 0.08));
        ctx.strokeStyle = o === 0 ? colA : (o === 1 ? colB : colC);
        ctx.lineWidth = 5;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, 290 + o * 24, 110 + t.bass * 38, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#070812';
      ctx.beginPath(); ctx.arc(cx, cy, 126 + t.sub * 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = colC; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(cx, cy, 130 + t.sub * 14, 0, Math.PI * 2); ctx.stroke();
    } else if (vis.id === 'cyber-horizon') {
      // Classic sliced neon sun disk + receding 3D wireframe floor + mirrored FFT mountain ridge!
      const hy = H * 0.54;
      const skyG = ctx.createLinearGradient(0, 0, 0, hy);
      skyG.addColorStop(0, '#070618');
      skyG.addColorStop(0.6, '#1f0d3b');
      skyG.addColorStop(1, colB);
      ctx.fillStyle = skyG; ctx.fillRect(0, 0, W, hy);

      // Crisp background stars.
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 48; i += 1) {
        const s = this.wallStarSeeds[i];
        ctx.fillRect((s.a / (Math.PI * 2)) * W, s.d * hy * 0.78, s.sz, s.sz);
      }

      // Sliced retro neon sun disk pulsing on sub-bass.
      const sunR = 165 + t.sub * 26 + t.kickHit * 18;
      ctx.save();
      ctx.beginPath(); ctx.arc(W * 0.5, hy - 35, sunR, 0, Math.PI * 2); ctx.clip();
      const sunG = ctx.createLinearGradient(0, hy - 35 - sunR, 0, hy + sunR * 0.5);
      sunG.addColorStop(0, '#fff4a3');
      sunG.addColorStop(0.5, colC);
      sunG.addColorStop(1, colB);
      ctx.fillStyle = sunG; ctx.fillRect(0, 0, W, hy + 10);
      ctx.fillStyle = '#1b0b34';
      for (let sy = 0; sy < 7; sy += 1) {
        ctx.fillRect(0, hy - 18 + sy * 22, W, 3 + sy * 1.9);
      }
      ctx.restore();

      // Glowing FFT mountain ridge along the horizon.
      ctx.fillStyle = '#090718';
      ctx.strokeStyle = colA;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, hy);
      for (let i = 0; i <= 32; i += 1) {
        const px = (i / 32) * W;
        const centerFade = Math.abs(i - 16) / 16;
        const ridgeH = (24 + fftVal(i, 32) * 165) * (0.35 + centerFade * 0.9);
        ctx.lineTo(px, hy - ridgeH);
      }
      ctx.lineTo(W, hy);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Receding 3D synthwave perspective floor grid.
      ctx.fillStyle = '#070414'; ctx.fillRect(0, hy, W, H - hy);
      ctx.strokeStyle = colA; ctx.lineWidth = 2.5;
      for (let i = -8; i <= 8; i += 1) {
        ctx.globalAlpha = 0.68;
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + i * 26, hy);
        ctx.lineTo(W * 0.5 + i * 165, H);
        ctx.stroke();
      }
      const gridScroll = (sec * 1.6) % 1;
      for (let r = 0; r < 14; r += 1) {
        const z = ((r + gridScroll) / 14);
        const py = hy + Math.pow(z, 2.2) * (H - hy);
        ctx.strokeStyle = r % 2 === 0 ? colB : colA;
        ctx.globalAlpha = 0.25 + z * 0.72;
        ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (vis.id === 'liquid-aurora') {
      // 6 silky overlapping luminous aurora ribbon curves + drifting bokeh orbs.
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#040a18');
      bg.addColorStop(0.5, '#0b1630');
      bg.addColorStop(1, '#040610');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      const colors = [colA, colB, colC, '#4ff4ff', '#ff5fd8', '#68ffbe'];
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 6; r += 1) {
        const baseY = 175 + r * 88;
        const grad = ctx.createLinearGradient(0, baseY - 120, 0, baseY + 140);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.45, colors[r % colors.length]);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.globalAlpha = 0.34 + t.bass * 0.16;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 24) {
          const u = x / W;
          const waveVal = (t.timeWave && t.timeWave.length)
            ? t.timeWave[Math.floor(u * (t.timeWave.length - 1))] * 62
            : 0;
          const y = baseY + Math.sin(u * 5.2 + sec * (0.9 + r * 0.18) + r) * (58 + t.bass * 36) + waveVal;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 22; i += 1) {
        const s = this.wallStarSeeds[i];
        const ox = ((s.a * 140 + sec * 32 * s.spd) % (W + 80)) - 40;
        const oy = (s.d * H * 0.9) + Math.sin(sec + i) * 28;
        const rad = 18 + s.sz * 14 + t.kickHit * 14;
        const og = ctx.createRadialGradient(ox, oy, 2, ox, oy, rad);
        og.addColorStop(0, i % 2 === 0 ? colA : colB);
        og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og; ctx.globalAlpha = 0.38;
        ctx.beginPath(); ctx.arc(ox, oy, rad, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    } else if (vis.id === 'fractal-kaleidoscope') {
      // 12-fold counter-rotating sacred-geometry mandala with glowing arc petals & star flares.
      const cx = W * 0.5, cy = H * 0.5;
      const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, W * 0.58);
      bg.addColorStop(0, '#1e0b3a');
      bg.addColorStop(1, '#040510');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.translate(cx, cy);
      const petals = 12;
      for (let layer = 0; layer < 4; layer += 1) {
        const dir = layer % 2 === 0 ? 1 : -1;
        const r = 105 + layer * 78 + fftVal(layer * 4, 20) * 55 + t.kickHit * 18;
        ctx.save();
        ctx.rotate(sec * 0.22 * dir * (1 + layer * 0.22));
        ctx.strokeStyle = layer % 3 === 0 ? colC : (layer % 2 === 0 ? colA : colB);
        ctx.lineWidth = 4.2 - layer * 0.4;
        for (let p = 0; p < petals; p += 1) {
          ctx.rotate((Math.PI * 2) / petals);
          ctx.beginPath();
          ctx.moveTo(0, r * 0.28);
          ctx.quadraticCurveTo(r * 0.34, r * 0.65, 0, r);
          ctx.quadraticCurveTo(-r * 0.34, r * 0.65, 0, r * 0.28);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (let tRing = 0; tRing < 3; tRing += 1) {
        ctx.save();
        ctx.rotate(-sec * 0.35 + tRing * 0.52);
        const tr = 180 + tRing * 68 + t.bass * 32;
        ctx.strokeStyle = tRing === 1 ? colC : (tRing === 0 ? colA : colB);
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let v = 0; v <= 3; v += 1) {
          const a = (v / 3) * Math.PI * 2;
          if (v === 0) ctx.moveTo(Math.cos(a) * tr, Math.sin(a) * tr);
          else ctx.lineTo(Math.cos(a) * tr, Math.sin(a) * tr);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (vis.id === 'hyper-matrix') {
      // High-res 20x22 segmented stadium LED block equalizer with peak caps & glossy floor mirror!
      ctx.fillStyle = '#050812'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      for (let g = 0; g < W; g += 48) { ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, H); ctx.stroke(); }
      const cols = 20, rows = 22;
      const padX = 44, topY = 48, floorY = H * 0.78;
      const bw = (W - padX * 2) / cols;
      const bh = (floorY - topY) / rows;
      for (let c = 0; c < cols; c += 1) {
        const amp = clamp(fftVal(c, cols) * 1.15 + t.kickHit * 0.22, 0.12, 1.0);
        const lit = Math.round(amp * rows);
        const bx = padX + c * bw + 3;
        for (let r = 0; r < rows; r += 1) {
          const by = floorY - (r + 1) * bh + 2;
          if (r < lit) {
            ctx.fillStyle = r >= 18 ? '#ffffff' : (r >= 13 ? colC : (c % 2 === 0 ? colA : colB));
            ctx.globalAlpha = 0.94;
          } else {
            ctx.fillStyle = 'rgba(255,255,255,0.06)';
            ctx.globalAlpha = 1;
          }
          ctx.fillRect(bx, by, bw - 6, bh - 4);
        }
        // Glossy floor mirror reflection on bottom 22%.
        const reflH = (lit / rows) * (H - floorY - 20);
        const rg = ctx.createLinearGradient(0, floorY, 0, floorY + reflH);
        rg.addColorStop(0, c % 2 === 0 ? colA : colB);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(bx, floorY + 6, bw - 6, reflH);
      }
      ctx.globalAlpha = 1;
    } else if (vis.id === 'starfield-warp') {
      // 140-star hyperdrive warp streaks through a swirling dual-tone nebula + sonar rings.
      const cx = W * 0.5, cy = H * 0.5;
      const ng = ctx.createRadialGradient(cx, cy, 24, cx, cy, W * 0.65);
      ng.addColorStop(0, colA);
      ng.addColorStop(0.32, colB);
      ng.addColorStop(0.7, '#090924');
      ng.addColorStop(1, '#02040a');
      ctx.globalAlpha = 0.55 + flash * 0.3;
      ctx.fillStyle = ng; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;

      const warpSpd = 0.65 + t.rms * 1.45 + t.kickHit * 0.9;
      for (let i = 0; i < this.wallStarSeeds.length; i += 1) {
        const s = this.wallStarSeeds[i];
        const z = ((s.d + sec * 0.38 * s.spd * warpSpd) % 1);
        const r0 = Math.pow(z, 2.1) * W * 0.62;
        const r1 = r0 + 14 + z * 58 * warpSpd;
        const ang = s.a + sec * 0.08;
        ctx.strokeStyle = i % 5 === 0 ? colC : (i % 2 === 0 ? '#ffffff' : colA);
        ctx.lineWidth = 1.4 + z * 2.8;
        ctx.globalAlpha = 0.25 + z * 0.75;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.6;
      for (let k = 0; k < 4; k += 1) {
        const kr = ((k / 4 + sec * 0.35) % 1) * W * 0.55;
        ctx.strokeStyle = k % 2 === 0 ? colA : colB;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, kr, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      // 'soundwave-cathedral': receding neon cathedral arches + side EQ + blazing dual lightning wave!
      const cx = W * 0.5, cy = H * 0.5;
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#07081a');
      bg.addColorStop(0.5, '#170c32');
      bg.addColorStop(1, '#060712');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 10; i += 1) {
        const d = ((i / 10 + sec * 0.24) % 1);
        const aw = 80 + Math.pow(d, 1.7) * 340;
        const ah = 120 + Math.pow(d, 1.7) * 420;
        ctx.strokeStyle = i % 2 === 0 ? colA : colB;
        ctx.lineWidth = 2 + d * 7;
        ctx.globalAlpha = Math.sin(d * Math.PI) * 0.85;
        ctx.beginPath();
        ctx.moveTo(cx - aw, H - 30);
        ctx.lineTo(cx - aw, cy - ah * 0.22);
        ctx.quadraticCurveTo(cx, cy - ah * 0.85, cx + aw, cy - ah * 0.22);
        ctx.lineTo(cx + aw, H - 30);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 14; i += 1) {
        const barW = 14 + fftVal(i, 14) * 110;
        const by = 60 + i * 48;
        ctx.fillStyle = i % 2 === 0 ? colA : colB;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(16, by, barW, 24);
        ctx.fillRect(W - 16 - barW, by, barW, 24);
      }
      ctx.globalAlpha = 1;
      // Blazing dual-trace horizontal oscilloscope lightning wave.
      [colA, '#ffffff'].forEach((c, pass) => {
        ctx.strokeStyle = c;
        ctx.lineWidth = pass === 0 ? 11 : 4;
        ctx.globalAlpha = pass === 0 ? 0.52 : 0.96;
        ctx.beginPath();
        for (let x = 24; x < W - 24; x += 6) {
          const u = (x - 24) / (W - 48);
          const wv = (t.timeWave && t.timeWave.length)
            ? t.timeWave[Math.floor(u * (t.timeWave.length - 1))]
            : Math.sin(u * 16 + sec * 6) * 0.35;
          const wy = cy + wv * (220 + t.kickHit * 85) + (pass === 0 ? 0 : Math.sin(u * 30 + sec * 10) * 6);
          if (x === 24) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    // Crisp translucent center band so track typography reads sharply on EVERY visualizer!
      const band = ctx.createLinearGradient(0, H * 0.28, 0, H * 0.80);
      band.addColorStop(0, 'rgba(4,6,14,0)');
      band.addColorStop(0.28, 'rgba(4,6,14,0.58)');
      band.addColorStop(0.72, 'rgba(4,6,14,0.62)');
      band.addColorStop(1, 'rgba(4,6,14,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, H * 0.28, W, H * 0.52);

      let text = 'LIVE';
      if (t.dropState === 'wait') text = 'WAIT';
      else if (t.lastDropResult) text = t.lastDropResult.label;
      else if (t.singIt) text = 'SING';
      else if (t.fireAmount > 0.45) text = 'FIRE';
      else if (t.dropState === 'build') text = 'BUILD';
      else {
        const cleanWords = String(t.trackTitle || 'LIVE').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
        const pick = cleanWords.length > 1 && /^\d+$/.test(cleanWords[0]) ? cleanWords[1] : (cleanWords[0] || 'LIVE');
        text = pick.slice(0, 10);
      }
      const fontSize = text.length <= 5 ? 124 : (text.length <= 7 ? 98 : 80);
      ctx.font = `900 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = isGold ? '#ffd15c' : pal.cssPrimary;
      ctx.lineWidth = 10;
      ctx.strokeText(text, W / 2, H * 0.44);
      ctx.fillText(text, W / 2, H * 0.44);

      ctx.font = '800 34px ui-monospace, monospace';
      ctx.fillStyle = pal.cssAccent;
      ctx.fillText(`${Math.round(t.bpm)} BPM`, W / 2, H * 0.585);
      ctx.font = '800 22px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText('EXCAVATIONPRO', W / 2, H * 0.66);
      ctx.font = '700 18px ui-monospace, monospace';
      ctx.fillStyle = colA;
      ctx.fillText(`SCREEN · ${vis.name.toUpperCase()}`, W / 2, H * 0.72);
      if (this.activeModuleMeta && this.activeModuleMeta.name) {
        ctx.font = '700 16px ui-monospace, monospace';
        ctx.fillStyle = this.activeModuleMeta.accent || '#38e8ff';
        ctx.fillText(`FX · ${this.activeModuleMeta.name.toUpperCase()}`, W / 2, H * 0.77);
      }

    ctx.restore();
  }

  drawTvBroadcast(ctx, W, H, t, pal, tvSnap, blend) {
    const isGold = t.dropState === 'wait' || t.dropState === 'build';
    const colA = isGold ? '#ffcf54' : pal.cssPrimary;
    const colC = pal.cssAccent || '#ffffff';
    try {
      const vid = tvSnap.video;
      const vw = vid.videoWidth;
      const vh = vid.videoHeight;
      // Aspect-ratio "cover" crop + subtle beat-synced VJ zoom pulse (2-3%)!
      const vjZoom = 1 + (this.reducedFlash ? 0.008 : (t.kickHit * 0.032 + t.sub * 0.014));
      const vAspect = vw / Math.max(1, vh);
      const cAspect = W / H;
      let sx = 0, sy = 0, sw = vw, sh = vh;
      if (vAspect > cAspect) {
        sw = vh * cAspect;
      } else {
        sh = vw / cAspect;
      }
      sw /= vjZoom;
      sh /= vjZoom;
      sx = (vw - sw) * 0.5;
      sy = (vh - sh) * 0.5;

      ctx.save();
      ctx.globalAlpha = clamp(blend, 0, 1);
      ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, W, H);

      // Subtle beat/drop color-grade pulse locking TV imagery into the stage light show.
      if (!this.reducedFlash && (isGold || t.lastDropResult)) {
        ctx.fillStyle = isGold ? 'rgba(255,207,84,0.14)' : 'rgba(43,232,255,0.14)';
        ctx.fillRect(0, 0, W, H);
      }

      const vigT = ctx.createLinearGradient(0, 0, 0, 96);
      vigT.addColorStop(0, 'rgba(4,6,14,0.68)');
      vigT.addColorStop(1, 'rgba(4,6,14,0)');
      ctx.fillStyle = vigT;
      ctx.fillRect(0, 0, W, 96);

      const vigB = ctx.createLinearGradient(0, H - 120, 0, H);
      vigB.addColorStop(0, 'rgba(4,6,14,0)');
      vigB.addColorStop(1, 'rgba(4,6,14,0.88)');
      ctx.fillStyle = vigB;
      ctx.fillRect(0, H - 120, W, 120);

      // Beat-reactive glowing outer border.
      ctx.strokeStyle = isGold ? '#ffcf54' : colA;
      ctx.lineWidth = 8 + t.kickHit * 8;
      ctx.strokeRect(4, 4, W - 8, H - 8);

      // Sleek bottom broadcast strip.
      const barY = H - 72;
      ctx.fillStyle = 'rgba(5, 9, 20, 0.84)';
      ctx.fillRect(14, barY, W - 28, 56);
      ctx.strokeStyle = colA;
      ctx.lineWidth = 2;
      ctx.strokeRect(14, barY, W - 28, 56);

      ctx.fillStyle = '#ff3b5c';
      ctx.beginPath(); ctx.arc(38, barY + 28, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('LYGO TV', 54, barY + 28);

      const chName = String(tvSnap.channel?.title || 'LIVE CHANNEL').slice(0, 26);
      ctx.fillStyle = colC;
      ctx.font = '700 18px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(`|  ${chName}`, 144, barY + 28);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(200,225,255,0.85)';
      ctx.font = '700 14px ui-monospace, monospace';
      const trackShort = String(t.trackTitle || 'LIVE').slice(0, 14).toUpperCase();
      ctx.fillText(`SILENT · ${trackShort} · ${Math.round(t.bpm)} BPM`, W - 28, barY + 28);

      // Preserve urgent gameplay cues cleanly over live TV.
      const cueWord = t.dropState === 'wait'
        ? 'WAIT'
        : (t.lastDropResult
          ? t.lastDropResult.label
          : (t.singIt ? 'SING' : (t.fireAmount > 0.45 ? 'FIRE' : (t.dropState === 'build' ? 'BUILD' : ''))));
      if (cueWord) {
        ctx.textAlign = 'center';
        ctx.font = '900 118px ui-sans-serif, system-ui, sans-serif';
        ctx.strokeStyle = isGold ? '#ffd15c' : pal.cssPrimary;
        ctx.lineWidth = 10;
        ctx.strokeText(cueWord, W / 2, H * 0.44);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(cueWord, W / 2, H * 0.44);
      }
      ctx.restore();
      return true;
    } catch (e) {
      return false;
    }
  }

  redrawWalls(t, pal, tvSnap = null) {
    const W = 768, H = 768;
    const sec = (t.time || 0) * 0.001;
    const flash = this.reducedFlash ? 0.15 : (t.kickHit * 0.42 + (t.lastDropResult ? 0.35 : 0));
    const hasVid = tvSnap && tvSnap.video && tvSnap.video.readyState >= 2 && tvSnap.video.videoWidth > 0;
    const sideTv = hasVid && this.sideTvBlend > 0.01;
    const rearTv = hasVid && this.rearTvBlend > 0.01;

    // 1. Flanking side walls (wallCanvas).
    if (!sideTv || this.sideTvBlend < 0.99) {
      this.drawConcertVisualizer(this.wallCtx, W, H, t, pal, sec, flash);
    }
    if (sideTv) {
      if (!this.drawTvBroadcast(this.wallCtx, W, H, t, pal, tvSnap, this.sideTvBlend)) {
        this.sideTvBlend = 0;
      }
    }
    this.wallTex.needsUpdate = true;

    // 2. Center rear backdrop wall (rearWallCanvas).
    if (this.rearWallCtx && this.rearWallTex) {
      if (!rearTv && !sideTv) {
        // Fast blit when all 3 screens share the exact same concert visualizer!
        this.rearWallCtx.drawImage(this.wallCanvas, 0, 0);
      } else {
        if (!rearTv || this.rearTvBlend < 0.99) {
          this.drawConcertVisualizer(this.rearWallCtx, W, H, t, pal, sec, flash);
        }
        if (rearTv) {
          if (!this.drawTvBroadcast(this.rearWallCtx, W, H, t, pal, tvSnap, this.rearTvBlend)) {
            this.rearTvBlend = 0;
          }
        }
      }
      this.rearWallTex.needsUpdate = true;
    }
  }

  redrawCdjScreen(ctx, tex, t, pal, isRight) {
    const W = 384, H = 144;
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = isRight ? '#ffbe4d' : pal.cssPrimary;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Header bar with FULL auto-sized track title (zero chop!).
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(4, 4, W - 8, 30);
    const title = String(t.trackTitle || 'LIVE').slice(0, 22);
    ctx.fillStyle = '#eef5ff';
    ctx.font = `700 ${title.length > 16 ? 13 : 16}px ui-monospace, monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(title, 12, 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = isRight ? '#ffd15c' : pal.cssPrimary;
    ctx.font = '800 16px ui-monospace, monospace';
    ctx.fillText(`${t.bpm.toFixed(1)} BPM`, W - 12, 24);

    // Subtle beat-grid lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let g = 1; g < 8; g += 1) {
      const gx = (g / 8) * W;
      ctx.beginPath(); ctx.moveTo(gx, 38); ctx.lineTo(gx, H - 10); ctx.stroke();
    }

    // High-resolution scrolling 3-band RGB waveform!
    const prog = t.duration > 0 ? t.pos / t.duration : 0;
    const midY = 88;
    if (t.peaks && t.peaks.buckets) {
      const n = t.peaks.buckets;
      for (let x = 10; x < W - 10; x += 2) {
        const u = (prog + ((x - W * 0.5) / W) * 0.35 + 1) % 1;
        const idx = Math.floor(u * n) % n;
        const l = t.peaks.low[idx];
        const m = t.peaks.mid[idx];
        const h = t.peaks.high[idx];
        if (!isRight) {
          ctx.fillStyle = '#2be8ff';
          ctx.fillRect(x, midY - l * 38, 1.8, l * 76);
          ctx.fillStyle = '#ff9d42';
          ctx.fillRect(x, midY - m * 22, 1.8, m * 44);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, midY - h * 11, 1.8, h * 22);
        } else {
          ctx.fillStyle = '#ff9d42';
          ctx.fillRect(x, midY - (l * 0.8 + m * 0.4) * 38, 1.8, (l * 0.8 + m * 0.4) * 76);
          ctx.fillStyle = '#5ef5d5';
          ctx.fillRect(x, midY - h * 24, 1.8, h * 48);
        }
      }
    }
    ctx.fillStyle = '#fff6c2';
    ctx.fillRect(W * 0.5 - 1.5, 36, 3, 98);
    tex.needsUpdate = true;
  }

  redrawGlassPad(t, pal) {
    const ctx = this.glassCtx;
    const W = 512, H = 512;
    const isGold = t.dropState === 'build' || t.dropState === 'wait';
    const isSing = t.singIt;

    // Render the active Visual FX Module live right on the 3D mix board glass display!
    const hasModVisual = this.activeModuleEntry && typeof this.activeModuleEntry.renderVisual === 'function';
    if (hasModVisual && !isSing) {
      try {
        this.activeModuleEntry.renderVisual(ctx, W, H, t, t.visualModuleParams || {});
      } catch (e) {
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, W, H);
      }
      // Subtle edge tint + header pill so it stays readable as a tactile DJ mix-board glass pad.
      ctx.fillStyle = 'rgba(4, 7, 14, 0.56)';
      ctx.fillRect(14, 14, W - 28, 48);
      ctx.strokeStyle = isGold ? '#ffcf54' : (this.activeModuleMeta?.accent || pal.cssPrimary);
      ctx.lineWidth = isGold ? 12 : 8;
      ctx.strokeRect(6, 6, W - 12, H - 12);
    } else {
      ctx.fillStyle = '#060a13';
      ctx.fillRect(0, 0, W, H);
      // Subtle XY precision grid reticle.
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath(); ctx.moveTo((W / 6) * i, 12); ctx.lineTo((W / 6) * i, H - 12); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(12, (H / 6) * i); ctx.lineTo(W - 12, (H / 6) * i); ctx.stroke();
      }
      // Inner ambient gradient.
      const g = ctx.createRadialGradient(t.glassX * W, t.glassY * H, 16, W / 2, H / 2, 340);
      g.addColorStop(0, isGold ? 'rgba(255,204,70,0.58)' : (isSing ? 'rgba(72,245,212,0.52)' : 'rgba(43,232,255,0.28)'));
      g.addColorStop(1, 'rgba(6,10,18,0.1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = isGold ? '#ffcf54' : (isSing ? '#5ef5d5' : pal.cssPrimary);
      ctx.lineWidth = isGold ? 14 : 9;
      ctx.strokeRect(8, 8, W - 16, H - 16);
      // Live crisp waveform or SING IT sine curve.
      ctx.strokeStyle = isGold ? '#fff2b3' : (isSing ? '#7affdf' : pal.cssPrimary);
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let x = 24; x < W - 24; x += 4) {
        const u = (x - 24) / (W - 48);
        let y = H * 0.5;
        if (isSing) y += Math.sin(u * Math.PI * 3 + t.time * 0.008) * (88 + t.vocal * 62);
        else if (t.timeWave && t.timeWave.length) y += t.timeWave[Math.floor(u * (t.timeWave.length - 1))] * 175;
        else y += Math.sin(u * 12 + t.time * 0.01) * 32;
        if (x === 24) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Subtle XY crosshair reticle when active module is running.
    if (hasModVisual && !isSing) {
      const rx = t.glassX * W;
      const ry = t.glassY * H;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.62)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(rx, ry, 18 + t.kickHit * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Tension fill bar along bottom.
    ctx.fillStyle = 'rgba(4,7,14,0.58)';
    ctx.fillRect(28, H - 48, W - 56, 20);
    ctx.fillStyle = t.tension >= 0.55 ? '#ffcf54' : (this.activeModuleMeta?.accent || pal.cssPrimary);
    ctx.fillRect(28, H - 48, (W - 56) * t.tension, 20);

    // Multi-ring touch ripple.
    if (t.glassDown || t.dropState === 'wait') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(t.glassX * W, t.glassY * H, 40 + t.kickHit * 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(t.glassX * W, t.glassY * H, 76 + t.kickHit * 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px ui-monospace, monospace';
    ctx.textAlign = 'center';
    const label = t.dropState === 'wait'
      ? 'HIT ON 4!'
      : (t.glassDown
        ? `${Math.round(t.tension * 100)}% BUILD`
        : (isSing ? 'SING IT' : (hasModVisual ? String(this.activeModuleMeta?.name || 'FX MODULE').toUpperCase() : 'HOLD / DROP')));
    ctx.fillText(label, W / 2, 46);
    this.glassTex.needsUpdate = true;
  }

  redrawDjBackPanel(t, pal) {
    if (!this.djBackCtx || !this.djBackTex) return;
    const ctx = this.djBackCtx;
    const W = 512, H = 128;
    const isDrop = t.dropState === 'wait' || t.dropState === 'build';

    // Deep glossy dark background with faint horizontal scanlines.
    ctx.fillStyle = '#050812';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);

    // Subtle colored ambient radial backlight wash on left/right wings so camera behind DJ pops!
    const gL = ctx.createRadialGradient(104, 64, 8, 104, 64, 120);
    gL.addColorStop(0, isDrop ? 'rgba(255,207,84,0.34)' : 'rgba(43,232,255,0.28)');
    gL.addColorStop(1, 'rgba(5,8,18,0)');
    ctx.fillStyle = gL;
    ctx.fillRect(0, 0, 220, H);

    const gR = ctx.createRadialGradient(408, 64, 8, 408, 64, 120);
    gR.addColorStop(0, isDrop ? 'rgba(255,207,84,0.34)' : 'rgba(255,79,216,0.26)');
    gR.addColorStop(1, 'rgba(5,8,18,0)');
    ctx.fillStyle = gR;
    ctx.fillRect(292, 0, 220, H);

    // Crisp outer wing dividers.
    ctx.strokeStyle = isDrop ? '#ffcf54' : pal.cssPrimary;
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(198, 8); ctx.lineTo(198, H - 8);
    ctx.moveTo(314, 8); ctx.lineTo(314, H - 8);
    ctx.stroke();

    // Draw Left (x=12..192) & Right (x=320..500) live FFT EQ wings + oscilloscope ribbons.
    const drawWing = (x0, width, mirror, headerLabel, barColA, barColB) => {
      const bars = 12;
      const bw = width / bars;
      for (let i = 0; i < bars; i += 1) {
        const bi = mirror ? (bars - 1 - i) : i;
        let amp = 0.24 + 0.18 * Math.sin(t.time * 0.006 + bi * 0.7);
        if (t.fft && t.fft.length) amp = Math.max(amp * 0.25, t.fft[Math.min(t.fft.length - 1, 2 + bi * 5)] / 255);
        const bh = Math.max(10, clamp(amp + t.kickHit * 0.18, 0.1, 1.0) * 86);
        const bx = x0 + i * bw + 2;
        const by = H - 10 - bh;
        ctx.fillStyle = bi % 2 === 0 ? barColA : barColB;
        ctx.globalAlpha = 0.88;
        ctx.fillRect(bx, by, bw - 4, bh);
        // Bright peak cap line.
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.95;
        ctx.fillRect(bx, Math.max(24, by - 4), bw - 4, 2.5);
      }
      ctx.globalAlpha = 1;

      // Live scrolling waveform ribbon overlaid across the upper half.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px <= width; px += 6) {
        const u = px / width;
        const waveVal = (t.timeWave && t.timeWave.length)
          ? t.timeWave[Math.floor(u * (t.timeWave.length - 1))]
          : Math.sin(u * 14 + t.time * 0.01) * 0.28;
        const wy = 56 + waveVal * 32;
        if (px === 0) ctx.moveTo(x0 + px, wy);
        else ctx.lineTo(x0 + px, wy);
      }
      ctx.stroke();

      // Micro-telemetry header.
      ctx.fillStyle = '#e8f4ff';
      ctx.font = '800 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(headerLabel, x0 + 2, 18);
    };

    drawWing(12, 180, false, 'DECK A · SPECTRUM', pal.cssPrimary, pal.cssAccent);
    const modLabel = this.activeModuleMeta && this.activeModuleMeta.name
      ? `FX · ${this.activeModuleMeta.name.toUpperCase().slice(0, 12)}`
      : 'LIVE SHOW';
    drawWing(320, 180, true, modLabel, pal.cssSecondary, pal.cssPrimary);

    // Unobstructed BPM pill (left wing top-right) & Bass Energy pill (right wing top-right)!
    ctx.textAlign = 'right';
    ctx.fillStyle = pal.cssAccent;
    ctx.font = '900 11px ui-monospace, monospace';
    ctx.fillText(`${Math.round(t.bpm || 120)} BPM`, 190, 18);
    ctx.fillStyle = '#5ef5d5';
    ctx.fillText(`${Math.round(clamp((t.bass || 0) * 100, 0, 100))}% BASS`, 498, 18);

    // Center ambient pulsing energy ring (clean glow behind DJ stance, no blocked tiny text!).
    const cx = W * 0.5, cy = H * 0.48;
    const r = 26 + t.kickHit * 11 + t.bass * 6;
    ctx.strokeStyle = isDrop ? '#ffcf54' : pal.cssPrimary;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = pal.cssSecondary;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(12, r - 9), 0, Math.PI * 2); ctx.stroke();

    // Bottom bass energy meter across center core.
    const mW = 86;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(cx - mW * 0.5, H - 18, mW, 7);
    ctx.fillStyle = isDrop ? '#ffcf54' : pal.cssPrimary;
    ctx.fillRect(cx - mW * 0.5, H - 18, mW * clamp(t.bass * 0.9 + t.kickHit * 0.3, 0.1, 1.0), 7);

    this.djBackTex.needsUpdate = true;
  }

  // ---- Main 60 FPS Render Loop ----
  render(t) {
    if (!t) return;
    const dt = t.dt || 0.016;
    const pal = VIBE_PALETTES[t.vibe] || VIBE_PALETTES.edm;
    const sec = t.time * 0.001;

    // Trigger fireworks & confetti on drop hit!
    if (t.lastDropResult && t.lastDropResult !== this.lastDropSeen) {
      this.lastDropSeen = t.lastDropResult;
      const bursts = t.lastDropResult.perfect ? 4 : 2;
      for (let i = 0; i < bursts; i += 1) {
        window.setTimeout(() => this.spawnFireworkBurst(), i * 210);
      }
      this.burstConfetti();
    } else if (!t.lastDropResult) {
      this.lastDropSeen = null;
    }

    // Rare, tasteful universal festival firework salvos (every 45–95 s, visible from ANY camera!).
    if (t.playing && !this.reducedFlash) {
      const nowMs = performance.now();
      if (nowMs >= this.nextRareFireworkAt && (t.kickHit > 0.35 || t.snareHit > 0.35 || nowMs >= this.nextRareFireworkAt + 8000)) {
        this.nextRareFireworkAt = nowMs + 45000 + Math.random() * 50000;
        const salvo = 2 + (Math.random() > 0.45 ? 1 : 0);
        for (let i = 0; i < salvo; i += 1) {
          window.setTimeout(() => this.spawnFireworkBurst(), i * 440);
        }
      }
    }

    // Update slow-drifting Moon & twinkling sky (~20 min visible arc across the horizon).
    this.updateMoonAndSky(sec);

    // Smooth vibe palette crossfade.
    const lerpC = Math.min(1, dt * 1.4);
    this.curSkyTop.lerp(this.tmpColor.setHex(pal.skyTop), lerpC);
    this.curSkyMid.lerp(this.tmpColor.setHex(pal.skyMid), lerpC);
    this.curSkyHor.lerp(this.tmpColor.setHex(pal.skyHorizon), lerpC);
    this.curPrimary.lerp(this.tmpColor.setHex(pal.primary), lerpC);
    this.curSecondary.lerp(this.tmpColor.setHex(pal.secondary), lerpC);

    this.skyUniforms.uTop.value.copy(this.curSkyTop);
    this.skyUniforms.uMid.value.copy(this.curSkyMid);
    this.skyUniforms.uHor.value.copy(this.curSkyHor);
    this.skyUniforms.uGlow.value = this.reducedFlash ? 0.1 : (t.bass * 0.5 + t.shockwaveAmount * 0.7);
    this.skyUniforms.uTime.value = sec;
    this.scene.fog.color.copy(this.curSkyMid).lerp(this.curSkyHor, 0.28);

    // Stage wash & pyro lighting.
    const washScale = this.reducedFlash ? 0.55 : 1.0;
    this.stageWashL.color.copy(this.curPrimary);
    this.stageWashR.color.copy(this.curSecondary);
    this.stageWashL.intensity = (16 + t.bass * 26 + t.kickHit * 18) * washScale;
    this.stageWashR.intensity = (16 + t.vocal * 24 + t.snareHit * 16) * washScale;
    this.pyroLightL.intensity = t.fireAmount * 42;
    this.pyroLightR.intensity = t.fireAmount * 42;

    // Smooth cinematic camera rigs (Drone / Crane / Rail / Stage / POV / Wide — zero beat bounce/shake!).
    const camLerp = Math.min(1, dt * 4.2);
    this.lookYaw += (this.targetYaw - this.lookYaw) * Math.min(1, dt * 8);
    this.lookPitch += (this.targetPitch - this.lookPitch) * Math.min(1, dt * 8);
    const activePreset = CAMERA_PRESETS[this.cameraMode] || CAMERA_PRESETS.stage;

    if (this.cameraMode === 'band') {
      this._camDynPos.set(
        Math.sin(sec * 0.14) * 2.4,
        2.15 + Math.sin(sec * 0.19) * 0.16,
        -4.65 + Math.cos(sec * 0.11) * 0.45
      );
      this._camTargetVec.set(Math.sin(sec * 0.09) * 0.5, 1.85, 2.25);
      this.curCamPos.lerp(this._camDynPos, camLerp);
      this._camLookMat.lookAt(this.curCamPos, this._camTargetVec, this._camUp);
      this._targetQuat.setFromRotationMatrix(this._camLookMat);
      if (Math.abs(this.lookYaw) > 1e-4 || Math.abs(this.lookPitch) > 1e-4) {
        this._camEuler.set(this.lookPitch, this.lookYaw, 0, 'YXZ');
        this._camOffsetQuat.setFromEuler(this._camEuler);
        this._targetQuat.multiply(this._camOffsetQuat);
      }
    } else if (this.cameraMode === 'drone') {
      this._camDynPos.set(
        Math.sin(sec * 0.13) * 5.6,
        4.15 + Math.sin(sec * 0.17) * 1.2,
        -14.8 + Math.cos(sec * 0.10) * 3.0
      );
      this._camTargetVec.set(Math.sin(sec * 0.08) * 1.0, 3.35, -1.2);
      this.curCamPos.lerp(this._camDynPos, camLerp);
      this._camLookMat.lookAt(this.curCamPos, this._camTargetVec, this._camUp);
      this._targetQuat.setFromRotationMatrix(this._camLookMat);
      if (Math.abs(this.lookYaw) > 1e-4 || Math.abs(this.lookPitch) > 1e-4) {
        this._camEuler.set(this.lookPitch, this.lookYaw, 0, 'YXZ');
        this._camOffsetQuat.setFromEuler(this._camEuler);
        this._targetQuat.multiply(this._camOffsetQuat);
      }
    } else if (this.cameraMode === 'crane') {
      this._camDynPos.set(
        Math.cos(sec * 0.105) * 8.8,
        4.8 + Math.sin(sec * 0.135) * 1.25,
        -7.2 + Math.sin(sec * 0.105) * 2.3
      );
      this._camTargetVec.set(0, 1.9, -2.6);
      this.curCamPos.lerp(this._camDynPos, camLerp);
      this._camLookMat.lookAt(this.curCamPos, this._camTargetVec, this._camUp);
      this._targetQuat.setFromRotationMatrix(this._camLookMat);
      if (Math.abs(this.lookYaw) > 1e-4 || Math.abs(this.lookPitch) > 1e-4) {
        this._camEuler.set(this.lookPitch, this.lookYaw, 0, 'YXZ');
        this._camOffsetQuat.setFromEuler(this._camEuler);
        this._targetQuat.multiply(this._camOffsetQuat);
      }
    } else if (this.cameraMode === 'rail') {
      this._camDynPos.set(
        Math.sin(sec * 0.145) * 4.2,
        1.52 + Math.sin(sec * 0.21) * 0.12,
        -7.6 + Math.cos(sec * 0.105) * 0.8
      );
      this._camTargetVec.set(0, 2.35, -1.0);
      this.curCamPos.lerp(this._camDynPos, camLerp);
      this._camLookMat.lookAt(this.curCamPos, this._camTargetVec, this._camUp);
      this._targetQuat.setFromRotationMatrix(this._camLookMat);
      if (Math.abs(this.lookYaw) > 1e-4 || Math.abs(this.lookPitch) > 1e-4) {
        this._camEuler.set(this.lookPitch, this.lookYaw, 0, 'YXZ');
        this._camOffsetQuat.setFromEuler(this._camEuler);
        this._targetQuat.multiply(this._camOffsetQuat);
      }
    } else {
      this.curCamPos.lerp(this.targetCamPos, Math.min(1, dt * 6.0));
      this.baseYaw += (activePreset.yaw - this.baseYaw) * Math.min(1, dt * 6.0);
      this.basePitch += (activePreset.pitch - this.basePitch) * Math.min(1, dt * 6.0);
      this._camEuler.set(this.basePitch + this.lookPitch, this.baseYaw + this.lookYaw, 0, 'YXZ');
      this._targetQuat.setFromEuler(this._camEuler);
    }

    this.camera.position.copy(this.curCamPos);
    this._camQuat.copy(this.camera.quaternion).slerp(this._targetQuat, camLerp);
    this.camera.quaternion.copy(this._camQuat);
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    // Reactive stage-lip LED strip & crowd-facing booth EQ bars!
    if (this.stageLipLedMat) {
      this.stageLipLedMat.color.copy(t.dropState === 'wait' || t.dropState === 'build' ? this.tmpColor.setHex(0xffcf54) : this.curPrimary);
      this.stageLipLedMat.opacity = clamp(0.38 + t.bass * 0.5 + t.kickHit * 0.25, 0.3, 1.0);
    }
    this.boothFrontLedMats.forEach((b, i) => {
      const amp = t.fft && t.fft.length ? t.fft[Math.min(t.fft.length - 1, 2 + i * 5)] / 255 : (0.25 + t.bass * 0.5);
      b.mesh.scale.y = clamp(0.18 + amp * 0.95, 0.16, 1.15);
      b.mat.color.copy(i % 2 === 0 ? this.curPrimary : this.curSecondary);
      b.mat.opacity = clamp(0.38 + amp * 0.62, 0.32, 1.0);
    });

    // Animated dual-sided stage subwoofer stacks: cone excursion (front +Z & back -Z), pulsing LED rings & micro thump!
    const punch = 0.32 + t.sub * 0.055 + t.kickHit * 0.07;
    this.speakerCones.forEach((c) => { c.mesh.position.z = c.dir * punch; });
    this.speakerRings.forEach((r) => {
      const bandLvl = r.row === 0 ? t.sub : (r.row === 1 ? t.bass : t.lowMid);
      const pulse = clamp(0.25 + bandLvl * 0.85 + t.kickHit * 0.55, 0.2, 1.0);
      r.mat.opacity = this.reducedFlash ? Math.min(0.5, pulse) : pulse;
      r.mat.color.copy(r.side < 0 ? this.curPrimary : (t.dropState === 'wait' ? this.tmpColor.setHex(0xffcf54) : this.curSecondary));
      r.mesh.scale.setScalar(1 + bandLvl * 0.045 + t.kickHit * 0.03);
    });
    this.speakerStacks.forEach((st) => {
      const thump = st.baseScale * (1 + t.kickHit * 0.022 + t.sub * 0.012);
      st.group.scale.set(thump, st.baseScale * (1 + t.kickHit * 0.012), thump);
      st.stripMat.opacity = clamp(0.35 + t.rms * 0.65 + t.kickHit * 0.35, 0.3, 1.0);
    });
    // Twin 10x10 animated flanking speaker walls (200 instanced woofers!).
    this.updateFlankingSpeakerWalls(t, sec);
    // DJ-side visualizer frame trim lights & glow.
    if (this.djBackTrimMats && this.djBackTrimMats.length) {
      const isDrop = t.dropState === 'wait' || t.dropState === 'build';
      this.djBackTrimMats.forEach((m, i) => {
        m.color.copy(isDrop ? this.tmpColor.setHex(0xffcf54) : (i % 2 === 0 ? this.curPrimary : this.curSecondary));
        m.opacity = clamp(0.75 + t.bass * 0.2 + t.kickHit * 0.15, 0.72, 1.0);
      });
    }
    if (this.djBackGlowLight) {
      this.djBackGlowLight.color.copy(this.curPrimary);
      this.djBackGlowLight.intensity = 1.4 + t.bass * 0.8 + t.kickHit * 0.5;
    }

    // Real beat-gated 4-mood crowd choreography with impulse-driven ballistic jump physics!
    const audioActive = t.audioActive !== undefined ? t.audioActive : (t.playing && t.rms > 0.04 ? 1 : 0);
    const beatPresence = t.beatPresence !== undefined ? t.beatPresence : 0;
    const crowdHype = t.crowdHype !== undefined ? t.crowdHype : 0.08;
    const grooveDrive = t.grooveDrive !== undefined ? t.grooveDrive : 0;
    const jumpDrive = t.jumpDrive !== undefined ? t.jumpDrive : 0;
    const swayDrive = t.swayDrive !== undefined ? t.swayDrive : 0.08;
    const lighterDrive = t.lighterDrive !== undefined ? t.lighterDrive : 0.04;
    const kickEnergy = (t.kickPunch !== undefined ? t.kickPunch : 0) * 0.65 + t.kickHit * 0.55;
    const beatBpmRate = (t.bpm || 100) / 60;
    const halfWave = Math.sin(sec * Math.max(0.4, beatBpmRate * 0.5) * Math.PI);

    // Subtle concert stage bounce on mid-field crowd & wristbands.
    if (this.midMat) {
      this.midMat.emissive.copy(this.curPrimary).lerp(this.curSecondary, 0.35);
      this.midMat.emissiveIntensity = clamp(0.06 + audioActive * 0.04 + this.crowdBeatImpulse * 0.05, 0.05, 0.16);
    }
    if (this.crowdWristbandMat) {
      this.crowdWristbandMat.color.copy(this.curPrimary);
      this.crowdWristbandMat.opacity = clamp(0.55 + audioActive * 0.25 + this.crowdBeatImpulse * 0.22, 0.5, 1.0);
    }

    // Trigger impulses strictly on NEW real detected kick/snare hits!
    if (t.playing && t.kickPulseId && t.kickPulseId !== this.lastCrowdKickId) {
      this.lastCrowdKickId = t.kickPulseId;
      this.crowdBeatImpulse = clamp(0.65 + (t.kickPunch || 0) * 0.35, 0.65, 1.0);
      if (beatPresence > 0.36 && jumpDrive > 0.16) {
        this.frontFans.forEach((f) => {
          if (f.jumpY < 0.035 && Math.random() < (0.28 + jumpDrive * 0.68) * f.jumpProb) {
            if (f.reactionDelay < 0.022) {
              f.jumpVel = (1.75 + Math.random() * 0.60) * (0.55 + jumpDrive * 0.52);
              f.pendingJumpAt = -1;
            } else {
              f.pendingJumpAt = sec + f.reactionDelay;
              f.pendingJumpVel = (1.65 + Math.random() * 0.65) * (0.52 + jumpDrive * 0.56);
            }
          }
        });
        this.midJumpAge = 0;
        this.midJumpAmp = 0.14 + jumpDrive * 0.16;
      }
    }
    if (t.playing && t.snarePulseId && t.snarePulseId !== this.lastCrowdSnareId) {
      this.lastCrowdSnareId = t.snarePulseId;
      this.crowdSnareImpulse = 1.0;
      this.crowdBeatImpulse = Math.max(this.crowdBeatImpulse, 0.42);
    }

    // Smooth decay of real beat impulses.
    this.crowdBeatImpulse *= Math.pow(0.008, dt);
    this.crowdSnareImpulse *= Math.pow(0.006, dt);
    const beatImpulse = (t.playing && audioActive > 0.12) ? this.crowdBeatImpulse : 0;
    const snareImpulse = (t.playing && audioActive > 0.12) ? this.crowdSnareImpulse : 0;

    let maxFrontJumpY = 0;
    let sumFrontJumpY = 0;
    let armsCrossed = 0;

    this.frontFans.forEach((f) => {
      // Cancel pending jumps immediately if music stopped or beat dropped out!
      if (!t.playing || jumpDrive < 0.12 || beatPresence < 0.28) {
        f.pendingJumpAt = -1;
      } else if (f.pendingJumpAt >= 0 && sec >= f.pendingJumpAt) {
        f.jumpVel = f.pendingJumpVel;
        f.pendingJumpAt = -1;
      }

      // Real ballistic gravity arc (g = 11.8 m/s^2) — ZERO blind Math.sin(beatPhase) hopping!
      if (f.jumpY > 0 || f.jumpVel > 0) {
        f.jumpVel -= 11.8 * dt;
        f.jumpY += f.jumpVel * dt;
        if (f.jumpY <= 0) { f.jumpY = 0; f.jumpVel = 0; }
      }
      f.currentJump = f.jumpY;
      f.group.position.y = f.baseY + f.jumpY;
      if (f.jumpY > maxFrontJumpY) maxFrontJumpY = f.jumpY;
      sumFrontJumpY += f.jumpY;

      // Genre-aligned wave-driven grounded knee-dip, sway & head-nod (still 0 jumping without real beats!).
      const waveEnergy = t.waveEnergy !== undefined ? t.waveEnergy : audioActive;
      const gStyle = t.vibe || 'edm';
      const dipMult = gStyle === 'hiphop' ? 1.30 : (gStyle === 'rock' ? 1.15 : (gStyle === 'rnb' || gStyle === 'chill' ? 0.72 : 1.0));
      const nodMult = gStyle === 'hiphop' || gStyle === 'rock' ? 1.35 : (gStyle === 'rnb' || gStyle === 'chill' ? 0.65 : 1.0);
      const swayMult = gStyle === 'country' ? 1.22 : (gStyle === 'rnb' || gStyle === 'chill' ? 1.14 : 1.0);
      const tempoMult = (gStyle === 'rnb' || gStyle === 'chill') ? 0.72 : 0.78;

      const beatPulse = (beatImpulse * 0.82 + snareImpulse * 0.42) * clamp(audioActive, 0, 1);
      const kneeDip = beatPulse * (0.042 + grooveDrive * 0.048) * dipMult * (jumpDrive > 0.45 ? 0.55 : 1.0);
      f.bodyPivot.position.y = -kneeDip;
      const kneeFlex = kneeDip * 1.4;
      f.legL.rotation.x = kneeFlex;
      f.legR.rotation.x = kneeFlex;

      // Subtle idle breathing when quiet/silent; smooth genre-weighted sway synced to music wave!
      const breath = Math.sin(sec * 1.45 + f.phase) * 0.012;
      const swayPhase = sec * Math.max(0.60, Math.min(1.85, beatBpmRate * tempoMult)) + f.phase;
      const swayScale = audioActive < 0.12 ? 0.08 : (0.28 + swayDrive * 0.76 + grooveDrive * 0.22 + waveEnergy * 0.16) * swayMult;
      const sway = Math.sin(swayPhase) * f.swayAmp * swayScale;
      f.group.position.x = f.x + sway * 0.85;
      f.bodyPivot.rotation.z = sway * 1.05;
      f.bodyPivot.rotation.y = audioActive < 0.12
        ? Math.sin(sec * 0.35 + f.phase) * 0.04
        : Math.sin(swayPhase * 0.65 + f.waveSeed * 4) * (0.06 + grooveDrive * 0.12);
      f.bodyPivot.rotation.x = 0.03 + breath + beatPulse * 0.085 * grooveDrive;

      // Crisp on-beat head-nod scaled by genre!
      f.headGroup.rotation.x = 0.03 + (beatImpulse * 0.14 + snareImpulse * 0.12) * grooveDrive * nodMult;
      f.headGroup.rotation.z = -sway * 0.48;
      f.headGroup.rotation.y = Math.sin(sec * 0.55 + f.phase) * (audioActive < 0.12 ? 0.14 : 0.10);

      // Organic popping flickering lighter OR glowing phone screen during audible CHILL/SING IT!
      let lighterOn = false;
      let lighterGlow = 0;
      let phoneOn = false;
      if (f.lighter && lighterDrive > 0.14) {
        const wave = Math.sin(sec * f.lighter.speed + f.lighter.seed) + Math.sin(sec * f.lighter.speed * 0.37 + f.lighter.seed * 1.7) * 0.6;
        const threshold = 1.38 - lighterDrive * 1.32;
        if (wave > threshold) {
          lighterOn = true;
          lighterGlow = clamp((wave - threshold) * 2.4, 0, 1);
        }
      } else if (f.phone && lighterDrive > 0.18) {
        const pWave = Math.sin(sec * f.phone.speed + f.phone.seed);
        if (pWave > (1.05 - lighterDrive * 1.18)) phoneOn = true;
      }

      // Expressive pose selection across silence / chill / groove / hype / peak!
      let wantRaiseL = 0;
      let wantRaiseR = 0;
      let clapPose = false;
      if (lighterOn || phoneOn) {
        wantRaiseR = 0.94;
      } else if (t.singIt) {
        wantRaiseR = f.waveSeed > 0.2 ? 0.94 : 0.35;
        wantRaiseL = f.waveSeed > 0.68 ? 0.86 : 0.12;
      } else if (!t.playing || audioActive < 0.14) {
        // Silence / paused / quiet intro: relaxed hands down at sides!
        wantRaiseL = 0;
        wantRaiseR = 0;
      } else if (beatPresence >= 0.36 && (crowdHype >= 0.80 || (t.lastDropResult && jumpDrive > 0.3))) {
        // PEAK: 90%+ throw BOTH hands high in a wide V!
        wantRaiseL = f.waveSeed < 0.92 ? 0.96 : 0.40;
        wantRaiseR = f.waveSeed < 0.95 ? 0.98 : 0.45;
      } else if (beatPresence >= 0.32 && crowdHype >= 0.56) {
        // HYPE: varied two-hand, fist-pump & clap poses!
        if (f.danceStyle === 'twohand' || f.armBias < 0.55) { wantRaiseL = 0.92; wantRaiseR = 0.94; }
        else if (f.danceStyle === 'fistpump') { wantRaiseR = 0.94; wantRaiseL = 0.15; }
        else { clapPose = true; }
      } else if (beatPresence >= 0.26 && crowdHype >= 0.30) {
        // GROOVE: rhythmic clapping & single-arm pumping!
        if (f.danceStyle === 'clap') clapPose = true;
        else if (f.danceStyle === 'fistpump' && f.armBias < 0.55) wantRaiseR = 0.86;
        else if (f.danceStyle === 'twohand' && f.armBias < 0.28) { wantRaiseL = 0.78; wantRaiseR = 0.80; }
      } else if (f.waveSeed > 0.62 && Math.sin(sec * 0.45 + f.phase) > 0.18) {
        // CHILL / Beatless audible vocal: occasional slow graceful single-hand sway!
        wantRaiseR = 0.82;
      }

      f.armRaiseL += (wantRaiseL - f.armRaiseL) * Math.min(1, dt * 7.5);
      f.armRaiseR += (wantRaiseR - f.armRaiseR) * Math.min(1, dt * 7.5);

      // Fixed Euler Z signs for downward-hanging upperArmGeo under Three.js 'XYZ':
      //   armL (x < 0): NEGATIVE rotation.z opens OUTWARD (-X) away from the face!
      //   armR (x > 0): POSITIVE rotation.z opens OUTWARD (+X) away from the face!
      // Plus natural elbow tuck during mid-lift so hands travel cleanly up past the chest (zero T-pose!).
      const waveSwing = Math.sin(sec * (crowdHype < 0.32 ? 1.7 : 3.4) + f.phase);
      const pumpPulse = (beatImpulse * 0.85 + snareImpulse * 0.45) * (crowdHype > 0.4 ? 1 : 0.4);
      const clapPulse = clapPose ? snareImpulse * 0.12 : 0;

      if (clapPose && f.armRaiseL < 0.25 && f.armRaiseR < 0.25) {
        f.armL.sh.rotation.x = -0.82;
        f.armL.sh.rotation.z = -0.14 - clapPulse;
        f.armL.el.rotation.x = -1.15;
        f.armR.sh.rotation.x = -0.82;
        f.armR.sh.rotation.z = 0.14 + clapPulse;
        f.armR.el.rotation.x = -1.15;
      } else {
        const liftBendL = -Math.sin(clamp(f.armRaiseL, 0, 1) * Math.PI) * 1.15;
        const liftBendR = -Math.sin(clamp(f.armRaiseR, 0, 1) * Math.PI) * 1.15;
        f.armL.sh.rotation.x = -0.10 - f.armRaiseL * (2.72 + pumpPulse * 0.18);
        f.armL.sh.rotation.z = -0.08 - f.armRaiseL * (0.16 + Math.max(0, waveSwing * 0.09));
        f.armL.el.rotation.x = (f.armRaiseL > 0.72 ? (-0.16 + pumpPulse * 0.18) : -0.30) + liftBendL;

        const rRaiseAngle = (lighterOn || phoneOn) ? 2.80 : (2.72 + pumpPulse * 0.18);
        const rSpread = (lighterOn || phoneOn)
          ? (0.14 + Math.abs(halfWave) * 0.08)
          : (0.16 + Math.max(0, -waveSwing * 0.09));
        f.armR.sh.rotation.x = -0.10 - f.armRaiseR * rRaiseAngle;
        f.armR.sh.rotation.z = 0.08 + f.armRaiseR * rSpread;
        f.armR.el.rotation.x = ((lighterOn || phoneOn) ? -0.14 : (f.armRaiseR > 0.72 ? (-0.16 + pumpPulse * 0.18) : -0.30)) + liftBendR;
      }

      if ((f.armRaiseL > 0.5 && f.armL.sh.rotation.z >= 0) || (f.armRaiseR > 0.5 && f.armR.sh.rotation.z <= 0)) {
        armsCrossed += 1;
      }

      if (f.lighter) {
        f.lighter.group.visible = lighterOn && f.armRaiseR > 0.52;
        if (f.lighter.group.visible) {
          const flick = 0.85 + Math.sin(sec * 26 + f.lighter.seed) * 0.2 + Math.cos(sec * 17 + f.phase) * 0.12;
          f.lighter.flameOut.scale.set(0.9 + flick * 0.15, flick, 0.9 + flick * 0.15);
          f.lighter.flameIn.scale.setScalar(0.88 + flick * 0.18);
          f.lighter.halo.material.opacity = clamp(lighterGlow * (0.68 + flick * 0.22), 0, 0.95);
        } else {
          f.lighter.halo.material.opacity = 0;
        }
      }
      if (f.phone) {
        f.phone.group.visible = phoneOn && f.armRaiseR > 0.52;
      }
    });

    this.lastMaxFrontJumpY = maxFrontJumpY;
    this.lastAvgFrontJumpY = this.frontFans.length ? (sumFrontJumpY / this.frontFans.length) : 0;
    this.lastFrontArmsCrossed = armsCrossed;

    // Disjoint Reverse-Index Mid-Field Instanced Crowd (constant tris, zero overlap, ballistic kick ripple!).
    let targetHandsUp = 0.02;
    if (!t.playing || audioActive < 0.14) targetHandsUp = 0.02;
    else if (t.singIt) targetHandsUp = 0.86;
    else if (beatPresence < 0.30) targetHandsUp = 0.05;
    else if (crowdHype < 0.35) targetHandsUp = 0.10;
    else if (crowdHype < 0.58) targetHandsUp = 0.28;
    else if (crowdHype < 0.80) targetHandsUp = 0.62;
    else targetHandsUp = 0.90;
    this.midHandsUpRatio += (targetHandsUp - this.midHandsUpRatio) * Math.min(0.45, Math.max(dt, 0.016) * 3.0);

    this.midJumpAge += dt;
    const swRadius = (1 - t.shockwaveAmount) * 44;
    let maxMidJumpY = 0;
    const midSwayScale = audioActive < 0.12 ? 0.08 : (0.30 + swayDrive * 0.85 + grooveDrive * 0.28);

    this.midPairs.forEach((pair) => {
      const { upMesh, downMesh, slots, N } = pair;
      const activeN = Math.max(40, Math.round(N * this.midActiveScale));
      const k = clamp(Math.round(activeN * this.midHandsUpRatio), 0, activeN);
      const dnCount = activeN - k;
      upMesh.count = k;
      downMesh.count = dnCount;

      const updateOne = (mesh, idx, d, isUp) => {
        const wavePh = sec * Math.max(0.72, Math.min(1.8, beatBpmRate * 0.78)) + d.phase;
        const swayX = Math.sin(wavePh) * d.sway * midSwayScale;
        const grooveDip = beatImpulse * grooveDrive;
        let hop = 0;
        if (t.playing && this.midJumpAge < 0.42 && this.midJumpAmp > 0.01 && jumpDrive > 0.14) {
          const localT = this.midJumpAge - (d.dist * 0.0022 + (d.phase % 0.06));
          if (localT > 0 && localT < 0.30) {
            hop = Math.sin((localT / 0.30) * Math.PI) * this.midJumpAmp * (isUp ? 1.1 : 0.82);
          }
        }
        if (t.shockwaveAmount > 0.05) {
          const ring = Math.exp(-Math.pow((d.dist - swRadius) * 0.25, 2));
          hop += ring * 0.48 * t.shockwaveAmount;
        }
        if (hop > maxMidJumpY) maxMidJumpY = hop;
        const scaleY = d.scale * (1 - grooveDip * (jumpDrive > 0.3 ? 0.04 : 0.072));
        const leanX = isUp
          ? (Math.sin(wavePh * 1.1) * 0.08 * clamp(audioActive, 0.1, 1) + beatImpulse * 0.07 * grooveDrive)
          : (grooveDip * 0.05);
        this.dummy.position.set(d.x + swayX, d.y + hop, d.z);
        this.dummy.rotation.set(leanX, d.facingY, swayX * 0.95);
        this.dummy.scale.set(d.scale, scaleY, d.scale);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(idx, this.dummy.matrix);
      };

      for (let i = 0; i < k; i += 1) updateOne(upMesh, i, slots[i], true);
      for (let i = 0; i < dnCount; i += 1) updateOne(downMesh, i, slots[N - 1 - i], false);
      upMesh.instanceMatrix.needsUpdate = true;
      downMesh.instanceMatrix.needsUpdate = true;
    });
    this.lastMaxMidJumpY = maxMidJumpY;

    // Mid-field popping warm amber lighters (random organic twinkle & sway!).
    if (this.midLightersPoints) {
      const lp = this.midLightersPoints.geometry.attributes.position;
      const lc = this.midLightersPoints.geometry.attributes.color;
      for (let i = 0; i < this.lighterMeta.length; i += 1) {
        const lm = this.lighterMeta[i];
        const env = Math.sin(sec * lm.speed + lm.phase) + Math.sin(sec * lm.speed * 0.41 + lm.phase * 1.3) * 0.55;
        const thresh = 1.42 - lighterDrive * 1.28;
        const active = lighterDrive > 0.1 && env > thresh ? clamp((env - thresh) * 2.2, 0, 1) : 0;
        const flick = active > 0 ? (0.8 + Math.sin(sec * 22 + lm.phase) * 0.22) : 0;
        const bright = active * flick;
        lp.array[i * 3] = lm.baseX + Math.sin(sec * 1.2 + lm.phase) * 0.14;
        lp.array[i * 3 + 1] = lm.baseY + active * 0.16;
        lc.array[i * 3] = bright * 1.0;
        lc.array[i * 3 + 1] = bright * 0.68;
        lc.array[i * 3 + 2] = bright * 0.24;
      }
      lp.needsUpdate = true;
      lc.needsUpdate = true;
    }

    // Phone flashlight galaxy softens for warm lighters during R&B, blazes bright white on SING IT!
    const targetPhone = t.singIt ? 0.92 : (t.vibe === 'rnb' ? 0.24 : (t.vibe === 'chill' ? 0.42 : (t.dropState === 'wait' ? 0.68 : 0.14 + t.rms * 0.14)));
    this.phoneFlashMat.opacity += (targetPhone - this.phoneFlashMat.opacity) * Math.min(1, dt * 4.0);
    this.phoneFlashMat.size = t.singIt ? 1.05 : 0.68;
    this.phoneBaseMat.opacity = t.singIt ? 0.10 : (t.vibe === 'rnb' ? 0.14 : (0.14 + t.bass * 0.12));

    // Live scrolling 360° Stadium Ribbon LED Ticker wrapping the bowl (scrolls right-to-left!).
    if (this.stadiumRibbonMat && this.ribbonTex) {
      this.ribbonTex.offset.x = (this.ribbonTex.offset.x - dt * 0.065) % 1;
      const fxShort = this.activeModuleMeta && this.activeModuleMeta.name ? this.activeModuleMeta.name : 'LIVE';
      const tvShort = this.tvState && this.tvState.active ? this.tvState.channelTitle : '';
      const rKey = `${t.trackTitle}|${Math.round(t.bpm)}|${fxShort}|${tvShort}|${t.vibe}`;
      this.redrawStadiumRibbon(rKey, t.trackTitle, t.bpm, fxShort, tvShort, pal);
      this.stadiumRibbonMat.opacity = clamp(0.76 + t.bass * 0.2 + t.kickHit * 0.14, 0.72, 1.0);
    }

    // Flags sway in breeze & beat.
    this.flags.forEach((f) => {
      f.group.rotation.z = Math.sin(sec * 1.9 + f.phase) * 0.14;
      f.group.rotation.y = Math.cos(sec * 1.1 + f.phase) * 0.22;
    });

    // 5-cue musical moving-head spotlight director (gated cleanly by audioActive & real beatPresence!).
    this.showSection = t.showSection || this.showSection;
    this.lightingCue = t.lightingCue || 'intimate-fan';
    const cue = this.lightingCue;
    const isWarmStyle = t.vibe === 'country' || t.vibe === 'chill' || t.vibe === 'rnb';
    const activeGlow = clamp(audioActive, 0.15, 1.0);
    const barStep = ((t.barBeat || 1) - 1) % 4;
    const cueScale = (this.reducedFlash ? 0.42 : 1.0) * (t.playing ? (0.45 + activeGlow * 0.55) : 0.30);

    this.laserBeams.forEach((b) => {
      const mirror = b.side;
      const u = (b.idx - 3.5) / 3.5; // -1..+1 across each bank
      let rotZ = b.baseX;
      let rotX = 0.28;
      let alpha = 0.08 + t.bass * 0.12 + t.kickHit * 0.08;

      if (cue === 'intimate-fan') {
        rotZ = mirror * (0.18 + b.idx * 0.07) + Math.sin(sec * 0.28 + b.idx * 0.45) * 0.14;
        rotX = 0.30 + Math.cos(sec * 0.22 + b.side) * 0.08;
        alpha = (isWarmStyle ? 0.075 : 0.065) + activeGlow * 0.05;
      } else if (cue === 'cross-sweep') {
        const sweep = Math.sin(sec * 0.95 + (mirror > 0 ? Math.PI : 0));
        rotZ = -mirror * 0.32 + sweep * 0.42 + u * 0.22;
        rotX = 0.24 + Math.cos(sec * 0.72 + b.idx * 0.35) * 0.18;
        alpha = 0.11 + t.bass * 0.14 + t.kickHit * 0.09;
      } else if (cue === 'chase-wave') {
        const grp = Math.floor(b.idx / 2) % 4;
        const lit = grp === barStep ? 1.0 : (grp === (barStep + 3) % 4 ? 0.48 : 0.16);
        rotZ = -mirror * (0.12 + Math.abs(u) * 0.20) + Math.sin(sec * 1.15 + b.idx * 0.25) * 0.14;
        rotX = 0.20 + Math.sin(sec * 0.85) * 0.14;
        alpha = (0.06 + lit * 0.22) + t.snareHit * 0.08;
      } else if (cue === 'ballyhoo-canopy') {
        rotZ = Math.sin(sec * 1.35 + b.idx * 0.65) * 0.62 * mirror;
        rotX = 0.42 + Math.cos(sec * 2.1 + b.idx * 0.5) * 0.26;
        alpha = 0.14 + t.bass * 0.18 + t.kickHit * 0.14 + t.snareHit * 0.08;
      } else if (cue === 'sky-searchlights') {
        // Dramatic sweeping upward searchlights framing the night sky & Moon!
        rotZ = mirror * (0.42 + u * 0.36) + Math.sin(sec * 0.55 + b.idx * 0.4) * 0.28;
        rotX = -1.18 + Math.cos(sec * 0.42 + b.idx * 0.3) * 0.22;
        alpha = 0.13 + t.bass * 0.14 + t.kickHit * 0.10;
      }

      if (t.dropState === 'wait') alpha *= 0.45;
      b.mesh.rotation.z = rotZ;
      b.mesh.rotation.x = rotX;
      b.mat.color.copy(
        (t.dropState === 'wait' || t.dropState === 'build' || cue === 'chase-wave' && b.idx % 4 === 0)
          ? this.tmpColor.setHex(0xffcf54)
          : (b.idx % 2 === 0 ? this.curPrimary : this.curSecondary)
      );
      b.mat.opacity = Math.max(0.02, alpha * cueScale);
      if (b.lensMat) b.lensMat.color.copy(b.mat.color);
    });

    // Dynamic stage-floor light wash pools & drifting low-lying ground haze.
    if (this.stageFloorPools && this.stageFloorPools.length) {
      this.stageFloorPools.forEach((p) => {
        if (p.role === 'left') p.mat.color.copy(this.curPrimary);
        else if (p.role === 'right') p.mat.color.copy(this.curSecondary);
        else p.mat.color.copy(this.curPrimary).lerp(this.curSecondary, 0.5);
        p.mat.opacity = clamp((0.14 + audioActive * 0.14 + beatImpulse * 0.14) * (this.reducedFlash ? 0.6 : 1.0), 0.10, 0.42);
      });
    }
    if (this.stageGroundHaze && this.stageGroundHaze.length) {
      this.stageGroundHaze.forEach((h) => {
        if (!h.mesh.visible) return;
        h.mesh.position.x = h.baseX + Math.sin(sec * h.sp + h.ph) * 1.15;
        h.mat.color.copy(h.idx % 2 === 0 ? this.curPrimary : this.curSecondary);
        h.mat.opacity = clamp((0.055 + audioActive * 0.04 + beatImpulse * 0.03) * (isWarmStyle ? 0.75 : 1.0), 0.03, 0.13);
      });
    }

    // Balanced Style/Tempo Light FX + Precision Laser Show + Cold Sparks + High-Detail Rigged Dancers + Working Band!
    this.updateAdvancedFXAndDancers(t, dt, sec, pal);
    this.updateStageBand(t, dt, sec);

    // Flames & CO2.
    this.flameGroups.forEach((fg, idx) => {
      const amt = t.fireAmount;
      const flicker = 0.85 + Math.sin(sec * 34 + idx * 5) * 0.18;
      fg.outer.material.opacity = clamp(amt * 0.9, 0, 0.92);
      fg.inner.material.opacity = clamp(amt * 1.0, 0, 0.95);
      fg.group.scale.set(0.6 + amt * 0.6, Math.max(0.01, amt * flicker), 0.6 + amt * 0.6);
    });
    this.co2Columns.forEach((c) => {
      c.material.opacity = clamp(t.co2Amount * 0.36, 0, 0.38);
      c.scale.set(0.55 + t.co2Amount * 0.55, Math.max(0.05, t.co2Amount * 1.15), 0.55 + t.co2Amount * 0.55);
    });

    // Sky fireworks physics.
    for (let i = this.fireworks.length - 1; i >= 0; i -= 1) {
      const fw = this.fireworks[i];
      fw.age += dt;
      if (fw.age >= fw.life) {
        this.scene.remove(fw.pts);
        fw.geo.dispose(); fw.mat.dispose();
        this.fireworks.splice(i, 1);
        continue;
      }
      const attr = fw.geo.attributes.position;
      for (let k = 0; k < attr.count; k += 1) {
        fw.vel[k * 3] *= 1 - dt * 0.35;
        fw.vel[k * 3 + 2] *= 1 - dt * 0.35;
        attr.array[k * 3] += fw.vel[k * 3] * dt;
        attr.array[k * 3 + 1] += (fw.vel[k * 3 + 1] - fw.age * 4.2) * dt;
        attr.array[k * 3 + 2] += fw.vel[k * 3 + 2] * dt;
      }
      attr.needsUpdate = true;
      fw.mat.opacity = 1 - fw.age / fw.life;
    }

    // Confetti flutter.
    if (this.confetti.visible) {
      let anyActive = false;
      for (let i = 0; i < this.confettiData.length; i += 1) {
        const d = this.confettiData[i];
        if (!d.active) continue;
        anyActive = true;
        d.vy -= 5.8 * dt;
        d.vx *= 0.99; d.vz *= 0.99;
        d.x += (d.vx + Math.sin(sec * 3 + i) * 0.5) * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.rx += d.vr * dt; d.ry += d.vr * 0.7 * dt;
        if (d.y < -1.2) d.active = 0;
        this.dummy.position.set(d.x, d.y, d.z);
        this.dummy.rotation.set(d.rx, d.ry, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.confetti.setMatrixAt(i, this.dummy.matrix);
      }
      this.confetti.instanceMatrix.needsUpdate = true;
      if (!anyActive) this.confetti.visible = false;
    }

    // Booth jog wheel, mixer knobs, T-bar faders, 10-seg VU bars, master stereo VU, crossfader & under-glow!
    if (this.jogGroup) this.jogGroup.rotation.y += (t.playing ? -dt * 2.4 : 0);
    if (this.jogRingMat) this.jogRingMat.color.copy(t.dropState === 'wait' ? this.tmpColor.setHex(0xffcf54) : this.curPrimary);
    if (this.boothLedMat) {
      this.boothLedMat.color.copy(t.dropState === 'wait' || t.dropState === 'build' ? this.tmpColor.setHex(0xffcf54) : this.curPrimary);
      this.boothLedMat.opacity = clamp(0.32 + t.bass * 0.45, 0.28, 0.9);
    }

    // Physically rotate the 16 DJM-A9 + 2 FX rotary knobs during live playback/FX!
    this.mixerKnobs.forEach((k, idx) => {
      let targetRot = k.baseRot;
      if (k.row === 3 && t.sweep) targetRot += Math.sin(sec * 3.5 + k.ch) * 1.1;
      else if (k.row === 3 && t.glassDown) targetRot += (t.glassX - 0.5) * 1.6;
      else if (k.row === 1 && t.singIt) targetRot += 0.55;
      else if (t.playing && this.handLeftKnobIdx === idx) targetRot += Math.sin(sec * 4.2) * 0.75;
      else if (t.playing && k.row === 3) targetRot += Math.sin(sec * 0.7 + k.ch * 1.3) * 0.16;
      k.curRot += (targetRot - k.curRot) * Math.min(1, dt * 8);
      k.group.rotation.y = k.curRot;
    });

    for (let ch = 0; ch < 4; ch += 1) {
      const val = clamp(t.channelGains[ch] / 1.35, 0, 1);
      const cap = this.faderCapMeshes[ch];
      if (cap) cap.position.z = 0.26 - val * 0.19;
      const meter = t.bandMeters[ch] || 0;
      const segs = this.vuSegments[ch];
      for (let s = 0; s < segs.length; s += 1) {
        segs[s].opacity = meter > (s + 0.35) / segs.length ? 0.98 : 0.12;
      }
    }
    for (let s = 0; s < this.masterVuL.length; s += 1) {
      const thr = (s + 0.35) / this.masterVuL.length;
      this.masterVuL[s].opacity = t.rms * 1.05 > thr ? 0.98 : 0.12;
      this.masterVuR[s].opacity = (t.rms * 0.98 + t.snareHit * 0.1) > thr ? 0.98 : 0.12;
    }
    if (this.crossfaderCap) {
      this.crossfaderCap.position.x = t.playing ? Math.sin(sec * 0.38) * 0.035 : 0;
    }

    Object.entries(this.padMeshes).forEach(([id, p]) => {
      const held = (id === 'echo' && t.echo) || (id === 'roll' && t.roll) || (id === 'sweep' && t.sweep);
      p.flash = Math.max(0, p.flash - dt * 3.5);
      p.mat.emissiveIntensity = held ? 1.5 : (0.34 + p.flash * 1.35);
      p.mesh.position.y = p.baseY - (held || p.flash > 0.3 ? 0.01 : 0);
    });

    // Full DJ character groove + 2-Bone Analytical Arm IK (connected shoulders -> elbows -> wrists -> hands!).
    if (this.handLeftPress.timer > 0) this.handLeftPress.timer = Math.max(0, this.handLeftPress.timer - dt);
    if (!t.playing || audioActive < 0.12) {
      this.handLeftKnobIdx = -1;
    } else if (this.showSection === 'buildup' && this.mixerKnobs.length >= 16) {
      // During musical buildups, bias DJ hand onto filter/EQ color knobs (row 3: indices 3, 7, 11, 15).
      if (t.time > this.handLeftKnobUntil || this.handLeftKnobIdx < 0) {
        this.handLeftKnobIdx = 3 + 4 * Math.floor(Math.random() * 4);
        this.handLeftKnobUntil = t.time + 1800 + Math.random() * 1400;
      }
    } else if (t.time > this.handLeftKnobUntil && this.mixerKnobs.length >= 16) {
      this.handLeftKnobIdx = Math.random() < 0.42 ? Math.floor(Math.random() * 12) : -1;
      this.handLeftKnobUntil = t.time + 2200 + Math.random() * 2400;
    }

    if (this.djTorso) {
      const grooveActive = t.playing ? 1 : 0.2;
      const swayRate = (t.bpm || 100) / 60;
      // Lock torso height firmly at y = 0.88 (ZERO vertical bounce!).
      this.djTorso.position.y = 0.88;
      const targetRoll = Math.sin(sec * 0.85) * 0.028 * grooveActive;
      const targetYaw = (this.handLeftPress.timer > 0 || this.handLeftKnobIdx >= 0)
        ? 0.07
        : (t.glassDown ? -0.07 : Math.sin(sec * 0.35) * 0.04 * grooveActive);
      const targetLean = (t.singIt || t.dropState === 'wait') ? -0.06 : -0.15;
      this.djCurRoll += (targetRoll - this.djCurRoll) * Math.min(1, dt * 3);
      this.djCurYaw += (targetYaw - this.djCurYaw) * Math.min(1, dt * 3.5);
      this.djCurLean += (targetLean - this.djCurLean) * Math.min(1, dt * 3.5);
      this.djTorso.rotation.z = this.djCurRoll;
      this.djTorso.rotation.y = this.djCurYaw;
      this.djTorso.rotation.x = this.djCurLean;
      if (this.djHead) {
        const targetHeadX = 0.11 + Math.sin(sec * Math.min(2.0, swayRate * Math.PI * 0.45)) * 0.022 * grooveActive;
        const targetHeadY = Math.sin(sec * 0.42) * 0.11 * grooveActive;
        this.djHeadCurX += (targetHeadX - this.djHeadCurX) * Math.min(1, dt * 4);
        this.djHeadCurY += (targetHeadY - this.djHeadCurY) * Math.min(1, dt * 4);
        this.djHead.rotation.x = this.djHeadCurX;
        this.djHead.rotation.y = this.djHeadCurY;
        this.djHead.rotation.z = -this.djCurRoll * 0.5;
      }
      this.djChar.updateMatrixWorld(true);
    }

    if (this.ikArmL && this.ikArmR && this.djShoulderL && this.djShoulderR) {
      this.djShoulderL.getWorldPosition(this._ikShL);
      this.djShoulderR.getWorldPosition(this._ikShR);

      const knobPos = (this.handLeftKnobIdx >= 0 && this.mixerKnobs[this.handLeftKnobIdx])
        ? this.boothGroup.localToWorld(this.mixerKnobs[this.handLeftKnobIdx].group.position.clone())
        : null;

      // Left wrist target: rests neatly on jog rim (never blocking 1 ECHO / A KICK / D SNR pads!).
      let lEulerX = -0.06;
      let lEulerZ = 0;
      if (t.singIt) {
        this._ikTgtL.set(-0.56, 1.72 + Math.sin(sec * 3.5) * 0.04, -0.82);
        lEulerX = 0.92; lEulerZ = -0.18;
      } else if (this.handLeftPress.timer > 0) {
        const wp = this.boothGroup.localToWorld(new THREE.Vector3(this.handLeftPress.x, 0.11, this.handLeftPress.z + 0.03));
        this._ikTgtL.copy(wp);
        lEulerX = -0.16;
      } else if (knobPos && t.playing) {
        this._ikTgtL.set(knobPos.x, knobPos.y + 0.065, knobPos.z + 0.045);
        lEulerX = -0.18; lEulerZ = Math.sin(sec * 4.5) * 0.12;
      } else {
        const wp = this.boothGroup.localToWorld(new THREE.Vector3(-0.62, 0.135, 0.05));
        this._ikTgtL.set(wp.x, wp.y + Math.sin(sec * 0.7) * 0.003, wp.z);
      }

      // Right wrist target: hype cheer arm on auto-drop, glass pad control, or calm rest on rim.
      let rEulerX = -0.06;
      let rEulerZ = 0;
      const nowMsDj = performance.now();
      if (t.dropState === 'wait') {
        this._ikTgtR.set(0.58, 1.74 + Math.sin(sec * 5.2) * 0.045, -0.80);
        rEulerX = 0.95; rEulerZ = 0.18;
      } else if (t.glassDown) {
        const wp = this.boothGroup.localToWorld(new THREE.Vector3(0.46 + t.glassX * 0.60, 0.115, -0.06 + t.glassY * 0.42));
        this._ikTgtR.copy(wp);
        rEulerX = -0.18;
      } else if (nowMsDj < this.autoDjHypeArmUntil) {
        this._ikTgtR.set(0.56, 1.72 + Math.sin(sec * 5.8) * 0.045, -0.78);
        rEulerX = 0.92; rEulerZ = 0.16;
      } else if (this.showSection === 'buildup' && t.playing && audioActive > 0.15) {
        const wp = this.boothGroup.localToWorld(new THREE.Vector3(0.76 + Math.sin(sec * 1.8) * 0.08, 0.145, 0.02 + Math.cos(sec * 1.3) * 0.05));
        this._ikTgtR.copy(wp);
        rEulerX = -0.14;
      } else {
        const wp = this.boothGroup.localToWorld(new THREE.Vector3(0.84, 0.13, 0.10));
        this._ikTgtR.set(wp.x, wp.y + Math.sin(sec * 0.7 + 1.4) * 0.003, wp.z);
      }

      // Smooth target lerp via persistent vectors.
      if (!this._ikCurL) this._ikCurL = this._ikTgtL.clone();
      if (!this._ikCurR) this._ikCurR = this._ikTgtR.clone();
      this._ikCurL.lerp(this._ikTgtL, Math.min(1, dt * 12));
      this._ikCurR.lerp(this._ikTgtR, Math.min(1, dt * 14));

      this._ikHandEuler.set(lEulerX, 0, lEulerZ);
      if (this.cameraMode === 'pov') {
        this.solvePovArm(this.ikArmL, this._ikPovBaseL, this._ikCurL, this._ikHandEuler);
      } else {
        this.solveArmIK(this.ikArmL, this._ikShL, this._ikCurL, this._ikHintL, this._ikHandEuler);
      }
      this._ikHandEuler.set(rEulerX, 0, rEulerZ);
      if (this.cameraMode === 'pov') {
        this.solvePovArm(this.ikArmR, this._ikPovBaseR, this._ikCurR, this._ikHandEuler);
      } else {
        this.solveArmIK(this.ikArmR, this._ikShR, this._ikCurR, this._ikHintR, this._ikHandEuler);
      }
    }

    // Tick silent LYGO TV screen feed & smoothly crossfade independent Rear vs Flanking LED screens!
    const tvSnap = this.tvFeed ? this.tvFeed.tick(performance.now()) : null;
    const layout = tvSnap && tvSnap.layout ? tvSnap.layout : 'rear-tv';
    const isActive = Boolean(tvSnap && tvSnap.active);
    const rearTarget = isActive && (layout === 'rear-tv' || layout === 'all-tv') ? 1 : 0;
    const sideTarget = isActive && (layout === 'side-tv' || layout === 'all-tv') ? 1 : 0;
    const blendStep = Math.min(1, dt * 1.5);
    this.rearTvBlend += (rearTarget - this.rearTvBlend) * blendStep;
    this.sideTvBlend += (sideTarget - this.sideTvBlend) * blendStep;
    this.tvBlend = Math.max(this.rearTvBlend, this.sideTvBlend);
    if (tvSnap) {
      this.tvState = {
        mode: tvSnap.mode,
        layout,
        active: isActive,
        channelTitle: tvSnap.channel ? tvSnap.channel.title : '',
        channelUrl: tvSnap.channel ? tvSnap.channel.url : '',
        poolSize: tvSnap.poolSize || 0,
        status: tvSnap.status || 'idle',
        muted: true
      };
    }

    // Throttled high-DPI CanvasTexture updates (Eco throttles slightly for mobile/laptops!).
    const wallThrottle = this.tvBlend > 0.02 ? (this.activeQuality === 'eco' ? 50 : 34) : (this.activeQuality === 'eco' ? 58 : 42);
    if (t.time - this.lastWallRedraw > wallThrottle) {
      this.lastWallRedraw = t.time;
      this.redrawWalls(t, pal, tvSnap);
    }
    if (t.time - this.lastScreenRedraw > 34) {
      this.lastScreenRedraw = t.time;
      this.redrawCdjScreen(this.cdjCtxL, this.cdjTexL, t, pal, false);
      this.redrawCdjScreen(this.cdjCtxR, this.cdjTexR, t, pal, true);
      this.redrawGlassPad(t, pal);
      this.redrawDjBackPanel(t, pal);
    }

    this.renderer.render(this.scene, this.camera);
  }

  getDiagnostics() {
    return {
      triangles: this.renderer.info.render.triangles,
      calls: this.renderer.info.render.calls,
      fireworksActive: this.fireworks.length,
      crowdMidCount: this.midCount,
      crowdFrontCount: this.frontFans.length,
      crowdLightCount: this.lightCount,
      maxFrontJumpY: Number(this.lastMaxFrontJumpY.toFixed(4)),
      avgFrontJumpY: Number(this.lastAvgFrontJumpY.toFixed(4)),
      maxMidJumpY: Number(this.lastMaxMidJumpY.toFixed(4)),
      midHandsUpRatio: Number(this.midHandsUpRatio.toFixed(3)),
      crowdBeatImpulse: Number(this.crowdBeatImpulse.toFixed(3)),
      frontArmsCrossedCount: this.lastFrontArmsCrossed,
      cameraFov: this.camera.fov,
      cameraMode: this.cameraMode,
      cameraPos: [
        Number(this.camera.position.x.toFixed(3)),
        Number(this.camera.position.y.toFixed(3)),
        Number(this.camera.position.z.toFixed(3))
      ],
      djTorsoY: this.djTorso ? this.djTorso.position.y : null,
      dancersLoaded: this.dancersLoaded,
      dancerClips: this.dancerClips,
      speakerWallCount: this.flankingWallSpeakers.length,
      stageSpeakerCones: this.speakerCones.length,
      djBackVisualizerReady: Boolean(this.djBackTex),
      wallVisualizerId: (WALL_VISUALIZERS[this.wallVisIdx] || WALL_VISUALIZERS[0]).id,
      wallVisualizerName: (WALL_VISUALIZERS[this.wallVisIdx] || WALL_VISUALIZERS[0]).name,
      wallVisualizerCount: WALL_VISUALIZERS.length,
      moonPhase: Number(this.moonPhase.toFixed(4)),
      moonVisibility: Number(this.moonVisibility.toFixed(3)),
      moonCycleSeconds: MOON_CYCLE_SECONDS,
      dancerRiserCoords: this.dancerRisers.map((r) => [r.x, r.z]),
      tvMode: this.tvState.mode,
      tvLayout: this.tvState.layout,
      tvActive: this.tvState.active,
      tvBlend: Number(this.tvBlend.toFixed(3)),
      rearTvBlend: Number(this.rearTvBlend.toFixed(3)),
      sideTvBlend: Number(this.sideTvBlend.toFixed(3)),
      tvChannelTitle: this.tvState.channelTitle,
      tvChannelUrl: this.tvState.channelUrl,
      tvPoolSize: this.tvState.poolSize,
      tvStatus: this.tvState.status,
      tvMuted: this.tvState.muted,
      ribbonTickerReady: Boolean(this.ribbonTex),
      qualityMode: this.activeQuality,
      laserPower: Number(this.laserPower.toFixed(3)),
      showStyle: this.showStyle,
      showSection: this.showSection,
      lightingCue: this.lightingCue,
      autoDropCount: this.autoDropCount,
      djHypeArmActive: performance.now() < this.autoDjHypeArmUntil,
      stageFloorPools: this.stageFloorPools.length,
      stageGroundHazeVisible: this.stageGroundHaze.filter((h) => h.mesh.visible).length,
      bandLoaded: this.bandLoaded,
      bandInstrumentsLoaded: this.bandInstrumentsLoaded,
      bandDrumKickPulse: Number(this.bandDrumKickPulse.toFixed(3)),
      bandDrumSnarePulse: Number(this.bandDrumSnarePulse.toFixed(3)),
      bandCymbalTilt: Number(Math.abs(this.bandCymbalTilt).toFixed(4)),
      bandSingerMouthOpen: Number(this.bandSingerMouthOpen.toFixed(3)),
      bandDrummerClip: this.bandDrummer ? this.bandDrummer.curClip : null,
      bandDrummerHipsY: Number(this.bandDrummerHipsY.toFixed(3)),
      bandDrummerTimeScale: Number(this.bandDrummerTimeScale.toFixed(3)),
      bandGuitarClip: this.bandGuitarist ? this.bandGuitarist.curClip : null,
      bandGuitarYawStepDeg: Number(this.bandGuitaristMaxYawStepDeg.toFixed(2)),
      bandSingerMode: this.bandSinger ? this.bandSinger.mode : null,
      bandSingerArmStepDeg: Number(this.bandSingerMaxArmDeltaDeg.toFixed(2)),
      bandThroneReady: Boolean(this.bandThroneGroup),
      rearScreenPos: this.rearScreenPos
    };
  }
}
