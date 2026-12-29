/* Excavationpro Studio v2.2.0 — Live DJ Stage 3D Venue (Three.js)
   First-person festival DJ POV looking out over an 80,000-person stadium,
   twilight skyline, flanking reactive LED walls, animated subwoofer stacks,
   3-tier crowd + phone-light galaxy, flags/totems, volumetric lasers, flame towers,
   CO2 cryo jets, sky fireworks, confetti, detailed 3D CDJ/mixer/XY glass booth,
   articulated first-person hands, and raycasted booth controls. */

import * as THREE from './vendor/three/three.module.min.js';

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

function createWindowTexture(seed = 1) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#070912';
  ctx.fillRect(0, 0, c.width, c.height);
  const rand = seededRand(seed);
  for (let y = 8; y < 248; y += 8) {
    for (let x = 6; x < 122; x += 8) {
      if (rand() > 0.56) {
        const warm = rand() > 0.25;
        ctx.fillStyle = warm
          ? `rgba(255, ${185 + Math.floor(rand() * 55)}, ${115 + Math.floor(rand() * 65)}, ${0.45 + rand() * 0.5})`
          : `rgba(130, 215, 255, ${0.4 + rand() * 0.4})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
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

function createMaleSilhouetteGeo() {
  const t = createMaleTorsoGeo(8);
  const h = new THREE.SphereGeometry(0.112, 7, 5);
  h.scale(0.92, 1.1, 0.96);
  h.translate(0, 0.77, 0);
  const m = mergeNonIndexedGeos([t, h]);
  t.dispose(); h.dispose();
  return m;
}

function createFemaleSilhouetteGeo() {
  const t = createFemaleTorsoGeo(8);
  const h = new THREE.SphereGeometry(0.105, 7, 5);
  h.scale(0.90, 1.08, 0.95);
  h.translate(0, 0.74, 0);
  // Subtle long flowing hair silhouette behind shoulders so male & female read distinctly across the crowd!
  const hairBack = new THREE.CylinderGeometry(0.11, 0.155, 0.32, 6);
  hairBack.scale(1.08, 1.0, 0.58);
  hairBack.translate(0, 0.62, -0.055);
  const m = mergeNonIndexedGeos([t, h, hairBack]);
  t.dispose(); h.dispose(); hairBack.dispose();
  return m;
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

    // Camera look / zoom state.
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.baseFov = 62;
    this.targetFov = 62;

    // Interactive targets for raycasting.
    this.interactables = [];
    this.padMeshes = {};
    this.faderCapMeshes = [];
    this.vuSegments = [];
    this.speakerCones = [];
    this.laserBeams = [];
    this.flameGroups = [];
    this.co2Columns = [];
    this.flags = [];
    this.frontFans = [];
    this.fireworks = [];
    this.confetti = null;
    this.confettiData = [];
    this.lastWallRedraw = 0;
    this.lastScreenRedraw = 0;
    this.lastFireworkAt = 0;
    this.lastDropSeen = null;
    this.handLeftPress = { x: -0.5, z: -1.16, timer: 0 };
    this.handRightTarget = { x: 0.56, y: 1.07, z: -1.14 };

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
    this.camera.position.set(0, 1.84, 0.22);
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

    this.buildSkyAndCity();
    this.buildStadiumAndWalls();
    this.buildSpeakers();
    this.buildCrowd();
    this.buildLasers();
    this.buildPyroAndFX();
    this.buildBoothAndHands();
  }

  buildSkyAndCity() {
    // Rich dusk-to-night gradient dome with layered sunset cloud bands.
    const skyGeo = new THREE.SphereGeometry(210, 32, 20);
    this.skyUniforms = {
      uTop: { value: this.curSkyTop.clone() },
      uMid: { value: this.curSkyMid.clone() },
      uHor: { value: this.curSkyHor.clone() },
      uGlow: { value: 0.2 },
      uTime: { value: 0 }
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
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHor * 1.18, uMid, smoothstep(0.0, 0.34, h));
          col = mix(col, uTop, smoothstep(0.26, 0.80, h));
          float sunsetBand = exp(-pow((h - 0.095) * 5.8, 2.0));
          col += mix(uHor, vec3(1.0, 0.56, 0.24), 0.52) * sunsetBand * (0.72 + uGlow * 0.38);
          // Procedural sunset cloud wisps above the city skyline.
          float cx = atan(dir.x, -dir.z);
          float cloudA = sin(cx * 5.5 + uTime * 0.03) * 0.5 + 0.5;
          float cloudB = cos(cx * 11.0 - h * 26.0 + uTime * 0.02) * 0.5 + 0.5;
          float cloudBand = exp(-pow((h - 0.16) * 9.5, 2.0)) * smoothstep(0.32, 0.85, cloudA * cloudB);
          col += mix(vec3(1.0, 0.45, 0.32), uHor, 0.4) * cloudBand * 0.46;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Distant twilight stars.
    const starCount = 480;
    const starPos = new Float32Array(starCount * 3);
    const rand = seededRand(101);
    for (let i = 0; i < starCount; i += 1) {
      const th = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.42;
      const r = 185;
      starPos[i * 3] = Math.cos(th) * Math.cos(phi) * r;
      starPos[i * 3 + 1] = 28 + Math.sin(phi) * r * 0.75;
      starPos[i * 3 + 2] = Math.sin(th) * Math.cos(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, transparent: true, opacity: 0.72, depthWrite: false });
    this.scene.add(new THREE.Points(starGeo, starMat));

    // City skyline silhouettes framing the horizon.
    const winTex = createWindowTexture(77);
    const bldgMat = new THREE.MeshStandardMaterial({
      color: 0x101122,
      emissive: 0xffffff,
      emissiveMap: winTex,
      emissiveIntensity: 0.52,
      roughness: 0.85,
      metalness: 0.25
    });
    const cityGroup = new THREE.Group();
    const cRand = seededRand(2026);
    for (let i = 0; i < 42; i += 1) {
      const spread = (i / 41 - 0.5) * 185;
      const dist = -108 - cRand() * 32;
      const bw = 5 + cRand() * 9;
      const isCenter = Math.abs(spread) < 26;
      const bh = isCenter ? 13 + cRand() * 19 : 7 + cRand() * 15;
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw * 0.85), bldgMat);
      m.position.set(spread, bh * 0.5 - 2, dist);
      cityGroup.add(m);
    }
    this.scene.add(cityGroup);

    // Distant warm sunset floor haze ring / stadium field.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 220),
      new THREE.MeshStandardMaterial({ color: 0x0b0e18, roughness: 0.92, metalness: 0.1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -1.8, -58);
    this.scene.add(ground);
  }

  buildStadiumAndWalls() {
    // Curved rear stadium stands bowl.
    const standMat = new THREE.MeshStandardMaterial({ color: 0x121524, roughness: 0.88, metalness: 0.12 });
    for (let tier = 0; tier < 4; tier += 1) {
      const arc = new THREE.Mesh(
        new THREE.CylinderGeometry(58 + tier * 5.2, 56 + tier * 5.2, 2.8, 36, 1, true, Math.PI * 0.56, Math.PI * 0.88),
        standMat
      );
      arc.scale.z = 0.82;
      arc.position.set(0, 1.2 + tier * 2.5, -24);
      arc.material = standMat.clone();
      arc.material.side = THREE.DoubleSide;
      this.scene.add(arc);
    }

    // Truss towers across the field.
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x202736, metalness: 0.72, roughness: 0.35 });
    const towerCoords = [[-22, -32], [22, -32], [-34, -56], [34, -56], [-12, -52], [12, -52]];
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff0c9 });
    towerCoords.forEach(([x, z]) => {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.95, 16, 0.95), trussMat);
      t.position.set(x, 6.2, z);
      this.scene.add(t);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.7), lampMat);
      lamp.position.set(x, 14.3, z);
      this.scene.add(lamp);
    });

    // Giant flanking LED Video Walls (live dynamic CanvasTexture!).
    this.wallCanvas = document.createElement('canvas');
    this.wallCanvas.width = 512;
    this.wallCanvas.height = 512;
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
      wallGroup.add(bezel, screen);
      this.scene.add(wallGroup);
    });

    // Overhead lighting gantry rim behind DJ.
    const gantry = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 0.45), trussMat);
    gantry.position.set(0, 11.8, -11.0);
    this.scene.add(gantry);
  }

  buildSpeakers() {
    // Line-array subwoofer stacks pulled outward & back so the crowd stays wide open!
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x0f131b, roughness: 0.5, metalness: 0.52 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x62708a, roughness: 0.25, metalness: 0.88 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x222938, roughness: 0.4, metalness: 0.4 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.3, metalness: 0.65 });

    [-1, 1].forEach((side) => {
      const stack = new THREE.Group();
      stack.position.set(side * 3.55, 0.12, -3.25);
      stack.rotation.y = side * -0.44;
      stack.scale.setScalar(0.82);
      const stripMat = new THREE.MeshBasicMaterial({ color: side < 0 ? 0x2be8ff : 0xffcf5c, transparent: true, opacity: 0.65 });
      for (let row = 0; row < 3; row += 1) {
        const y = row * 0.72;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.66, 0.68), cabMat);
        cab.position.y = y;
        stack.add(cab);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.56, 0.04), stripMat);
        strip.position.set(-side * 0.45, y, 0.34);
        stack.add(strip);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 12, 26), ringMat);
        rim.position.set(0, y, 0.35);
        stack.add(rim);
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.06, 0.09, 24), coneMat);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(0, y, 0.32);
        const dustCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), capMat);
        dustCap.position.set(0, 0.04, 0);
        cone.add(dustCap);
        stack.add(cone);
        this.speakerCones.push(cone);
      }
      this.scene.add(stack);
    });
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
    const forearmGeo = new THREE.CapsuleGeometry(0.029, 0.20, 4, 8);
    forearmGeo.translate(0, -0.11, 0);
    const handGeo = new THREE.SphereGeometry(0.033, 8, 6);
    handGeo.scale(0.9, 1.15, 0.72);
    const glassGeo = new THREE.BoxGeometry(0.135, 0.034, 0.025);
    const noseGeo = new THREE.ConeGeometry(0.015, 0.034, 5);
    noseGeo.rotateX(Math.PI / 2);

    const lighterBodyMat = new THREE.MeshStandardMaterial({ color: 0xc5ccd8, metalness: 0.85, roughness: 0.25 });
    const lighterOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7b1f, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    const lighterInnerMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x10131d, roughness: 0.12, metalness: 0.9 });

    // Tier 1: ~80 sculpted male & female front-row fans facing the DJ (+Z).
    const frontCount = 78;
    for (let i = 0; i < frontCount; i += 1) {
      const row = i < 39 ? 0 : 1;
      const idx = i % 39;
      const x = ((idx / 38) - 0.5) * 14.8 + (rand() - 0.5) * 0.25;
      const z = -3.65 - row * 1.05 - rand() * 0.55;
      const isFemale = (i % 2 === 1) ? (rand() > 0.18) : (rand() < 0.18);
      const heightScale = isFemale ? (0.91 + rand() * 0.09) : (0.98 + rand() * 0.11);

      const g = new THREE.Group();
      const sCol = isFemale
        ? femaleWardrobe[Math.floor(rand() * femaleWardrobe.length)]
        : maleWardrobe[Math.floor(rand() * maleWardrobe.length)];
      const skCol = skinColors[Math.floor(rand() * skinColors.length)];
      const hCol = hairColors[Math.floor(rand() * hairColors.length)];
      const clothMat = new THREE.MeshStandardMaterial({ color: sCol, roughness: 0.72, metalness: isFemale ? 0.12 : 0.04 });
      const skinMat = new THREE.MeshStandardMaterial({ color: skCol, roughness: 0.62 });
      const hairMat = new THREE.MeshStandardMaterial({ color: hCol, roughness: 0.88 });

      // Sculpted torso (male broad-shouldered vs female cinched waist/hips).
      const torso = new THREE.Mesh(isFemale ? femaleTorsoGeo : maleTorsoGeo, clothMat);
      g.add(torso);

      // Head group (independent subtle nod/turn to the beat!).
      const headGroup = new THREE.Group();
      headGroup.position.set(0, isFemale ? 0.74 : 0.77, 0.01);
      const head = new THREE.Mesh(headGeo, skinMat);
      headGroup.add(head);

      const nose = new THREE.Mesh(noseGeo, skinMat);
      nose.position.set(0, -0.01, 0.105);
      headGroup.add(nose);
      if (rand() > 0.45) {
        const shades = new THREE.Mesh(glassGeo, glassMat);
        shades.position.set(0, 0.018, 0.098);
        headGroup.add(shades);
      }

      // Gender-distinct sculpted hairstyles & hats!
      const style = Math.floor(rand() * 4);
      if (isFemale) {
        // Hair crown + distinct flowing styles.
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.114, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
        crown.scale.set(0.95, 1.08, 1.02);
        crown.position.set(0, 0.015, -0.012);
        headGroup.add(crown);
        if (style === 0) {
          // Long flowing hair draping down back & shoulders.
          const back = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.15, 0.36, 10), hairMat);
          back.scale.set(1.1, 1.0, 0.56);
          back.position.set(0, -0.14, -0.06);
          const sideL = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.24, 4, 6), hairMat);
          sideL.position.set(-0.095, -0.11, 0.01);
          const sideR = sideL.clone(); sideR.position.x = 0.095;
          headGroup.add(back, sideL, sideR);
        } else if (style === 1) {
          // High ponytail.
          const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.24, 4, 7), hairMat);
          tail.position.set(0, -0.03, -0.13);
          tail.rotation.x = 0.42;
          headGroup.add(tail);
        } else if (style === 2) {
          // Twin festival buns.
          const bL = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 7), hairMat);
          bL.position.set(-0.088, 0.095, -0.025);
          const bR = bL.clone(); bR.position.x = 0.088;
          headGroup.add(bL, bR);
        } else {
          // Sleek shoulder bob.
          const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.132, 0.20, 10), hairMat);
          bob.scale.set(1.04, 1.0, 0.88);
          bob.position.set(0, -0.055, -0.035);
          headGroup.add(bob);
        }
      } else {
        if (style === 0) {
          // Short textured fade / crop.
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
          cap.scale.set(0.93, 1.06, 0.98);
          cap.position.set(0, 0.024, -0.008);
          headGroup.add(cap);
        } else if (style === 1) {
          // Baseball cap with curved brim facing DJ.
          const hatMat = new THREE.MeshStandardMaterial({ color: hatColors[Math.floor(rand() * hatColors.length)], roughness: 0.78 });
          const dome = new THREE.Mesh(new THREE.SphereGeometry(0.116, 11, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
          dome.position.set(0, 0.022, -0.006);
          const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9), hatMat);
          brim.position.set(0, 0.032, 0.095);
          brim.rotation.x = 0.12;
          headGroup.add(dome, brim);
        } else if (style === 2) {
          // Knit beanie.
          const bMat = new THREE.MeshStandardMaterial({ color: hatColors[Math.floor(rand() * hatColors.length)], roughness: 0.95 });
          const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), bMat);
          beanie.scale.set(0.96, 1.12, 0.98);
          beanie.position.set(0, 0.03, -0.008);
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 14), bMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.set(0, 0.04, 0);
          headGroup.add(beanie, cuff);
        } else {
          // Curly textured top.
          const top = new THREE.Mesh(new THREE.SphereGeometry(0.118, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
          top.scale.set(0.98, 1.24, 1.0);
          top.position.set(0, 0.034, -0.005);
          headGroup.add(top);
        }
      }
      g.add(headGroup);

      // Articulated 2-segment arms (shoulder pivot -> upper -> elbow -> forearm -> hand!).
      const shoulderX = isFemale ? 0.165 : 0.215;
      const shoulderY = isFemale ? 0.495 : 0.525;
      const makeRigArm = (side) => {
        const sh = new THREE.Group();
        sh.position.set(side * shoulderX, shoulderY, 0.01);
        const upper = new THREE.Mesh(upperArmGeo, clothMat);
        const el = new THREE.Group();
        el.position.set(0, -0.25, 0);
        const fore = new THREE.Mesh(forearmGeo, skinMat);
        const hand = new THREE.Mesh(handGeo, skinMat);
        hand.position.set(0, -0.23, 0);
        el.add(fore, hand);
        sh.add(upper, el);
        g.add(sh);
        return { sh, el, hand };
      };
      const armL = makeRigArm(-1);
      const armR = makeRigArm(1);

      // Popping flickering lighter on right hand for ~42% of front-row fans!
      let lighter = null;
      if (rand() < 0.42) {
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
      }

      const baseY = -0.34 + row * 0.06 + (rand() - 0.5) * 0.12;
      g.scale.setScalar(heightScale);
      g.position.set(x, baseY, z);
      g.rotation.y = (rand() - 0.5) * 0.28 + Math.atan2(-x, -z) * 0.25;
      this.scene.add(g);

      this.frontFans.push({
        group: g, headGroup, armL, armR, lighter, isFemale,
        baseY, baseRotY: g.rotation.y, x, z,
        phase: rand() * Math.PI * 2,
        waveSeed: rand(),
        swayAmp: 0.055 + rand() * 0.055,
        armBias: rand(),
        currentJump: 0,
        armRaiseL: 0,
        armRaiseR: 0
      });
    }

    // Tier 2: Dual Sculpted Male & Female Mid-Field Instanced Crowds (~2,000 fans)!
    const mult = this.density === 'ultra' ? 1.3 : (this.density === 'medium' ? 0.6 : 1.0);
    this.midMaleCount = Math.round(1000 * mult);
    this.midFemaleCount = Math.round(1000 * mult);
    this.midCount = this.midMaleCount + this.midFemaleCount;
    const midMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.08 });
    this.midMaleCrowd = new THREE.InstancedMesh(createMaleSilhouetteGeo(), midMat, this.midMaleCount);
    this.midFemaleCrowd = new THREE.InstancedMesh(createFemaleSilhouetteGeo(), midMat, this.midFemaleCount);
    this.midMaleCrowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.midFemaleCrowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.midMaleData = [];
    this.midFemaleData = [];

    const seedMidMesh = (mesh, dataArr, count, palette) => {
      for (let i = 0; i < count; i += 1) {
        const z = -5.4 - Math.pow(rand(), 0.76) * 37;
        const halfSpan = 9.5 + Math.abs(z) * 0.72;
        const x = (rand() * 2 - 1) * halfSpan;
        const dist = Math.hypot(x, z);
        const y = -0.62 + (rand() - 0.5) * 0.14;
        dataArr.push({ x, y, z, dist, phase: rand() * Math.PI * 2, scale: 0.86 + rand() * 0.28, sway: 0.05 + rand() * 0.05 });
        const depthFade = clamp(1 - Math.abs(z) / 56, 0.30, 0.82);
        this.tmpColor.setHex(palette[Math.floor(rand() * palette.length)]).multiplyScalar(depthFade * 0.85);
        mesh.setColorAt(i, this.tmpColor);
        this.dummy.position.set(x, y, z);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.instanceColor.needsUpdate = true;
      this.scene.add(mesh);
    };
    seedMidMesh(this.midMaleCrowd, this.midMaleData, this.midMaleCount, maleWardrobe.concat(midColors.slice(0, 4)));
    seedMidMesh(this.midFemaleCrowd, this.midFemaleData, this.midFemaleCount, femaleWardrobe.concat(midColors.slice(4, 8)));

    // Dedicated Mid-Field Popping Warm Lighters layer (randomly twinkle & sway during R&B/chill!).
    this.lighterPointCount = Math.round(420 * mult);
    const lPos = new Float32Array(this.lighterPointCount * 3);
    const lCol = new Float32Array(this.lighterPointCount * 3);
    this.lighterMeta = [];
    for (let i = 0; i < this.lighterPointCount; i += 1) {
      const z = -6.0 - Math.pow(rand(), 0.78) * 35;
      const x = (rand() * 2 - 1) * (8.5 + Math.abs(z) * 0.7);
      const y = 0.28 + rand() * 0.24;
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

    // Tier 3: Distant stadium sea & twinkling phone-flashlight galaxy!
    this.lightCount = Math.round(4200 * mult);
    const lightPos = new Float32Array(this.lightCount * 3);
    const lightColors = new Float32Array(this.lightCount * 3);
    this.lightSeeds = new Float32Array(this.lightCount);
    for (let i = 0; i < this.lightCount; i += 1) {
      const inStands = rand() > 0.62;
      let x, y, z;
      if (inStands) {
        const ang = (rand() - 0.5) * Math.PI * 0.85;
        const rad = 52 + rand() * 14;
        x = Math.sin(ang) * rad;
        z = -24 - Math.cos(ang) * rad * 0.74;
        y = 1.0 + ((rad - 52) / 14) * 10.5 + rand() * 0.6;
      } else {
        z = -9 - rand() * 44;
        const halfSpan = 12 + Math.abs(z) * 0.76;
        x = (rand() * 2 - 1) * halfSpan;
        y = 0.25 + rand() * 0.55;
      }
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
      size: 0.58,
      map: createGlowDotTexture(),
      transparent: true,
      opacity: 0.34,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.crowdColorPoints = new THREE.Points(seaGeo, this.phoneBaseMat);
    this.scene.add(this.crowdColorPoints);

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

    // Festival flags & totems waving above the crowd (clean music/brand banners only).
    const poleMat = new THREE.MeshBasicMaterial({ color: 0x333c4d });
    for (let i = 0; i < 12; i += 1) {
      const x = ((i / 11) - 0.5) * 34 + (rand() - 0.5) * 2.2;
      const z = -12.8 - rand() * 19;
      const h = 3.0 + rand() * 1.9;
      const fg = new THREE.Group();
      fg.position.set(x, -0.35, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, h, 5), poleMat);
      pole.position.y = h * 0.5;
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.22, 0.76),
        new THREE.MeshBasicMaterial({ map: createFlagTexture(i), side: THREE.DoubleSide })
      );
      flag.position.set(0.61, h - 0.44, 0);
      fg.add(pole, flag);
      this.scene.add(fg);
      this.flags.push({ group: fg, phase: rand() * Math.PI * 2 });
    }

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
    for (let i = 0; i < 16; i += 1) {
      const side = i < 8 ? -1 : 1;
      const idx = i % 8;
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
      mesh.position.set(side * (3.5 + idx * 1.9), 11.8, -11.0);
      this.scene.add(mesh);
      this.laserBeams.push({ mesh, mat, side, idx, baseX: side * (0.14 + idx * 0.08) });
    }
  }

  buildPyroAndFX() {
    const glowTex = createGlowDotTexture();
    // Twin flame towers (FIRE) positioned vividly inside camera frame!
    [-5.8, 5.8].forEach((x) => {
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

    // CO2 cryo columns.
    [-4.2, 0, 4.2].forEach((x) => {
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

  spawnFireworkBurst(x = (Math.random() - 0.5) * 44, y = 21 + Math.random() * 14, z = -60 - Math.random() * 20) {
    const count = 90;
    const pos = new Float32Array(count * 3);
    const vel = [];
    const palette = [0x38e8ff, 0xff5fd8, 0xffd15c, 0x68ffbe, 0xff824c];
    const color = palette[Math.floor(Math.random() * palette.length)];
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const sp = 5.5 + Math.random() * 9.5;
      vel.push(Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size: 1.5,
      map: this.fireworkTex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.fireworks.push({ pts, geo, mat, vel, age: 0, life: 1.55 });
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
    const booth = new THREE.Group();
    booth.position.set(0, 0, 0);
    this.scene.add(booth);

    // Booth console desk with brushed anodized metal texture & deck seams.
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(2.85, 0.16, 1.08),
      new THREE.MeshStandardMaterial({ map: createConsoleTexture(), roughness: 0.38, metalness: 0.65 })
    );
    desk.position.set(0, 0.96, -1.24);
    desk.rotation.x = 0.18;
    booth.add(desk);

    // Left CDJ deck + detailed spinning vinyl/CDJ jog platter.
    const jogGroup = new THREE.Group();
    jogGroup.position.set(-0.62, 1.06, -1.26);
    jogGroup.rotation.x = 0.18;
    const jogBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.2, 0.045, 32),
      new THREE.MeshStandardMaterial({ map: createJogTexture(), roughness: 0.25, metalness: 0.78 })
    );
    const jogRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.011, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0x2be8ff })
    );
    jogRing.rotation.x = Math.PI / 2;
    jogRing.position.y = 0.026;
    const jogMark = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.095), new THREE.MeshBasicMaterial({ color: 0xffd15c }));
    jogMark.position.set(0, 0.03, -0.11);
    jogBase.userData = { control: 'jog' };
    this.interactables.push(jogBase);
    jogGroup.add(jogBase, jogRing, jogMark);
    booth.add(jogGroup);
    this.jogGroup = jogGroup;
    this.jogRingMat = jogRing.material;

    // Backlit circular PLAY & CUE hardware buttons neatly beside the left pad bank.
    const playCueDefs = [
      { x: -1.12, z: -0.89, col: 0x29f58f },
      { x: -1.12, z: -1.01, col: 0xffb338 }
    ];
    playCueDefs.forEach((b) => {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.042, 0.02, 18),
        new THREE.MeshStandardMaterial({ color: b.col, emissive: b.col, emissiveIntensity: 0.55, roughness: 0.3 })
      );
      btn.position.set(b.x, 1.052 + (-b.z - 1.24) * 0.18, b.z);
      btn.rotation.x = 0.18;
      booth.add(btn);
    });

    // Live left & right CDJ waveform screens.
    this.cdjCanvasL = document.createElement('canvas'); this.cdjCanvasL.width = 256; this.cdjCanvasL.height = 112;
    this.cdjCtxL = this.cdjCanvasL.getContext('2d');
    this.cdjTexL = new THREE.CanvasTexture(this.cdjCanvasL);
    this.cdjTexL.colorSpace = THREE.SRGBColorSpace;
    const screenL = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.25),
      new THREE.MeshBasicMaterial({ map: this.cdjTexL, toneMapped: false })
    );
    screenL.position.set(-0.58, 1.24, -1.56);
    screenL.rotation.x = -0.35;
    booth.add(screenL);

    this.cdjCanvasR = document.createElement('canvas'); this.cdjCanvasR.width = 256; this.cdjCanvasR.height = 112;
    this.cdjCtxR = this.cdjCanvasR.getContext('2d');
    this.cdjTexR = new THREE.CanvasTexture(this.cdjCanvasR);
    this.cdjTexR.colorSpace = THREE.SRGBColorSpace;
    const screenR = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.25),
      new THREE.MeshBasicMaterial({ map: this.cdjTexR, toneMapped: false })
    );
    screenR.position.set(0.58, 1.24, -1.56);
    screenR.rotation.x = -0.35;
    booth.add(screenR);

    // Subtle bezels behind screens.
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x090c11, metalness: 0.7, roughness: 0.25 });
    [[-0.58], [0.58]].forEach(([x]) => {
      const bz = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, 0.04), bezelMat);
      bz.position.set(x, 1.24, -1.585);
      bz.rotation.x = -0.35;
      booth.add(bz);
    });

    // Center 4-Channel Mixer (animated faders, knobs, live LED VU bars!).
    const mixerPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.025, 0.76),
      new THREE.MeshStandardMaterial({ color: 0x161b25, roughness: 0.4, metalness: 0.65 })
    );
    mixerPlate.position.set(0, 1.055, -1.16);
    mixerPlate.rotation.x = 0.18;
    booth.add(mixerPlate);

    const knobMat = new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.35, metalness: 0.7 });
    const knobCapMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
    for (let ch = 0; ch < 4; ch += 1) {
      const cx = -0.18 + ch * 0.12;
      // Rotary EQ knobs.
      for (let k = 0; k < 3; k += 1) {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.025, 12), knobMat);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.008, 0.018), knobCapMat);
        cap.position.y = 0.014;
        knob.add(cap);
        knob.position.set(cx, 1.115 - k * 0.017, -1.42 + k * 0.088);
        knob.rotation.x = 0.18;
        booth.add(knob);
      }
      // Vertical fader track + movable cap.
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.24), new THREE.MeshBasicMaterial({ color: 0x05070a }));
      slot.position.set(cx, 1.045, -1.03);
      slot.rotation.x = 0.18;
      booth.add(slot);
      const fCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.024, 0.028),
        new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.3, metalness: 0.4 })
      );
      fCap.position.set(cx, 1.06, -1.03);
      fCap.rotation.x = 0.18;
      fCap.userData = { control: 'fader', channel: ch };
      this.interactables.push(fCap);
      booth.add(fCap);
      this.faderCapMeshes.push(fCap);

      // Multi-segment VU meter beside each fader.
      const segs = [];
      for (let s = 0; s < 6; s += 1) {
        const col = s >= 5 ? 0xff4455 : (s >= 4 ? 0xffc64b : 0x2df5a8);
        const sm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14 });
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.022), sm);
        seg.position.set(cx + 0.036, 1.032 + s * 0.0065, -0.94 - s * 0.035);
        seg.rotation.x = 0.18;
        booth.add(seg);
        segs.push(sm);
      }
      this.vuSegments.push(segs);
    }

    // Left Performance FX & Pyro Pads (3D tactile glowing labeled buttons!).
    const padDefs = [
      { id: 'echo', label: '1 ECHO', x: -0.82, z: -1.03, color: 0x38e8ff, w: 0.13 },
      { id: 'roll', label: '2 ROLL', x: -0.66, z: -1.03, color: 0xffc44d, w: 0.13 },
      { id: 'sweep', label: '3 SWP', x: -0.50, z: -1.03, color: 0xc278ff, w: 0.13 },
      { id: 'kick', label: 'A KICK', x: -0.86, z: -0.89, color: 0xe4ae61, w: 0.105 },
      { id: 'snare', label: 'D SNR', x: -0.73, z: -0.89, color: 0x61d5ce, w: 0.105 },
      { id: 'crowd', label: 'F CRWD', x: -0.60, z: -0.89, color: 0xff8f70, w: 0.105 },
      { id: 'hey', label: 'G HEY', x: -0.47, z: -0.89, color: 0xffd15c, w: 0.105 },
      { id: 'co2', label: 'Q CO2', x: -0.98, z: -1.18, color: 0x99f0ff, w: 0.12 },
      { id: 'fire', label: 'E FIRE', x: -0.98, z: -1.08, color: 0xff6229, w: 0.12 }
    ];
    padDefs.forEach((pd) => {
      const labelTex = createPadLabelTexture(pd.label, pd.color);
      const sideMat = new THREE.MeshStandardMaterial({
        color: pd.color, emissive: pd.color, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.25
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: labelTex, emissiveMap: labelTex, emissive: pd.color, emissiveIntensity: 0.38, roughness: 0.28, metalness: 0.2
      });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(pd.w, 0.028, 0.095),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
      );
      const yOffset = (-pd.z - 1.24) * 0.18;
      mesh.position.set(pd.x, 1.052 + yOffset, pd.z);
      mesh.rotation.x = 0.18;
      mesh.userData = { control: 'pad', id: pd.id };
      this.interactables.push(mesh);
      booth.add(mesh);
      this.padMeshes[pd.id] = { mesh, mat: topMat, baseY: mesh.position.y, flash: 0 };
    });

    // Right XY Glass Touch Pad (animated glowing CanvasTexture!).
    this.glassCanvas = document.createElement('canvas'); this.glassCanvas.width = 256; this.glassCanvas.height = 256;
    this.glassCtx = this.glassCanvas.getContext('2d');
    this.glassTex = new THREE.CanvasTexture(this.glassCanvas);
    this.glassTex.colorSpace = THREE.SRGBColorSpace;
    const glassPad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.50),
      new THREE.MeshBasicMaterial({ map: this.glassTex, toneMapped: false })
    );
    glassPad.rotation.x = -Math.PI / 2 + 0.18;
    glassPad.position.set(0.60, 1.045, -1.10);
    glassPad.userData = { control: 'glass' };
    this.interactables.push(glassPad);
    booth.add(glassPad);
    this.glassPadMesh = glassPad;

    // Props: festival water bottle (left) & headphones (right) for grounded realism!
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.052, 0.22, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e607a, emissive: 0x17485c, emissiveIntensity: 0.4, roughness: 0.25 })
    );
    bottle.position.set(-1.18, 1.15, -1.25);
    booth.add(bottle);

    const hpMat = new THREE.MeshStandardMaterial({ color: 0x1f242e, roughness: 0.4, metalness: 0.65 });
    const cupL = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 10, 20), hpMat);
    cupL.position.set(1.12, 1.07, -1.16);
    cupL.rotation.x = Math.PI / 2 + 0.18;
    const cupR = cupL.clone();
    cupR.position.set(1.22, 1.09, -1.28);
    booth.add(cupL, cupR);

    // First-person articulated DJ arms & sculpted hands!
    // Forearm extends BACK toward the DJ's shoulder (+Z) so raising hand lifts smoothly from bottom of screen!
    const makeArm = (isRight) => {
      const g = new THREE.Group();
      const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.85 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18a, roughness: 0.6 });
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.56, 5, 10), sleeveMat);
      forearm.rotation.x = Math.PI / 2;
      forearm.position.set(0, -0.02, 0.34);
      const wrist = new THREE.Mesh(
        new THREE.TorusGeometry(0.048, 0.014, 8, 16),
        new THREE.MeshBasicMaterial({ color: isRight ? 0x38e8ff : 0xffd15c })
      );
      wrist.position.set(0, -0.008, 0.05);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.03, 0.105), skinMat);
      palm.position.set(0, 0, -0.03);
      g.add(forearm, wrist, palm);
      // 4 articulated fingers + thumb for realistic silhouette.
      for (let f = 0; f < 4; f += 1) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.068, 3, 6), skinMat);
        finger.rotation.x = Math.PI / 2;
        finger.position.set(-0.036 + f * 0.024, -0.004, -0.115 - (f === 1 || f === 2 ? 0.01 : 0));
        g.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.052, 3, 6), skinMat);
      thumb.rotation.x = Math.PI / 2;
      thumb.rotation.z = isRight ? 0.65 : -0.65;
      thumb.position.set(isRight ? -0.062 : 0.062, -0.005, -0.052);
      g.add(thumb);
      this.scene.add(g);
      return g;
    };
    this.leftArm = makeArm(false);
    this.rightArm = makeArm(true);
    this.leftArm.position.set(-0.62, 1.15, -0.92);
    this.rightArm.position.set(0.56, 1.15, -0.92);
  }

  // ---- Input Helpers ----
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

  // ---- Dynamic Canvas Textures ----
  redrawWalls(t, pal) {
    const ctx = this.wallCtx;
    const W = 512, H = 512;
    const flash = this.reducedFlash ? 0.15 : (t.kickHit * 0.42 + (t.lastDropResult ? 0.35 : 0));
    ctx.fillStyle = '#070914';
    ctx.fillRect(0, 0, W, H);

    // Background radial strobe.
    const bg = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 340);
    bg.addColorStop(0, t.dropState === 'wait' || t.dropState === 'build' ? '#ffae2b' : pal.cssSecondary);
    bg.addColorStop(1, '#070914');
    ctx.globalAlpha = 0.25 + flash * 0.5;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    // Kinetic spectrum equalizer pillars + subtle cyber horizon grid.
    ctx.strokeStyle = pal.cssPrimary;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 2;
    for (let gy = 90; gy < H - 40; gy += 56) {
      ctx.beginPath(); ctx.moveTo(48, gy); ctx.lineTo(W - 48, gy); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const cols = 14;
    const barW = (W - 120) / cols;
    for (let i = 0; i < cols; i += 1) {
      let amp = 0.18 + 0.15 * Math.sin(t.time * 0.005 + i);
      if (t.fft && t.fft.length) amp = t.fft[Math.min(t.fft.length - 1, 2 + i * 5)] / 255;
      const bh = Math.max(18, amp * 310);
      ctx.fillStyle = i % 2 === 0 ? pal.cssPrimary : pal.cssSecondary;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(60 + i * barW + 3, H - 42 - bh, barW - 6, bh);
    }
    ctx.globalAlpha = 1;

    // Centered kinetic typography safely inside inner 70% — never truncates mid-word!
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
    const fontSize = text.length <= 5 ? 84 : (text.length <= 7 ? 68 : 54);
    ctx.font = `900 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = t.dropState === 'wait' ? '#ffd15c' : pal.cssPrimary;
    ctx.lineWidth = 6;
    ctx.strokeText(text, W / 2, H * 0.44);
    ctx.fillText(text, W / 2, H * 0.44);

    ctx.font = '700 24px ui-monospace, monospace';
    ctx.fillStyle = pal.cssAccent;
    ctx.fillText(`${Math.round(t.bpm)} BPM`, W / 2, H * 0.59);
    ctx.font = '700 16px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText('EXCAVATIONPRO', W / 2, H * 0.68);
    this.wallTex.needsUpdate = true;
  }

  redrawCdjScreen(ctx, tex, t, pal, isRight) {
    const W = 256, H = 112;
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = isRight ? '#ffbe4d' : pal.cssPrimary;
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    ctx.fillStyle = '#eef5ff';
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(t.trackTitle.slice(0, 14), 10, 20);
    ctx.textAlign = 'right';
    ctx.fillStyle = isRight ? '#ffd15c' : pal.cssPrimary;
    ctx.fillText(`${t.bpm.toFixed(1)}`, W - 10, 20);

    // Scrolling 3-band waveform!
    const prog = t.duration > 0 ? t.pos / t.duration : 0;
    const midY = 68;
    if (t.peaks && t.peaks.buckets) {
      const n = t.peaks.buckets;
      for (let x = 8; x < W - 8; x += 2) {
        const u = (prog + ((x - W * 0.5) / W) * 0.35 + 1) % 1;
        const idx = Math.floor(u * n) % n;
        const l = t.peaks.low[idx];
        const m = t.peaks.mid[idx];
        const h = t.peaks.high[idx];
        if (!isRight) {
          ctx.fillStyle = '#2be8ff';
          ctx.fillRect(x, midY - l * 28, 1.5, l * 56);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, midY - m * 14, 1.5, m * 28);
        } else {
          ctx.fillStyle = '#ff9d42';
          ctx.fillRect(x, midY - (l * 0.8 + m * 0.4) * 28, 1.5, (l * 0.8 + m * 0.4) * 56);
          ctx.fillStyle = '#5ef5d5';
          ctx.fillRect(x, midY - h * 18, 1.5, h * 36);
        }
      }
    }
    ctx.fillStyle = '#fff6c2';
    ctx.fillRect(W * 0.5 - 1, 32, 2, 70);
    tex.needsUpdate = true;
  }

  redrawGlassPad(t, pal) {
    const ctx = this.glassCtx;
    const W = 256, H = 256;
    const isGold = t.dropState === 'build' || t.dropState === 'wait';
    const isSing = t.singIt;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    // Inner ambient gradient.
    const g = ctx.createRadialGradient(t.glassX * W, t.glassY * H, 8, W / 2, H / 2, 180);
    g.addColorStop(0, isGold ? 'rgba(255,204,70,0.58)' : (isSing ? 'rgba(72,245,212,0.52)' : 'rgba(43,232,255,0.28)'));
    g.addColorStop(1, 'rgba(6,10,18,0.1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Glowing border.
    ctx.strokeStyle = isGold ? '#ffcf54' : (isSing ? '#5ef5d5' : pal.cssPrimary);
    ctx.lineWidth = isGold ? 10 : 6;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    // Live waveform or SING IT sine curve.
    ctx.strokeStyle = isGold ? '#fff2b3' : (isSing ? '#7affdf' : pal.cssPrimary);
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 14; x < W - 14; x += 4) {
      const u = (x - 14) / (W - 28);
      let y = H * 0.5;
      if (isSing) {
        y += Math.sin(u * Math.PI * 3 + t.time * 0.008) * (46 + t.vocal * 35);
      } else if (t.timeWave && t.timeWave.length) {
        const wi = Math.floor(u * (t.timeWave.length - 1));
        y += t.timeWave[wi] * 92;
      } else {
        y += Math.sin(u * 12 + t.time * 0.01) * 18;
      }
      if (x === 14) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Tension fill bar along bottom.
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(16, H - 30, W - 32, 14);
    ctx.fillStyle = t.tension >= 0.55 ? '#ffcf54' : pal.cssPrimary;
    ctx.fillRect(16, H - 30, (W - 32) * t.tension, 14);

    // Touch ripple.
    if (t.glassDown || t.dropState === 'wait') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(t.glassX * W, t.glassY * H, 22 + t.kickHit * 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px ui-monospace, monospace';
    ctx.textAlign = 'center';
    const label = t.dropState === 'wait' ? 'HIT ON 4!' : (t.glassDown ? `${Math.round(t.tension * 100)}% BUILD` : (isSing ? 'SING IT' : 'HOLD / DROP'));
    ctx.fillText(label, W / 2, 34);
    this.glassTex.needsUpdate = true;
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

    // Occasional celebratory sky fireworks at high crowd energy during EDM drops.
    if (t.playing && t.crowdEnergy > 0.88 && t.vibe === 'edm' && t.time - this.lastFireworkAt > 3600) {
      this.lastFireworkAt = t.time;
      this.spawnFireworkBurst();
    }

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

    // Camera groove bounce, drop punch shake, free-look & zoom.
    this.lookYaw += (this.targetYaw - this.lookYaw) * Math.min(1, dt * 8);
    this.lookPitch += (this.targetPitch - this.lookPitch) * Math.min(1, dt * 8);
    const bobAmp = t.playing ? (t.vibe === 'chill' ? 0.012 : 0.025) : 0.004;
    const bounceY = Math.sin(t.beatPhase * Math.PI * 2) * bobAmp * (0.4 + t.crowdEnergy * 0.6);
    const shake = this.reducedFlash ? 0 : t.shockwaveAmount * 0.032;
    this.camera.position.set(
      (Math.random() - 0.5) * shake,
      1.84 + bounceY + (Math.random() - 0.5) * shake,
      0.22 - (this.reducedFlash ? 0 : t.kickHit * 0.035)
    );
    this.camera.rotation.y = this.lookYaw;
    this.camera.rotation.x = -0.175 + this.lookPitch;
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov += (this.targetFov - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
    }

    // Speaker cones thump outward on sub/kick!
    const punch = 0.34 + t.sub * 0.045 + t.kickHit * 0.055;
    this.speakerCones.forEach((cone) => { cone.position.z = punch; });

    // Waveform-driven front-row crowd (male & female characters, ZERO constant jumping!).
    const jumpDrive = t.jumpDrive !== undefined ? t.jumpDrive : 0;
    const swayDrive = t.swayDrive !== undefined ? t.swayDrive : 0.6;
    const lighterDrive = t.lighterDrive !== undefined ? t.lighterDrive : 0.2;
    const kickEnergy = (t.kickPunch !== undefined ? t.kickPunch : 0) * 0.65 + t.kickHit * 0.55;
    const beatBpmRate = (t.bpm || 100) / 60;
    const halfWave = Math.sin(sec * beatBpmRate * Math.PI * 0.5);

    this.frontFans.forEach((f) => {
      const targetHop = (t.playing && jumpDrive > 0.34)
        ? Math.max(0, Math.sin(t.beatPhase * Math.PI * 2 + f.phase * 0.3)) * 0.16 * jumpDrive + kickEnergy * 0.11 * jumpDrive
        : (t.playing && jumpDrive > 0.08 ? Math.max(0, kickEnergy) * 0.045 * jumpDrive : 0);
      f.currentJump += (targetHop - f.currentJump) * Math.min(1, dt * (targetHop > f.currentJump ? 14 : 7));
      f.group.position.y = f.baseY + f.currentJump;

      // Grounded slow weight-shift & gentle torso sway synced to tempo/waveform!
      const sway = Math.sin(sec * Math.max(0.65, beatBpmRate * 0.8) + f.phase) * f.swayAmp * (0.35 + swayDrive * 0.9);
      f.group.position.x = f.x + sway * 0.65;
      f.group.rotation.z = sway * 1.15;
      f.group.rotation.y = f.baseRotY + Math.sin(sec * 0.9 + f.phase) * 0.08;

      // Expressive subtle head-nod on real snare/kick transients!
      f.headGroup.rotation.x = 0.06 + (t.playing ? (t.snareHit * 0.14 + kickEnergy * 0.1) * (0.3 + (1 - swayDrive) * 0.7) : 0);
      f.headGroup.rotation.z = -sway * 0.6;

      // Popping flickering lighter envelope (organic per-fan rise/hold/lower!).
      let lighterOn = false;
      let lighterGlow = 0;
      if (f.lighter && lighterDrive > 0.12) {
        const wave = Math.sin(sec * f.lighter.speed + f.lighter.seed) + Math.sin(sec * f.lighter.speed * 0.37 + f.lighter.seed * 1.7) * 0.6;
        const threshold = 1.48 - lighterDrive * 1.35;
        if (wave > threshold) {
          lighterOn = true;
          lighterGlow = clamp((wave - threshold) * 2.4, 0, 1);
        }
      }

      // Natural arm poses: relaxed hanging, slow one-hand wave, lighter hold, or high-energy drop pumping!
      let wantRaiseL = 0;
      let wantRaiseR = 0;
      if (lighterOn) {
        wantRaiseR = 0.95;
      } else if (t.singIt) {
        wantRaiseR = f.waveSeed > 0.25 ? 0.95 : 0.25;
        wantRaiseL = f.waveSeed > 0.72 ? 0.85 : 0.1;
      } else if (t.lastDropResult && jumpDrive > 0.4) {
        wantRaiseL = 0.95; wantRaiseR = 0.95;
      } else if (t.playing && jumpDrive > 0.5 && f.armBias < t.crowdEnergy * 0.72) {
        wantRaiseL = 0.88; wantRaiseR = 0.88;
      } else if (t.playing && swayDrive > 0.5 && f.waveSeed > 0.58) {
        // Selected fans casually raise ONE hand to wave slowly along with an R&B/chill groove.
        const slowWave = Math.sin(sec * 0.42 + f.phase);
        if (slowWave > 0.15) wantRaiseR = 0.86;
      }
      f.armRaiseL += (wantRaiseL - f.armRaiseL) * Math.min(1, dt * 4.5);
      f.armRaiseR += (wantRaiseR - f.armRaiseR) * Math.min(1, dt * 4.5);

      const waveSwing = Math.sin(sec * (t.vibe === 'rnb' || t.vibe === 'chill' ? 1.9 : 4.2) + f.phase);
      // Shoulder X negative pitches arm FORWARD & UP in front of chest; Z swings gracefully outward/sideways.
      f.armL.sh.rotation.x = -0.15 - f.armRaiseL * (2.35 + (jumpDrive > 0.5 ? kickEnergy * 0.25 : 0));
      f.armL.sh.rotation.z = 0.14 + f.armRaiseL * 0.22 + (f.armRaiseL > 0.4 ? waveSwing * 0.18 : 0);
      f.armL.el.rotation.x = -0.35 - (1 - f.armRaiseL) * 0.25 + (f.armRaiseL > 0.5 ? -0.12 : 0);

      f.armR.sh.rotation.x = -0.15 - f.armRaiseR * (lighterOn ? 2.65 : 2.38);
      f.armR.sh.rotation.z = -0.14 - f.armRaiseR * (lighterOn ? 0.12 : 0.22) + (f.armRaiseR > 0.4 ? (lighterOn ? halfWave * 0.14 : -waveSwing * 0.18) : 0);
      f.armR.el.rotation.x = lighterOn ? -0.22 : (-0.35 - (1 - f.armRaiseR) * 0.25);

      if (f.lighter) {
        f.lighter.group.visible = lighterOn && f.armRaiseR > 0.55;
        if (f.lighter.group.visible) {
          const flick = 0.85 + Math.sin(sec * 26 + f.lighter.seed) * 0.2 + Math.cos(sec * 17 + f.phase) * 0.12;
          f.lighter.flameOut.scale.set(0.9 + flick * 0.15, flick, 0.9 + flick * 0.15);
          f.lighter.flameIn.scale.setScalar(0.88 + flick * 0.18);
          f.lighter.halo.material.opacity = clamp(lighterGlow * (0.68 + flick * 0.22), 0, 0.95);
        } else {
          f.lighter.halo.material.opacity = 0;
        }
      }
    });

    // Dual Male & Female Mid-Field Instanced Crowds (waveform-driven sway vs jump!).
    const swRadius = (1 - t.shockwaveAmount) * 44;
    const animateMidMesh = (mesh, dataArr) => {
      for (let i = 0; i < dataArr.length; i += 1) {
        const d = dataArr[i];
        let hop = 0;
        const swayX = Math.sin(sec * Math.max(0.65, beatBpmRate * 0.78) + d.phase) * d.sway * (0.35 + swayDrive * 0.85);
        if (t.playing && jumpDrive > 0.34) {
          hop = Math.max(0, Math.sin(t.beatPhase * Math.PI * 2 + d.phase * 0.5)) * 0.18 * jumpDrive;
        } else if (t.playing && jumpDrive > 0.08) {
          hop = kickEnergy * 0.04 * jumpDrive;
        }
        if (t.shockwaveAmount > 0.05) {
          const ring = Math.exp(-Math.pow((d.dist - swRadius) * 0.25, 2));
          hop += ring * 0.45 * t.shockwaveAmount;
        }
        this.dummy.position.set(d.x + swayX, d.y + hop, d.z);
        this.dummy.rotation.set(0, 0, swayX * 1.4);
        this.dummy.scale.set(d.scale, d.scale, d.scale);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    animateMidMesh(this.midMaleCrowd, this.midMaleData);
    animateMidMesh(this.midFemaleCrowd, this.midFemaleData);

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
    const targetPhone = t.singIt ? 0.92 : (t.vibe === 'rnb' ? 0.28 : (t.vibe === 'chill' ? 0.48 : (t.dropState === 'wait' ? 0.72 : 0.18 + t.rms * 0.16)));
    this.phoneFlashMat.opacity += (targetPhone - this.phoneFlashMat.opacity) * Math.min(1, dt * 4.0);
    this.phoneFlashMat.size = t.singIt ? 1.12 : 0.78;
    this.phoneBaseMat.opacity = t.singIt ? 0.14 : (t.vibe === 'rnb' ? 0.22 : (0.28 + t.bass * 0.26));

    // Flags sway in breeze & beat.
    this.flags.forEach((f) => {
      f.group.rotation.z = Math.sin(sec * 1.9 + f.phase) * 0.14;
      f.group.rotation.y = Math.cos(sec * 1.1 + f.phase) * 0.22;
    });

    // Volumetric laser choreography adapted to vibe.
    const speed = t.vibe === 'chill' ? 0.45 : (t.vibe === 'hiphop' ? 0.95 : 1.7);
    const lAlpha = (t.playing ? (0.14 + t.bass * 0.2 + t.kickHit * 0.16 + (t.dropState === 'wait' ? -0.06 : 0)) : 0.08) * (this.reducedFlash ? 0.45 : 1);
    this.laserBeams.forEach((b) => {
      b.mesh.rotation.z = b.baseX + Math.sin(sec * speed + b.idx * 0.75) * (t.vibe === 'edm' ? 0.65 : 0.35);
      b.mesh.rotation.x = 0.25 + Math.cos(sec * speed * 0.7 + b.idx * 0.4) * 0.24;
      b.mat.color.copy(t.dropState === 'wait' || t.dropState === 'build' ? this.tmpColor.setHex(0xffcf54) : (b.idx % 2 === 0 ? this.curPrimary : this.curSecondary));
      b.mat.opacity = Math.max(0.02, lAlpha);
    });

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
        attr.array[k * 3] += fw.vel[k * 3] * dt;
        attr.array[k * 3 + 1] += (fw.vel[k * 3 + 1] - fw.age * 4.5) * dt;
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

    // Booth jog wheel, mixer faders, VU segments, and pads.
    if (this.jogGroup) this.jogGroup.rotation.y += (t.playing ? -dt * 2.4 : 0);
    if (this.jogRingMat) this.jogRingMat.color.copy(t.dropState === 'wait' ? this.tmpColor.setHex(0xffcf54) : this.curPrimary);

    for (let ch = 0; ch < 4; ch += 1) {
      const val = clamp(t.channelGains[ch] / 1.35, 0, 1);
      const cap = this.faderCapMeshes[ch];
      if (cap) {
        cap.position.z = -0.92 - val * 0.21;
        cap.position.y = 1.04 + val * 0.038;
      }
      const meter = t.bandMeters[ch] || 0;
      const segs = this.vuSegments[ch];
      for (let s = 0; s < 6; s += 1) {
        segs[s].opacity = meter > (s + 0.3) / 6 ? 0.96 : 0.14;
      }
    }

    Object.entries(this.padMeshes).forEach(([id, p]) => {
      const held = (id === 'echo' && t.echo) || (id === 'roll' && t.roll) || (id === 'sweep' && t.sweep);
      p.flash = Math.max(0, p.flash - dt * 3.5);
      p.mat.emissiveIntensity = held ? 1.5 : (0.28 + p.flash * 1.4);
      p.mesh.position.y = p.baseY - (held || p.flash > 0.3 ? 0.012 : 0);
    });

    // Articulated first-person DJ arms & hands!
    // POSITIVE rotation.x pitches the forearm UP from the bottom of the screen into the air!
    if (this.handLeftPress.timer > 0) this.handLeftPress.timer = Math.max(0, this.handLeftPress.timer - dt);
    const lTarget = t.singIt
      ? { x: -0.68, y: 1.62 + Math.sin(sec * 3.5) * 0.04, z: -0.92, rx: 0.92, rz: -0.18 }
      : (this.handLeftPress.timer > 0
        ? { x: this.handLeftPress.x, y: 1.09, z: this.handLeftPress.z, rx: -0.12, rz: 0 }
        : { x: -0.62, y: 1.15 + Math.sin(t.beatPhase * Math.PI * 2) * 0.018, z: -0.94, rx: -0.04, rz: 0 });
    this.leftArm.position.lerp(new THREE.Vector3(lTarget.x, lTarget.y, lTarget.z), Math.min(1, dt * 11));
    this.leftArm.rotation.x += (lTarget.rx - this.leftArm.rotation.x) * Math.min(1, dt * 10);
    this.leftArm.rotation.z += (lTarget.rz - this.leftArm.rotation.z) * Math.min(1, dt * 10);

    const rTarget = t.dropState === 'wait'
      ? { x: 0.66, y: 1.66 + Math.sin(sec * 5.2) * 0.045, z: -0.90, rx: 0.95, rz: 0.18 }
      : (t.glassDown
        ? { x: 0.36 + t.glassX * 0.48, y: 1.09, z: -0.84 - (1 - t.glassY) * 0.36, rx: -0.16, rz: 0 }
        : { x: 0.58, y: 1.15 + Math.sin(t.beatPhase * Math.PI * 2 + 1) * 0.018, z: -0.94, rx: -0.04, rz: 0 });
    this.rightArm.position.lerp(new THREE.Vector3(rTarget.x, rTarget.y, rTarget.z), Math.min(1, dt * 13));
    this.rightArm.rotation.x += (rTarget.rx - this.rightArm.rotation.x) * Math.min(1, dt * 10);
    this.rightArm.rotation.z += (rTarget.rz - this.rightArm.rotation.z) * Math.min(1, dt * 10);

    // Throttled high-DPI CanvasTexture updates (smooth & fast!).
    if (t.time - this.lastWallRedraw > 42) {
      this.lastWallRedraw = t.time;
      this.redrawWalls(t, pal);
    }
    if (t.time - this.lastScreenRedraw > 34) {
      this.lastScreenRedraw = t.time;
      this.redrawCdjScreen(this.cdjCtxL, this.cdjTexL, t, pal, false);
      this.redrawCdjScreen(this.cdjCtxR, this.cdjTexR, t, pal, true);
      this.redrawGlassPad(t, pal);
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
      cameraFov: this.camera.fov
    };
  }
}
