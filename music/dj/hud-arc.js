/* Excavationpro Studio v2.2.0 — Curved Beat-Timeline HUD Arc
   Renders the iconic curved glowing audio waveform rail across the festival horizon
   with center twin beat-gates, build tension %, WAIT/HIT countdown, SING IT, and FX callouts. */

const VIBE_COLORS = {
  edm: { main: '#38e8ff', alt: '#ff5fe0', glow: 'rgba(56,232,255,0.55)' },
  rnb: { main: '#ffb066', alt: '#e072ff', glow: 'rgba(255,176,102,0.55)' },
  hiphop: { main: '#ffbe4d', alt: '#ff5d42', glow: 'rgba(255,190,77,0.55)' },
  rock: { main: '#ff6640', alt: '#ffdc5c', glow: 'rgba(255,102,64,0.58)' },
  chill: { main: '#72f0d8', alt: '#ffb37d', glow: 'rgba(114,240,216,0.5)' }
};

export class DJHudArc {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.reducedFlash = false;
    this.history = new Float32Array(120);
    this.historyIdx = 0;
    this.resize();
  }

  setReducedFlash(val) {
    this.reducedFlash = !!val;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.height = Math.max(200, Math.round(rect.height || window.innerHeight));
    if (this.canvas.width !== this.width * this.dpr || this.canvas.height !== this.height * this.dpr) {
      this.canvas.width = this.width * this.dpr;
      this.canvas.height = this.height * this.dpr;
    }
  }

  render(t) {
    if (!this.ctx || !t) return;
    if (this.canvas.width !== this.width * this.dpr || this.canvas.height !== this.height * this.dpr) {
      this.resize();
    }
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Feed live scrolling waveform history.
    this.history[this.historyIdx] = Math.min(1, t.rms * 0.9 + t.kickHit * 0.45);
    this.historyIdx = (this.historyIdx + 1) % this.history.length;

    const pal = VIBE_COLORS[t.vibe] || VIBE_COLORS.edm;
    const isGold = t.dropState === 'build' || t.dropState === 'wait';
    const isSing = t.singIt;
    const railColor = isGold ? '#ffcf5c' : (isSing ? '#5ef5d5' : pal.main);
    const glowScale = this.reducedFlash ? 0.35 : 1.0;

    // Arc geometry sits cleanly between the stadium crowd horizon and top edge of DJ decks.
    const arcYCenter = h * 0.56;
    const arcSag = Math.min(72, h * 0.095);
    const arcSpan = w * 0.94;
    const xStart = (w - arcSpan) * 0.5;
    const xCenter = w * 0.5;
    const bars = 96;

    const pointOnArc = (u) => {
      const x = xStart + u * arcSpan;
      const d = (u - 0.5) * 2; // -1..1
      const y = arcYCenter - d * d * arcSag;
      return { x, y };
    };

    // Soft outer baseline glow + crisp inner rim line.
    ctx.save();
    ctx.strokeStyle = railColor;
    ctx.globalAlpha = 0.28 + t.bass * 0.22;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = railColor;
    ctx.shadowBlur = 16 * glowScale;
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const p = pointOnArc(i / 40);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.36;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();

    // Audio-reactive bars along the curved rail.
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < bars; i += 1) {
      const u = i / (bars - 1);
      const p = pointOnArc(u);
      const distCenter = Math.abs(u - 0.5) * 2;
      let amp = 0.08;
      if (t.fft && t.fft.length) {
        const fftIdx = Math.min(t.fft.length - 1, Math.floor((1 - Math.abs(u - 0.5) * 1.9) * 90) + 2);
        amp = (t.fft[fftIdx] / 255) * (0.45 + 0.65 * (1 - distCenter * 0.45));
      } else {
        amp = 0.08 + 0.06 * Math.sin(u * 18 + t.time * 0.004);
      }
      if (isGold) {
        const fillLimit = Math.max(0.08, t.tension || (1 - t.waitBeatsLeft / 4));
        if (distCenter <= fillLimit) amp = Math.max(amp, 0.42 + t.kickHit * 0.25);
      }
      if (t.dropState === 'wait') {
        amp *= 0.4 + 0.6 * (1 - Math.min(1, distCenter * 1.6));
      }
      const barH = Math.max(4, amp * (isGold ? 54 : 46) * (t.playing ? 1 : 0.45));
      ctx.strokeStyle = isGold ? (distCenter < 0.25 ? '#fff3bf' : '#ffcb52') : railColor;
      ctx.globalAlpha = 0.35 + amp * 0.6;
      ctx.lineWidth = Math.max(2, (arcSpan / bars) * 0.36);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - barH * 0.5);
      ctx.lineTo(p.x, p.y + barH * 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // Moving beat pips scrolling into the center gate.
    const beatOffset = t.beatPhase;
    ctx.save();
    for (let side = -1; side <= 1; side += 2) {
      for (let b = 0; b < 4; b += 1) {
        const dist = (b + (1 - beatOffset)) / 4;
        if (dist <= 0.01 || dist >= 0.96) continue;
        const u = 0.5 + side * dist * 0.48;
        const p = pointOnArc(u);
        ctx.fillStyle = isGold ? '#fff0b3' : '#ffffff';
        ctx.globalAlpha = (1 - dist) * 0.55;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5 + (1 - dist) * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Center twin beat-gate ||
    const gatePulse = 1 + t.kickHit * 0.22;
    const gateHalf = 10 * gatePulse;
    const gateH = 38 * gatePulse;
    ctx.save();
    ctx.strokeStyle = isGold ? '#fff6cf' : '#ffffff';
    ctx.shadowColor = railColor;
    ctx.shadowBlur = 18 * glowScale;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(xCenter - gateHalf, arcYCenter - gateH * 0.5);
    ctx.lineTo(xCenter - gateHalf, arcYCenter + gateH * 0.5);
    ctx.moveTo(xCenter + gateHalf, arcYCenter - gateH * 0.5);
    ctx.lineTo(xCenter + gateHalf, arcYCenter + gateH * 0.5);
    ctx.stroke();
    ctx.restore();

    // Center state typography (WAIT / HIT ON 4 / tension % / SING IT / PERFECT).
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontBig = Math.round(clampVal(w * 0.032, 24, 42));
    const fontSub = Math.round(clampVal(w * 0.0115, 11, 15));

    if (t.dropState === 'build') {
      const pct = Math.round(t.tension * 100);
      const inGoldZone = t.tension >= 0.55;
      ctx.font = `700 ${fontBig}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(6,10,18,0.82)';
      ctx.fillStyle = inGoldZone ? '#ffe58f' : '#ffffff';
      ctx.shadowColor = inGoldZone ? '#ffb830' : railColor;
      ctx.shadowBlur = 18 * glowScale;
      ctx.strokeText(`${pct}%`, xCenter, arcYCenter - 54);
      ctx.fillText(`${pct}%`, xCenter, arcYCenter - 54);
      ctx.font = `700 ${fontSub}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.fillStyle = inGoldZone ? '#ffd766' : 'rgba(255,255,255,0.94)';
      ctx.strokeText(inGoldZone ? 'RELEASE IN GOLD' : 'HOLD GLASS TO BUILD', xCenter, arcYCenter + 44);
      ctx.fillText(inGoldZone ? 'RELEASE IN GOLD' : 'HOLD GLASS TO BUILD', xCenter, arcYCenter + 44);
    } else if (t.dropState === 'wait') {
      const rem = t.waitBeatsLeft;
      let word = 'WAIT';
      if (rem <= 0.75) word = 'HIT!';
      else if (rem <= 1.75) word = '1';
      else if (rem <= 2.75) word = '2';
      else if (rem <= 3.35) word = '3';
      ctx.font = `800 ${Math.round(fontBig * 1.15)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(6,10,18,0.86)';
      ctx.fillStyle = rem <= 0.75 ? '#fff6bd' : '#ffffff';
      ctx.shadowColor = '#ffb72b';
      ctx.shadowBlur = 24 * glowScale;
      ctx.strokeText(word, xCenter, arcYCenter - 56);
      ctx.fillText(word, xCenter, arcYCenter - 56);
      ctx.font = `700 ${fontSub}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.fillStyle = '#ffe59c';
      ctx.strokeText('HIT ON 4 · SPACE / GLASS', xCenter, arcYCenter + 46);
      ctx.fillText('HIT ON 4 · SPACE / GLASS', xCenter, arcYCenter + 46);
    } else if (t.lastDropResult) {
      ctx.font = `800 ${fontBig}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(6,10,18,0.88)';
      ctx.fillStyle = t.lastDropResult.perfect ? '#69ffcf' : '#ffd86b';
      ctx.shadowColor = t.lastDropResult.perfect ? '#19e6a8' : '#ffb830';
      ctx.shadowBlur = 22 * glowScale;
      ctx.strokeText(t.lastDropResult.label, xCenter, arcYCenter - 52);
      ctx.fillText(t.lastDropResult.label, xCenter, arcYCenter - 52);
      ctx.font = `700 ${Math.round(fontSub * 1.15)}px ui-monospace, monospace`;
      ctx.lineWidth = 4;
      ctx.fillStyle = '#ffffff';
      ctx.strokeText(`${t.lastDropResult.km.toFixed(1)} KM`, xCenter, arcYCenter + 44);
      ctx.fillText(`${t.lastDropResult.km.toFixed(1)} KM`, xCenter, arcYCenter + 44);
    } else if (isSing) {
      ctx.font = `800 ${fontBig}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(6,10,18,0.85)';
      ctx.fillStyle = '#8dffe5';
      ctx.shadowColor = '#32e6be';
      ctx.shadowBlur = 22 * glowScale;
      ctx.strokeText('SING IT', xCenter, arcYCenter - 54);
      ctx.fillText('SING IT', xCenter, arcYCenter - 54);
      ctx.font = `700 ${fontSub}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(235,255,250,0.96)';
      ctx.strokeText('RELEASE SHIFT ON BEAT', xCenter, arcYCenter + 44);
      ctx.fillText('RELEASE SHIFT ON BEAT', xCenter, arcYCenter + 44);
    }
    ctx.restore();

    // Floating FX / Streak callouts flanking the arc.
    ctx.save();
    ctx.textBaseline = 'middle';
    const sideFont = Math.round(clampVal(w * 0.0155, 13, 21));
    ctx.font = `700 ${sideFont}px ui-sans-serif, system-ui, sans-serif`;
    if (t.lastCallout) {
      const age = (t.time - t.lastCallout.time) / 1600;
      const alpha = Math.max(0, 1 - age);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = t.lastCallout.color || '#61d5ce';
      ctx.shadowColor = t.lastCallout.color || '#61d5ce';
      ctx.shadowBlur = 12 * glowScale;
      ctx.textAlign = 'left';
      ctx.fillText(t.lastCallout.text, xCenter - arcSpan * 0.31, arcYCenter - 56 - age * 14);
    }
    if (t.syncStreak >= 2 && t.playing) {
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#ffd15c';
      ctx.shadowColor = '#ffb72b';
      ctx.shadowBlur = 10 * glowScale;
      ctx.textAlign = 'right';
      ctx.fillText(`SYNC ×${t.syncStreak}`, xCenter + arcSpan * 0.31, arcYCenter - 54);
    }
    ctx.restore();
  }
}

function clampVal(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
