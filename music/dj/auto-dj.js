/* Excavationpro Studio v3.0.0 — Autonomous DJ Director
   Rotates visual FX modules seamlessly on every track change, smoothly glides
   XY module parameters to match song energy/vibe, fires tasteful CO2/echo accents
   on genuine energy peaks, and optionally cycles cameras in Auto Cam mode.
   Defers for 6 s whenever the user manually touches any control. */

import { VISUAL_FX_CATALOG } from '../modules/_shared/fx-visual-core.js?v=3.1.0';

export class AutoDJDirector {
  constructor(opts = {}) {
    this.enabled = opts.enabled !== undefined ? !!opts.enabled : true;
    this.autoRotateModule = opts.autoRotateModule !== undefined ? !!opts.autoRotateModule : true;
    this.autoCam = opts.autoCam !== undefined ? !!opts.autoCam : true;
    this.getCameraMode = typeof opts.getCameraMode === 'function' ? opts.getCameraMode : () => 'stage';
    this.onModulePick = typeof opts.onModulePick === 'function' ? opts.onModulePick : () => {};
    this.onCamPick = typeof opts.onCamPick === 'function' ? opts.onCamPick : () => {};
    this.onAccent = typeof opts.onAccent === 'function' ? opts.onAccent : () => {};
    this.onXY = typeof opts.onXY === 'function' ? opts.onXY : () => {};

    this.moduleIdx = -1;
    this.lastManualAt = 0;
    this.lastAccentAt = 0;
    this.lastCamSwitchAt = performance.now();
    this.camCycle = ['stage', 'drone', 'crane', 'rail', 'wide'];
    this.camIdx = 0;
  }

  notifyManualInteraction() {
    this.lastManualAt = performance.now();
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
    if (!this.autoRotateModule) return null;
    const vibe = trackInfo.vibe || 'edm';
    const nextMod = this.pickNextModuleForVibe(vibe, trackInfo.currentModuleId || '');
    if (nextMod) {
      // Never override the user's FX Wet mix level on track change!
      this.onModulePick(nextMod.id, null);
    }
    return nextMod;
  }

  tick(t) {
    if (!t || !t.playing) return;
    const now = performance.now();
    const userPaused = now - this.lastManualAt < 6000;

    if (this.enabled && !userPaused) {
      // Smooth musical XY drift tailored to song vibe.
      const sec = now * 0.001;
      const slow = t.vibe === 'rnb' || t.vibe === 'chill' ? 0.14 : 0.24;
      const gx = 0.5 + Math.sin(sec * slow) * 0.30;
      const gy = 0.5 + Math.cos(sec * slow * 0.72 + 0.8) * 0.28;
      this.onXY(gx, gy);

      // Tasteful CO2 accent on strong high-energy peaks (EDM/rock/hiphop only).
      const isChill = t.vibe === 'rnb' || t.vibe === 'chill';
      if (!isChill && t.kickHit > 0.75 && t.rms > 0.42 && now - this.lastAccentAt > 18000) {
        this.lastAccentAt = now;
        this.onAccent('co2');
      }
    }

    const camPaused = now - this.lastManualAt < 12000;
    if (this.autoCam && !camPaused && this.getCameraMode() !== 'module' && now - this.lastCamSwitchAt > 20000) {
      this.lastCamSwitchAt = now;
      this.camIdx = (this.camIdx + 1) % this.camCycle.length;
      this.onCamPick(this.camCycle[this.camIdx]);
    }
  }
}
