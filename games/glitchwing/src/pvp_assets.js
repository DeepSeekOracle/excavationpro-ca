/* GLITCHWING PVP Real 3D Asset Library (CC0 Kenney Commercial, Industrial, Nature & Space GLBs).
   Loads & caches 19 lightweight low-poly GLB models via Three.js r185 GLTFLoader, normalizes
   bottom-center pivots, applies crisp retro-3D texture filtering & biome rock shading, and
   provides instant auto-scaled placement matching exact 3D collision hitboxes. */

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

const TAG = '?v=20261207k';
const BASE = './assets/models/';

const MANIFEST = {
  // Craggy faceted low-poly mountains & canyon buttes (CC0 Kenney Nature Kit)
  rock_tallA:  'nature/rock_tallA.glb',
  rock_tallB:  'nature/rock_tallB.glb',
  rock_tallC:  'nature/rock_tallC.glb',
  rock_tallD:  'nature/rock_tallD.glb',
  rock_largeA: 'nature/rock_largeA.glb',
  rock_largeB: 'nature/rock_largeB.glb',
  rock_largeC: 'nature/rock_largeC.glb',

  // Real multi-story glass & steel skyscrapers (CC0 Kenney City Commercial Kit)
  sky_a: 'commercial/skyscraper_a.glb',
  sky_b: 'commercial/skyscraper_b.glb',
  sky_c: 'commercial/skyscraper_c.glb',
  sky_d: 'commercial/skyscraper_d.glb',
  sky_e: 'commercial/skyscraper_e.glb',

  // Real refineries, factories, smokestacks & tanks (CC0 Kenney City Industrial Kit)
  ind_factory:  'industrial/ind_factory.glb',
  ind_refinery: 'industrial/ind_refinery.glb',
  ind_chimney:  'industrial/ind_chimney.glb',
  ind_tank:     'industrial/ind_tank.glb',

  // Real airbase hangars, radar domes & boost gate portal arches (CC0 Kenney Space Kit)
  hangar_a:    'space/hangar_a.glb',
  hangar_dome: 'space/hangar_dome.glb',
  gate_arch:   'space/gate_arch.glb'
};

export const MOUNTAIN_KEYS = ['rock_tallA', 'rock_tallB', 'rock_tallC', 'rock_tallD', 'rock_largeA', 'rock_largeB', 'rock_largeC'];
export const SKYSCRAPER_KEYS = ['sky_a', 'sky_b', 'sky_c', 'sky_d', 'sky_e'];

const loader = new GLTFLoader();
const CACHE = new Map(); // key -> { scene, size: Vector3 }
let preloadPromise = null;

// Biome-tuned rock material palettes (sunlit ridge top, mid face, deep strata)
const ROCK_THEMES = {
  canyon:   [0xC95B3B, 0xA8452B, 0x8C3822],
  basalt:   [0x5A6474, 0x424B58, 0x2F3640],
  saltflat: [0xD47D4E, 0xB85E38, 0x94482A]
};

function normalizeTemplate(gltfScene){
  gltfScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltfScene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Re-parent under a clean bottom-centered root pivot (minY = 0, centerX = 0, centerZ = 0)
  const root = new THREE.Group();
  gltfScene.position.set(-center.x, -box.min.y, -center.z);
  gltfScene.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats){
      m.fog = true;
      if (m.map){
        m.map.magFilter = THREE.NearestFilter;
        m.map.minFilter = THREE.NearestFilter;
        m.map.generateMipmaps = false;
        m.map.needsUpdate = true;
      }
      if ('roughness' in m) m.roughness = Math.max(0.55, m.roughness ?? 0.78);
      if ('metalness' in m) m.metalness = Math.min(0.32, m.metalness ?? 0.12);
    }
  });
  root.add(gltfScene);
  return {
    scene: root,
    size: new THREE.Vector3(
      Math.max(0.01, size.x),
      Math.max(0.01, size.y),
      Math.max(0.01, size.z)
    )
  };
}

export function preloadPvpModels(){
  if (preloadPromise) return preloadPromise;
  const entries = Object.entries(MANIFEST);
  preloadPromise = Promise.all(entries.map(([key, rel]) => new Promise((resolve) => {
    loader.load(
      BASE + rel + TAG,
      (gltf) => {
        CACHE.set(key, normalizeTemplate(gltf.scene));
        resolve(key);
      },
      undefined,
      (err) => {
        console.warn('[pvp_assets] failed to load', key, err);
        resolve(null);
      }
    );
  }))).then(() => CACHE.size);
  return preloadPromise;
}

export function loadedModelCount(){
  return CACHE.size;
}

/* Clone a cached GLB fitted cleanly to target dimensions (w, h, d), with optional biome rock tint */
export function instantiateAsset(key, opts){
  const rec = CACHE.get(key);
  if (!rec) return null;
  const o = opts || {};
  const clone = rec.scene.clone(true);
  const w = o.w || 160;
  const h = o.h || 180;
  const d = o.d || w;
  const sx = w / rec.size.x;
  const sy = h / rec.size.y;
  const sz = d / rec.size.z;
  clone.scale.set(sx, sy, sz);

  if (o.rockTheme){
    const pal = ROCK_THEMES[o.rockTheme] || ROCK_THEMES.canyon;
    let mi = 0;
    clone.traverse(node => {
      if (!node.isMesh) return;
      const col = pal[(mi + (o.variant || 0)) % pal.length];
      mi++;
      node.material = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.90,
        metalness: 0.04,
        flatShading: true,
        fog: true
      });
    });
  } else if (o.tint){
    clone.traverse(node => {
      if (!node.isMesh || !node.material) return;
      const m = node.material.clone();
      if (m.color) m.color.multiply(new THREE.Color(o.tint));
      node.material = m;
    });
  }

  if (o.rotY) clone.rotation.y = o.rotY;
  clone.traverse(n => { n.userData.sharedGlb = true; });
  return clone;
}

/* Build a multi-peak craggy mountain massif (main tall peak + 2 flanking rocky ridges + ground skirt) */
export function buildMountainMassif(w, h, theme, seed){
  const grp = new THREE.Group();
  const mainKey = MOUNTAIN_KEYS[Math.abs(seed) % 4]; // rock_tallA..D
  const flankKey = MOUNTAIN_KEYS[4 + (Math.abs(seed) % 3)]; // rock_largeA..C
  const main = instantiateAsset(mainKey, {
    w: w * 1.05, h: h, d: w * 1.05,
    rockTheme: theme, variant: seed % 3,
    rotY: (seed * 1.37) % (Math.PI * 2)
  });
  if (main) grp.add(main);

  // Two shoulder rock buttresses anchored at the base so every mountain looks sculpted & organic!
  for (let k = 0; k < 2; k++){
    const ang = (seed * 0.93 + k * 2.55) % (Math.PI * 2);
    const fl = instantiateAsset(flankKey, {
      w: w * 0.62, h: h * (0.44 + k * 0.12), d: w * 0.58,
      rockTheme: theme, variant: (seed + k + 1) % 3,
      rotY: ang + 0.7
    });
    if (fl){
      fl.position.set(Math.cos(ang) * w * 0.28, 0, Math.sin(ang) * w * 0.28);
      grp.add(fl);
    }
  }

  // Dark grounded contact shadow apron under the massif
  const skirt = new THREE.Mesh(
    new THREE.CircleGeometry(w * 0.62, 14),
    new THREE.MeshBasicMaterial({ color: 0x140E0C, transparent: true, opacity: 0.34, depthWrite: false, fog: true })
  );
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = 1.6;
  grp.add(skirt);
  return grp;
}

/* Build a tall glass-and-steel skyscraper obstacle with glowing rooftop aviation beacon & plaza base */
export function buildSkyscraperObstacle(modelKey, w, h, accentHex, rotY){
  const grp = new THREE.Group();
  const key = modelKey || 'sky_b';
  const bldg = instantiateAsset(key, { w: w * 0.92, h: h, d: w * 0.92, rotY: rotY || 0 });
  if (bldg) grp.add(bldg);

  // Concrete urban plaza foundation + subtle perimeter trim
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.04, 6, w * 1.04),
    new THREE.MeshStandardMaterial({ color: 0x26313E, roughness: 0.85, metalness: 0.15, fog: true })
  );
  pad.position.y = 3;
  grp.add(pad);

  // Glowing aviation obstruction beacon on rooftop (helps pilots read building height in dogfights!)
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 8, 8),
    new THREE.MeshBasicMaterial({ color: accentHex || 0xFF5244, fog: true })
  );
  beacon.position.y = h + 5;
  grp.add(beacon);

  return grp;
}

/* Build an iconic, practical Arena Centerpiece Citadel Tower (replaces placeholder blue cylinder!) */
export function buildCenterCitadel(theme, w, h, kotcR){
  const grp = new THREE.Group();
  const accentHex = theme === 'basalt' ? 0xFFB347 : (theme === 'saltflat' ? 0x63E0FF : 0xFF8C42);

  // Main towering skyscraper command spire
  const mainKey = theme === 'basalt' ? 'sky_c' : (theme === 'saltflat' ? 'sky_d' : 'sky_b');
  const main = instantiateAsset(mainKey, { w: w * 0.88, h: h, d: w * 0.88, rotY: Math.PI * 0.25 });
  if (main) grp.add(main);

  // Flanking architectural structures at the citadel plaza base (smokestacks / domes / wing towers)
  if (theme === 'basalt'){
    for (const [ox, oz] of [[-w * 0.44, -w * 0.28], [w * 0.44, w * 0.28]]){
      const ch = instantiateAsset('ind_chimney', { w: w * 0.26, h: h * 0.62, d: w * 0.26 });
      if (ch){ ch.position.set(ox, 0, oz); grp.add(ch); }
    }
  } else if (theme === 'saltflat'){
    for (const [ox, oz, k] of [[-w * 0.50, 0, 'sky_a'], [w * 0.50, 0, 'sky_e']]){
      const wing = instantiateAsset(k, { w: w * 0.42, h: h * 0.66, d: w * 0.42 });
      if (wing){ wing.position.set(ox, 0, oz); grp.add(wing); }
    }
  } else {
    for (const [ox, oz] of [[-w * 0.48, 0], [w * 0.48, 0]]){
      const dm = instantiateAsset('hangar_dome', { w: w * 0.38, h: h * 0.26, d: w * 0.38 });
      if (dm){ dm.position.set(ox, 0, oz); grp.add(dm); }
    }
  }

  // Stepped armored command helipad plaza
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.68, w * 0.76, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x222D3A, roughness: 0.82, metalness: 0.22, fog: true })
  );
  base.position.y = 4;
  grp.add(base);

  // Rooftop antenna mast + high-altitude glowing aviation beacon
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(1.8, 4.5, 42, 6),
    new THREE.MeshStandardMaterial({ color: 0xC8D8E8, roughness: 0.5, metalness: 0.4, fog: true })
  );
  mast.position.y = h + 21;
  grp.add(mast);
  const topLight = new THREE.Mesh(
    new THREE.SphereGeometry(7, 10, 10),
    new THREE.MeshBasicMaterial({ color: accentHex, fog: true })
  );
  topLight.position.y = h + 44;
  grp.add(topLight);

  // Subtle dashed tactical capture zone boundary ring on ground (clean, understated, not a cartoon tube!)
  const capRing = new THREE.Mesh(
    new THREE.RingGeometry(kotcR - 14, kotcR, 64),
    new THREE.MeshBasicMaterial({ color: accentHex, side: THREE.DoubleSide, transparent: true, opacity: 0.38, depthWrite: false, fog: true })
  );
  capRing.rotation.x = -Math.PI / 2;
  capRing.position.y = 3.2;
  grp.add(capRing);

  return { group: grp, capRing, topLight };
}
