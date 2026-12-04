/* Nachat aquarium fish, drawn into the Fish Tank canvas.
   The kit (CC0) owns the swim. This file only places each model where the sim already put that fish. */
import * as THREE from "three";
import { FishActor, createFish, loadFish } from "./vendor/nachat/fish-kit.js";
import { createShrimp } from "./vendor/nachat/other/shrimp-kit.js";
import { createSquid, loadSquids } from "./vendor/nachat/other/squid-kit.js";

FishActor.softFins = false;

const TANK_W = 2.4;
const catalog = () => window.NACHAT_CATALOG || [];
const byKit = new Map();
function remember() {
  for (const row of catalog()) byKit.set(row.id, row);
}
remember();

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 30);
camera.position.set(0, 0, 8);
camera.lookAt(0, 0, 0);
const hemi = new THREE.HemisphereLight(0xd7f4ff, 0x163044, 1.35);
const sun = new THREE.DirectionalLight(0xfff6e4, 1.55);
sun.position.set(0.4, 1.2, 2.2);
const fill = new THREE.DirectionalLight(0x9ad7ff, 0.45);
fill.position.set(-1.2, -0.2, 1.4);
scene.add(hemi, sun, fill);

const renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: true,
  powerPreference: "high-performance"
});
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(1);

const OTHER_DIR = "./vendor/nachat/other/";
const loaded = new Set();
const loading = new Set();
const failed = new Set();
const actors = new Map();
const otherDims = new Map();
const pending = new Set();
let squidsLoading = false;
let squidsReady = false;
const aspectOf = new Map();
let lastMs = performance.now();
let bufW = 0, bufH = 0;

function rowOf(speciesId) {
  if (!speciesId || speciesId.indexOf("nf_") !== 0) return null;
  if (!byKit.size) remember();
  return byKit.get(speciesId.slice(3)) || null;
}

function ensureLoaded(kitId) {
  if (loaded.has(kitId) || loading.has(kitId) || failed.has(kitId)) return;
  loading.add(kitId);
  loadFish("./vendor/nachat/fish/", [kitId]).then(() => {
    loaded.add(kitId);
    loading.delete(kitId);
  }).catch((err) => {
    loading.delete(kitId);
    failed.add(kitId);
    console.warn("Fish model failed", kitId, err);
  });
}

/* How long a fish is drawn, in metres of tank. The sim's growth stage and the
   catalog length both feed it, so a baby stays small and an adult fills its place. */
function metresOf(row, f, z) {
  const stage = stageScale(f);
  const avg = ((row.cm && row.cm[0]) || 12) + ((row.cm && row.cm[1]) || 28);
  const frac = clamp(0.17 + (avg / 2) / 460, 0.2, 0.44);
  return TANK_W * frac * stage * (0.78 + z * 0.28);
}

/* The painted fish hand the click test a box; a model has to hand over the same
   box it was drawn in, or the outline and the tap land somewhere the fish is not. */
function measure(fish, cssW) {
  const row = rowOf(fish && fish.species);
  if (!row || !cssW) return null;
  if (row.kind === "squid" || row.kind === "shrimp") {
    const dims = otherDims.get(row.id);
    const len = (dims ? dims.len : 0.2) * (row.scale || 1);
    const w = len / TANK_W * cssW;
    return { bw: w, bh: w * (dims ? dims.aspect : 0.5) };
  }
  const z = fish.z == null ? 0.5 : fish.z;
  const w = metresOf(row, fish, z) / TANK_W * cssW;
  const aspect = aspectOf.get(row.id) || 0.42;
  return { bw: w, bh: w * aspect };
}

/* The squid and shrimp kits build their shapes in code and move themselves, so the tank
   pins each one to the place the sim already gave that animal. */
function ensureSquids() {
  if (squidsReady || squidsLoading) return;
  squidsLoading = true;
  loadSquids(OTHER_DIR, ["aori", "kouika"]).then(() => {
    squidsReady = true;
    squidsLoading = false;
  }).catch((err) => {
    squidsLoading = false;
    failed.add("squids");
    console.warn("Squid kit failed", err);
  });
}

function actorDims(actor, root) {
  try {
    const size = new THREE.Box3().setFromObject(root || actor.object).getSize(new THREE.Vector3());
    return {
      len: Math.max(0.01, size.z),
      aspect: clamp(size.y / Math.max(1e-4, size.z), 0.2, 1.2)
    };
  } catch (_) {
    return { len: 0.2, aspect: 0.5 };
  }
}

function paintOther(f, row, tankH, dt, motionOn) {
  const z = f.z == null ? 0.5 : f.z;
  const pos = new THREE.Vector3((f.x - 0.5) * TANK_W, (0.5 - f.y) * tankH, (z - 0.5) * 1.15);
  const right = f.vx > 0.004 ? true : f.vx < -0.004 ? false : (f.face || 1) !== -1;
  let rec = actors.get(f.id);

  if (row.kind === "squid") {
    ensureSquids();
    if (!squidsReady) return;
    if (!rec || rec.kind !== "squid") {
      if (rec && rec.actor) rec.actor.dispose();
      let actor;
      try {
        actor = createSquid(row.id);
      } catch (err) {
        console.warn("createSquid", row.id, err);
        return;
      }
      scene.add(actor.object);
      /* the kit carries the lure, the fishing line and a 1 m water-surface panel for its
         demo and ink effects; the tank has its own water, and that panel covered the glass */
      if (actor.fx && actor.fx.group) actor.fx.group.visible = false;
      if (actor.egi && actor.egi.obj) actor.egi.obj.visible = false;
      if (actor.line) actor.line.visible = false;
      otherDims.set(row.id, actorDims(actor, actor.squid && actor.squid.root));
      rec = { kind: "squid", actor: actor };
      actors.set(f.id, rec);
    }
    const a = rec.actor;
    if (a.home && a.home.copy) a.home.copy(pos);
    else if (a.home && a.home.set) a.home.set(pos.x, pos.y, pos.z);
    a.setMotion(motionOn === false || f.state === "rest" ? "hover" : (Math.abs(f.vx || 0) > 0.05 ? "swim" : "hover"));
    a.update(dt);
    /* the brain swims the root around home; the tank already owns the position, so put the
       root back at the group origin and let the pose (fins, arms) keep moving */
    a.object.position.copy(pos);
    if (a.squid && a.squid.root) {
      a.squid.root.position.set(0, 0, 0);
      a.squid.root.rotation.set(0, (right ? 1 : -1) * Math.PI / 2, 0);
    }
    return;
  }

  if (!rec) {
    if (pending.has(f.id)) return;
    pending.add(f.id);
    createShrimp(row.id, { folder: OTHER_DIR, range: 0.03, floorY: -tankH / 2 }).then((a) => {
      scene.add(a.object);
      /* the kit builds in millimetres and carries its own 0.001; multiply, never replace */
      const base = a.object.scale.clone();
      a.object.scale.copy(base).multiplyScalar(row.scale || 1);
      otherDims.set(row.id, { len: (a.length || 0.03) * (row.scale || 1), aspect: 0.42 });
      actors.set(f.id, { kind: "shrimp", actor: a });
    }).catch((err) => {
      failed.add(row.id);
      console.warn("createShrimp", row.id, err);
    }).finally(() => pending.delete(f.id));
    return;
  }
  const a = rec.actor;
  if (a.setMotion) a.setMotion(motionOn === false ? "graze" : (Math.abs(f.vx || 0) > 0.05 ? "swim" : "graze"));
  a.update(dt);
  a.object.position.copy(pos);
}

function frameCamera(cssW, cssH) {
  const tankH = TANK_W * (cssH / Math.max(1, cssW));
  camera.left = -TANK_W / 2;
  camera.right = TANK_W / 2;
  camera.top = tankH / 2;
  camera.bottom = -tankH / 2;
  camera.updateProjectionMatrix();
  return tankH;
}

function paint(ctx, cssW, cssH, pixelW, pixelH, fish, motionOn) {
  if (!ctx || !fish || cssW < 2 || cssH < 2) return;
  if (!byKit.size) remember();
  const models = [];
  for (let i = 0; i < fish.length; i++) {
    const row = rowOf(fish[i].species);
    if (row) models.push(fish[i]);
  }
  const now = performance.now();
  const dt = Math.min(0.05, Math.max(0, (now - lastMs) / 1000));
  lastMs = now;
  const seen = new Set();
  if (models.length) {
    const tankH = frameCamera(cssW, cssH);
    /* Resizing the buffer clears it, so only do it when the canvas really changed.
       Doing it every frame costs a full reallocation for nothing. */
    if (pixelW !== bufW || pixelH !== bufH) {
      bufW = pixelW;
      bufH = pixelH;
      renderer.setSize(pixelW, pixelH, false);
    }
    for (let i = 0; i < models.length; i++) {
      const f = models[i];
      const row = rowOf(f.species);
      seen.add(f.id);
      if (row.kind === "squid" || row.kind === "shrimp") {
        paintOther(f, row, tankH, dt, motionOn);
        continue;
      }
      ensureLoaded(row.id);
      if (!loaded.has(row.id)) continue;
      let actor = actors.get(f.id);
      if (!actor) {
        try {
          actor = createFish(row.id);
        } catch (err) {
          console.warn("createFish", row.id, err);
          continue;
        }
        actor.object.rotation.order = "YXZ";
        scene.add(actor.object);
        actors.set(f.id, actor);
        /* body depth against body length, for the click box */
        try {
          const size = new THREE.Box3().setFromObject(actor.object).getSize(new THREE.Vector3());
          if (size.z > 1e-4 && size.y > 1e-4) aspectOf.set(row.id, clamp(size.y / size.z, 0.18, 0.9));
        } catch (_) {}
      }
      const z = f.z == null ? 0.5 : f.z;
      const metres = metresOf(row, f, z);
      const sc = metres / Math.max(0.02, actor.length);
      actor.object.scale.setScalar(sc);
      actor.object.position.set((f.x - 0.5) * TANK_W, (0.5 - f.y) * tankH, (z - 0.5) * 1.15);
      const faceRight = f.vx > 0.004 ? true : f.vx < -0.004 ? false : (f.face || 1) !== -1;
      actor.object.rotation.set(clamp(-(f.vy || 0) * 1.2, -0.35, 0.35), faceRight ? Math.PI / 2 : -Math.PI / 2, 0);
      const speed = Math.abs(f.vx || 0) * TANK_W;
      let motion = "swim";
      if (motionOn === false || f.state === "rest" || f.state === "hover") motion = "hover";
      else if (f.state === "eat") motion = "bite";
      else if (f.state === "flee") motion = "power";
      else if (speed < 0.02) motion = "hover";
      else if (speed > 0.28) motion = "power";
      actor.setMotion(motion);
      actor.setDetail(models.length > 16 || z < 0.38 ? "low" : "high");
      actor.drive = { speed: motion === "hover" ? 0 : speed, turnRate: 0 };
      actor.update(dt);
    }
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0, cssW, cssH);
  }
  for (const [id, actor] of actors) {
    if (seen.has(id)) continue;
    if (actor && actor.actor) actor.actor.dispose();
    else if (actor && actor.dispose) actor.dispose();
    actors.delete(id);
  }
}

function stageScale(f) {
  const hours = f.growthHours || 0;
  if (hours >= 96) return 0.95;
  if (hours >= 24) return 1;
  if (hours >= 12) return 0.84;
  if (hours >= 6) return 0.7;
  if (hours >= 2) return 0.55;
  return 0.42;
}

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

window.FishTankModels = {
  paint: paint,
  measure: measure,
  ready: function (speciesId) {
    const row = rowOf(speciesId);
    return !!(row && loaded.has(row.id));
  },
  status: function () {
    return { loaded: loaded.size, loading: loading.size, failed: failed.size, actors: actors.size };
  }
};
