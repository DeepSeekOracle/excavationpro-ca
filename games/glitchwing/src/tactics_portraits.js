/* Offscreen 3D Portrait Baker for GLITCHWING TACTICS Shop Cards
   Renders all 20 real 3D aircraft & boss flagships into crisp pixel-cel data-URL
   card portraits on demand (cached once per session). */

import * as THREE from '../vendor/three.module.js';
import { getPlane } from './planes.js?v=20261220a';
import { BOMBERS } from './bombers.js?v=20261220a';
import { applyArcadeCelMaterial, attachHullOutline } from './pixel_shader.js?v=20261220a';
import { TACTICS_UNITS, TIER_COLORS } from './tactics_roster.js?v=20261220a';

const PORTRAIT_CACHE = new Map();
let baking = false;

export function getUnitPortrait(unitId){
  return PORTRAIT_CACHE.get(unitId) || '';
}

export function bakeAllUnitPortraits(onReady){
  if (PORTRAIT_CACHE.size >= TACTICS_UNITS.length){
    if (onReady) onReady();
    return;
  }
  if (baking) return;
  baking = true;

  const W = 288, H = 184;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
  } catch (_) {
    baking = false;
    return;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 1, 600);
  camera.position.set(0, 30, 82);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xE4F2FF, 0x1A2534, 1.55));
  const key = new THREE.DirectionalLight(0xFFF6E2, 2.35);
  key.position.set(55, 85, 65);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x63E0FF, 1.55);
  rim.position.set(-60, 32, -52);
  scene.add(rim);

  const holder = new THREE.Group();
  scene.add(holder);

  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (const u of TACTICS_UNITS){
    if (PORTRAIT_CACHE.has(u.id)) continue;
    while (holder.children.length) holder.remove(holder.children[0]);

    const tc = TIER_COLORS[u.cost] || TIER_COLORS[1];
    rim.color.setHex(tc.hex);

    let root = null;
    try {
      if (u.source === 'boss'){
        const bSpec = BOMBERS[u.modelId];
        root = bSpec ? bSpec.mesh() : null;
      } else {
        const pSpec = getPlane(u.modelId);
        const built = pSpec ? pSpec.build() : null;
        root = built ? built.group : null;
      }
    } catch (_) {
      root = null;
    }
    if (!root) continue;

    applyArcadeCelMaterial(root, { fog: false });
    attachHullOutline(root, { px: 1.25 });

    // Normalize bounding box cleanly to fill portrait frame
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(1, size.x, size.y, size.z);
    const s = 44 / maxDim;
    const pivot = new THREE.Group();
    root.position.sub(center);
    pivot.add(root);
    pivot.scale.setScalar(s);
    pivot.rotation.y = u.source === 'boss' ? -0.58 : 0.68;
    pivot.rotation.x = 0.14;
    pivot.rotation.z = u.source === 'boss' ? 0.08 : -0.10;
    holder.add(pivot);

    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);

    try {
      PORTRAIT_CACHE.set(u.id, canvas.toDataURL('image/png'));
    } catch (_) {}
  }

  while (holder.children.length) holder.remove(holder.children[0]);
  renderer.dispose();
  baking = false;
  if (onReady) onReady();
}
