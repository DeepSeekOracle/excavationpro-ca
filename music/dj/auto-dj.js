/* Excavationpro Studio v3.6.0 — Autonomous Festival Show Director
   Classifies real-time musical sections (intro, chill, breakdown, groove,
   buildup, drop, peak), fires pure-visual auto-drops with zero audio
   disruption, runs a 5-cue lighting program, cuts cameras cleanly on musical
   downbeats, rotates visual FX modules per track, and glides XY parameters.
   Defers gracefully whenever the user manually touches any control. */

import { VISUAL_FX_CATALOG } from '../modules/_shared/fx-visual-core.js?v=3.7.1';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class AutoDJDirector {
  constructor(opts = {}) {
    this.enabled = opts.enabled !== undefined ? !!opts.enabled : true;
    this.autoRotateModule = opts.autoRotateModule !== undefined ? !!opts.autoRotateModule : true;
    this.autoCam = opts.autoCam !== undefined ? !!opts.autoCam : true;
    this.getCameraMode = typeof opts.getCameraMode === 'function' ? opts.getCameraMode : () => 'stage';
    this.onModulePick = typeof opts.onModulePick === 'function' ? opts.onModulePick : () => {};
    this.onCamPick = typeof opts.onCamPick === 'function' ? opts.onCamPick : () => {};
    this.onAccent = typeof opts.onAccent === 'function' ? opts.onAccent : () => {};
    this.onShowCue = typeof opts.onShowCue === 'function' ? opts.onShowCue : () => {};
    this.onXY = typeof opts.onXY === 'function' ? opts.onXY : () => {};

    this.moduleIdx = -1;
    this.lastManualAt = 0;
    this.lastAccentAt = 0;
    this.lastCamSwitchAt = performance.now();
    this.camCycle = ['stage', 'band', 'drone', 'crane', 'rail', 'wide'];
    this.camIdx = 0;

    // Musical section & show-cue director state.
    this.section = 'intro'; // 'intro' | 'breakdown' | 'chill' | 'groove' | 'buildup' | 'drop' | 'peak'
    this.lightingCue = 'intimate-fan'; // 'intimate-fan' | 'cross-sweep' | 'chase-wave' | 'ballyhoo-canopy' | 'sky-searchlights'
    this.hadBeatInTrack = false;
    this.prevHype = 0.08;
    this.dropActiveUntil = 0;
    this.dropCooldownUntil = 0;
    this.autoDropCount = 0;
    this.camSwitches = 0;
    this.lastBarSeen = -1;
    this.pendingCamCut = false;
    this.pendingCamCutSince = 0;
    this.peakPatternPhase = 0;
  }

  notifyManualInteraction() {
    this.lastManualAt = performance.now();
    this.pendingCamCut = false;
  }

  setEnabled(val) {
    this.enabled = !!val;
  }

  setAutoRotateModule(val) {
    this.autoRotateModule = !!val;
  }

  setAutoCam(val) {
    this.autoCam = !!val;
    if (this.autoCam) this.lastCamSwitchAt = performance.now();
  }

  /** Picks the next visual FX module matched to vibe, never repeating back-to-back. */
  pickNextModuleForVibe(vibe = 'edm', currentId = '') {
    const candidates = VISUAL_FX_CATALOG.filter((m) => m.vibes.includes(vibe) && m.id !== currentId);
    const pool = candidates.length ? candidates : VISUAL_FX_CATALOG.filter((m) => m.id !== currentId);
    this.moduleIdx = (this.moduleIdx + 1) % Math.max(1, pool.length);
    return pool[this.moduleIdx] || VISUAL_FX_CATALOG[0];
  }

  onTrackChange(trackInfo = {}) {
    this.hadBeatInTrack = false;
    this.section = 'intro';
    this.lightingCue = 'intimate-fan';
    this.dropActiveUntil = 0;
    this.prevHype = 0.08;
    this.pendingCamCut = false;
    if (!this.autoRotateModule) return null;
    const vibe = trackInfo.vibe || 'edm';
    const nextMod = this.pickNextModuleForVibe(vibe, trackInfo.currentModuleId || '');
    if (nextMod) {
      // Never override the user's FX Wet mix level on track change!
      this.onModulePick(nextMod.id, null);
    }
    return nextMod;
  }

  pickContextualCamera(pool) {
    const cur = this.getCameraMode();
    const filtered = pool.filter((c) => c !== cur);
    const list = filtered.length ? filtered : pool;
    this.camIdx = (this.camIdx + 1) % list.length;
    return list[this.camIdx] || 'stage';
  }

  getState() {
    return {
      enabled: this.enabled,
      autoCam: this.autoCam,
      section: this.section,
      lightingCue: this.lightingCue,
      autoDropCount: this.autoDropCount,
      camSwitches: this.camSwitches,
      hadBeatInTrack: this.hadBeatInTrack
    };
  }

  tick(t) {
    if (!t) return;
    const now = performance.now();
    const userPaused = now - this.lastManualAt < 6000;
    const camPaused = now - this.lastManualAt < 12000;

    const audioActive = t.audioActive !== undefined ? t.audioActive : (t.playing && (t.rms || 0) > 0.03 ? 1 : 0);
    const beatPresence = t.beatPresence !== undefined ? t.beatPresence : 0;
    const hype = t.crowdHype !== undefined ? t.crowdHype : 0.08;
    const rms = t.rms || 0;
    const rmsSlow = t.rmsSlow !== undefined ? t.rmsSlow : rms;
    const rmsMed = t.rmsMed !== undefined ? t.rmsMed : rms;
    const isWarm = t.vibe === 'country' || t.vibe === 'rnb' || t.vibe === 'chill';

    if (beatPresence >= 0.45 && t.playing) {
      this.hadBeatInTrack = true;
    }

    // 1. Real-time musical section classifier (works even if Auto DJ FX is paused).
    const prevSection = this.section;
    if (!t.playing || audioActive < 0.14) {
      this.section = 'intro';
    } else if (now < this.dropActiveUntil) {
      this.section = 'drop';
    } else if (beatPresence < 0.25) {
      this.section = this.hadBeatInTrack ? 'breakdown' : 'chill';
    } else if (
      t.dropState === 'build' ||
      t.dropState === 'wait' ||
      (!isWarm && rmsMed > rmsSlow + 0.045 && hype >= 0.36 && hype < 0.68 && (t.snareHit || 0) > 0.35)
    ) {
      this.section = 'buildup';
    } else if (hype >= 0.72 && beatPresence >= 0.55) {
      this.section = 'peak';
    } else if (hype >= 0.32) {
      this.section = 'groove';
    } else {
      this.section = 'chill';
    }

    // 2. Pure-visual Auto-Drop detection (ZERO audio disruption!).
    const canDrop = this.enabled && !userPaused && t.playing && audioActive > 0.40 && beatPresence > 0.52 && now > this.dropCooldownUntil;
    const fromBreakOrBuild = (prevSection === 'breakdown' || prevSection === 'buildup') && (t.kickHit || 0) > 0.55 && rms > 0.22 && hype >= 0.46;
    const energySurge = (hype - this.prevHype > 0.18) && hype >= 0.58 && (t.kickHit || 0) > 0.55 && rms > 0.24;
    const peakChorusHit = !isWarm && hype >= 0.72 && (t.kickHit || 0) > 0.65 && t.barBeat === 1 && now - this.lastAccentAt > 18000;

    if (canDrop && (fromBreakOrBuild || energySurge || peakChorusHit)) {
      this.dropActiveUntil = now + 3800;
      this.dropCooldownUntil = now + 16000;
      this.lastAccentAt = now;
      this.autoDropCount += 1;
      this.section = 'drop';
      const cueType = isWarm ? 'warm-swell' : 'auto-drop';
      this.onShowCue({
        type: cueType,
        vibe: t.vibe,
        hype,
        intensity: clamp(0.65 + hype * 0.35, 0.65, 1.0),
        peak: hype >= 0.75
      });
      if (this.autoCam && !camPaused && this.getCameraMode() !== 'module') {
        const dropCam = isWarm ? 'band' : (this.camSwitches % 2 === 0 ? 'drone' : 'crane');
        this.lastCamSwitchAt = now;
        this.camSwitches += 1;
        this.pendingCamCut = false;
        this.onCamPick(dropCam);
      }
    }

    // 3. Dynamic 5-cue lighting program matched to song section & style.
    if (this.section === 'intro' || this.section === 'chill' || this.section === 'breakdown' || isWarm) {
      this.lightingCue = 'intimate-fan';
    } else if (this.section === 'buildup') {
      this.lightingCue = 'chase-wave';
    } else if (this.section === 'drop') {
      this.lightingCue = 'ballyhoo-canopy';
    } else if (this.section === 'peak') {
      this.peakPatternPhase = Math.floor(now / 16000) % 2;
      this.lightingCue = this.peakPatternPhase === 0 ? 'ballyhoo-canopy' : 'sky-searchlights';
    } else {
      this.lightingCue = hype >= 0.55 ? 'chase-wave' : 'cross-sweep';
    }

    // 4. Smooth musical XY drift tailored to song vibe.
    if (t.playing && this.enabled && !userPaused) {
      const sec = now * 0.001;
      const slow = isWarm ? 0.14 : (this.section === 'peak' || this.section === 'drop' ? 0.30 : 0.22);
      const gx = 0.5 + Math.sin(sec * slow) * 0.30;
      const gy = 0.5 + Math.cos(sec * slow * 0.72 + 0.8) * 0.28;
      this.onXY(gx, gy);
    }

    // 5. Phrase-locked contextual camera cuts on musical downbeats (barBeat === 1).
    if (t.playing && this.autoCam && !camPaused && this.getCameraMode() !== 'module') {
      if (!this.pendingCamCut && now - this.lastCamSwitchAt > 15000) {
        this.pendingCamCut = true;
        this.pendingCamCutSince = now;
      }
      const onDownbeat = beatPresence >= 0.30 && t.barBeat === 1 && t.barBeat !== this.lastBarSeen;
      const timedFallback = now - this.pendingCamCutSince > 4000;
      if (this.pendingCamCut && (onDownbeat || timedFallback)) {
        const pool = (this.section === 'breakdown' || this.section === 'chill' || isWarm)
          ? ['stage', 'band', 'rail', 'wide']
          : ((this.section === 'peak' || this.section === 'drop')
            ? ['drone', 'band', 'crane', 'rail', 'stage']
            : ['stage', 'band', 'crane', 'rail']);
        const nextCam = this.pickContextualCamera(pool);
        this.lastCamSwitchAt = now;
        this.camSwitches += 1;
        this.pendingCamCut = false;
        this.onCamPick(nextCam);
      }
    }

    this.lastBarSeen = t.barBeat;
    this.prevHype += (hype - this.prevHype) * 0.04;
  }
}
