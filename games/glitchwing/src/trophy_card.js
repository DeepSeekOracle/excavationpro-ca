/* GLITCHWING Shareable 1200x630 Esports Trophy Card Generator (v2.1.0).
   Renders a crisp, studio-grade bragging-rights combat card PNG featuring:
   - Live 3D studio-lit snapshot of the exact fighter jet or helicopter flown
   - Pilot Callsign, Mode & Arena / Stage headline, Victory/Medal badges
   - Bragging-rights callout (e.g., "DOMINATED BOT-APEX 4X", "5X ACE STREAK")
   - 4-tile combat stats grid, airframe nameplate & signature [R] Special badge
   - Native image Web Share, Copy-Image-to-Clipboard (Discord/X/FB paste), and PNG Download. */

import { getPlane, renderPlaneSnapshot } from './planes.js?v=20261207p';

function hexToRgba(hex, a){
  const s = String(hex || '#FFB347').replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s, 16) || 0xFFB347;
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function roundRectPath(g, x, y, w, h, r){
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

export function buildTrophyCard(data){
  const W = 1200, H = 630;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');

  const spec = getPlane(data.planeId || 'kestrel');
  const accent = data.accent || spec.accent || '#FFB347';
  const callsign = String(data.callsign || 'PILOT').toUpperCase().slice(0, 14);
  const modeBadge = String(data.modeBadge || 'PVP ESPORTS ARENA').toUpperCase();
  const headline = String(data.headline || 'SORTIE COMPLETE').toUpperCase();
  const bragLine = String(data.bragLine || ('FLEW ' + spec.name + ' IN GLITCHWING')).toUpperCase();
  const stats = Array.isArray(data.stats) && data.stats.length ? data.stats.slice(0, 4) : [
    { label: 'RESULT', value: 'COMPLETE', col: accent },
    { label: 'AIRFRAME', value: spec.name, col: '#EDF4FB' },
    { label: 'POINTS', value: '+' + (data.points || 0), col: '#FFD666' },
    { label: 'MODE', value: modeBadge, col: '#63E0FF' }
  ];
  const medals = Array.isArray(data.medals) ? data.medals.slice(0, 4) : [];

  // 1. Deep tactical aviation backdrop + diagonal glow + technical grid
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#050A12');
  bg.addColorStop(0.55, '#0B1624');
  bg.addColorStop(1, '#070E18');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Subtle tactical grid
  g.strokeStyle = 'rgba(99,224,255,0.05)';
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 40){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 40){ g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  // Right-side studio spotlight behind aircraft
  const spot = g.createRadialGradient(915, 290, 20, 915, 290, 340);
  spot.addColorStop(0, hexToRgba(accent, 0.30));
  spot.addColorStop(0.55, hexToRgba(accent, 0.08));
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = spot;
  g.fillRect(540, 0, 660, H);

  // Left subtle cyan corner sheen
  const cornerGlow = g.createRadialGradient(80, 60, 10, 80, 60, 320);
  cornerGlow.addColorStop(0, 'rgba(99,224,255,0.14)');
  cornerGlow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = cornerGlow;
  g.fillRect(0, 0, 520, 360);

  // Outer tactical frame + corner L-brackets
  g.strokeStyle = 'rgba(62,92,120,0.65)';
  g.lineWidth = 2;
  g.strokeRect(18, 18, W - 36, H - 36);
  g.fillStyle = accent;
  g.fillRect(18, 18, 56, 4); g.fillRect(18, 18, 4, 56);
  g.fillRect(W - 74, 18, 56, 4); g.fillRect(W - 22, 18, 4, 56);
  g.fillRect(18, H - 22, 56, 4); g.fillRect(18, H - 74, 4, 56);
  g.fillRect(W - 74, H - 22, 56, 4); g.fillRect(W - 22, H - 74, 4, 56);

  // 2. Top Header Bar
  g.fillStyle = '#63E0FF';
  g.font = '800 17px "Segoe UI", system-ui, sans-serif';
  g.fillText('GLITCHWING JET FIGHTER  //  COMBAT TROPHY', 48, 62);

  // Mode badge pill
  g.font = '800 14px "Segoe UI", system-ui, sans-serif';
  const mbW = Math.max(170, g.measureText(modeBadge).width + 28);
  roundRectPath(g, W - mbW - 46, 40, mbW, 30, 4);
  g.fillStyle = hexToRgba(accent, 0.18);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = accent;
  g.textAlign = 'center';
  g.fillText(modeBadge, W - mbW / 2 - 46, 60);
  g.textAlign = 'left';

  // Horizontal accent divider
  g.fillStyle = 'rgba(54,82,108,0.65)';
  g.fillRect(48, 82, W - 96, 2);

  // 3. Left Column — Headline, Callsign, Brag Ribbon, 4-Tile Stats Grid, Medals
  g.fillStyle = data.won ? '#FFD666' : '#EDF4FB';
  g.font = '900 44px "Segoe UI", system-ui, sans-serif';
  g.fillText(headline.slice(0, 24), 48, 144);

  g.fillStyle = '#9FB3C8';
  g.font = '700 18px "Segoe UI", system-ui, sans-serif';
  g.fillText('PILOT CALLSIGN', 48, 178);
  g.fillStyle = '#63E0FF';
  g.font = '900 22px "Segoe UI", system-ui, sans-serif';
  g.fillText(callsign, 204, 179);

  // Bragging-Rights Highlight Banner
  roundRectPath(g, 48, 200, 610, 52, 6);
  g.fillStyle = hexToRgba(accent, 0.16);
  g.fill();
  g.strokeStyle = accent;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = accent;
  g.fillRect(48, 200, 8, 52);
  g.fillStyle = '#FFF5D6';
  g.font = '800 19px "Segoe UI", system-ui, sans-serif';
  g.fillText('★  ' + bragLine.slice(0, 46), 70, 233);

  // 2x2 Esports Combat Stats Grid
  const cardW = 296, cardH = 92, gap = 18;
  stats.forEach((st, idx) => {
    const col = idx % 2, row = Math.floor(idx / 2);
    const sx = 48 + col * (cardW + gap);
    const sy = 272 + row * (cardH + 14);
    roundRectPath(g, sx, sy, cardW, cardH, 6);
    g.fillStyle = 'rgba(10,19,30,0.88)';
    g.fill();
    g.strokeStyle = 'rgba(54,82,110,0.75)';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = st.col || accent;
    g.fillRect(sx, sy + 12, 4, cardH - 24);
    g.fillStyle = '#8AA0B8';
    g.font = '700 13px "Segoe UI", system-ui, sans-serif';
    g.fillText(String(st.label || '').toUpperCase(), sx + 18, sy + 30);
    g.fillStyle = st.col || '#EDF4FB';
    const valStr = String(st.value || '—').toUpperCase();
    g.font = valStr.length > 14 ? '900 22px "Segoe UI", system-ui, sans-serif' : '900 30px "Segoe UI", system-ui, sans-serif';
    g.fillText(valStr.slice(0, 19), sx + 18, sy + 68);
  });

  // Medals Strip
  if (medals.length){
    let mx = 48;
    const my = 492;
    g.font = '800 13px "Segoe UI", system-ui, sans-serif';
    for (const m of medals){
      const lbl = '✦ ' + String(m).toUpperCase();
      const mw = g.measureText(lbl).width + 22;
      if (mx + mw > 660) break;
      roundRectPath(g, mx, my, mw, 28, 4);
      g.fillStyle = 'rgba(255,214,102,0.14)';
      g.fill();
      g.strokeStyle = 'rgba(255,214,102,0.75)';
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = '#FFD666';
      g.fillText(lbl, mx + 11, my + 19);
      mx += mw + 10;
    }
  }

  // 4. Right Column — Studio 3D Vehicle Pedestal + Rendered Jet/Chopper + Nameplate
  // Radar pedestal ellipse
  g.save();
  g.translate(920, 398);
  g.scale(1, 0.34);
  g.strokeStyle = hexToRgba(accent, 0.65);
  g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, 185, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(99,224,255,0.35)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, 130, 0, Math.PI * 2); g.stroke();
  const ped = g.createRadialGradient(0, 0, 10, 0, 0, 185);
  ped.addColorStop(0, hexToRgba(accent, 0.25));
  ped.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = ped;
  g.beginPath(); g.arc(0, 0, 185, 0, Math.PI * 2); g.fill();
  g.restore();

  // Draw live 3D studio render of the player's exact aircraft/chopper!
  const snap = renderPlaneSnapshot(spec.id);
  if (snap){
    g.drawImage(snap, 668, 92, 500, 365);
  }

  // Aircraft Nameplate & Signature [R] Special Card
  roundRectPath(g, 694, 434, 456, 98, 6);
  g.fillStyle = 'rgba(8,15,24,0.92)';
  g.fill();
  g.strokeStyle = hexToRgba(accent, 0.72);
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = '#EDF4FB';
  g.font = '900 26px "Segoe UI", system-ui, sans-serif';
  g.fillText(spec.name, 714, 468);
  g.fillStyle = accent;
  g.font = '800 13px "Segoe UI", system-ui, sans-serif';
  g.fillText(spec.role, 714, 490);
  if (spec.special){
    g.fillStyle = spec.special.col || '#63E0FF';
    g.font = '800 13px "Segoe UI", system-ui, sans-serif';
    g.fillText('[R] ' + spec.special.name + '  ·  ' + spec.special.short, 714, 514);
  }

  // 5. Bottom Footer Brand Bar
  g.fillStyle = 'rgba(54,82,108,0.55)';
  g.fillRect(48, 554, W - 96, 1.5);
  g.fillStyle = '#7FD08B';
  g.font = '800 15px "Segoe UI", system-ui, sans-serif';
  g.fillText('FREE BROWSER 3D JET COMBAT & SERVERLESS P2P PVP', 48, 586);
  g.fillStyle = '#FFD666';
  g.textAlign = 'right';
  g.font = '900 16px "Segoe UI", system-ui, sans-serif';
  g.fillText('EXCAVATIONPRO.CA/GAMES/GLITCHWING', W - 48, 586);
  g.textAlign = 'left';

  // Subtle scanlines overlay
  g.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);

  const safeCs = callsign.replace(/[^A-Z0-9_-]/g, '') || 'PILOT';
  const filename = 'glitchwing-' + safeCs.toLowerCase() + '-' + spec.id + '-trophy.png';
  const dataUrl = cv.toDataURL('image/png');
  const toBlob = () => new Promise(resolve => cv.toBlob(b => resolve(b), 'image/png'));

  return {
    canvas: cv,
    dataUrl,
    filename,
    shareText: data.shareText || (headline + ' in GLITCHWING (' + spec.name + ' · ' + bragLine + ')! Play free in your browser:'),
    toBlob
  };
}

export async function shareTrophyCard(card, opts){
  if (!card) return { method: 'none' };
  const blob = await card.toBlob();
  const url = (opts && opts.url) || 'https://excavationpro.ca/games/glitchwing/';
  const text = (opts && opts.text) || card.shareText;
  const isMobile = typeof window !== 'undefined' && (
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );

  // 1. On Mobile (iOS/Android), Native OS Share Sheet attaches the PNG straight to X/Bluesky/IG/WhatsApp!
  //    On Windows/macOS Desktop, skip the limited OS share sheet (Paint/Outlook) and copy the PNG cleanly
  //    so players can click X, Bluesky, Facebook, Pinterest, or Reddit right below and hit Ctrl+V!
  if (isMobile && blob && typeof navigator.share === 'function' && typeof File === 'function'){
    try {
      const file = new File([blob], card.filename, { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })){
        await navigator.share({ title: 'GLITCHWING Combat Trophy', text, url, files: [file] });
        return { method: 'native' };
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return { method: 'cancelled' };
    }
  }

  // 2. Desktop best UX: Copy crisp PNG directly to clipboard for 1-click Ctrl+V into X/Bluesky/FB/Discord!
  if (blob && navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem === 'function'){
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return { method: 'clipboard' };
    } catch (_) {}
  }

  // 3. Universal fallback: Trigger crisp PNG download!
  downloadTrophyCard(card);
  return { method: 'download' };
}

export async function copyTrophyImage(card){
  if (!card) return false;
  const blob = await card.toBlob();
  if (blob && navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem === 'function'){
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch (_) {}
  }
  return false;
}

export function downloadTrophyCard(card){
  if (!card) return;
  const a = document.createElement('a');
  a.href = card.dataUrl;
  a.download = card.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
