// audio_env.js — Lattice City 3D v1.0
// Procedural WebAudio Industrial SFX Engine + Day/Night Cycle + Dynamic Coastal Weather (Clear / Overcast / Rain)
import * as THREE from '../vendor/three.module.js';

export const OPTIONS_KEY = 'lc-v10-options';

export const DEFAULT_OPTIONS = {
  masterVol: 0.75,
  sfxVol: 0.65,
  musicVol: 0.55,
  dayNightMode: 'dynamic', // 'dynamic' | 'day' | 'golden' | 'night'
  weatherMode: 'dynamic',  // 'dynamic' | 'clear' | 'rain'
  quality: 'high',         // 'high' | 'balanced' | 'performance'
  particles: true,
  autosaveMin: 2,          // 0 (manual) | 2 | 5
};

export function loadOptions() {
  try {
    const raw = JSON.parse(localStorage.getItem(OPTIONS_KEY) || '{}');
    return { ...DEFAULT_OPTIONS, ...raw };
  } catch (_) {
    return { ...DEFAULT_OPTIONS };
  }
}

export function saveOptions(opts) {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(opts));
  } catch (_) {}
}

// ============================================================================
// PROCEDURAL WEBAUDIO INDUSTRIAL SOUND ENGINE (Zero asset download bloat!)
// ============================================================================
export class SoundEngine {
  constructor(opts) {
    this.opts = opts;
    this.ctx = null;
    this.rainGain = null;
    this.rainNode = null;
    this.lastDigAt = 0;
    this.lastDumpAt = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._initRainLoop();
    } catch (_) {}
  }

  _vol(scale = 1) {
    return Math.max(0, Math.min(1, (this.opts.masterVol ?? 0.75) * (this.opts.sfxVol ?? 0.65) * scale));
  }

  _initRainLoop() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 2, sr);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < data.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.08) * 0.45;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1350;
    filter.Q.value = 0.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.rainNode = src;
    this.rainGain = gain;
  }

  setRainIntensity(level) {
    if (!this.ctx || !this.rainGain) return;
    const target = this._vol(0.16) * Math.max(0, Math.min(1, level));
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }

  playClick() {
    if (!this.ctx || this._vol() <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    g.gain.setValueAtTime(this._vol(0.12), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.055);
  }

  playBuild() {
    if (!this.ctx || this._vol() <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.14);
    g.gain.setValueAtTime(this._vol(0.18), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.17);
  }

  playDig() {
    if (!this.ctx || this._vol() <= 0.01) return;
    const now = this.ctx.currentTime;
    if (now - this.lastDigAt < 0.35) return;
    this.lastDigAt = now;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.13);
    g.gain.setValueAtTime(this._vol(0.14), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.15);
  }

  playDump() {
    if (!this.ctx || this._vol() <= 0.01) return;
    const now = this.ctx.currentTime;
    if (now - this.lastDumpAt < 0.4) return;
    this.lastDumpAt = now;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(98, now + 0.18);
    g.gain.setValueAtTime(this._vol(0.11), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.2);
  }

  playChime() {
    if (!this.ctx || this._vol() <= 0.01) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      g.gain.setValueAtTime(this._vol(0.11), now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.24);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(now + idx * 0.06); osc.stop(now + idx * 0.06 + 0.26);
    });
  }
}

// ============================================================================
// DAY / NIGHT CYCLE + DYNAMIC COASTAL WEATHER (Clear / Overcast / Rain)
// ============================================================================
export class EnvironmentController {
  constructor(scene, sunLight, hemiLight, rimLight) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;
    this.rimLight = rimLight;

    // Start at bright crisp late morning (10:30) so initial load-in & screenshots look crisp & vivid!
    this.timeHours = 10.5;
    this.weather = 'clear'; // 'clear' | 'overcast' | 'rain'
    this.rainIntensity = 0; // 0..1 smooth blend
    this.weatherTimer = 0;

    // Warm colony night glow light (activates smoothly after dusk so city & pits glow beautifully at night!)
    this.colonyGlow = new THREE.PointLight(0xffb454, 0, 140, 1.4);
    this.colonyGlow.position.set(-4, 16, 4);
    scene.add(this.colonyGlow);

    // Subtle starry night dome (visible only at night!)
    this._initStars();
    // Single-draw-call 3D rain streaks
    this._initRain();

    this._cDaySky = new THREE.Color(0x88c2e0);
    this._cDawnSky = new THREE.Color(0xe69f68);
    this._cDuskSky = new THREE.Color(0xd9734a);
    this._cNightSky = new THREE.Color(0x0c172a);
    this._cRainSky = new THREE.Color(0x52697d);
    this._tmpSky = new THREE.Color();
    this._tmpSun = new THREE.Color();
  }

  _initStars() {
    const count = 260;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 460;
      pos[i * 3]     = Math.cos(theta) * Math.sin(phi) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r + 20;
      pos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xe2f1ff,
      size: 2.2,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(geo, mat);
    this.scene.add(this.stars);
  }

  _initRain() {
    this.rainCount = 650;
    this.rainPos = new Float32Array(this.rainCount * 2 * 3);
    this.rainBase = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainBase[i * 3]     = (Math.random() - 0.5) * 180;
      this.rainBase[i * 3 + 1] = Math.random() * 85;
      this.rainBase[i * 3 + 2] = (Math.random() - 0.5) * 180;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xbde4ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.rainMesh = new THREE.LineSegments(geo, mat);
    this.rainMesh.visible = false;
    this.rainMesh.frustumCulled = false;
    this.scene.add(this.rainMesh);
  }

  update(dt, simSpeed, opts, camTarget, soundEngine) {
    // 1. Advance or lock Day/Night clock
    const mode = opts.dayNightMode || 'dynamic';
    if (mode === 'day') {
      this.timeHours = 11.2;
    } else if (mode === 'golden') {
      this.timeHours = 17.5;
    } else if (mode === 'night') {
      this.timeHours = 22.8;
    } else {
      // 1 full 24h cycle = ~110s at 1x speed (smooth, scenic, never jarring!)
      const rate = (24 / 110) * Math.max(0.35, simSpeed || 0.35);
      this.timeHours = (this.timeHours + dt * rate) % 24;
    }

    // 2. Dynamic Weather state machine
    const wMode = opts.weatherMode || 'dynamic';
    if (wMode === 'clear') {
      this.weather = 'clear';
    } else if (wMode === 'rain') {
      this.weather = 'rain';
    } else {
      this.weatherTimer += dt;
      if (this.weatherTimer >= 42) {
        this.weatherTimer = 0;
        const r = Math.random();
        this.weather = r < 0.62 ? 'clear' : (r < 0.82 ? 'overcast' : 'rain');
      }
    }

    const goalRain = this.weather === 'rain' ? 1.0 : (this.weather === 'overcast' ? 0.25 : 0.0);
    this.rainIntensity += (goalRain - this.rainIntensity) * Math.min(1, dt * 0.8);

    // 3. Compute Sun arc, Sky color, Fog, Shadows & Night Colony Lights
    const h = this.timeHours;
    const sunAngle = ((h - 6) / 24) * Math.PI * 2; // 6:00=rise, 12:00=zenith, 18:00=set
    const sunElev = Math.sin(sunAngle);            // -1..+1
    const sunX = Math.cos(sunAngle) * 165;
    const sunY = Math.max(24, sunElev * 185);
    const sunZ = 75 + Math.cos(sunAngle) * 45;
    this.sunLight.position.set(sunX, sunY, sunZ);

    let nightFactor = 0;
    if (h >= 5.5 && h < 8.0) {
      const t = (h - 5.5) / 2.5;
      this._tmpSky.copy(this._cNightSky).lerp(this._cDawnSky, Math.min(1, t * 1.4)).lerp(this._cDaySky, Math.max(0, t - 0.35) / 0.65);
      nightFactor = Math.max(0, 1 - t * 1.3);
    } else if (h >= 8.0 && h < 16.5) {
      this._tmpSky.copy(this._cDaySky);
      nightFactor = 0;
    } else if (h >= 16.5 && h < 19.5) {
      const t = (h - 16.5) / 3.0;
      this._tmpSky.copy(this._cDaySky).lerp(this._cDuskSky, Math.min(1, t * 1.5)).lerp(this._cNightSky, Math.max(0, t - 0.45) / 0.55);
      nightFactor = Math.max(0, (t - 0.35) / 0.65);
    } else {
      this._tmpSky.copy(this._cNightSky);
      nightFactor = 1;
    }

    // Weather overcast / rain tint
    if (this.rainIntensity > 0.01) {
      const rainTint = this._cRainSky.clone().multiplyScalar(1 - nightFactor * 0.65);
      this._tmpSky.lerp(rainTint, this.rainIntensity * 0.68);
    }

    this.scene.background.copy(this._tmpSky);
    if (this.scene.fog) {
      this.scene.fog.color.copy(this._tmpSky);
      this.scene.fog.density = 0.00135 + this.rainIntensity * 0.0011 + nightFactor * 0.0005;
    }

    // Sun vs Moonlight color & intensity
    const warmFactor = (h >= 5.5 && h < 8.2) || (h >= 16.5 && h < 19.2) ? 1 : 0;
    this._tmpSun.setHex(nightFactor > 0.55 ? 0x6ea6ff : (warmFactor ? 0xffb86c : 0xfff4dc));
    this.sunLight.color.copy(this._tmpSun);
    const baseSunI = nightFactor > 0.55 ? 0.55 : (1.85 - nightFactor * 1.15);
    this.sunLight.intensity = baseSunI * (1 - this.rainIntensity * 0.36);

    this.hemiLight.intensity = (0.94 - nightFactor * 0.54) * (1 - this.rainIntensity * 0.2);
    this.hemiLight.color.setHex(nightFactor > 0.55 ? 0x3b598a : 0xdff4ff);
    if (this.rimLight) this.rimLight.intensity = 0.45 + nightFactor * 0.35;

    // Warm industrial colony glow at night + visible star dome
    this.colonyGlow.intensity = nightFactor * 4.5;
    if (this.stars) this.stars.material.opacity = Math.max(0, (nightFactor - 0.25) * 1.25 * (1 - this.rainIntensity));

    // 4. Update 3D Rain streaks (single draw call!)
    const showRain = this.weather === 'rain' && opts.particles !== false && this.rainIntensity > 0.35;
    this.rainMesh.visible = showRain;
    if (showRain) {
      const arr = this.rainPos;
      const base = this.rainBase;
      const cx = camTarget ? camTarget.x : 0;
      const cz = camTarget ? camTarget.z : 0;
      for (let i = 0; i < this.rainCount; i++) {
        base[i * 3 + 1] -= dt * 68;
        if (base[i * 3 + 1] < 0) base[i * 3 + 1] = 75 + Math.random() * 15;
        const rx = cx + base[i * 3];
        const ry = base[i * 3 + 1];
        const rz = cz + base[i * 3 + 2];
        const k = i * 6;
        arr[k]     = rx;       arr[k + 1] = ry;       arr[k + 2] = rz;
        arr[k + 3] = rx - 0.5; arr[k + 4] = ry - 2.6; arr[k + 5] = rz - 0.3;
      }
      this.rainMesh.geometry.attributes.position.needsUpdate = true;
      this.rainMesh.material.opacity = 0.42 * this.rainIntensity;
    }

    if (soundEngine) {
      soundEngine.setRainIntensity(this.weather === 'rain' ? this.rainIntensity : 0);
    }
  }

  getHudLabel() {
    const hh = String(Math.floor(this.timeHours)).padStart(2, '0');
    const mm = String(Math.floor((this.timeHours % 1) * 60)).padStart(2, '0');
    const isNight = this.timeHours < 6 || this.timeHours >= 19.5;
    const icon = this.weather === 'rain' ? '🌧' : (this.weather === 'overcast' ? '⛅' : (isNight ? '🌙' : '☀'));
    const wName = this.weather === 'rain' ? 'Rain' : (this.weather === 'overcast' ? 'Overcast' : (isNight ? 'Night' : 'Clear'));
    return `${icon} ${hh}:${mm} ${wName}`;
  }
}
