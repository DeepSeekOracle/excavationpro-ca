/* GLITCHWING v2.6.0 — Upgraded Sculpted 3D Pixel-Art Aircraft GLB Loader & Hot-Swap Registry.
   Loads all 7 Blender-crafted fighter GLBs (kestrel, falcon, warthog, spectre, viper, valkyrie,
   nightstar) with 512x512 NearestFilter 1:1 pixel-art livery atlases, applies the 3-Switch
   Arcade Cel + Hull-Only 1px Binary Outline pipeline, and supports instant synchronous mounting
   with automatic zero-flicker hot-swap if a scene boots before preload finishes. */

import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { applyArcadeCelMaterial, attachHullOutline } from './pixel_shader.js?v=20261220a';

const TAG = '?v=20261220a';
const BASE = './assets/models/aircraft/';

export const AIRCRAFT_GLB_IDS = [
  'kestrel', 'falcon', 'warthog', 'spectre', 'viper', 'valkyrie', 'nightstar',
  'predator', 'harpy', 'wasp',
  'enemy_hornet', 'enemy_stealth', 'enemy_gunship', 'enemy_overlord'
];

const loader = new GLTFLoader();
const CACHE = new Map();       // id -> normalized THREE.Group template
const WAITERS = new Map();     // id -> Array<fn(id)>
const READY_CBS = [];
let preloadPromise = null;

function prepareTemplate(gltfScene){
  const root = new THREE.Group();
  gltfScene.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.sharedGlb = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats){
      if (!m) continue;
      if (m.map){
        m.map.magFilter = THREE.NearestFilter;
        m.map.minFilter = THREE.NearestFilter;
        m.map.generateMipmaps = false;
        m.map.anisotropy = 1;
        m.map.needsUpdate = true;
      }
    }
  });
  root.add(gltfScene);
  return root;
}

export function preloadAircraftModels(){
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all(AIRCRAFT_GLB_IDS.map((id) => new Promise((resolve) => {
    loader.load(
      BASE + id + '.glb' + TAG,
      (gltf) => {
        CACHE.set(id, prepareTemplate(gltf.scene));
        const list = WAITERS.get(id);
        if (list){
          WAITERS.delete(id);
          for (const fn of list){
            try { fn(id); } catch (_) {}
          }
        }
        resolve(id);
      },
      undefined,
      (err) => {
        console.warn('[aircraft_assets] failed to load', id, err);
        resolve(null);
      }
    );
  }))).then(() => {
    while (READY_CBS.length){
      const cb = READY_CBS.shift();
      try { cb(CACHE.size); } catch (_) {}
    }
    return CACHE.size;
  });
  return preloadPromise;
}

export function hasAircraftGlb(id){
  return CACHE.has(id);
}

export function loadedAircraftCount(){
  return CACHE.size;
}

export function onAircraftModelsReady(cb){
  if (typeof cb !== 'function') return;
  if (CACHE.size >= AIRCRAFT_GLB_IDS.length){
    try { cb(CACHE.size); } catch (_) {}
  } else {
    READY_CBS.push(cb);
  }
}

/* Clone a cached aircraft GLB and apply Switch 1/2/3 (Nearest + 3-step Arcade Cel + 1px Hull Outline) */
export function instantiateAircraftModel(id, opts){
  const tpl = CACHE.get(id);
  if (!tpl) return null;
  const o = opts || {};
  const clone = tpl.clone(true);
  clone.name = 'aircraft_glb_' + id;
  clone.userData.isUpgradedAircraft = true;
  clone.userData.aircraftId = id;

  // Apply 3-step Arcade Cel lighting (with per-instance material so stealth/hit flashes stay isolated!)
  applyArcadeCelMaterial(clone, { fog: o.fog !== undefined ? o.fog : true });
  if (o.outline !== false){
    attachHullOutline(clone, {
      color: o.outlineColor != null ? o.outlineColor : 0x080C14,
      px: o.outlinePx != null ? o.outlinePx : 1.05
    });
  }
  return clone;
}

/* Mount an upgraded GLB into bankGroup immediately if loaded; otherwise mount fallbackMesh
   with 3-step cel + outline and hot-swap seamlessly the instant the GLB resolves. */
export function mountUpgradedAirframe(id, bankGroup, fallbackMesh, opts){
  const o = opts || {};
  const slot = new THREE.Group();
  slot.name = 'airframe_slot_' + id;
  bankGroup.add(slot);

  const glb = instantiateAircraftModel(id, o);
  if (glb){
    slot.add(glb);
    return { slot, mesh: glb, upgraded: true };
  }

  // Fallback immediately so frame 1 is never blank
  if (fallbackMesh){
    applyArcadeCelMaterial(fallbackMesh, { fog: o.fog !== undefined ? o.fog : true });
    if (o.outline !== false) attachHullOutline(fallbackMesh, { px: o.outlinePx != null ? o.outlinePx : 1.05 });
    slot.add(fallbackMesh);
  }

  // Kick off preload if nobody started it yet, and register hot-swap
  if (AIRCRAFT_GLB_IDS.includes(id)){
    preloadAircraftModels();
    let list = WAITERS.get(id);
    if (!list){ list = []; WAITERS.set(id, list); }
    list.push(() => {
      // Only swap if slot is still mounted under bankGroup
      if (!slot.parent) return;
      const upgraded = instantiateAircraftModel(id, o);
      if (!upgraded) return;
      while (slot.children.length){
        const old = slot.children[0];
        slot.remove(old);
      }
      slot.add(upgraded);
    });
  }

  return { slot, mesh: fallbackMesh, upgraded: false };
}
