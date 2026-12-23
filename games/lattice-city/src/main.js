// main.js — Lattice City 3D v1.0 (ExcavationPro Industrial Archipelago Builder)
// Animated 3D Main Menu + Day/Night Cycle & Coastal Weather + Procedural WebAudio SFX +
// Delta-Compressed Browser Save (<10KB) + Share Codes + Global Live Leaderboard.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { applyArcadeCelMaterial, attachHullOutline } from './pixel_shader.js?v=1.0j';
import { IslandTerrain, GRID, TILE, HALF_WORLD, MAT, ZONE, SEA_LEVEL } from './terrain.js?v=1.0j';
import { LatticeCitySim, BUILDINGS, VEHICLE_CATALOG } from './sim.js?v=1.0j';
import {
  SoundEngine, MayorAnnouncer, EnvironmentController, loadOptions, saveOptions,
} from './audio_env.js?v=1.0j';

export const GAME_VERSION = 'v1.0';
const SAVE_KEY = 'lc-v10-delta-save';
const LEGACY_KEYS = [
  'lygo-lattice-city-v4-save',
  'lygo-lattice-city-v42-save',
  'lattice_city_save_v1',
  'lattice_city_save_v2',
  'lattice_city_save_v3',
];
const HALL_KEY = 'lygo-lattice-city-hall';
const LEDGER_SUBMIT = 'https://deepseekoracle-lattice-marines-ledger.hf.space/arcade/submit';
const LEDGER_READ = 'https://huggingface.co/datasets/DeepSeekOracle/lattice-marines-wins/resolve/main/arcade.json';

const MODEL_FILES = [
  'excavator_tracks', 'excavator_house', 'excavator_boom',
  'dumptruck_chassis', 'dumptruck_bed', 'bulldozer_hd',
  'mine_tower', 'smelter', 'diesel_gen', 'depot',
  'settlement', 'market_rec', 'police_hq', 'export_dock',
  'farm', 'timber_mill',
  'fire_depot', 'hospital',
  'police_car', 'fire_truck', 'ambulance', 'city_car',
];

const CARGO_COLORS = {
  iron: 0xb85232,
  coal: 0x262a32,
  rock: 0x7c828a,
  dirt: 0x8e643c,
  oilSands: 0x3b2a1e,
};

const FX_COLORS = {
  iron: 0xc95a34,
  coal: 0x2b303a,
  rock: 0x8c929c,
  dirt: 0x9c6e42,
  oilSands: 0x4a3424,
  splash: 0x7dd3fc,
  smoke: 0xcbd5e1,
};

const $ = (id) => document.getElementById(id);

function fmtNum(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ============================================================================
// MEMORY-BOUNDED PARTICLE FX SYSTEM
// ============================================================================
class ParticleSystem {
  constructor(scene) {
    this.pool = [];
    this.maxParticles = 220;
    this.enabled = true;
    this.group = new THREE.Group();
    this.geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    this.mats = {};
    for (const [k, hex] of Object.entries(FX_COLORS)) {
      this.mats[k] = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.85,
        flatShading: true,
        transparent: k === 'smoke' || k === 'splash',
        opacity: k === 'smoke' ? 0.65 : k === 'splash' ? 0.85 : 1.0,
      });
    }
    scene.add(this.group);
  }

  burst(x, y, z, kind = 'dirt', count = 8) {
    if (!this.enabled) return;
    const mat = this.mats[kind] || this.mats.dirt;
    const isSmoke = kind === 'smoke';
    for (let i = 0; i < count; i++) {
      if (this.pool.length >= this.maxParticles) {
        const old = this.pool.shift();
        this.group.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(this.geo, mat);
      const sc = isSmoke ? (0.85 + Math.random() * 0.9) : (0.45 + Math.random() * 0.72);
      mesh.scale.setScalar(sc);
      mesh.position.set(
        x + (Math.random() - 0.5) * (isSmoke ? 0.8 : 1.4),
        y + (Math.random() * 0.5),
        z + (Math.random() - 0.5) * (isSmoke ? 0.8 : 1.4),
      );
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: (Math.random() - 0.5) * (isSmoke ? 1.4 : 4.2),
        vy: isSmoke ? (2.2 + Math.random() * 1.6) : (3.2 + Math.random() * 4.2),
        vz: (Math.random() - 0.5) * (isSmoke ? 1.4 : 4.2),
        gravity: isSmoke ? -0.4 : 12.5,
        life: 0,
        maxLife: isSmoke ? (1.8 + Math.random() * 1.1) : (0.65 + Math.random() * 0.42),
        isSmoke,
      });
    }
  }

  update(dt) {
    for (let i = this.pool.length - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        this.pool.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 2.4;
      p.mesh.rotation.y += dt * 1.9;
      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar(p.isSmoke ? (0.8 + t * 2.0) : Math.max(0.05, (1 - t) * 0.95));
    }
  }
}

// ============================================================================
// MAIN 3D ENGINE, ANIMATED MAIN MENU & STUDIO HUD CONTROLLER (v1.0)
// ============================================================================
class LatticeCityApp {
  constructor() {
    this.canvas = $('glCanvas');
    this.models = {};
    this.modelsLoaded = 0;
    this.modelsReady = false;

    this._purgeLegacyCache();
    this.options = loadOptions();
    this.sound = new SoundEngine(this.options);
    this.mayor = new MayorAnnouncer(this.options, this.sound, (text, kind) => this._showMayorBanner(text, kind));

    // Start on the live animated Main Menu screen!
    this.inMainMenu = true;
    this.menuOrbitAngle = 0.42;

    this.tool = 'dig';
    this.digDepth = 3;
    this.overlayMode = 'zones';
    this.cityName = 'ExcavationPro Haven';
    this.mayorName = 'Lightfather';

    // Smooth orbital camera rig
    this.camTarget = new THREE.Vector3(-4, 1.5, 4);
    this.camYaw = Math.PI * 0.24;
    this.camPitch = 0.62;
    this.camDist = 152;
    this.goalTarget = this.camTarget.clone();
    this.goalYaw = this.camYaw;
    this.goalPitch = this.camPitch;
    this.goalDist = this.camDist;

    this.keys = new Set();
    this.pointer = new THREE.Vector2(-99, -99);
    this.raycaster = new THREE.Raycaster();
    this.hoverTile = null;
    this.dragStartTile = null;
    this.draggingCam = false;
    this.panningCam = false;
    this.painting = false;
    this.lastPtr = { x: 0, y: 0 };

    this.bldgMeshes = new Map();
    this.vehMeshes = new Map();
    this.selectedVehicleId = null;
    this.assigningVehicleId = null;
    this._fleetUiSig = '';
    this.floaters = [];
    this._projVec = new THREE.Vector3();
    this.smokeTimer = 0;
    this.uiTimer = 0;
    this.autosaveTimer = 0;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this._initRenderer();
    this._initWorld(12345, false);
    this._initCursor();
    this._applyOptions(false);
    this._bindControls();
    this._bindUI();
    this._refreshMainMenuState();

    this._loadModels().then(() => {
      this.modelsReady = true;
      this._syncBuildings();
      this._syncVehicles();
      this._updateHUD(true);
    });

    this._exposeQA();
    this._loop();
  }

  _purgeLegacyCache() {
    try {
      for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    } catch (_) {}
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88c2e0);
    this.scene.fog = new THREE.FogExp2(0x88c2e0, 0.0014);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.8, 1150);

    const hemi = new THREE.HemisphereLight(0xdff4ff, 0x5c6448, 0.92);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sun = new THREE.DirectionalLight(0xfff4dc, 1.85);
    sun.position.set(115, 165, 84);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 25;
    sun.shadow.camera.far = 520;
    const d = 285;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight(0x89c4ff, 0.45);
    rim.position.set(-90, 52, -75);
    this.scene.add(rim);
    this.rimLight = rim;

    this.env = new EnvironmentController(this.scene, this.sunLight, this.hemiLight, this.rimLight);

    this.bldgGroup = new THREE.Group();
    this.vehGroup = new THREE.Group();
    this.walkerGroup = new THREE.Group();
    this.scene.add(this.bldgGroup, this.vehGroup, this.walkerGroup);
    this._initWalkerMeshes();
    this.fx = new ParticleSystem(this.scene);

    this._onResize();
    window.addEventListener('resize', () => this._onResize());
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._webglLost = true;
    }, false);
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._webglLost = false;
      this._onResize();
    }, false);
  }

  _onResize() {
    const wrap = $('stageWrap');
    const w = Math.max(320, wrap ? wrap.clientWidth : window.innerWidth);
    const h = Math.max(240, wrap ? wrap.clientHeight : window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _clearSceneActors() {
    for (const grp of this.bldgMeshes.values()) this.bldgGroup.remove(grp);
    this.bldgMeshes.clear();
    for (const rig of this.vehMeshes.values()) this.vehGroup.remove(rig.root);
    this.vehMeshes.clear();
  }

  _initWorld(seed = 12345, loadSave = false) {
    this._clearSceneActors();
    if (this.terrain) this.scene.remove(this.terrain.group);
    this.terrain = new IslandTerrain(seed);
    this.scene.add(this.terrain.group);
    this.sim = new LatticeCitySim(this.terrain);
    this.sim.onMayorEvent = (kind, text, key) => {
      if (!this.mayor || this.inMainMenu) return;
      if (kind === 'milestone') {
        this.mayor.speakNow(text, key, { milestone: true, cooldownMs: 15000, inMainMenu: this.inMainMenu });
      } else if (kind === 'mayor') {
        this.mayor.speakNow(text, key, { milestone: false, cooldownMs: 55000, inMainMenu: this.inMainMenu });
      } else {
        this.mayor.queueNews(text, key, 45000);
      }
    };
    if (loadSave) this._tryLoadSave();
    this.terrain.rebuildMesh();
    this.terrain.rebuildOverlay(this.overlayMode, this.sim.crimeField, this.sim.trafficField);
  }

  _initCursor() {
    this.cursorGroup = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1, 0.28, 1);
    this.cursorMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.cursorFill = new THREE.Mesh(boxGeo, this.cursorMat);
    const edgeGeo = new THREE.EdgesGeometry(boxGeo);
    this.cursorEdgeMat = new THREE.LineBasicMaterial({ color: 0xfef08a });
    this.cursorEdge = new THREE.LineSegments(edgeGeo, this.cursorEdgeMat);
    this.cursorGroup.add(this.cursorFill, this.cursorEdge);
    this.cursorGroup.visible = false;
    this.scene.add(this.cursorGroup);

    // 3D Glowing Selection Ring under selected Excavator / Dump Truck / Bulldozer!
    const selGeo = new THREE.RingGeometry(1.75, 2.25, 28);
    selGeo.rotateX(-Math.PI / 2);
    this.unitSelectRing = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({ color: 0xffc233, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.unitSelectRing.visible = false;
    this.unitSelectRing.renderOrder = 6;
    this.scene.add(this.unitSelectRing);

    // 3D Assigned Work-Area Beacon Ring
    const asgGeo = new THREE.RingGeometry(2.4, 2.9, 28);
    asgGeo.rotateX(-Math.PI / 2);
    this.unitAssignRing = new THREE.Mesh(
      asgGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    this.unitAssignRing.visible = false;
    this.unitAssignRing.renderOrder = 5;
    this.scene.add(this.unitAssignRing);
  }

  async _loadModels() {
    const loader = new GLTFLoader();
    const jobs = MODEL_FILES.map((name) => new Promise((resolve) => {
      loader.load(
        `./assets/models/${name}.glb?v=1.0`,
        (gltf) => {
          const root = gltf.scene;
          applyArcadeCelMaterial(root, { fog: true });
          root.traverse((n) => {
            if (n.isMesh) {
              n.castShadow = true;
              n.receiveShadow = true;
            }
          });
          this.models[name] = root;
          this.modelsLoaded++;
          resolve();
        },
        undefined,
        (err) => {
          console.error(`Failed to load GLB ${name}:`, err);
          resolve();
        },
      );
    }));
    await Promise.all(jobs);
  }

  _instantiateModel(name, outlinePx = 1.15) {
    const proto = this.models[name];
    if (!proto) {
      const fb = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 2.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b }),
      );
      fb.position.y = 1.2;
      return fb;
    }
    const inst = proto.clone(true);
    attachHullOutline(inst, { color: 0x0b1018, px: outlinePx });
    return inst;
  }

  // Instanced 7-Part Articulated 3D Living Citizens (legs, arms, jacket, head, hardhat/hair — 7 draw calls total!)
  _initWalkerMeshes() {
    this.maxWalkers = 80;
    const legGeo = new THREE.BoxGeometry(0.16, 0.56, 0.18);
    legGeo.translate(0, -0.28, 0); // Pivot at hip for smooth natural leg swing!
    const armGeo = new THREE.BoxGeometry(0.13, 0.48, 0.14);
    armGeo.translate(0, -0.24, 0); // Pivot at shoulder for natural arm swing!
    const torsoGeo = new THREE.BoxGeometry(0.44, 0.56, 0.26);
    const headGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const hatGeo = new THREE.BoxGeometry(0.38, 0.14, 0.38);

    const legMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true });
    const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, flatShading: true });
    const armMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, flatShading: true });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.80, flatShading: true });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, flatShading: true });

    const mk = (geo, mat, cast = false) => {
      const m = new THREE.InstancedMesh(geo, mat, this.maxWalkers);
      m.castShadow = cast;
      m.frustumCulled = false;
      this.walkerGroup.add(m);
      return m;
    };
    this.walkerLegL = mk(legGeo, legMat, true);
    this.walkerLegR = mk(legGeo, legMat, true);
    this.walkerBodies = mk(torsoGeo, torsoMat, true);
    this.walkerArmL = mk(armGeo, armMat, false);
    this.walkerArmR = mk(armGeo, armMat, false);
    this.walkerHeads = mk(headGeo, headMat, false);
    this.walkerHats = mk(hatGeo, hatMat, false);

    this._walkerDummy = new THREE.Object3D();
    // Role-coded jacket palette: 0=Blue Commuter/Shopper, 1=Teal Civic/Market, 2=Amber Hi-Vis Industry/Fleet,
    // 3=Crimson Accent, 4=Forest Farm/Timber, 5=Slate Unemployed/Seeking
    this._walkerColors = [
      new THREE.Color(0x3b82f6), new THREE.Color(0x14b8a6), new THREE.Color(0xf59e0b),
      new THREE.Color(0xef4444), new THREE.Color(0x22c55e), new THREE.Color(0x64748b),
    ];
    this._walkerPants = [
      new THREE.Color(0x1e293b), new THREE.Color(0x334155), new THREE.Color(0x3b4963),
      new THREE.Color(0x475569), new THREE.Color(0x4b5563),
    ];
    this._walkerSkins = [
      new THREE.Color(0xf4cfa8), new THREE.Color(0xe6b892), new THREE.Color(0xc99268),
      new THREE.Color(0x9a6544), new THREE.Color(0xf9dcc4),
    ];
    this._walkerHair = [
      new THREE.Color(0x1e222b), new THREE.Color(0x4a3525), new THREE.Color(0x8c5a32),
      new THREE.Color(0x2d3340), new THREE.Color(0x523c28),
    ];
    this._hardhatCol = new THREE.Color(0xfbbf24);
  }

  _syncWalkerMeshes() {
    if (!this.walkerBodies || !this.sim) return;
    const rawList = this.sim.walkers || [];
    // Render ONLY citizens currently outside on sidewalks/crosswalks (indoors citizens are inside Homes/Work/Shops!)
    const list = [];
    for (let k = 0; k < rawList.length && list.length < this.maxWalkers; k++) {
      if (!rawList[k].indoors) list.push(rawList[k]);
    }
    const cnt = list.length;
    const d = this._walkerDummy;
    const t = this.terrain;

    this.walkerLegL.count = cnt;
    this.walkerLegR.count = cnt;
    this.walkerBodies.count = cnt;
    this.walkerArmL.count = cnt;
    this.walkerArmR.count = cnt;
    this.walkerHeads.count = cnt;
    this.walkerHats.count = cnt;

    for (let i = 0; i < cnt; i++) {
      const p = list[i];
      const y = t.heightAtWorld(p.rx, p.rz) + 0.08;
      const moving = !(p.dwellTimer > 0) && (p.curSpeed || 0) > 0.15;
      const swing = moving ? Math.sin(p.phase) * 0.56 : 0.0;
      const bob = moving ? Math.abs(Math.sin(p.phase)) * 0.07 : 0.0;
      const sinY = Math.sin(p.yaw), cosY = Math.cos(p.yaw);
      // Right vector in world XZ for placing left/right hips & shoulders accurately
      const rightX = cosY, rightZ = -sinY;

      const jacketCol = this._walkerColors[(p.colorIdx || 0) % this._walkerColors.length];
      const pantsCol = this._walkerPants[p.id % this._walkerPants.length];
      const skinCol = this._walkerSkins[(p.skinIdx || 0) % this._walkerSkins.length];
      const hatCol = p.isWorker ? this._hardhatCol : this._walkerHair[p.id % this._walkerHair.length];

      d.rotation.order = 'YXZ';
      d.scale.set(1, 1, 1);

      // Left & Right Legs (counter-swinging smoothly from hips at y + 0.58)
      const hipY = y + 0.58 + bob * 0.4;
      d.position.set(p.rx - rightX * 0.11, hipY, p.rz - rightZ * 0.11);
      d.rotation.set(swing, p.yaw, 0);
      d.updateMatrix();
      this.walkerLegL.setMatrixAt(i, d.matrix);
      this.walkerLegL.setColorAt(i, pantsCol);

      d.position.set(p.rx + rightX * 0.11, hipY, p.rz + rightZ * 0.11);
      d.rotation.set(-swing, p.yaw, 0);
      d.updateMatrix();
      this.walkerLegR.setMatrixAt(i, d.matrix);
      this.walkerLegR.setColorAt(i, pantsCol);

      // Torso / Role Jacket
      d.position.set(p.rx, y + 0.86 + bob, p.rz);
      d.rotation.set(moving ? 0.05 : 0, p.yaw, 0);
      d.updateMatrix();
      this.walkerBodies.setMatrixAt(i, d.matrix);
      this.walkerBodies.setColorAt(i, jacketCol);

      // Left & Right Arms (natural opposite swing to legs from shoulders at y + 1.10)
      const shY = y + 1.10 + bob;
      d.position.set(p.rx - rightX * 0.28, shY, p.rz - rightZ * 0.28);
      d.rotation.set(-swing * 0.85, p.yaw, 0.06);
      d.updateMatrix();
      this.walkerArmL.setMatrixAt(i, d.matrix);
      this.walkerArmL.setColorAt(i, jacketCol);

      d.position.set(p.rx + rightX * 0.28, shY, p.rz + rightZ * 0.28);
      d.rotation.set(swing * 0.85, p.yaw, -0.06);
      d.updateMatrix();
      this.walkerArmR.setMatrixAt(i, d.matrix);
      this.walkerArmR.setColorAt(i, jacketCol);

      // Head
      d.position.set(p.rx, y + 1.30 + bob, p.rz);
      d.rotation.set(0, p.yaw, 0);
      d.updateMatrix();
      this.walkerHeads.setMatrixAt(i, d.matrix);
      this.walkerHeads.setColorAt(i, skinCol);

      // Safety Hardhat (Industry / Fleet Operators) or Hair/Cap (Citizens)
      d.scale.set(p.isWorker ? 1.08 : 0.92, p.isWorker ? 1.05 : 0.68, p.isWorker ? 1.08 : 0.92);
      d.position.set(p.rx, y + 1.50 + bob, p.rz);
      d.updateMatrix();
      this.walkerHats.setMatrixAt(i, d.matrix);
      this.walkerHats.setColorAt(i, hatCol);
    }

    for (const m of [this.walkerLegL, this.walkerLegR, this.walkerBodies, this.walkerArmL, this.walkerArmR, this.walkerHeads, this.walkerHats]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  _syncBuildings() {
    const alive = new Set();
    for (const b of this.sim.buildings) {
      alive.add(b.id);
      let grp = this.bldgMeshes.get(b.id);
      if (!grp) {
        grp = new THREE.Group();
        const mdl = this._instantiateModel(b.type, 1.1);
        // Scale buildings cleanly to 5.2m parcels (2x2 = 10.4m city blocks)
        mdl.scale.setScalar(1.22);
        grp.add(mdl);
        this.bldgGroup.add(grp);
        this.bldgMeshes.set(b.id, grp);
      }
      const wx = (b.tx + b.size * 0.5) * TILE - HALF_WORLD;
      const wz = (b.tz + b.size * 0.5) * TILE - HALF_WORLD;
      grp.position.set(wx, b.y, wz);
    }
    for (const [id, grp] of this.bldgMeshes.entries()) {
      if (!alive.has(id)) {
        this.bldgGroup.remove(grp);
        this.bldgMeshes.delete(id);
      }
    }
  }

  _buildVehicleRig(v) {
    const root = new THREE.Group();
    const refs = { root };

    if (v.kind === 'excavator') {
      root.add(this._instantiateModel('excavator_tracks', 1.15));
      const housePivot = new THREE.Group();
      housePivot.position.set(0, 0.84, 0);
      housePivot.add(this._instantiateModel('excavator_house', 1.15));
      root.add(housePivot);

      const boomPivot = new THREE.Group();
      boomPivot.position.set(0.32, 0.62, 0.82);
      boomPivot.add(this._instantiateModel('excavator_boom', 1.15));
      housePivot.add(boomPivot);

      refs.housePivot = housePivot;
      refs.boomPivot = boomPivot;
    } else if (v.kind === 'dumptruck') {
      root.add(this._instantiateModel('dumptruck_chassis', 1.15));
      const bedPivot = new THREE.Group();
      bedPivot.position.set(0, 0.95, -1.45);
      bedPivot.add(this._instantiateModel('dumptruck_bed', 1.15));

      const cargoGeo = new THREE.BoxGeometry(1.72, 0.62, 2.45);
      const cargoMat = new THREE.MeshStandardMaterial({
        color: CARGO_COLORS.dirt,
        roughness: 0.9,
        flatShading: true,
      });
      const cargoMesh = new THREE.Mesh(cargoGeo, cargoMat);
      cargoMesh.position.set(0, 0.88, 1.38);
      cargoMesh.castShadow = true;
      cargoMesh.visible = false;
      bedPivot.add(cargoMesh);
      root.add(bedPivot);

      refs.bedPivot = bedPivot;
      refs.cargoMesh = cargoMesh;
      refs.cargoMat = cargoMat;
    } else if (v.kind === 'bulldozer') {
      root.add(this._instantiateModel('bulldozer_hd', 1.15));
      root.scale.setScalar(0.84);
    } else if (v.isCity) {
      // City & Emergency Vehicles (Police Cruiser, Fire Truck, Ambulance, Commuter Car) at exact road scale!
      root.add(this._instantiateModel(v.kind, 1.0));
      if (v.kind === 'police_car' || v.kind === 'fire_truck' || v.kind === 'ambulance') {
        const sGeo = new THREE.SphereGeometry(0.18, 6, 6);
        const sMatA = new THREE.MeshBasicMaterial({ color: v.kind === 'police_car' ? 0x3b82f6 : 0xef4444 });
        const sMatB = new THREE.MeshBasicMaterial({ color: v.kind === 'ambulance' ? 0xffffff : 0xef4444 });
        const beaconA = new THREE.Mesh(sGeo, sMatA);
        const beaconB = new THREE.Mesh(sGeo, sMatB);
        const by = v.kind === 'fire_truck' ? 2.04 : (v.kind === 'ambulance' ? 1.92 : 1.32);
        const bz = v.kind === 'fire_truck' ? 1.52 : (v.kind === 'ambulance' ? 0.55 : -0.05);
        beaconA.position.set(-0.28, by, bz);
        beaconB.position.set(0.28, by, bz);
        root.add(beaconA, beaconB);
        refs.beaconA = beaconA;
        refs.beaconB = beaconB;
      }
    } else {
      root.add(this._instantiateModel('bulldozer_hd', 1.15));
    }

    if (v.kind === 'excavator' || v.kind === 'dumptruck') {
      // Crisp heavy-iron scale (~2.05m wide, ~2.1m tall -> +3.2m clearance under 5.4m street lights!)
      root.scale.setScalar(0.84);
    }

    this.vehGroup.add(root);
    return refs;
  }

  _syncVehicles() {
    const alive = new Set();
    const strobe = Math.floor(this.elapsed * 7) % 2 === 0;
    for (const v of this.sim.vehicles) {
      alive.add(v.id);
      let rig = this.vehMeshes.get(v.id);
      if (!rig) {
        rig = this._buildVehicleRig(v);
        this.vehMeshes.set(v.id, rig);
      }
      rig.root.visible = !v.parked;
      if (v.parked) continue;

      const px = v.rx != null ? v.rx : v.x;
      const pz = v.rz != null ? v.rz : v.z;
      const hC = this.terrain.heightAtWorld(px, pz);
      const vt = this.terrain.worldToTile(px, pz);
      const isOc = this.terrain.inBounds(vt.x, vt.z) && this.terrain.oceanMask[this.terrain.idx(vt.x, vt.z)];
      const y = isOc ? Math.max(SEA_LEVEL + 0.08, hC) : hC;
      rig.root.position.set(px, y, pz);

      const fwdX = Math.sin(v.yaw), fwdZ = Math.cos(v.yaw);
      const rightX = Math.cos(v.yaw), rightZ = -Math.sin(v.yaw);
      const hF = this.terrain.heightAtWorld(px + fwdX * 1.4, pz + fwdZ * 1.4);
      const hB = this.terrain.heightAtWorld(px - fwdX * 1.4, pz - fwdZ * 1.4);
      const hR = this.terrain.heightAtWorld(px + rightX * 1.1, pz + rightZ * 1.1);
      const hL = this.terrain.heightAtWorld(px - rightX * 1.1, pz - rightZ * 1.1);
      const pitch = Math.max(-0.42, Math.min(0.42, Math.atan2(hB - hF, 2.8)));
      const roll = Math.max(-0.35, Math.min(0.35, Math.atan2(hL - hR, 2.2)));

      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.y = v.yaw;
      rig.root.rotation.x = pitch;
      rig.root.rotation.z = roll;

      if (rig.housePivot) rig.housePivot.rotation.y = v.houseYaw || 0;
      if (rig.boomPivot) rig.boomPivot.rotation.x = v.boomPitch || 0;
      if (rig.bedPivot) {
        rig.bedPivot.rotation.x = -(v.bedTilt || 0);
        const hasCargo = v.cargoQty > 0;
        rig.cargoMesh.visible = hasCargo;
        if (hasCargo && v.cargoType && CARGO_COLORS[v.cargoType]) {
          rig.cargoMat.color.setHex(CARGO_COLORS[v.cargoType]);
        }
      }
      if (rig.beaconA && rig.beaconB) {
        rig.beaconA.visible = strobe;
        rig.beaconB.visible = !strobe;
      }
    }
    for (const [id, rig] of this.vehMeshes.entries()) {
      if (!alive.has(id)) {
        this.vehGroup.remove(rig.root);
        this.vehMeshes.delete(id);
      }
    }
  }

  // ---- Main Menu & Game Transitions ---------------------------------------
  _refreshMainMenuState() {
    const hasSave = !!localStorage.getItem(SAVE_KEY);
    const btnCont = $('btnMenuContinue');
    const meta = $('menuSaveMeta');
    if (btnCont) btnCont.style.display = hasSave ? 'flex' : 'none';
    if (hasSave && meta) {
      try {
        const d = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
        meta.textContent = `DAY ${d.day || 0} · ISLAND +${d.stats?.landReclaimed || 0} · ${(new Blob([localStorage.getItem(SAVE_KEY)]).size / 1024).toFixed(1)} KB`;
      } catch (_) {}
    }
    const seedEl = $('menuProfileSeed');
    if (seedEl) seedEl.textContent = `#${this.terrain.seed}`;
  }

  enterGame(mode = 'new', customSeed = null) {
    this.sound.unlock();
    this.sound.playChime();
    if (mode === 'continue') {
      this._initWorld(12345, true);
    } else if (mode === 'seed' && customSeed) {
      this._initWorld(customSeed, false);
    } else if (mode === 'new') {
      // Fresh colony on default or current seed if still day <= 2, else new seed
      if (this.sim.day > 2) this._initWorld(12345, false);
    }
    if (this.modelsReady) {
      this._syncBuildings();
      this._syncVehicles();
    }
    this.inMainMenu = false;
    this.sound.setSceneMode(false);
    $('mainMenuScreen')?.classList.remove('is-on');
    document.body.classList.remove('menu-active');
    this.setView('overview');
    this._updateHUD(true);
    this._renderFleetRosterUI(true);
    this._setToast('Lattice City 3D v1.0 Online — Click any Excavator, Truck or Dozer to inspect & assign!');
    if (this.mayor) {
      setTimeout(() => {
        if (!this.inMainMenu && this.mayor) {
          this.mayor.speakNow(
            mode === 'continue'
              ? `Welcome back Mayor. ${this.cityName} operations resumed on Day ${this.sim.day}.`
              : 'Welcome Mayor. Lattice City archipelago operations are online. Starter fleet ready for assignment.',
            'welcome_mayor',
            { milestone: false, cooldownMs: 25000, inMainMenu: this.inMainMenu },
          );
        }
      }, 320);
    }
  }

  openMainMenu() {
    this.sound.playClick();
    if (this.mayor) this.mayor.silence();
    this._closeModals();
    this.inMainMenu = true;
    this.sound.setSceneMode(true);
    this._refreshMainMenuState();
    $('mainMenuScreen')?.classList.add('is-on');
    document.body.classList.add('menu-active');
  }

  // ---- Options & Audio Persistence ----------------------------------------
  _applyOptions(save = true) {
    const o = this.options;
    if (save) saveOptions(o);

    // Graphics quality & browser memory/cache management
    if (o.quality === 'performance') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.fx.maxParticles = 60;
    } else if (o.quality === 'balanced') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.fx.maxParticles = 140;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.fx.maxParticles = 240;
    }
    this.fx.enabled = o.particles !== false;

    // Sync Music Volume to LYGO Radio player kit + update Menu/16-bit BGM volumes
    if (window.LatticeRadio && typeof window.LatticeRadio.setVol === 'function') {
      window.LatticeRadio.setVol(Math.max(0, Math.min(1, (o.masterVol ?? 0.80) * (o.musicVol ?? 0.55))));
    }
    if (this.mayor && (o.mayorVoiceOn === false || o.ttsVoiceStyle === 'off')) this.mayor.silence();
    if (this.mayor) this.mayor._pickBestVoice();
    this.sound.syncMusicState();

    this._syncOptionsUI();
  }

  _syncOptionsUI() {
    const o = this.options;
    const setVal = (id, v) => { const el = $(id); if (el) el.value = String(v); };
    const setTxt = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    const setChk = (id, b) => { const el = $(id); if (el) el.checked = !!b; };
    setVal('optMasterVol', Math.round((o.masterVol ?? 0.80) * 100));
    setTxt('optMasterVal', `${Math.round((o.masterVol ?? 0.80) * 100)}%`);
    setVal('optSfxVol', Math.round((o.sfxVol ?? 0.70) * 100));
    setTxt('optSfxVal', `${Math.round((o.sfxVol ?? 0.70) * 100)}%`);
    setVal('optAmbienceVol', Math.round((o.ambienceVol ?? 0.45) * 100));
    setTxt('optAmbienceVal', `${Math.round((o.ambienceVol ?? 0.45) * 100)}%`);
    setVal('optAmbientBgmVol', Math.round((o.ambientBgmVol ?? 0.24) * 100));
    setTxt('optAmbientBgmVal', `${Math.round((o.ambientBgmVol ?? 0.24) * 100)}%`);
    setVal('optMenuMusicVol', Math.round((o.menuMusicVol ?? 0.30) * 100));
    setTxt('optMenuMusicVal', `${Math.round((o.menuMusicVol ?? 0.30) * 100)}%`);
    setVal('optMayorVoiceVol', Math.round((o.mayorVoiceVol ?? 0.72) * 100));
    setTxt('optMayorVoiceVal', `${Math.round((o.mayorVoiceVol ?? 0.72) * 100)}%`);
    setVal('optMusicVol', Math.round((o.musicVol ?? 0.55) * 100));
    setTxt('optMusicVal', `${Math.round((o.musicVol ?? 0.55) * 100)}%`);
    setChk('optMenuMusicOn', o.menuMusicOn !== false);
    setChk('optAmbientBgmOn', o.ambientBgmOn !== false);
    setChk('optMayorVoiceOn', o.mayorVoiceOn !== false);
    setVal('optTtsVoiceStyle', o.ttsVoiceStyle || 'uk_female');
    setVal('optDayNight', o.dayNightMode || 'dynamic');
    setVal('optWeather', o.weatherMode || 'dynamic');
    setVal('optQuality', o.quality || 'high');
    setVal('optAutosave', String(o.autosaveMin ?? 2));
    setChk('optParticles', o.particles !== false);
    setChk('optFloatingNums', o.floatingNums !== false);

    const cacheEl = $('optCacheInfo');
    if (cacheEl) {
      const sz = this.getSaveSizeBytes();
      cacheEl.textContent = sz > 0
        ? `Delta save footprint: ${(sz / 1024).toFixed(2)} KB (97% compressed · safe for browser cache)`
        : 'No saved island in browser storage yet (delta save uses ~3–12 KB).';
    }
  }

  // ---- Controls & Raycast Tile Interaction --------------------------------
  _bindControls() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    c.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (this.inMainMenu) return;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this._updatePointerNDC(e);
      if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
        this.draggingCam = true;
      } else if (e.button === 1) {
        this.panningCam = true;
      } else if (e.button === 0) {
        this._raycastHover();
        // 1. If player is assigning a selected heavy unit's work zone, lock that unit to the clicked tile!
        if (this.assigningVehicleId) {
          if (this.hoverTile) {
            const v = this.sim.assignVehicleArea(this.assigningVehicleId, this.hoverTile.x, this.hoverTile.z);
            this.assigningVehicleId = null;
            if (v) {
              this.sound.playChime();
              const tw = this.terrain.tileToWorld(this.hoverTile.x, this.hoverTile.z);
              this._spawnFloater(tw.x, this.terrain.heightAtWorld(tw.x, tw.z) + 0.8, tw.z, `📍 ${v.callsign} ASSIGNED!`, 'splash');
              this._setToast(`Assigned ${v.callsign} to ${v.assignedArea.label}!`);
              this._renderUnitArcadeCard(true);
              this._renderFleetRosterUI(true);
            }
          }
          return;
        }
        // 2. Physical 3D Click on Heavy Equipment (Excavator, Dump Truck, Bulldozer) -> opens floating Arcade Card!
        const pickedVeh = this._pickHeavyVehicleAtPointer();
        if (pickedVeh) {
          this.selectVehicle(pickedVeh.id, false);
          return;
        }
        this.painting = true;
        if (this.hoverTile) {
          if (this.tool === 'dig' || this.tool === 'dump' || this.tool === 'clear') {
            this.dragStartTile = { x: this.hoverTile.x, z: this.hoverTile.z };
            this._updateCursorMesh();
          } else {
            this._applyToolAt(this.hoverTile.x, this.hoverTile.z, true);
          }
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.inMainMenu) return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this._updatePointerNDC(e);

      if (this.draggingCam) {
        this.goalYaw -= dx * 0.0065;
        this.goalPitch = Math.max(0.36, Math.min(1.28, this.goalPitch + dy * 0.0055));
        return;
      }
      if (this.panningCam) {
        const s = this.camDist * 0.0018;
        const sinY = Math.sin(this.camYaw), cosY = Math.cos(this.camYaw);
        this.goalTarget.x -= (dx * cosY + dy * sinY) * s;
        this.goalTarget.z -= (-dx * sinY + dy * cosY) * s;
        this._clampCamTarget();
        return;
      }
      this._raycastHover();
      if (this.painting && this.hoverTile && (this.tool === 'road' || this.tool === 'gravel' || this.tool === 'bulldoze')) {
        this._applyToolAt(this.hoverTile.x, this.hoverTile.z, false);
      }
    });

    window.addEventListener('pointerup', () => {
      if (!this.inMainMenu && this.dragStartTile && this.hoverTile) {
        this._commitZoneBox(this.dragStartTile, this.hoverTile);
      }
      this.dragStartTile = null;
      this.draggingCam = false;
      this.panningCam = false;
      this.painting = false;
      this._updateBoxBadge(null);
      this._updateCursorMesh();
    });

    c.addEventListener('wheel', (e) => {
      if (this.inMainMenu) return;
      e.preventDefault();
      const f = e.deltaY > 0 ? 1.12 : 0.89;
      this.goalDist = Math.max(18, Math.min(265, this.goalDist * f));
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      this.sound.unlock();
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      if (this.inMainMenu) {
        if (e.code === 'Escape') this._closeModals();
        return;
      }
      this.keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        this.setSimSpeed(this.sim.simSpeed === 0 ? 1 : 0);
      } else if (e.code === 'Digit1') this.setTool('dig');
      else if (e.code === 'Digit2') this.setTool('dump');
      else if (e.code === 'Digit3') this.setTool('road');
      else if (e.code === 'Digit4') this.setTool('bulldoze');
      else if (e.code === 'BracketLeft') this.setDigDepth(Math.max(1, this.digDepth - 1));
      else if (e.code === 'BracketRight') this.setDigDepth(Math.min(4, this.digDepth + 1));
      else if (e.code === 'Escape') {
        this.assigningVehicleId = null;
        this.selectVehicle(null);
        this._closeModals();
      }
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  _updatePointerNDC(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  _clampCamTarget() {
    const lim = HALF_WORLD - 12;
    this.goalTarget.x = Math.max(-lim, Math.min(lim, this.goalTarget.x));
    this.goalTarget.z = Math.max(-lim, Math.min(lim, this.goalTarget.z));
  }

  _pickHeavyVehicleAtPointer() {
    if (!this.sim || this.inMainMenu) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const ray = this.raycaster.ray;
    const pt = new THREE.Vector3();
    let best = null, bestDist = 3.0; // Generous 3.0m physical 3D hit sphere around Excavator, Dump Truck & Bulldozer!
    for (const v of this.sim.vehicles) {
      if (v.isCity || v.parked) continue;
      const vx = v.rx != null ? v.rx : v.x;
      const vz = v.rz != null ? v.rz : v.z;
      const vy = this.terrain.heightAtWorld(vx, vz) + 1.15;
      pt.set(vx, vy, vz);
      const d = ray.distanceToPoint(pt);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  selectVehicle(vehId, panTo = false) {
    if (!vehId) {
      this.selectedVehicleId = null;
      this.assigningVehicleId = null;
      if (this.unitSelectRing) this.unitSelectRing.visible = false;
      if (this.unitAssignRing) this.unitAssignRing.visible = false;
      $('unitArcadeCard')?.classList.remove('open');
      this._renderFleetRosterUI(true);
      return null;
    }
    const v = this.sim.vehicles.find((u) => u.id === vehId && !u.isCity);
    if (!v) return null;
    this.selectedVehicleId = v.id;
    this.sound.playClick();
    if (panTo) {
      this.goalTarget.set(v.x, Math.max(0.8, this.terrain.heightAtWorld(v.x, v.z)), v.z);
      this.goalDist = Math.min(this.goalDist, 44);
    }
    this._renderUnitArcadeCard(true);
    this._renderFleetRosterUI(true);
    return v;
  }

  startAssignVehicle(vehId) {
    const v = this.sim.vehicles.find((u) => u.id === vehId && !u.isCity);
    if (!v) return;
    this.selectedVehicleId = v.id;
    this.assigningVehicleId = v.id;
    this._closeModals();
    this.sound.playClick();
    this._setToast(`📍 Click any Mine Pit or Shore Expansion Zone on the map to assign ${v.callsign}!`);
  }

  _renderUnitArcadeCard(forceBuild = false) {
    const card = $('unitArcadeCard');
    if (!card) return;
    const v = this.selectedVehicleId ? this.sim.vehicles.find((u) => u.id === this.selectedVehicleId && !u.isCity) : null;
    if (!v || this.inMainMenu) {
      card.classList.remove('open');
      if (this.unitSelectRing) this.unitSelectRing.visible = false;
      if (this.unitAssignRing) this.unitAssignRing.visible = false;
      return;
    }
    const m = this.sim.getUnitMeta(v);
    const sig = `${m.id}|${m.status}|${m.taskText}|${m.assignedLabel}|${m.loadsMoved}|${m.cargoText}|${m.resting}|${this.assigningVehicleId === v.id}`;
    if (forceBuild || this._unitCardSig !== sig) {
      this._unitCardSig = sig;
      card.innerHTML = `
        <div class="uac-hazard"></div>
        <div class="uac-head">
          <span class="uac-title">${m.icon} ${escapeHtml(m.callsign)} · ${escapeHtml(m.name.toUpperCase())}</span>
          <span class="u-badge st-${m.status}">${m.status}</span>
          <button class="uac-close" type="button" data-uac="close" title="Close">✕</button>
        </div>
        <div class="uac-body">
          <div class="uac-row"><span>LIVE ACTION</span><strong>${escapeHtml(m.taskText)}</strong></div>
          <div class="uac-row"><span>WORK AREA</span><strong class="${m.hasAssign ? 'amber' : 'sky'}">${escapeHtml(m.assignedLabel)}</strong></div>
          <div class="uac-row"><span>MOVED / CARGO</span><strong>${fmtNum(m.loadsMoved)}t · ${escapeHtml(m.cargoText)}</strong></div>
          <div class="uac-row"><span>OP COST &amp; CREW</span><strong>$${m.opCost}/day · ${m.resting ? '0 Crew (Rest)' : '3 Crew'}</strong></div>
        </div>
        <div class="uac-actions">
          <button class="uac-btn assign" type="button" data-uac="${m.hasAssign && this.assigningVehicleId !== v.id ? 'auto' : 'assign'}">
            ${this.assigningVehicleId === v.id ? '📍 Click Map...' : (m.hasAssign ? '🔄 Auto Zone' : '📍 Assign Area')}
          </button>
          <button class="uac-btn" type="button" data-uac="rest">${m.resting ? '▶ Resume' : '💤 Rest Unit'}</button>
          <button class="uac-btn sell" type="button" data-uac="sell">💲 Sell +$${m.refundCash}</button>
        </div>
      `;
      card.querySelectorAll('[data-uac]').forEach((btn) => {
        btn.onclick = (ev) => {
          ev.stopPropagation();
          const act = btn.dataset.uac;
          if (act === 'close') this.selectVehicle(null);
          else if (act === 'assign') { this.startAssignVehicle(v.id); this._renderUnitArcadeCard(true); }
          else if (act === 'auto') { this.sim.clearVehicleAssignment(v.id); this.sound.playClick(); this._renderUnitArcadeCard(true); this._renderFleetRosterUI(true); }
          else if (act === 'rest') { this.sim.toggleVehicleRest(v.id); this.sound.playClick(); this._renderUnitArcadeCard(true); this._renderFleetRosterUI(true); this._updateHUD(true); }
          else if (act === 'sell') {
            const res = this.sim.sellVehicle(v.id);
            if (res.ok) {
              this.sound.playChime();
              this.selectVehicle(null);
              this._syncVehicles();
              this._updateHUD(true);
              this._setToast(`Sold ${res.vehicle.callsign} for +$${res.refundCash} & +${res.refundParts} Parts!`);
            }
          }
        };
      });
    }
    card.classList.add('open');

    const vx = v.rx != null ? v.rx : v.x;
    const vz = v.rz != null ? v.rz : v.z;
    const vy = this.terrain.heightAtWorld(vx, vz);
    if (this.unitSelectRing) {
      this.unitSelectRing.visible = true;
      this.unitSelectRing.position.set(vx, vy + 0.14, vz);
      const pulse = 1 + Math.sin(this.elapsed * 5.5) * 0.08;
      this.unitSelectRing.scale.setScalar(pulse);
    }
    if (this.unitAssignRing) {
      if (v.assignedArea) {
        const aw = this.terrain.tileToWorld(v.assignedArea.tx, v.assignedArea.tz);
        this.unitAssignRing.visible = true;
        this.unitAssignRing.position.set(aw.x, Math.max(SEA_LEVEL + 0.12, this.terrain.heightAtWorld(aw.x, aw.z) + 0.18), aw.z);
      } else {
        this.unitAssignRing.visible = false;
      }
    }

    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const pv = this._projVec.set(vx, vy + 3.1, vz).project(this.camera);
    if (pv.z > 1) {
      card.style.opacity = '0';
      return;
    }
    card.style.opacity = '1';
    const sx = Math.max(138, Math.min(w - 138, (pv.x * 0.5 + 0.5) * w));
    const sy = Math.max(210, Math.min(h - 150, (-pv.y * 0.5 + 0.5) * h));
    card.style.transform = `translate3d(${(sx - 127).toFixed(1)}px, ${(sy - 178).toFixed(1)}px, 0)`;
  }

  _renderFleetRosterUI(force = false) {
    const sumEl = $('fleetTabSummary');
    const rosEl = $('fleetTabRoster');
    if (!sumEl || !rosEl || !this.sim) return;
    const fs = this.sim.getFleetSummary();
    const sig = fs.units.map((u) => {
      const m = this.sim.getUnitMeta(u);
      return `${m.id}:${m.status}:${m.assignedLabel}:${m.opCost}:${this.selectedVehicleId === m.id}`;
    }).join('|') + `|cash:${Math.round(this.sim.cash)}|parts:${this.sim.res.parts}`;
    if (!force && this._fleetUiSig === sig) return;
    this._fleetUiSig = sig;

    sumEl.textContent = `FLEET (${fs.total}): ${fs.exc} Exc · ${fs.trk} Trk · ${fs.doz} Doz | Active: ${fs.working} (${fs.assigned} Assigned) · Resting: ${fs.resting} | Op Cost: $${fs.dailyCost}/day`;

    if (!fs.units.length) {
      rosEl.innerHTML = `<div class="muted" style="padding:6px">No heavy equipment owned — buy an Excavator or Dump Truck above to begin mining!</div>`;
      return;
    }
    rosEl.innerHTML = fs.units.map((u) => {
      const m = this.sim.getUnitMeta(u);
      const sel = this.selectedVehicleId === m.id ? 'selected' : '';
      return `
        <div class="fleet-chip ${sel}" data-fchip="${m.id}">
          <div class="fc-top">
            <span>${m.icon} ${escapeHtml(m.callsign)}</span>
            <span class="u-badge st-${m.status}">${m.status}</span>
          </div>
          <div class="fc-sub">${escapeHtml(m.taskText)}</div>
          <div class="fc-sub">Zone: <b class="amber">${escapeHtml(m.assignedLabel)}</b> · $${m.opCost}/d</div>
          <div class="fc-btns">
            <button type="button" data-fact="focus" data-fid="${m.id}" title="Locate & Inspect Unit">🎯 Inspect</button>
            <button type="button" data-fact="assign" data-fid="${m.id}" title="Assign Work Area">📍 Zone</button>
            <button type="button" data-fact="rest" data-fid="${m.id}">${m.resting ? '▶ Wake' : '💤 Rest'}</button>
            <button type="button" data-fact="sell" data-fid="${m.id}" title="Sell Unit">💲+$${m.refundCash}</button>
          </div>
        </div>
      `;
    }).join('');

    rosEl.querySelectorAll('[data-fchip]').forEach((chip) => {
      chip.onclick = () => this.selectVehicle(Number(chip.dataset.fchip), true);
    });
    rosEl.querySelectorAll('[data-fact]').forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const id = Number(btn.dataset.fid);
        const act = btn.dataset.fact;
        if (act === 'focus') this.selectVehicle(id, true);
        else if (act === 'assign') this.startAssignVehicle(id);
        else if (act === 'rest') { this.sim.toggleVehicleRest(id); this.sound.playClick(); this._renderFleetRosterUI(true); this._renderUnitArcadeCard(true); this._updateHUD(true); }
        else if (act === 'sell') {
          const res = this.sim.sellVehicle(id);
          if (res.ok) {
            if (this.selectedVehicleId === id) this.selectVehicle(null);
            this.sound.playChime();
            this._syncVehicles();
            this._renderFleetRosterUI(true);
            this._updateHUD(true);
            this._setToast(`Sold ${res.vehicle.callsign} for +$${res.refundCash} & +${res.refundParts} Parts!`);
          }
        }
      };
    });
  }

  _raycastHover() {
    if (!this.terrain || !this.terrain.mesh || this.inMainMenu) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([this.terrain.mesh, this.terrain.waterMesh], false);
    if (!hits.length) {
      this.hoverTile = null;
      this.cursorGroup.visible = false;
      return;
    }
    const p = hits[0].point;
    const t = this.terrain.worldToTile(p.x, p.z);
    if (!this.terrain.inBounds(t.x, t.z)) {
      this.hoverTile = null;
      this.cursorGroup.visible = false;
      return;
    }
    this.hoverTile = t;
    this._updateCursorMesh();
  }

  _updateBoxBadge(text) {
    const b = $('boxSelectBadge');
    if (!b) return;
    if (!text) b.classList.remove('show');
    else { b.textContent = text; b.classList.add('show'); }
  }

  _commitZoneBox(a, b) {
    if (this.tool === 'dig') {
      const r = this.terrain.setDigRect(a.x, a.z, b.x, b.z, this.digDepth);
      if (r.ok) {
        this.sound.playZone();
        this._updateHUD(true);
        this._setToast(`Assigned ${r.w}×${r.h} Mine Pit (${r.count} tiles · -${r.depthLayers} layers) — Excavators carving ramps!`);
      } else {
        this.sound.playDeny();
        this._setToast('Cannot mine ocean or occupied buildings — drag over dry dirt/ore land.', true);
      }
    } else if (this.tool === 'dump') {
      const r = this.terrain.setDumpRect(a.x, a.z, b.x, b.z);
      if (r.ok) {
        this.sound.playZone();
        this._updateHUD(true);
        this._setToast(`Assigned ${r.count} Island Expansion shoreline tiles!`);
      } else {
        this.sound.playDeny();
      }
    } else if (this.tool === 'clear') {
      const r = this.terrain.clearRect(a.x, a.z, b.x, b.z);
      if (r.ok) { this.sound.playClear(); this._setToast(`Cleared ${r.count} zone tiles.`); }
    }
  }

  _updateCursorMesh() {
    const t = this.hoverTile;
    if (!t || this.inMainMenu) { this.cursorGroup.visible = false; return; }

    if (this.dragStartTile && (this.tool === 'dig' || this.tool === 'dump' || this.tool === 'clear')) {
      const x0 = Math.min(this.dragStartTile.x, t.x);
      const x1 = Math.max(this.dragStartTile.x, t.x);
      const z0 = Math.min(this.dragStartTile.z, t.z);
      const z1 = Math.max(this.dragStartTile.z, t.z);
      const wTiles = x1 - x0 + 1;
      const hTiles = z1 - z0 + 1;
      const wx = ((x0 + x1 + 1) * 0.5) * TILE - HALF_WORLD;
      const wz = ((z0 + z1 + 1) * 0.5) * TILE - HALF_WORLD;
      let maxH = -10;
      for (let zz = z0; zz <= z1; zz++) {
        for (let xx = x0; xx <= x1; xx++) {
          maxH = Math.max(maxH, this.terrain.height[this.terrain.idx(xx, zz)]);
        }
      }
      const th = Math.max(SEA_LEVEL + 0.2, maxH + 0.25);
      this.cursorGroup.visible = true;
      this.cursorGroup.position.set(wx, th, wz);
      this.cursorGroup.scale.set(wTiles * TILE * 0.99, 1.4, hTiles * TILE * 0.99);

      const col = this.tool === 'dig' ? 0xf59e0b : (this.tool === 'dump' ? 0x38bdf8 : 0xef4444);
      this.cursorMat.color.setHex(col);
      this.cursorEdgeMat.color.setHex(0xfef08a);
      const label = this.tool === 'dig'
        ? `MINE PIT: ${wTiles}×${hTiles} (${wTiles * hTiles} tiles) · Depth -${this.digDepth}L`
        : this.tool === 'dump'
          ? `EXPAND ISLAND: ${wTiles}×${hTiles} (${wTiles * hTiles} tiles)`
          : `CLEAR ZONE: ${wTiles}×${hTiles}`;
      this._updateBoxBadge(label);
      return;
    }

    const bDef = BUILDINGS[this.tool];
    const size = bDef ? bDef.size : 1;
    const wx = (t.x + size * 0.5) * TILE - HALF_WORLD;
    const wz = (t.z + size * 0.5) * TILE - HALF_WORLD;
    const th = Math.max(SEA_LEVEL + 0.14, this.terrain.height[this.terrain.idx(t.x, t.z)] + 0.18);

    this.cursorGroup.visible = true;
    this.cursorGroup.position.set(wx, th, wz);
    this.cursorGroup.scale.set(size * TILE * 0.96, 1, size * TILE * 0.96);

    let ok = true;
    let col = 0xf59e0b;
    if (bDef) {
      ok = this.terrain.canBuildFootprint(t.x, t.z, bDef.size, !!bDef.coast)
        && this.sim.cash >= bDef.costCash
        && this.sim.res.parts >= (bDef.costParts || 0)
        && this.sim.res.timber >= (bDef.costTimber || 0)
        && this.sim.res.rock >= (bDef.costRock || 0);
      col = ok ? 0x22c55e : 0xef4444;
    } else if (this.tool === 'dump') col = 0x38bdf8;
    else if (this.tool === 'bulldoze' || this.tool === 'clear') col = 0xef4444;
    else if (this.tool === 'inspect') col = 0xe2e8f0;
    this.cursorMat.color.setHex(col);
    this.cursorEdgeMat.color.setHex(ok ? 0xfef08a : 0xfca5a5);
  }

  _applyToolAt(tx, tz, isClick) {
    if (this.tool === 'road') {
      const hasRock = this.sim.res.rock >= 2;
      const roadCash = hasRock ? 12 : 20;
      if (this.sim.cash >= roadCash && this.terrain.layRoad(tx, tz)) {
        this.sim.cash -= roadCash;
        if (hasRock) this.sim.res.rock -= 2;
        this.sound.playRoad();
        this._updateHUD(true);
      }
    } else if (this.tool === 'gravel') {
      const hasRock = this.sim.res.rock >= 1;
      const gCash = hasRock ? 6 : 10;
      if (this.sim.cash >= gCash && this.terrain.layGravelRoad(tx, tz)) {
        this.sim.cash -= gCash;
        if (hasRock) this.sim.res.rock -= 1;
        this.sound.playRoad();
        this._updateHUD(true);
      }
    } else if (this.tool === 'bulldoze') {
      if (this.sim.demolishAt(tx, tz)) {
        this.sound.playClear();
        this._syncBuildings();
        this._updateHUD(true);
      }
    } else if (this.tool === 'inspect') {
      this.sound.playClick();
      this._inspectTile(tx, tz);
    } else if (BUILDINGS[this.tool] && isClick) {
      const res = this.sim.placeBuilding(this.tool, tx, tz, false);
      if (res.ok) {
        this.sound.playBuild();
        this._syncBuildings();
        this._updateHUD(true);
        this._setToast(`Constructed ${BUILDINGS[this.tool].name}!`);
      } else {
        this.sound.playDeny();
        this._setToast(res.reason, true);
      }
    }
    this._updateCursorMesh();
  }

  _inspectTile(tx, tz) {
    const i = this.terrain.idx(tx, tz);
    const matNames = [
      'Sand', 'Grass', 'Topsoil Dirt', 'Granite Rock', 'Iron Ore', 'Coal Seam',
      'Expanded Land', 'Haul Road', 'Carved Mine Ramp', 'Deep Bedrock', 'Subsoil Clay', 'Oil Sands',
    ];
    const h = this.terrain.height[i].toFixed(2);
    const carved = Math.max(0, this.terrain.origH[i] - this.terrain.height[i]).toFixed(2);
    const mName = this.terrain.mineRoad[i] ? 'Carved Mine Ramp' : (matNames[this.terrain.mat[i]] || 'Terrain');
    const oreName = this.terrain.ore[i] === MAT.OIL_SANDS ? 'Oil Sands (Fuel)'
      : this.terrain.ore[i] === MAT.IRON ? 'Iron Ore Vein'
      : this.terrain.ore[i] === MAT.COAL ? 'Coal Seam'
      : this.terrain.ore[i] === MAT.ROCK ? 'Granite Rock'
      : this.terrain.forest[i] ? 'Timber Forest' : 'Dirt / Clay';
    const crime = this.sim.crimeField[i] || 0;
    const flow = Math.round(this.sim.trafficField ? (this.sim.trafficField[i] || 0) : 0);
    const isStreet = this.terrain.road[i] === 1 || this.terrain.gravelRoad[i] === 1;
    const flowLabel = flow >= 60 ? 'Congested' : (flow >= 28 ? 'Busy' : 'Smooth');
    const bid = this.terrain.bldg[i];
    let html = `<strong>Tile (${tx}, ${tz})</strong> · Elev ${h}m (Dug ${carved}m)<br>Surface: ${mName} · Resource: ${oreName} · Crime: ${crime}%`;
    if (isStreet) {
      const ts = this.sim.trafficStats || {};
      html += `<br><strong>Road Flow (${ts.schedulePhase || 'Active'}):</strong> ${flow}% (${flowLabel}) · ${ts.outdoorWalkers ?? this.sim.walkers.length} walking outside · ${ts.indoorCitizens ?? 0} indoors · ${ts.activeCars || 0} active vehicles`;
    }
    if (bid) {
      const b = this.sim.buildings.find((x) => x.id === bid);
      if (b) {
        const def = BUILDINGS[b.type];
        html = `<strong>${def.name}</strong> (${b.status})<br>`;
        if (def.housing) html += `Residents: ${b.residents.length}/${def.housing} · `;
        if (def.jobs) html += `Workers: ${b.workers.length}/${def.jobs} · `;
        if (def.recCap) html += `Visitors: ${b.visitors.length}/${def.recCap} · `;
        html += `Crime: ${crime}%<br><span class="muted">${def.hint}</span>`;
      }
    }
    const card = $('inspectCard');
    if (card) card.innerHTML = html;
  }

  // ---- Camera Presets & Smooth Motion ------------------------------------
  setView(preset) {
    const cx = ((GRID >> 1) - 1 + 0.5) * TILE - HALF_WORLD;
    const cz = ((GRID >> 1) + 1 + 0.5) * TILE - HALF_WORLD;
    if (preset === 'overview') {
      this.goalTarget.set(cx + 6, 1.5, cz + 4);
      this.goalYaw = Math.PI * 0.24;
      this.goalPitch = 0.62;
      this.goalDist = 195;
    } else if (preset === 'mine') {
      const exc = this.sim.vehicles.find((v) => v.kind === 'excavator' && v.id === 2) || this.sim.vehicles.find((v) => v.kind === 'excavator');
      this.goalTarget.set(exc ? exc.x : cx - 32, 2.4, exc ? exc.z : cz - 42);
      this.goalYaw = Math.PI * 0.24;
      this.goalPitch = 0.44;
      this.goalDist = 30;
    } else if (preset === 'harbor') {
      const dock = this.sim.buildings.find((b) => b.type === 'export_dock');
      const dx = dock ? (dock.tx + 3.0) * TILE - HALF_WORLD : cx + 54;
      const dz = dock ? (dock.tz + 1.0) * TILE - HALF_WORLD : cz + 18;
      this.goalTarget.set(dx, 0.8, dz);
      this.goalYaw = Math.PI * 0.16;
      this.goalPitch = 0.48;
      this.goalDist = 52;
    } else if (preset === 'pit') {
      const px = ((GRID >> 1) - 10.5) * TILE - HALF_WORLD;
      const pz = ((GRID >> 1) - 0.5) * TILE - HALF_WORLD;
      this.goalTarget.set(px, 0.2, pz);
      this.goalYaw = Math.PI * 0.28;
      this.goalPitch = 0.54;
      this.goalDist = 42;
    } else if (preset === 'colony') {
      // Illuminated Downtown Street Scene: Sidewalks, 5.4m Street Lights, Walking Citizens & Emergency Fleet!
      this.goalTarget.set(cx + 4, 1.8, cz + 22);
      this.goalYaw = Math.PI * 0.25;
      this.goalPitch = 0.44;
      this.goalDist = 48;
    }
  }

  _updateCamera(dt) {
    if (this.inMainMenu) {
      // Animated Cinematic Main Menu Showcase:
      // Gently orbits the active ExcavationPro Excavator digging the Dirt Pit + Colony on the right 60% of the screen!
      this.menuOrbitAngle += dt * 0.085;
      const pitX = ((GRID >> 1) - 9.5) * TILE - HALF_WORLD;
      const pitZ = ((GRID >> 1) - 0.5) * TILE - HALF_WORLD;
      const yaw = 0.35 + Math.sin(this.menuOrbitAngle) * 0.42;
      const pitch = 0.48;
      const dist = 46;
      this.camTarget.set(pitX - 11, 1.4, pitZ + 3);
      this.camYaw = yaw;
      this.camPitch = pitch;
      this.camDist = dist;
    } else {
      const panSpd = this.camDist * 0.92 * dt;
      const sinY = Math.sin(this.camYaw), cosY = Math.cos(this.camYaw);
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
        this.goalTarget.x -= sinY * panSpd;
        this.goalTarget.z -= cosY * panSpd;
      }
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
        this.goalTarget.x += sinY * panSpd;
        this.goalTarget.z += cosY * panSpd;
      }
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
        this.goalTarget.x -= cosY * panSpd;
        this.goalTarget.z += sinY * panSpd;
      }
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
        this.goalTarget.x += cosY * panSpd;
        this.goalTarget.z -= sinY * panSpd;
      }
      if (this.keys.has('KeyQ')) this.goalYaw -= 1.35 * dt;
      if (this.keys.has('KeyE')) this.goalYaw += 1.35 * dt;
      this._clampCamTarget();

      const k = Math.min(1, dt * 10);
      this.camTarget.lerp(this.goalTarget, k);
      this.camYaw += (this.goalYaw - this.camYaw) * k;
      this.camPitch += (this.goalPitch - this.camPitch) * k;
      this.camDist += (this.goalDist - this.camDist) * k;
    }

    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * horiz,
      this.camTarget.y + vert,
      this.camTarget.z + Math.cos(this.camYaw) * horiz,
    );
    this.camera.lookAt(this.camTarget);
  }

  // ---- HUD & Modals Wiring ------------------------------------------------
  setDockTab(tabId) {
    document.querySelectorAll('[data-dock-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.dockTab === tabId);
    });
    document.querySelectorAll('[data-tab-panel]').forEach((sec) => {
      sec.classList.toggle('is-open', sec.dataset.tabPanel === tabId);
    });
    $('leftDock')?.classList.remove('folded');
  }

  setTool(toolId) {
    this.tool = toolId;
    this.sound.playClick();
    document.querySelectorAll('[data-tool]').forEach((el) => {
      el.classList.toggle('active', el.dataset.tool === toolId);
    });
    // Auto-focus matching Bottom Arcade Deck category tab when tool changes
    const tabMap = {
      dig: 'earth', dump: 'earth', road: 'earth', gravel: 'earth', clear: 'earth', bulldoze: 'earth', inspect: 'earth',
      mine_tower: 'industry', diesel_gen: 'industry', smelter: 'industry', timber_mill: 'industry', depot: 'industry', export_dock: 'industry',
      settlement: 'city', farm: 'city', market_rec: 'city', police_hq: 'city', fire_depot: 'city', hospital: 'city',
    };
    if (tabMap[toolId]) this.setDockTab(tabMap[toolId]);
    const tip = $('activeToolLabel');
    if (tip) {
      const b = BUILDINGS[toolId];
      tip.textContent = b ? `${b.name} ($${b.costCash})` : toolId.toUpperCase();
    }
  }

  setDigDepth(layers) {
    this.digDepth = Math.max(1, Math.min(4, Number(layers) || 3));
    this.sound.playClick();
    document.querySelectorAll('[data-depth]').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.depth) === this.digDepth);
    });
  }

  setSimSpeed(spd) {
    this.sim.simSpeed = spd;
    this.sound.playClick();
    document.querySelectorAll('[data-speed]').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.speed) === spd);
    });
  }

  setOverlay(mode) {
    this.overlayMode = mode;
    this.sound.playClick();
    this.terrain.rebuildOverlay(mode, this.sim.crimeField, this.sim.trafficField);
    document.querySelectorAll('[data-overlay]').forEach((el) => {
      el.classList.toggle('active', el.dataset.overlay === mode);
    });
  }

  _showMayorBanner(text, kind = 'mayor') {
    const el = $('mayorBanner');
    if (!el || this.inMainMenu) return;
    const tag = kind === 'milestone' ? '🏆 MAYOR MILESTONE' : (kind === 'news' ? '📻 LATTICE CITY NEWS' : '🎙 MAYOR ADVISORY');
    const ttsOn = this.options.mayorVoiceOn !== false && this.options.ttsVoiceStyle !== 'off';
    el.innerHTML = `<button class="mb-mute" type="button" id="btnBannerTtsToggle" title="Toggle TTS Voice">${ttsOn ? '🔊 TTS ON' : '🔇 TTS OFF'}</button><span class="mb-tag ${kind}">${tag}</span> <span>${escapeHtml(text)}</span>`;
    const muteBtn = $('btnBannerTtsToggle');
    if (muteBtn) {
      muteBtn.onclick = () => {
        this.options.mayorVoiceOn = !ttsOn;
        if (this.options.mayorVoiceOn && this.options.ttsVoiceStyle === 'off') this.options.ttsVoiceStyle = 'uk_female';
        this._applyOptions(true);
        this._showMayorBanner(text, kind);
      };
    }
    el.classList.add('show');
    clearTimeout(this._mayorBannerTimer);
    this._mayorBannerTimer = setTimeout(() => el.classList.remove('show'), 8500);
  }

  _setToast(msg, warn = false) {
    const el = $('toastBar');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show' + (warn ? ' warn' : '');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
  }

  _bindUI() {
    const on = (id, fn) => { const n = $(id); if (n) n.addEventListener('click', fn); };

    // Main Menu buttons
    on('btnMenuPlay', () => this.enterGame('new'));
    on('btnMenuContinue', () => this.enterGame('continue'));
    on('btnMenuOptions', () => { this.sound.unlock(); this.openModal('optionsModal'); });
    on('btnMenuHall', () => { this.sound.unlock(); this.openLeaderboard(); });
    on('btnMenuShare', () => { this.sound.unlock(); this.openModal('shareModal'); });

    // Share / Seed Code modal
    on('btnCopyShare', () => {
      const code = this.exportShareCode();
      const inp = $('shareCodeOut');
      if (inp) inp.value = code;
      try { navigator.clipboard?.writeText(code); } catch (_) {}
      this._setToast('Copied Island Share Code to clipboard!');
    });
    on('btnLoadShare', () => {
      const raw = ($('shareCodeIn')?.value || '').trim();
      const parsed = this._parseShareCode(raw);
      if (!parsed) {
        this._setToast('Invalid Island Share Code (expected LC10-... or numeric seed).', true);
        return;
      }
      this._closeModals();
      this.enterGame('seed', parsed.seed);
      this._setToast(`Loaded Archipelago Seed #${parsed.seed}!`);
    });

    // Top bar & Bottom Arcade Construction Deck controls
    document.querySelectorAll('[data-dock-tab]').forEach((btn) => btn.addEventListener('click', () => {
      this.sound.playClick();
      this.setDockTab(btn.dataset.dockTab);
    }));
    on('btnDeckFold', () => {
      this.sound.playClick();
      $('leftDock')?.classList.toggle('folded');
    });
    document.querySelectorAll('[data-tool]').forEach((btn) => btn.addEventListener('click', () => this.setTool(btn.dataset.tool)));
    document.querySelectorAll('[data-depth]').forEach((btn) => btn.addEventListener('click', () => this.setDigDepth(Number(btn.dataset.depth))));
    document.querySelectorAll('[data-speed]').forEach((btn) => btn.addEventListener('click', () => this.setSimSpeed(Number(btn.dataset.speed))));
    document.querySelectorAll('[data-overlay]').forEach((btn) => btn.addEventListener('click', () => this.setOverlay(btn.dataset.overlay)));
    document.querySelectorAll('[data-view]').forEach((btn) => btn.addEventListener('click', () => { this.sound.playClick(); this.setView(btn.dataset.view); }));
    document.querySelectorAll('[data-buy-veh]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = this.sim.buyVehicle(btn.dataset.buyVeh);
        if (r.ok) {
          this.sound.playChime();
          this._syncVehicles();
          this._renderFleetRosterUI(true);
          this.selectVehicle(r.vehicle.id, true);
          this._updateHUD(true);
          this._setToast(`Commissioned ${r.vehicle.callsign} (${btn.dataset.buyVeh.toUpperCase()})!`);
        } else {
          this.sound.playDeny();
          this._setToast(r.reason, true);
        }
      });
    });

    on('btnPop', () => this.openModal('popModal'));
    on('btnEcon', () => this.openModal('econModal'));
    on('btnHall', () => this.openLeaderboard());
    on('btnOptions', () => this.openModal('optionsModal'));
    on('btnHomeMenu', () => this.openMainMenu());
    on('btnSave', () => this.saveGame(true));
    on('btnNew', () => this.newIsland());
    on('btnSidebarToggle', () => $('leftDock')?.classList.toggle('collapsed'));

    document.querySelectorAll('[data-close-modal]').forEach((btn) => btn.addEventListener('click', () => this._closeModals()));

    // Unlock audio cleanly on very first pointer interaction anywhere (including Main Menu!)
    document.addEventListener('pointerdown', () => this.sound.unlock(), { passive: true, once: true });

    // Options Modal live inputs
    const bindRange = (id, key) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => {
        this.sound.unlock();
        this.options[key] = Number(el.value) / 100;
        this._applyOptions(true);
      });
    };
    bindRange('optMasterVol', 'masterVol');
    bindRange('optSfxVol', 'sfxVol');
    bindRange('optAmbienceVol', 'ambienceVol');
    bindRange('optAmbientBgmVol', 'ambientBgmVol');
    bindRange('optMenuMusicVol', 'menuMusicVol');
    bindRange('optMayorVoiceVol', 'mayorVoiceVol');
    bindRange('optMusicVol', 'musicVol');

    const bindChk = (id, key) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('change', () => {
        this.sound.unlock();
        this.options[key] = el.checked;
        this._applyOptions(true);
      });
    };
    bindChk('optMenuMusicOn', 'menuMusicOn');
    bindChk('optAmbientBgmOn', 'ambientBgmOn');
    bindChk('optMayorVoiceOn', 'mayorVoiceOn');
    bindChk('optParticles', 'particles');
    bindChk('optFloatingNums', 'floatingNums');

    const bindSel = (id, key, asNum = false) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('change', () => {
        this.options[key] = asNum ? Number(el.value) : el.value;
        this._applyOptions(true);
      });
    };
    bindSel('optDayNight', 'dayNightMode');
    bindSel('optWeather', 'weatherMode');
    bindSel('optQuality', 'quality');
    bindSel('optAutosave', 'autosaveMin', true);
    const ttsStyleEl = $('optTtsVoiceStyle');
    if (ttsStyleEl) {
      ttsStyleEl.addEventListener('change', () => {
        this.options.ttsVoiceStyle = ttsStyleEl.value;
        this.options.mayorVoiceOn = ttsStyleEl.value !== 'off';
        this._applyOptions(true);
        if (this.options.mayorVoiceOn && this.mayor) {
          this.mayor._say('Lattice City news desk online.', 0.98);
        }
      });
    }

    on('btnClearCache', () => {
      try {
        localStorage.removeItem(SAVE_KEY);
        this._purgeLegacyCache();
      } catch (_) {}
      this._syncOptionsUI();
      this._refreshMainMenuState();
      this._setToast('Cleared saved browser cache cleanly.');
    });

    // Pause Menu/Ambient BGM automatically when user starts LYGO Radio!
    const syncRad = () => setTimeout(() => this.sound.syncMusicState(), 120);
    on('radioPlay', syncRad);
    on('radioNext', syncRad);
    on('npPlay', () => { $('radioPlay')?.click(); syncRad(); });
    on('npNext', () => { $('radioNext')?.click(); syncRad(); });
    on('npMute', () => $('radioMute')?.click());

    const taxSlider = $('taxSlider');
    if (taxSlider) {
      taxSlider.addEventListener('input', (e) => {
        this.sim.taxRate = Number(e.target.value);
        const tv = $('taxVal');
        if (tv) tv.textContent = `${this.sim.taxRate}%`;
      });
    }

    on('btnSubmitScore', () => this._submitLeaderboardScore());
  }

  _closeModals() {
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.remove('open'));
  }

  openModal(id) {
    this._closeModals();
    const m = $(id);
    if (!m) return;
    m.classList.add('open');
    if (id === 'popModal') this._renderPopModal();
    if (id === 'econModal') this._renderEconModal();
    if (id === 'optionsModal') this._syncOptionsUI();
    if (id === 'shareModal') {
      const out = $('shareCodeOut');
      if (out) out.value = this.exportShareCode();
    }
  }

  _renderPopModal() {
    const s = this.sim.summary;
    const ts = this.sim.trafficStats || {};
    const el = $('popModalBody');
    if (!el) return;
    const rows = this.sim.citizens.slice(0, 60).map((c) => `
      <tr>
        <td>${escapeHtml(c.name)}</td>
        <td>${c.homeId ? '<span class="ok">Housed</span>' : '<span class="bad">Homeless</span>'}</td>
        <td>${c.jobId !== null ? (c.jobId === -1 ? '<span class="amber">Operator</span>' : '<span class="ok">Employed</span>') : '<span class="bad">Unemployed</span>'}</td>
        <td>${c.recId ? '<span class="ok">Active</span>' : '<span class="warn">None</span>'}</td>
        <td>${escapeHtml(c.activity || (c.jobId !== null ? 'Commuting' : 'Seeking Work'))}</td>
        <td>$${Math.round(c.money)}</td>
        <td>${Math.round(c.mood)}%</td>
      </tr>
    `).join('');

    el.innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><span>Population</span><strong>${s.pop}</strong></div>
        <div class="stat-box"><span>Homes Mapped</span><strong>${s.housed} / ${s.housingCap}</strong></div>
        <div class="stat-box"><span>Jobs &amp; Operators</span><strong>${s.employed} / ${s.jobsCap}</strong></div>
        <div class="stat-box"><span>Recreation Mapped</span><strong>${s.recMapped} / ${s.recCap}</strong></div>
        <div class="stat-box"><span>City Schedule (${escapeHtml(ts.schedulePhase || 'Day Shift')})</span><strong>${ts.outdoorWalkers ?? 0} outside · ${ts.indoorCitizens ?? s.pop} indoors</strong></div>
        <div class="stat-box"><span>Road Congestion</span><strong>${ts.activeCars || 0} driving · ${ts.peakCongestion || 0}% peak</strong></div>
        <div class="stat-box"><span>Food / Crime</span><strong>${Math.round(s.foodSecurity * 100)}% fed · ${s.avgCrime.toFixed(0)}% crime</strong></div>
      </div>
      <p class="modal-note">Every 3D pedestrian &amp; commuter car is tied to real citizens: Amber Hardhats = Operators/Industry, Green = Farm/Timber, Teal = Civic/Market, Blue = Shoppers, Grey = Seeking Work/Shelter.</p>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Citizen</th><th>Home</th><th>Job</th><th>Rec</th><th>Live Movement</th><th>Wallet</th><th>Mood</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  _renderEconModal() {
    const d = this.sim.daily;
    const r = this.sim.res;
    const ts = this.terrain.stats;
    const s = this.sim.summary;
    const fs = this.sim.getFleetSummary();
    const el = $('econModalBody');
    if (!el) return;

    const tv = $('taxVal'), tsEl = $('taxSlider');
    if (tv) tv.textContent = `${this.sim.taxRate}%`;
    if (tsEl) tsEl.value = String(this.sim.taxRate);

    const buffsHtml = this.sim.activeBuffs.length
      ? `<div class="buff-strip">${this.sim.activeBuffs.map((b) => `<span class="buff-pill">${b.icon} ${escapeHtml(b.label)} · ${b.daysLeft}d left</span>`).join('')}</div>`
      : '';

    const unitRows = fs.units.map((u) => {
      const m = this.sim.getUnitMeta(u);
      return `
        <tr>
          <td><strong>${m.icon} ${escapeHtml(m.callsign)}</strong> <span class="muted">(${escapeHtml(m.name)})</span></td>
          <td><span class="u-badge st-${m.status}">${m.status}</span></td>
          <td>${escapeHtml(m.taskText)}</td>
          <td class="${m.hasAssign ? 'amber' : 'sky'}">${escapeHtml(m.assignedLabel)}</td>
          <td>$${m.opCost}/d · ${fmtNum(m.loadsMoved)}t</td>
          <td>
            <button class="top-btn" data-mfact="focus" data-mfid="${m.id}">🎯</button>
            <button class="top-btn" data-mfact="assign" data-mfid="${m.id}">📍 Zone</button>
            <button class="top-btn" data-mfact="rest" data-mfid="${m.id}">${m.resting ? '▶ Wake' : '💤 Rest'}</button>
            <button class="top-btn" data-mfact="sell" data-mfid="${m.id}">💲+$${m.refundCash}</button>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="6" class="muted">No heavy units in fleet — buy an Excavator or Dump Truck below!</td></tr>';

    el.innerHTML = `
      ${buffsHtml}
      <div class="stat-grid">
        <div class="stat-box"><span>Treasury / Parts</span><strong class="amber">$${fmtNum(this.sim.cash)} · ${r.parts} Parts</strong></div>
        <div class="stat-box"><span>Daily Tax / Export</span><strong class="ok">+$${fmtNum(d.tax)} / +$${fmtNum(d.exportRev)}</strong></div>
        <div class="stat-box"><span>Total Upkeep (Fleet $${fs.dailyCost}/d)</span><strong class="bad">-$${fmtNum(d.upkeep)}</strong></div>
        <div class="stat-box"><span>Net Daily Cashflow</span><strong class="${d.netCash >= 0 ? 'ok' : 'bad'}">${d.netCash >= 0 ? '+' : ''}$${fmtNum(d.netCash)}</strong></div>
        <div class="stat-box"><span>Fleet Summary (${fs.total} Units)</span><strong>${fs.working} Working · ${fs.assigned} Assigned · ${fs.resting} Resting</strong></div>
        <div class="stat-box"><span>Operator Crew</span><strong>${s.fleetCrew} / ${s.fleetCrewCap} (${Math.round(this.sim.fleetStaffRatio * 100)}%)</strong></div>
        <div class="stat-box"><span>Diesel Fuel / Oil</span><strong>${Math.round(r.diesel)} Fuel (+${d.dieselMade}/-${Math.round(d.dieselUsed)}/d)</strong></div>
        <div class="stat-box"><span>Island Expansion</span><strong class="sky">+${ts.landReclaimed} tiles · ${Math.round(ts.excavatedVolume)}m³ dug</strong></div>
      </div>
      <div class="fleet-bar">
        <div><strong>Buy / Commission New Heavy Units:</strong> ${fs.exc} Excavators · ${fs.trk} Dump Trucks · ${fs.doz} Bulldozers</div>
        <div class="fleet-actions">
          <button class="btn-amber" id="modalBuyExc">🦾 + Buy Excavator ($650 · 10 Parts · $12/d)</button>
          <button class="btn-amber" id="modalBuyTrk">🚚 + Buy Dump Truck ($480 · 8 Parts · $10/d)</button>
          <button class="btn-amber" id="modalBuyDoz">🚜 + Buy Bulldozer ($550 · 9 Parts · $11/d)</button>
        </div>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Unit</th><th>Status</th><th>Current Activity</th><th>Assigned Area</th><th>Cost / Moved</th><th>Controls (Inspect · Zone · Rest · Sell)</th></tr></thead>
          <tbody>${unitRows}</tbody>
        </table>
      </div>
    `;
    const wire = (id, kind) => {
      const b = $(id);
      if (b) b.onclick = () => {
        const res = this.sim.buyVehicle(kind);
        if (res.ok) { this.sound.playChime(); this._syncVehicles(); this._renderFleetRosterUI(true); this._updateHUD(true); this._renderEconModal(); }
        else { this.sound.playDeny(); this._setToast(res.reason, true); }
      };
    };
    wire('modalBuyExc', 'excavator');
    wire('modalBuyTrk', 'dumptruck');
    wire('modalBuyDoz', 'bulldozer');

    el.querySelectorAll('[data-mfact]').forEach((btn) => {
      btn.onclick = () => {
        const id = Number(btn.dataset.mfid);
        const act = btn.dataset.mfact;
        if (act === 'focus') { this._closeModals(); this.selectVehicle(id, true); }
        else if (act === 'assign') { this.startAssignVehicle(id); }
        else if (act === 'rest') { this.sim.toggleVehicleRest(id); this.sound.playClick(); this._renderFleetRosterUI(true); this._updateHUD(true); this._renderEconModal(); }
        else if (act === 'sell') {
          const res = this.sim.sellVehicle(id);
          if (res.ok) {
            if (this.selectedVehicleId === id) this.selectVehicle(null);
            this.sound.playChime();
            this._syncVehicles();
            this._renderFleetRosterUI(true);
            this._updateHUD(true);
            this._renderEconModal();
          }
        }
      };
    });
  }

  async openLeaderboard() {
    this._closeModals();
    $('hallModal')?.classList.add('open');
    const sc = this.sim.computeCityScore();
    const sumEl = $('hallScoreSummary');
    if (sumEl) {
      sumEl.innerHTML = `
        <div class="stat-grid">
          <div class="stat-box"><span>Live City Score</span><strong class="amber">${fmtNum(sc.score)}</strong></div>
          <div class="stat-box"><span>Population / Jobs</span><strong>${sc.pop} pop · ${sc.employed} jobs</strong></div>
          <div class="stat-box"><span>Earthworks</span><strong>${sc.excavated}m³ dug · +${sc.landReclaimed} ocean tiles</strong></div>
          <div class="stat-box"><span>Treasury / Mood</span><strong>$${fmtNum(sc.cash)} · ${sc.mood}% mood · ${sc.crime}% crime</strong></div>
        </div>
      `;
    }
    const cn = $('cityNameInput'), mn = $('mayorNameInput');
    if (cn && !cn.value) cn.value = this.cityName;
    if (mn && !mn.value) mn.value = this.mayorName;
    await this._refreshLeaderboardRows();
  }

  async _refreshLeaderboardRows() {
    const tbody = $('hallRows');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="muted">Syncing live excavationpro.ca Global Leaderboard...</td></tr>';

    let entries = [];
    try {
      const resp = await fetch(LEDGER_READ, { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        const raw = Array.isArray(data) ? data : (data.entries || data.wins || data.records || []);
        entries = raw.filter((e) => e && (e.game === 'lattice-city' || e.city));
      }
    } catch (_) {}

    try {
      const local = JSON.parse(localStorage.getItem(HALL_KEY) || '[]');
      if (Array.isArray(local)) entries = entries.concat(local);
    } catch (_) {}

    entries.sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
    const top = entries.slice(0, 20);
    if (!top.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="muted">No cities recorded yet — submit your ExcavationPro island to claim #1!</td></tr>';
      return;
    }
    tbody.innerHTML = top.map((e, i) => `
      <tr>
        <td>#${i + 1}</td>
        <td>${escapeHtml(e.city || 'Lattice Colony')}</td>
        <td>${escapeHtml(e.name || 'Mayor')}</td>
        <td class="amber"><strong>${fmtNum(e.score)}</strong></td>
        <td>${fmtNum(e.pop || 0)}</td>
        <td>${e.day ? `Day ${e.day}` : (e.date || '')}</td>
      </tr>
    `).join('');
  }

  async _submitLeaderboardScore() {
    const city = ($('cityNameInput')?.value || this.cityName).trim().slice(0, 32) || 'ExcavationPro Haven';
    const name = ($('mayorNameInput')?.value || this.mayorName).trim().slice(0, 24) || 'Lightfather';
    this.cityName = city;
    this.mayorName = name;

    const sc = this.sim.computeCityScore();
    const entry = {
      game: 'lattice-city',
      event: 'city',
      version: GAME_VERSION,
      name, city,
      score: sc.score, pop: sc.pop, cash: sc.cash,
      mood: sc.mood, crime: sc.crime, day: sc.day,
      date: new Date().toISOString().slice(0, 10),
    };

    try {
      const local = JSON.parse(localStorage.getItem(HALL_KEY) || '[]');
      local.push(entry);
      localStorage.setItem(HALL_KEY, JSON.stringify(local.slice(-40)));
    } catch (_) {}

    let remoteOk = false;
    try {
      const r = await fetch(LEDGER_SUBMIT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      remoteOk = r.ok;
    } catch (_) {}

    this.sound.playChime();
    this._setToast(remoteOk ? `Published ${city} (${fmtNum(sc.score)} pts) to Global Leaderboard!` : `Saved ${city} (${fmtNum(sc.score)} pts) to Local Hall!`);
    await this._refreshLeaderboardRows();
  }

  // ---- Delta-Compressed Browser Save & Share Codes (Zero Cache Bloat!) ----
  exportShareCode() {
    const s = this.sim.computeCityScore();
    return `LC10-S${this.terrain.seed}-D${s.day}-P${s.pop}-E${s.landReclaimed}`;
  }

  _parseShareCode(str) {
    if (!str) return null;
    const m = str.match(/LC10-S(\d+)/i) || str.match(/^(\d{3,9})$/);
    if (!m) return null;
    const seed = Number(m[1]);
    return Number.isFinite(seed) && seed > 0 ? { seed } : null;
  }

  getSaveSizeBytes() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? new Blob([raw]).size : 0;
    } catch (_) {
      return 0;
    }
  }

  saveGame(notify = true) {
    try {
      // Sparse delta save: ONLY modified tiles are serialized (~97% smaller than full 96x96 arrays!)
      const deltas = this.terrain.exportDelta();
      const payload = {
        v: '1.0',
        seed: this.terrain.seed,
        cityName: this.cityName,
        mayorName: this.mayorName,
        day: this.sim.day,
        dayTimer: +this.sim.dayTimer.toFixed(2),
        cash: Math.round(this.sim.cash),
        taxRate: this.sim.taxRate,
        timeHours: +this.env.timeHours.toFixed(2),
        res: this.sim.res,
        stats: this.terrain.stats,
        deltas,
        buildings: this.sim.buildings.map((b) => [b.type, b.tx, b.tz]),
        vehicles: this.sim.vehicles
          .filter((v) => !v.isCity)
          .map((v) => [v.kind, Math.round(v.x), Math.round(v.z), v.resting ? 1 : 0, v.assignedArea ? [v.assignedArea.tx, v.assignedArea.tz] : null]),
      };
      const str = JSON.stringify(payload);
      localStorage.setItem(SAVE_KEY, str);
      this._refreshMainMenuState();
      if (notify) {
        this.sound.playChime();
        this._setToast(`Saved ${this.cityName} (Day ${this.sim.day} · ${(str.length / 1024).toFixed(1)} KB compressed)`);
      }
      return str.length;
    } catch (_) {
      if (notify) this._setToast('Save failed: browser storage full — clear cache in Options.', true);
      return 0;
    }
  }

  _tryLoadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d || d.v !== '1.0' || !Array.isArray(d.deltas)) return false;

      this.terrain.generate(d.seed || 12345);
      this.terrain.applyDelta(d.deltas);
      Object.assign(this.terrain.stats, d.stats || {});
      this.sim.reset(false);
      this.sim.day = d.day || 1;
      if (typeof d.dayTimer === 'number' && Number.isFinite(d.dayTimer)) {
        this.sim.dayTimer = Math.max(0, Math.min(this.sim.dayLengthSec - 0.01, d.dayTimer));
      } else if (typeof d.timeHours === 'number' && Number.isFinite(d.timeHours)) {
        this.sim.dayTimer = (((d.timeHours % 24) + 24) % 24) / 24 * this.sim.dayLengthSec;
      }
      this.sim.cash = d.cash ?? 15000;
      this.sim.taxRate = d.taxRate ?? 7;
      if (typeof d.timeHours === 'number' && Number.isFinite(d.timeHours)) this.env.timeHours = d.timeHours;
      Object.assign(this.sim.res, d.res || {});
      for (const b of (d.buildings || [])) this.sim.placeBuilding(b[0], b[1], b[2], true);
      for (const v of (d.vehicles || [])) {
        if (v[0] === 'police_car' || v[0] === 'fire_truck' || v[0] === 'ambulance' || v[0] === 'city_car') continue;
        const t = this.terrain.worldToTile(v[1], v[2]);
        const sv = this.sim.spawnVehicle(v[0], Math.max(2, Math.min(GRID - 3, t.x)), Math.max(2, Math.min(GRID - 3, t.z)));
        if (v[3]) sv.resting = true;
        if (Array.isArray(v[4])) this.sim.assignVehicleArea(sv.id, v[4][0], v[4][1]);
      }
      this.sim._syncCitizens(Math.max(18, this.sim.buildings.filter((b) => b.type === 'settlement').length * 20));
      this.sim.runDayTick();
      this.cityName = d.cityName || this.cityName;
      this.mayorName = d.mayorName || this.mayorName;
      return true;
    } catch (_) {
      return false;
    }
  }

  newIsland() {
    const seed = Math.floor(Math.random() * 900000) + 10000;
    this._initWorld(seed, false);
    if (this.modelsReady) {
      this._syncBuildings();
      this._syncVehicles();
    }
    this.setView('overview');
    this._updateHUD(true);
    this.sound.playChime();
    this._setToast(`Generated fresh Archipelago (Seed #${seed})!`);
  }

  // ---- HUD Refresh --------------------------------------------------------
  _updateHUD(force = false) {
    const s = this.sim.summary;
    const r = this.sim.res;
    const ts = this.terrain.stats;
    const set = (id, v) => { const n = $(id); if (n) n.textContent = v; };

    set('hudCash', `$${fmtNum(this.sim.cash)}`);
    set('hudPop', `${s.pop}/${s.housingCap}`);
    set('hudJobs', `${s.employed}/${s.jobsCap}`);
    set('hudFood', fmtNum(r.food));
    set('hudTimber', fmtNum(r.timber));
    set('hudRock', fmtNum(r.rock));
    set('hudOil', fmtNum(r.oilSands));
    set('hudParts', fmtNum(r.parts));
    set('hudIron', fmtNum(r.iron));
    set('hudDiesel', fmtNum(r.diesel));
    set('hudMood', `${Math.round(s.avgMood)}%`);
    set('hudCrime', `${Math.round(s.avgCrime)}%`);
    set('hudReclaimed', `+${ts.landReclaimed}`);
    set('hudDay', `Day ${this.sim.day}`);
    set('hudEnv', this.env.getHudLabel());
    set('hudScore', fmtNum(this.sim.computeCityScore().score));

    // Mirror active LYGO Radio track text into Main Menu Now Playing card
    const rt = $('radioTrack')?.textContent;
    const npT = $('npTrack');
    if (rt && npT && npT.textContent !== rt) npT.textContent = rt;

    const feed = $('eventFeed');
    if (feed && (force || this.sim.events.length)) {
      feed.innerHTML = this.sim.events.slice(0, 4).map((e) =>
        `<div class="ev ${e.level === 'warn' ? 'warn' : ''}"><span>D${e.day}</span> ${escapeHtml(e.msg)}</div>`
      ).join('');
    }
  }

  // Subtle Arcade Floating Numbers above Excavators & Dump Trucks (capped & non-overwhelming!)
  _spawnFloater(x, y, z, label, kind = 'dirt') {
    if (!label || this.inMainMenu || this.options.floatingNums === false) return;
    if (this.camDist > 165) return; // Don't clutter wide archipelago overview
    const layer = $('floaterLayer');
    if (!layer) return;
    // Cap active floating tags to 10 so action reads clearly without ever overwhelming the screen
    if (this.floaters.length >= 10) {
      const old = this.floaters.shift();
      old.el.remove();
    }
    const el = document.createElement('div');
    el.className = `floater fl-${kind}`;
    el.textContent = label;
    layer.appendChild(el);
    this.floaters.push({ el, x, y: y + 2.4, z, age: 0, maxAge: 1.55 });
  }

  _updateFloaters(dt) {
    if (!this.floaters.length) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const v = this._projVec;
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dt;
      if (f.age >= f.maxAge || this.inMainMenu) {
        f.el.remove();
        this.floaters.splice(i, 1);
        continue;
      }
      f.y += dt * 2.1;
      v.set(f.x, f.y, f.z).project(this.camera);
      if (v.z > 1) {
        f.el.style.opacity = '0';
        continue;
      }
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      const alpha = f.age < 0.2 ? (f.age / 0.2) : Math.max(0, 1 - (f.age - 0.55) / (f.maxAge - 0.55));
      f.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      f.el.style.opacity = alpha.toFixed(2);
    }
  }

  // ---- Main 60 FPS Render & Simulation Loop -------------------------------
  _loop() {
    requestAnimationFrame(() => this._loop());
    if (this._webglLost) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    try {
      this._updateCamera(dt);
      // Exact 1:1 synced 24h Day/Night clock (2 min per full day at 1x speed!)
      const simTimeHrs = typeof this.sim.getTimeHours === 'function' ? this.sim.getTimeHours() : null;
      const prevRain = this.env.weather === 'rain';
      this.env.update(dt, this.inMainMenu ? 0.25 : this.sim.simSpeed, this.options, this.camTarget, this.sound, simTimeHrs);
      if (!this.inMainMenu && !prevRain && this.env.weather === 'rain' && this.mayor) {
        this.mayor.queueNews('Coastal rain shower moving across the archipelago. Streetlights engaged on wet avenues.', 'weather_rain', 90000);
      }
      if (this.mayor) this.mayor.tick(dt, simTimeHrs ?? 9.0, this.inMainMenu);
      this.terrain.setStreetLightGlow(this.env.streetGlow);

      // Run real-time excavation/hauling (ZERO annoying repetitive dig/dump banging SFX — crisp floating numbers + visual FX instead!)
      this.sim.stepRealtime(dt, (x, y, z, kind, label) => {
        this.fx.burst(x, y, z, kind, kind === 'splash' ? 12 : 8);
        if (label) this._spawnFloater(x, y, z, label, kind);
      });

      if (this.terrain.dirty) {
        this.terrain.rebuildMesh();
        if (this.modelsReady) this._syncBuildings();
      }
      if (this.terrain.overlayDirty || (this.overlayMode === 'traffic' && (this._flowTick = (this._flowTick || 0) + dt) >= 0.55)) {
        this._flowTick = 0;
        this.terrain.rebuildOverlay(this.overlayMode, this.sim.crimeField, this.sim.trafficField);
      }
      this.terrain.animateWater(this.elapsed);

      // Rising smoke puffs from Smelters & Refineries
      this.smokeTimer += dt * Math.max(0.5, this.sim.simSpeed);
      if (this.smokeTimer >= 0.44) {
        this.smokeTimer = 0;
        for (const b of this.sim.buildings) {
          if (b.type === 'smelter' || b.type === 'diesel_gen') {
            const wx = (b.tx + b.size * 0.5) * TILE - HALF_WORLD;
            const wz = (b.tz + b.size * 0.5) * TILE - HALF_WORLD;
            this.fx.burst(wx + 0.6, b.y + 6.4, wz - 0.8, 'smoke', 2);
          }
        }
      }

      if (this.modelsReady) this._syncVehicles();
      this._syncWalkerMeshes();
      this._renderUnitArcadeCard(false);
      this._updateFloaters(dt);
      this.fx.update(dt);

      // Memory-safe Auto-Save (only in active play, never spamming localStorage!)
      const autoMin = Number(this.options.autosaveMin) || 0;
      if (!this.inMainMenu && autoMin > 0) {
        this.autosaveTimer += dt;
        if (this.autosaveTimer >= autoMin * 60) {
          this.autosaveTimer = 0;
          this.saveGame(false);
        }
      }

      this.uiTimer += dt;
      if (this.uiTimer >= 0.35) {
        this.uiTimer = 0;
        this._updateHUD(false);
        this._renderFleetRosterUI(false);
      }
    } catch (err) {
      if (!this._lastLoopErrAt || (performance.now() - this._lastLoopErrAt) > 2000) {
        this._lastLoopErrAt = performance.now();
        console.error('[LatticeCity loop]', err);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  // ---- QA Inspection & Automation API (window.LC) -------------------------
  _exposeQA() {
    window.LC = {
      app: this,
      version: GAME_VERSION,
      get terrain() { return this.app.terrain; },
      get sim() { return this.app.sim; },
      get modelsLoaded() { return this.app.modelsLoaded; },
      get modelCount() { return MODEL_FILES.length; },
      startGame: () => this.enterGame('new'),
      openMainMenu: () => this.openMainMenu(),
      openOptions: () => this.openModal('optionsModal'),
      setEnvironment: (dayNight, weather) => {
        this.options.dayNightMode = dayNight;
        this.options.weatherMode = weather;
        this.env.rainIntensity = weather === 'rain' ? 1.0 : 0.0;
        this.env.update(0.05, 1, this.options, this.camTarget, null);
        this.terrain.setStreetLightGlow(this.env.streetGlow);
        this._syncWalkerMeshes();
        this._updateHUD(true);
        this.renderer.render(this.scene, this.camera);
      },
      saveGame: () => this.saveGame(false),
      saveSizeBytes: () => this.getSaveSizeBytes(),
      exportShareCode: () => this.exportShareCode(),
      setView: (preset) => {
        this.setView(preset);
        this.camTarget.copy(this.goalTarget);
        this.camYaw = this.goalYaw;
        this.camPitch = this.goalPitch;
        this.camDist = this.goalDist;
        this._updateCamera(0.016);
        this.renderer.render(this.scene, this.camera);
      },
      setTool: (t) => this.setTool(t),
      setDigDepth: (d) => this.setDigDepth(d),
      setDigRect: (x0, z0, x1, z1, depth = 3) => {
        const r = this.terrain.setDigRect(x0, z0, x1, z1, depth);
        if (this.terrain.dirty) this.terrain.rebuildMesh();
        this.terrain.rebuildOverlay(this.overlayMode, this.sim.crimeField, this.sim.trafficField);
        this._updateHUD(true);
        return r;
      },
      setOverlay: (m) => this.setOverlay(m),
      buyVehicle: (k) => { const r = this.sim.buyVehicle(k); this._syncVehicles(); this._renderFleetRosterUI(true); this._updateHUD(true); return r; },
      sellVehicle: (id) => { const r = this.sim.sellVehicle(id); this._syncVehicles(); this._renderFleetRosterUI(true); this._updateHUD(true); return r; },
      selectVehicle: (id, pan = false) => this.selectVehicle(id, pan),
      assignVehicle: (id, tx, tz) => { const r = this.sim.assignVehicleArea(id, tx, tz); this._renderUnitArcadeCard(true); this._renderFleetRosterUI(true); return r; },
      toggleRest: (id) => { const r = this.sim.toggleVehicleRest(id); this._renderUnitArcadeCard(true); this._renderFleetRosterUI(true); this._updateHUD(true); return r; },
      triggerArcadeEvent: (src = 'dig') => { const r = this.sim.triggerRandomArcadeEvent(src); this._updateHUD(true); return r; },
      placeBuilding: (t, x, z, free = false) => {
        const r = this.sim.placeBuilding(t, x, z, free);
        this._syncBuildings();
        this._updateHUD(true);
        return r;
      },
      demolishType: (typeId) => {
        const list = this.sim.buildings.filter((b) => b.type === typeId);
        for (const b of list) this.sim.demolishAt(b.tx, b.tz);
        this._syncBuildings();
        this._updateHUD(true);
        return list.length;
      },
      stepSim: (seconds, stepDt = 0.05) => {
        const steps = Math.ceil(seconds / stepDt);
        const prevSpd = this.sim.simSpeed;
        this.sim.simSpeed = 1;
        for (let k = 0; k < steps; k++) {
          this.sim.stepRealtime(stepDt, (x, y, z, kind, label) => {
            this.fx.burst(x, y, z, kind, 4);
            if (label && k > steps - 25) this._spawnFloater(x, y, z, label, kind);
          });
        }
        this.sim.simSpeed = prevSpd;
        if (this.terrain.dirty) this.terrain.rebuildMesh();
        if (this.terrain.overlayDirty || this.overlayMode === 'traffic') this.terrain.rebuildOverlay(this.overlayMode, this.sim.crimeField, this.sim.trafficField);
        this._syncBuildings();
        this._syncVehicles();
        this._syncWalkerMeshes();
        this._updateFloaters(0.18);
        this._updateHUD(true);
        this.renderer.render(this.scene, this.camera);
      },
      runDays: (days) => {
        for (let k = 0; k < days; k++) this.sim.runDayTick();
        this.terrain.rebuildOverlay(this.overlayMode, this.sim.crimeField, this.sim.trafficField);
        this._updateHUD(true);
      },
      openModal: (id) => this.openModal(id),
      openLeaderboard: () => this.openLeaderboard(),
      closeModals: () => this._closeModals(),
      stats: () => ({
        version: GAME_VERSION,
        modelsLoaded: this.modelsLoaded,
        modelTotal: MODEL_FILES.length,
        inMainMenu: this.inMainMenu,
        day: this.sim.day,
        cash: Math.round(this.sim.cash),
        res: { ...this.sim.res },
        terrain: { ...this.terrain.stats },
        summary: { ...this.sim.summary },
        daily: { ...this.sim.daily },
        buildings: this.sim.buildings.length,
        vehicles: this.sim.vehicles.length,
        score: this.sim.computeCityScore(),
        env: this.env.getHudLabel(),
      }),
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new LatticeCityApp();
});
