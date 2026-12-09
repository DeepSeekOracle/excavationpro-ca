/* GLITCHWING TACTICS — ArenaEnvironment (flat ground backdrop)
   The stage art lies flat on the same Y = 0 plane as the hex grid, so the map and
   the board share one perspective. No camera-facing billboards.

   The background plane is sized so the painted landing pad (image fractions) covers
   the board footprint; the hex grid then sits inside the yellow hazard rectangle and
   the bench lines up along its bottom edge.
*/

import * as THREE from '../vendor/three.module.js';

export const THEME_FOR_MAP = {
  carrier: 'NAVAL_CARRIER',
  arctic_base: 'ARCTIC_GLACIER',
  desert_fob: 'DESERT_CANYON',
  storm: 'STORMY_ARCHIPELAGO',
  arctic_large: 'ARCTIC_LARGE'
};

/* pad = painted landing-pad rectangle in image fractions (0..1, top-left origin)
   world = the board footprint the pad must cover (x/z units, y = 0) */
export const ENV_THEMES = {
  ARCTIC_LARGE: {
    file: 'arctic_large.png',
    pad: { x0: 0.2480, x1: 0.7990, y0: 0.1730, y1: 0.8900 },
    world: { x0: -160, x1: 160, z0: -206, z1: 206 },
    offsetX: 0, offsetZ: 0, coverBoth: true,
    beacons: [[250, -60], [-200, -180], [200, -180]]
  },
  NAVAL_CARRIER: {
    file: 'naval_carrier.png',
    pad: { x0: 0.3260, x1: 0.6756, y0: 0.1085, y1: 0.8624 },
    world: { x0: -160, x1: 160, z0: -206, z1: 206 },
    offsetZ: 0,
    beacons: [[320, -40], [-196, -190], [196, -190], [-320, 40], [330, 120]]
  },
  ARCTIC_GLACIER: {
    file: 'arctic_glacier.png',
    pad: { x0: 0.2790, x1: 0.6920, y0: 0.1920, y1: 0.9190 },
    world: { x0: -160, x1: 160, z0: -206, z1: 206 },
    offsetX: -16,
    offsetZ: 14,
    coverBoth: true,
    beacons: [[250, -60], [-200, -180], [200, -180]]
  },
  STORMY_ARCHIPELAGO: {
    file: 'stormy_archipelago.png',
    pad: { x0: 0.3050, x1: 0.7100, y0: 0.1920, y1: 0.9190 },
    world: { x0: -160, x1: 160, z0: -206, z1: 206 },
    offsetZ: 0,
    coverBoth: true,
    beacons: [[240, -80], [-210, -170], [210, 200]]
  },
  DESERT_CANYON: {
    file: 'desert_canyon.png',
    pad: { x0: 0.2740, x1: 0.7200, y0: 0.1920, y1: 0.9130 },
    world: { x0: -160, x1: 160, z0: -206, z1: 206 },
    offsetZ: 0,
    coverBoth: true,
    beacons: [[220, -80], [-200, -170]]
  }
};

function texFromCanvas(c) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function weatherTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  if (kind === 'sand' || kind === 'snow') {
    for (let i = 0; i < 700; i++) {
      g.globalAlpha = 0.12 + ((i * 7) % 10) / 45;
      g.fillStyle = i % 4 === 0 ? '#ffffff' : '#ffe9c8';
      g.fillRect((i * 73) % 512, (i * 137) % 512, i % 3 ? 1 : 2, 1);
    }
  } else {
    for (let i = 0; i < 420; i++) {
      g.globalAlpha = 0.08 + ((i * 3) % 10) / 60;
      g.fillStyle = i % 5 === 0 ? '#ffffff' : '#bfe6f6';
      const x = (i * 97) % 512, y = (i * 53) % 512;
      for (let k = 0; k < 3 + (i % 4); k++) g.fillRect(x + k, y + (k >> 1), 1, 1);
    }
  }
  g.globalAlpha = 1;
  const t = texFromCanvas(c);
  t.repeat.set(6, 6);
  return t;
}

export class ArenaEnvironment {
  constructor(scene) {
    this.scene = scene;
    this.plane = null;
    this.overlay = null;
    this.beaconGroup = null;
    this.beacons = [];
    this.theme = null;
    this.themeName = null;
    this.combat = false;
    this.time = 0;
    this.fade = null;
    this._token = 0;
  }

  _load(file) {
    return new Promise((resolve, reject) => {
      new THREE.TextureLoader().load('./assets/arenas/' + file, (tex) => {
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      }, undefined, reject);
    });
  }

  /* plane size/offset so the painted pad covers theme.world exactly */
  _layout(tex) {
    const theme = this.theme;
    const pad = theme.pad, w = theme.world;
    const img = tex && tex.image ? tex.image : { width: 16, height: 9 };
    const aspect = img.width / img.height;
    const padW = Math.max(0.05, pad.x1 - pad.x0);
    const padH = Math.max(0.05, pad.y1 - pad.y0);
    const padH2 = Math.max(0.05, pad.y1 - pad.y0);
    const needW = (w.x1 - w.x0) / padW;
    const needW2 = this.theme.coverBoth ? ((w.z1 - w.z0) / padH2) * aspect : 0;
    const wantW = Math.max(needW, needW2) * 1.12;   // cover both axes, then leave a margin
    // keep aspect: width drives, height follows
    const width = wantW;
    const height = width / aspect;
    const padCX = (pad.x0 + pad.x1) / 2;
    const padCY = (pad.y0 + pad.y1) / 2;
    const worldCX = (w.x0 + w.x1) / 2;
    const worldCZ = (w.z0 + w.z1) / 2;
    // local x = (padCX-0.5)*width ; local y (top) = (0.5-padCY)*height, world z = -local y
    const cx = worldCX - (padCX - 0.5) * width + (theme.offsetX || 0);
    const cz = worldCZ + (0.5 - padCY) * height + (theme.offsetZ || 0);
    return { width, height, cx, cz, aspect, wantW };
  }

  _addPlane(tex, layout, y, opts) {
    const o = opts || {};
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: o.opacity == null ? 1 : o.opacity,
      depthWrite: false, fog: false, toneMapped: false, alphaTest: o.alphaTest || 0
    });
    if (o.additive) { mat.blending = THREE.AdditiveBlending; }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(layout.width, layout.height), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(layout.cx, y, layout.cz);
    mesh.renderOrder = o.renderOrder || 0;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  build(themeName) {
    this.setArenaTheme(themeName || 'NAVAL_CARRIER');
    const kind = (ENV_THEMES[this.themeName] || ENV_THEMES.NAVAL_CARRIER);
    return this;
  }

  setArenaTheme(themeName) {
    const resolved = ENV_THEMES[themeName] ? themeName : 'NAVAL_CARRIER';
    this.themeName = resolved;
    this.theme = ENV_THEMES[resolved];
    const token = ++this._token;
    this._load(this.theme.file).then((tex) => {
      if (token !== this._token) { tex.dispose(); return; }
      const layout = this._layout(tex);
      this._layoutInfo = layout;
      const next = this._addPlane(tex, layout, -0.02, { opacity: 0, renderOrder: -10 });
      next.material.opacity = 0;
      if (!this.plane) {
        this.plane = next;
        next.material.opacity = 1;
        this._makeOverlay(layout);
        this._makeBeacons();
        return;
      }
      this.fade = { t: 0, dur: 0.45, prev: this.plane, next };
      this.plane = next;
    }).catch(() => {
      if (resolved !== 'NAVAL_CARRIER') this.setArenaTheme('NAVAL_CARRIER');
    });
  }

  _makeOverlay(layout) {
    const kind = this.theme.file.indexOf('desert') >= 0 ? 'sand'
      : this.theme.file.indexOf('arctic') >= 0 ? 'snow'
      : this.theme.file.indexOf('stormy') >= 0 ? 'rain' : 'water';
    const mat = new THREE.MeshBasicMaterial({
      map: weatherTexture(kind), transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, alphaTest: 0.01
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(layout.width * 1.6, layout.height * 1.6), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(layout.cx, 0.02, layout.cz);
    mesh.renderOrder = -9;
    this.scene.add(mesh);
    this.overlay = mesh;
  }

  _makeBeacons() {
    if (this.beaconGroup) {
      this.scene.remove(this.beaconGroup);
      for (const b of this.beacons) { b.geometry.dispose(); b.material.dispose(); }
    }
    this.beaconGroup = new THREE.Group();
    this.beacons = [];
    const geo = new THREE.PlaneGeometry(9, 9);
    const spots = [];   // legacy border lights removed — no more red/amber dots
    for (let i = 0; i < spots.length; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 ? 0xffd27a : 0xff3b30, transparent: true, opacity: 0.9,
        depthWrite: false, fog: false
      });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(spots[i][0], 0.15, spots[i][1]);
      m.renderOrder = -8;
      this.beaconGroup.add(m);
      this.beacons.push(m);
    }
    this.scene.add(this.beaconGroup);
  }

  setCamera() { /* kept for API compatibility; backdrop is world-flat now */ }
  setCombat(on) { this.combat = !!on; }

  update(dt, t) {
    this.time = t;
    if (this.overlay && this.overlay.material.map) {
      this.overlay.material.map.offset.x += dt * 0.02;
      this.overlay.material.map.offset.y += dt * 0.012;
      this.overlay.material.opacity = 0.24 + Math.sin(t * 0.9) * 0.07;
    }
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      const pulse = this.combat
        ? (Math.sin(t * 14 + i) > 0.4 ? 1 : 0.15)
        : (0.5 + Math.sin(t * 2.2 + i * 1.3) * 0.35);
      b.material.opacity = pulse;
      b.material.color.setHex(this.combat ? 0xff3b30 : (i % 2 ? 0xffd27a : 0x63e0ff));
    }
    if (this.fade) {
      const f = this.fade;
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.next.material.opacity = k;
      f.prev.material.opacity = 1 - k;
      if (k >= 1) {
        this.scene.remove(f.prev);
        if (f.prev.material.map) f.prev.material.map.dispose();
        f.prev.material.dispose();
        f.prev.geometry.dispose();
        this.fade = null;
      }
    }
  }

  dispose() {
    for (const m of [this.plane, this.overlay]) {
      if (!m) continue;
      this.scene.remove(m);
      if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
      if (m.geometry) m.geometry.dispose();
    }
    if (this.beaconGroup) {
      this.scene.remove(this.beaconGroup);
      for (const b of this.beacons) { b.geometry.dispose(); b.material.dispose(); }
      this.beacons.length = 0;
    }
  }
}
