// audio_env.js — Lattice City 3D v1.0 (ExcavationPro)
// Audio System:
//   - Main Menu Theme: Blueprint_Morning.mp3 (30% default volume, toggleable in Options)
//   - In-Game Ambient BGM: seamless-looping 16-bit chill instrumental (low ambient volume, no vocals, toggleable/adjustable)
//   - Day/Night/Weather Ambience Beds: day_birds.mp3, night_crickets.mp3, rain.mp3, wind.mp3
//   - Original Lattice City SFX Bank (place, road, zone, clear, grow, milestone, announce, deny, coin, levelup, fire, siren)
//     + ExcavationPro heavy equipment dig/dump SFX + UI click/chime samples
// Environment:
//   - 24h Day/Night Cycle + Dynamic Coastal Weather (Clear / Overcast / Rain)
import * as THREE from '../vendor/three.module.js';

export const OPTIONS_KEY = 'lc-v10-options';

export const DEFAULT_OPTIONS = {
  masterVol: 0.80,
  sfxVol: 0.70,
  ambienceVol: 0.45,
  menuMusicOn: true,
  menuMusicVol: 0.30,    // Blueprint Morning at 30% default volume on Main Menu
  ambientBgmOn: true,
  ambientBgmVol: 0.24,   // Chill 16-bit looping game ambient BGM on low volume
  mayorVoiceOn: true,    // TTS Voice Announcer (ON by default, 1-click toggle OFF in Options)
  mayorVoiceVol: 0.72,   // Mayor & News TTS voice loudness
  ttsVoiceStyle: 'uk_female', // 'uk_female' | 'uk_any' | 'female_human' | 'off'
  musicVol: 0.55,        // LYGO Radio dock stream volume
  dayNightMode: 'dynamic',
  weatherMode: 'dynamic',
  quality: 'high',
  particles: true,
  floatingNums: true,
  autosaveMin: 2,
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
// UNIFIED STUDIO AUDIO ENGINE (Menu Song + 16-bit BGM + Ambience + Original SFX)
// ============================================================================
export class SoundEngine {
  constructor(opts) {
    this.opts = opts;
    this.ctx = null;
    this.noiseBuf = null;
    this.unlocked = false;
    this.inMainMenu = true;
    this.lastDigAt = 0;
    this.lastDumpAt = 0;

    // 1. Main Menu Theme (Blueprint Morning — 30% default volume, seamless loop)
    this.menuAudio = this._makeLoopAudio('./assets/audio/blueprint_morning.mp3?v=1.0');
    // 2. Seamless 16-bit Chill In-Game Ambient BGM (instrumental, zero vocals)
    this.bgmAudio = this._makeLoopAudio('./assets/audio/ambient_16bit.mp3?v=1.0');
    // 3. Coastal Environment Ambience Beds (birds / crickets / rain / wind)
    this.ambDay = this._makeLoopAudio('./assets/audio/day_birds.mp3?v=1.0');
    this.ambNight = this._makeLoopAudio('./assets/audio/night_crickets.mp3?v=1.0');
    this.ambRain = this._makeLoopAudio('./assets/audio/rain.mp3?v=1.0');
    this.ambWind = this._makeLoopAudio('./assets/audio/wind.mp3?v=1.0');

    // Sampled UI SFX from ExcavationPro audio bank
    this.clickSfx = new Audio('./assets/audio/ui_click.mp3?v=1.0');
    this.chimeSfx = new Audio('./assets/audio/notify_chime.mp3?v=1.0');

    this._envLevels = { day: 0.7, night: 0, rain: 0, wind: 0.25 };

    // Attempt gentle autoplay for Main Menu theme immediately (falls back cleanly to first gesture if browser blocks)
    this._tryAutoplayMenu();
  }

  _makeLoopAudio(src) {
    const a = new Audio(src);
    a.loop = true;
    a.preload = 'auto';
    a.volume = 0;
    return a;
  }

  _radioPlaying() {
    try {
      return !!(window.LatticeRadio && typeof window.LatticeRadio.playing === 'function' && window.LatticeRadio.playing());
    } catch (_) {
      return false;
    }
  }

  _tryAutoplayMenu() {
    if (!this.inMainMenu || !this.opts.menuMusicOn) return;
    const vol = this._scaled(this.opts.menuMusicVol ?? 0.30);
    if (vol <= 0.002) return;
    this.menuAudio.volume = vol;
    this.menuAudio.play().catch(() => {
      // Browser autoplay policy blocked before gesture; will auto-start cleanly in unlock()
    });
  }

  unlock() {
    this.unlocked = true;
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      } catch (_) {}
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncMusicState();
  }

  setSceneMode(inMainMenu) {
    this.inMainMenu = !!inMainMenu;
    this.syncMusicState();
  }

  _scaled(v) {
    return Math.max(0, Math.min(1, (this.opts.masterVol ?? 0.80) * (v ?? 0)));
  }

  _sfxVol(scale = 1) {
    return Math.max(0, Math.min(1, (this.opts.masterVol ?? 0.80) * (this.opts.sfxVol ?? 0.70) * scale));
  }

  syncMusicState() {
    const radioOn = this._radioPlaying();

    // Main Menu song: Blueprint Morning at 30% (auto-ducks when in-game or LYGO Radio playing)
    const wantMenu = this.inMainMenu && this.opts.menuMusicOn !== false && !radioOn;
    const menuVol = wantMenu ? this._scaled(this.opts.menuMusicVol ?? 0.30) : 0;
    this.menuAudio.volume = menuVol;
    if (wantMenu && menuVol > 0.002) {
      if (this.menuAudio.paused) this.menuAudio.play().catch(() => {});
    } else if (!this.menuAudio.paused) {
      this.menuAudio.pause();
    }

    // In-Game Seamless 16-bit Chill Ambient BGM (auto-ducks when on Main Menu or LYGO Radio playing)
    const wantBgm = !this.inMainMenu && this.opts.ambientBgmOn !== false && !radioOn;
    const bgmVol = wantBgm ? this._scaled(this.opts.ambientBgmVol ?? 0.24) : 0;
    this.bgmAudio.volume = bgmVol;
    if (wantBgm && bgmVol > 0.002 && this.unlocked) {
      if (this.bgmAudio.paused) this.bgmAudio.play().catch(() => {});
    } else if (!this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }

    this._applyAmbienceVolumes();
  }

  updateAmbience(nightFactor, rainIntensity) {
    this._envLevels.day = Math.max(0, (1 - nightFactor) * (1 - rainIntensity * 0.7));
    this._envLevels.night = Math.max(0, nightFactor * (1 - rainIntensity * 0.6));
    this._envLevels.rain = Math.max(0, rainIntensity);
    this._envLevels.wind = 0.22 + rainIntensity * 0.35;
    this.syncMusicState();
  }

  _applyAmbienceVolumes() {
    if (!this.unlocked) return;
    const base = this._scaled((this.opts.ambienceVol ?? 0.45) * (this.inMainMenu ? 0.28 : 0.42));
    const pairs = [
      [this.ambDay, base * this._envLevels.day * 0.55],
      [this.ambNight, base * this._envLevels.night * 0.60],
      [this.ambRain, base * this._envLevels.rain * 0.95],
      [this.ambWind, base * this._envLevels.wind * 0.38],
    ];
    for (const [el, v] of pairs) {
      el.volume = Math.max(0, Math.min(1, v));
      if (el.volume > 0.01) {
        if (el.paused) el.play().catch(() => {});
      } else if (!el.paused) {
        el.pause();
      }
    }
  }

  // ---- Original Lattice City WebAudio Synthesizer + Equipment SFX Bank ----
  _noiseBuffer(ac) {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ac.sampleRate) return this.noiseBuf;
    const len = Math.floor(ac.sampleRate * 0.4);
    this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return this.noiseBuf;
  }

  _tone(ac, when, f0, f1, dur, gain, type = 'triangle') {
    const v = this._sfxVol(gain);
    if (v <= 0.0005) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, when);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
    g.gain.setValueAtTime(Math.max(0.0002, v), when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(when); o.stop(when + dur + 0.03);
  }

  _burst(ac, when, dur, cutoff, gain) {
    const v = this._sfxVol(gain);
    if (v <= 0.0005) return;
    const src = ac.createBufferSource();
    src.buffer = this._noiseBuffer(ac);
    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = cutoff;
    const g = ac.createGain();
    g.gain.setValueAtTime(v, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filt); filt.connect(g); g.connect(ac.destination);
    src.start(when); src.stop(when + dur + 0.02);
  }

  playSfx(kind) {
    if (!this.unlocked || this._sfxVol() <= 0.005) return;
    if (kind === 'click') {
      try {
        const c = this.clickSfx.cloneNode();
        c.volume = this._sfxVol(0.42);
        c.play().catch(() => {});
      } catch (_) {}
      return;
    }
    if (kind === 'chime') {
      try {
        const c = this.chimeSfx.cloneNode();
        c.volume = this._sfxVol(0.45);
        c.play().catch(() => {});
      } catch (_) {}
      return;
    }

    const ac = this.ctx;
    if (!ac) return;
    const t0 = ac.currentTime + 0.002;
    switch (kind) {
      case 'place':
        this._burst(ac, t0, 0.06, 1800, 0.22);
        this._tone(ac, t0, 523, 659, 0.08, 0.22, 'triangle');
        break;
      case 'road':
        this._burst(ac, t0, 0.11, 2400, 0.24);
        this._tone(ac, t0, 150, 110, 0.08, 0.18, 'sine');
        break;
      case 'zone':
        this._tone(ac, t0, 392, 523, 0.10, 0.18, 'sine');
        break;
      case 'clear':
        this._burst(ac, t0, 0.22, 700, 0.28);
        this._tone(ac, t0, 180, 70, 0.20, 0.20, 'sawtooth');
        break;
      case 'grow':
        this._tone(ac, t0, 523, 523, 0.07, 0.18, 'triangle');
        this._tone(ac, t0 + 0.07, 784, 784, 0.10, 0.16, 'triangle');
        break;
      case 'milestone':
        [523, 659, 784, 1047].forEach((f, i) => this._tone(ac, t0 + i * 0.09, f, f, 0.24, 0.18, 'triangle'));
        this._burst(ac, t0, 0.06, 3000, 0.12);
        break;
      case 'announce':
        this._tone(ac, t0, 988, 988, 0.36, 0.16, 'sine');
        this._tone(ac, t0 + 0.22, 740, 740, 0.45, 0.14, 'sine');
        break;
      case 'deny':
        this._tone(ac, t0, 140, 110, 0.16, 0.22, 'square');
        this._burst(ac, t0, 0.08, 500, 0.15);
        break;
      case 'coin':
        this._tone(ac, t0, 1319, 1319, 0.07, 0.16, 'sine');
        this._tone(ac, t0 + 0.06, 1760, 1760, 0.10, 0.15, 'sine');
        break;
      case 'levelup':
        [392, 523, 659].forEach((f, i) => this._tone(ac, t0 + i * 0.06, f, f, 0.28, 0.18, 'triangle'));
        break;
      case 'dig': {
        if (t0 - this.lastDigAt < 0.42) return;
        this.lastDigAt = t0;
        this._burst(ac, t0, 0.14, 950, 0.18);
        this._tone(ac, t0, 115, 56, 0.13, 0.18, 'sine');
        break;
      }
      case 'dump': {
        if (t0 - this.lastDumpAt < 0.45) return;
        this.lastDumpAt = t0;
        this._burst(ac, t0, 0.20, 1400, 0.18);
        this._tone(ac, t0, 220, 95, 0.16, 0.15, 'triangle');
        break;
      }
      default:
        this._tone(ac, t0, 520, 340, 0.05, 0.12, 'triangle');
    }
  }

  // Friendly aliases
  playClick() { this.playSfx('click'); }
  playBuild() { this.playSfx('place'); }
  playRoad()  { this.playSfx('road'); }
  playZone()  { this.playSfx('zone'); }
  playClear() { this.playSfx('clear'); }
  playDeny()  { this.playSfx('deny'); }
  playGrow()  { this.playSfx('grow'); }
  playDig()   { this.playSfx('dig'); }
  playDump()  { this.playSfx('dump'); }
  playChime() { this.playSfx('milestone'); }
  playAnnounce() { this.playSfx('announce'); }
}

// ============================================================================
// ORIGINAL LATTICE CITY MAYOR & NEWS VOICE ANNOUNCER (Web Speech API)
// Batches routine city news every 45s ("Lattice City News at HH:MM") +
// speaks urgent Mayoral & Milestone bulletins live with station chimes!
// ============================================================================
export class MayorAnnouncer {
  constructor(opts, sound, onBroadcast = null) {
    this.opts = opts;
    this.sound = sound;
    this.onBroadcast = onBroadcast;
    this.voice = null;
    this.pending = [];
    this.cooldowns = new Map();
    this.broadcastTimer = 0;
    this.lastSpoken = '';
    this.broadcastCount = 0;
    this._initVoice();
  }

  _initVoice() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const pick = () => this._pickBestVoice();
    pick();
    try { window.speechSynthesis.addEventListener('voiceschanged', pick); } catch (_) {}
  }

  _pickBestVoice() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      if (!voices.length) return null;
      const pref = this.opts.ttsVoiceStyle || 'uk_female';
      const isUk = (v) => /^en[-_]GB/i.test(v.lang || '') || /united kingdom|british|\bUK\b/i.test(v.name || '');
      const isFemale = (v) => /sonia|libby|maisie|hazel|susan|serena|kate|martha|female|aria|jenny|ava|emma|samantha|victoria|karen|moira|tessa|zira/i.test(v.name || '');
      const isNatural = (v) => /natural|online|google|neural|premium|enhanced/i.test(v.name || '');
      const isRoboticMale = (v) => /\b(david|mark|george|richard)\b/i.test(v.name || '') && !isNatural(v);

      let chosen = null;
      if (pref === 'female_human') {
        chosen = voices.find((v) => /^en/i.test(v.lang) && isFemale(v) && isNatural(v))
          || voices.find((v) => isUk(v) && isFemale(v))
          || voices.find((v) => /^en/i.test(v.lang) && isFemale(v));
      } else if (pref === 'uk_any') {
        chosen = voices.find((v) => isUk(v) && isNatural(v))
          || voices.find((v) => isUk(v) && isFemale(v))
          || voices.find((v) => isUk(v));
      }
      // Default ('uk_female'): prioritize natural human UK Female -> UK Female -> Natural UK -> Human Female English!
      if (!chosen) {
        chosen = voices.find((v) => isUk(v) && isFemale(v) && isNatural(v))
          || voices.find((v) => /google uk english female/i.test(v.name || ''))
          || voices.find((v) => isUk(v) && isFemale(v))
          || voices.find((v) => isUk(v) && isNatural(v))
          || voices.find((v) => /^en/i.test(v.lang) && isFemale(v) && isNatural(v))
          || voices.find((v) => isUk(v) && !isRoboticMale(v))
          || voices.find((v) => /^en/i.test(v.lang) && isFemale(v))
          || voices.find((v) => isUk(v))
          || voices.find((v) => /^en/i.test(v.lang) && !isRoboticMale(v))
          || voices[0] || null;
      }
      this.voice = chosen;
      return chosen;
    } catch (_) {
      return null;
    }
  }

  getVoiceLabel() {
    this._pickBestVoice();
    return this.voice ? `${this.voice.name} (${this.voice.lang})` : 'Browser Default (UK)';
  }

  _canFireKey(key, cooldownMs = 45000) {
    if (!key) return true;
    const now = Date.now();
    const prev = this.cooldowns.get(key) || 0;
    if (now - prev < cooldownMs) return false;
    this.cooldowns.set(key, now);
    return true;
  }

  isEnabled() {
    if (this.opts.mayorVoiceOn === false || this.opts.ttsVoiceStyle === 'off') return false;
    return ((this.opts.masterVol ?? 0.80) * (this.opts.mayorVoiceVol ?? 0.72)) > 0.02;
  }

  silence() {
    this.pending.length = 0;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (_) {}
  }

  queueNews(text, key = null, cooldownMs = 50000) {
    if (!text || !this._canFireKey(key, cooldownMs)) return;
    if (this.pending.length >= 4) this.pending.shift();
    this.pending.push({ text, time: Date.now() });
  }

  speakNow(text, key = null, { milestone = false, cooldownMs = 35000, inMainMenu = false } = {}) {
    if (!text || inMainMenu || !this._canFireKey(key, cooldownMs)) return;
    this.lastSpoken = text;
    this.broadcastCount++;
    if (this.onBroadcast) this.onBroadcast(text, milestone ? 'milestone' : 'mayor');
    if (!this.isEnabled()) return;
    if (this.sound) {
      if (milestone) this.sound.playChime();
      else this.sound.playAnnounce();
    }
    this._say(text, milestone ? 0.98 : 0.95);
  }

  _say(text, rate = 0.98) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !this.isEnabled()) return;
    try {
      const vol = Math.max(0, Math.min(1, (this.opts.masterVol ?? 0.80) * (this.opts.mayorVoiceVol ?? 0.72)));
      if (vol <= 0.02) return;
      this._pickBestVoice();
      window.speechSynthesis.cancel(); // Never stack overlapping sentences
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.rate = rate;
      u.pitch = 1.03; // Warm, natural human UK broadcast cadence
      u.volume = vol;
      u.lang = (this.voice && this.voice.lang) || 'en-GB';
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  tick(dt, simHours = 9.0, inMainMenu = false) {
    if (inMainMenu) return;
    this.broadcastTimer += dt;
    if (this.broadcastTimer < 42) return;
    this.broadcastTimer = 0;
    if (!this.pending.length) return;
    const batch = this.pending.splice(0, 3);
    const h = Math.floor(((simHours % 24) + 24) % 24);
    const timeStr = h === 0 ? 'midnight' : (h === 12 ? 'noon' : (h > 12 ? `${h - 12} PM` : `${h} AM`));
    const body = batch.length === 1
      ? batch[0].text
      : batch.map((b, i) => `${i + 1}. ${b.text}`).join(' ');
    const full = `Lattice City News at ${timeStr}. ${body}`;
    this.lastSpoken = full;
    this.broadcastCount++;
    if (this.onBroadcast) this.onBroadcast(full, 'news');
    if (this.isEnabled()) {
      if (this.sound) this.sound.playAnnounce();
      this._say(full, 0.94);
    }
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

    this.timeHours = 10.5;
    this.weather = 'clear';
    this.rainIntensity = 0;
    this.streetGlow = 0;
    this.weatherTimer = 0;

    // Warm pooled city avenue lights that softly illuminate downtown buildings & sidewalks at night!
    this.colonyGlow = new THREE.PointLight(0xffb454, 0, 150, 1.35);
    this.colonyGlow.position.set(-4, 18, 12);
    this.avenueGlowE = new THREE.PointLight(0xffc068, 0, 110, 1.45);
    this.avenueGlowE.position.set(22, 12, 22);
    this.avenueGlowW = new THREE.PointLight(0xffc068, 0, 110, 1.45);
    this.avenueGlowW.position.set(-24, 12, 18);
    scene.add(this.colonyGlow, this.avenueGlowE, this.avenueGlowW);

    this._initStars();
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

  update(dt, simSpeed, opts, camTarget, soundEngine, simTimeHours = null) {
    const mode = opts.dayNightMode || 'dynamic';
    if (mode === 'day') this.timeHours = 11.2;
    else if (mode === 'golden') this.timeHours = 17.5;
    else if (mode === 'night') this.timeHours = 22.8;
    else if (typeof simTimeHours === 'number' && Number.isFinite(simTimeHours)) {
      // Exact 1:1 lock with the Game Day clock (00:00..24:00 = 1 full Day!)
      this.timeHours = ((simTimeHours % 24) + 24) % 24;
    } else {
      const rate = (24 / 120) * Math.max(0.25, simSpeed || 0.25);
      this.timeHours = (this.timeHours + dt * rate) % 24;
    }

    const wMode = opts.weatherMode || 'dynamic';
    if (wMode === 'clear') this.weather = 'clear';
    else if (wMode === 'rain') this.weather = 'rain';
    else {
      this.weatherTimer += dt;
      if (this.weatherTimer >= 75) {
        this.weatherTimer = 0;
        const r = Math.random();
        this.weather = r < 0.65 ? 'clear' : (r < 0.84 ? 'overcast' : 'rain');
      }
    }

    const goalRain = this.weather === 'rain' ? 1.0 : (this.weather === 'overcast' ? 0.25 : 0.0);
    this.rainIntensity += (goalRain - this.rainIntensity) * Math.min(1, dt * 0.8);

    const h = this.timeHours;
    const sunAngle = ((h - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    this.sunLight.position.set(Math.cos(sunAngle) * 165, Math.max(24, sunElev * 185), 75 + Math.cos(sunAngle) * 45);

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

    if (this.rainIntensity > 0.01) {
      const rainTint = this._cRainSky.clone().multiplyScalar(1 - nightFactor * 0.65);
      this._tmpSky.lerp(rainTint, this.rainIntensity * 0.68);
    }

    this.scene.background.copy(this._tmpSky);
    if (this.scene.fog) {
      this.scene.fog.color.copy(this._tmpSky);
      this.scene.fog.density = 0.00135 + this.rainIntensity * 0.0011 + nightFactor * 0.0005;
    }

    const warmFactor = (h >= 5.5 && h < 8.2) || (h >= 16.5 && h < 19.2) ? 1 : 0;
    this._tmpSun.setHex(nightFactor > 0.55 ? 0x6ea6ff : (warmFactor ? 0xffb86c : 0xfff4dc));
    this.sunLight.color.copy(this._tmpSun);
    const baseSunI = nightFactor > 0.55 ? 0.55 : (1.85 - nightFactor * 1.15);
    this.sunLight.intensity = baseSunI * (1 - this.rainIntensity * 0.36);

    this.hemiLight.intensity = (0.94 - nightFactor * 0.54) * (1 - this.rainIntensity * 0.2);
    this.hemiLight.color.setHex(nightFactor > 0.55 ? 0x3b598a : 0xdff4ff);
    if (this.rimLight) this.rimLight.intensity = 0.45 + nightFactor * 0.35;

    this.streetGlow = Math.max(nightFactor, this.rainIntensity * 0.55);
    this.colonyGlow.intensity = this.streetGlow * 5.2;
    this.avenueGlowE.intensity = this.streetGlow * 3.8;
    this.avenueGlowW.intensity = this.streetGlow * 3.8;
    if (this.stars) this.stars.material.opacity = Math.max(0, (nightFactor - 0.25) * 1.25 * (1 - this.rainIntensity));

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
      soundEngine.updateAmbience(nightFactor, this.weather === 'rain' ? this.rainIntensity : 0);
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
