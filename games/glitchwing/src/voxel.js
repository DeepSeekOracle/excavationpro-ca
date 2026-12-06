/* Shared studio-grade fine-voxel aircraft sculptor for GLITCHWING.
   Powers all 6 player jets (planes.js), 10 enemy jets (enemy_roster.js), and 10
   colossal bosses (bombers.js) with unified 1-unit / fine-voxel art direction,
   true CCW outward face winding, 26-neighbor ambient occlusion, 5-step directional
   cool-shadow/warm-highlight shading ramps, and cached BufferGeometry compilation. */

import * as THREE from '../vendor/three.module.js';

export function makeRamp(r, g, b){
  return [
    [Math.max(6, Math.round(r * 0.30 + 6)),   Math.round(g * 0.34 + 8),   Math.round(b * 0.46 + 14)],
    [Math.round(r * 0.56),                    Math.round(g * 0.60),       Math.round(b * 0.72)],
    [r, g, b],
    [Math.min(255, Math.round(r * 1.09 + 9)), Math.min(255, Math.round(g * 1.09 + 9)), Math.min(255, Math.round(b * 1.07 + 7))],
    [Math.min(255, Math.round(r * 1.22 + 24)),Math.min(255, Math.round(g * 1.22 + 22)),Math.min(255, Math.round(b * 1.16 + 20))]
  ];
}

// Verified CCW outward winding: (U_AX[di] x V_AX[di]) === DIRS[di] for all 6 faces
const DIRS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const U_AX = [[0,1,0],[0,1,0],[0,0,1],[1,0,0],[1,0,0],[1,0,0]];
const V_AX = [[0,0,1],[0,0,-1],[1,0,0],[0,0,1],[0,1,0],[0,-1,0]];
const CORN = [[-1,-1],[1,-1],[1,1],[-1,1]];
const L_LEN = Math.hypot(-0.46, 0.76, 0.46);
const LX = -0.46 / L_LEN, LY = 0.76 / L_LEN, LZ = 0.46 / L_LEN;

export class VoxelAirframe {
  constructor(paletteRgb, scale, bounds){
    const b = bounds || {};
    this.pal = paletteRgb.map(c => makeRamp(c[0], c[1], c[2]));
    this.scale = scale || 0.94;
    this.ox = b.ox ?? 38;
    this.oy = b.oy ?? 16;
    this.oz = b.oz ?? 40;
    this.sx = this.ox * 2 + 1;
    this.sy = this.oy * 2 + 2;
    this.sz = this.oz * 2 + 1;
    this.grid = new Int8Array(this.sx * this.sy * this.sz);
    this.grid.fill(-1);
  }
  idx(x, y, z){
    const xi = x + this.ox, yi = y + this.oy, zi = z + this.oz;
    if (xi < 0 || xi >= this.sx || yi < 0 || yi >= this.sy || zi < 0 || zi >= this.sz) return -1;
    return (zi * this.sy + yi) * this.sx + xi;
  }
  put(x, y, z, c){
    const i = this.idx(Math.round(x), Math.round(y), Math.round(z));
    if (i >= 0) this.grid[i] = c;
  }
  sym(x, y, z, c){
    const rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    this.put(rx, ry, rz, c);
    if (rx !== 0) this.put(-rx, ry, rz, c);
  }
  fillBox(x0, x1, y0, y1, z0, z1, c){
    for (let z = Math.round(z0); z <= Math.round(z1); z++){
      for (let y = Math.round(y0); y <= Math.round(y1); y++){
        for (let x = Math.round(x0); x <= Math.round(x1); x++) this.put(x, y, z, c);
      }
    }
  }
  symBox(x0, x1, y0, y1, z0, z1, c){
    for (let z = Math.round(z0); z <= Math.round(z1); z++){
      for (let y = Math.round(y0); y <= Math.round(y1); y++){
        for (let x = Math.round(x0); x <= Math.round(x1); x++) this.sym(x, y, z, c);
      }
    }
  }
  /* Axial cylinder along Z */
  cylZ(cx, cy, z0, z1, rx, ry, colTop, colMid, colBelly){
    const ry2 = ry || rx;
    for (let z = Math.round(z0); z <= Math.round(z1); z++){
      for (let ax = -Math.ceil(rx); ax <= Math.ceil(rx); ax++){
        for (let ay = -Math.ceil(ry2); ay <= Math.ceil(ry2); ay++){
          const e = (ax * ax) / (rx * rx || 1) + (ay * ay) / (ry2 * ry2 || 1);
          if (e <= 1.02){
            let c = colMid ?? colTop;
            if (ay > ry2 * 0.45) c = colTop;
            else if (ay < -ry2 * 0.4) c = colBelly ?? colMid ?? colTop;
            this.put(cx + ax, cy + ay, z, c);
          }
        }
      }
    }
  }
  /* Interpolate a fuselage cross-section table: [[z, hw, hh, cy], ...] sorted descending by z */
  sampleProf(prof, z){
    if (z >= prof[0][0]) return prof[0];
    const n = prof.length - 1;
    if (z <= prof[n][0]) return prof[n];
    for (let i = 0; i < n; i++){
      const a = prof[i], b = prof[i + 1];
      if (z <= a[0] && z >= b[0]){
        const t = (a[0] - z) / (a[0] - b[0]);
        return [z, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
      }
    }
    return prof[0];
  }
  /* Smooth superellipse lofted fuselage */
  loftFuselage(prof, opts){
    const o = opts || {};
    const exp = o.exp || 2.6;
    const zMin = prof[prof.length - 1][0], zMax = prof[0][0];
    const cTop = o.top ?? 0, cMid = o.mid ?? 1, cBelly = o.belly ?? 3;
    const ox = o.xOff || 0;
    for (let z = zMin; z <= zMax; z++){
      const p = this.sampleProf(prof, z), hw = p[1], hh = p[2], cy = p[3];
      for (let x = -Math.ceil(hw); x <= Math.ceil(hw); x++){
        for (let y = Math.floor(cy - hh - 0.35); y <= Math.ceil(cy + hh + 0.35); y++){
          const nx = Math.abs(x) / (hw || 0.5);
          const ny = Math.abs(y - cy) / (hh || 0.5);
          if (Math.pow(nx, exp) + Math.pow(ny, exp) <= 1.0){
            let c = cMid;
            if (y - cy > hh * 0.55) c = cTop;
            else if (y - cy < -hh * 0.42) c = cBelly;
            this.put(ox + x, y, z, c);
          }
        }
      }
    }
  }
  /* Tapered nose radome cone + metallic pitot probe */
  radome(prof, zStart, zEnd, col, tipCol){
    for (let z = zStart; z <= zEnd; z++){
      const p = this.sampleProf(prof, z), rr = Math.max(0.55, p[1]);
      for (let x = -Math.ceil(rr); x <= Math.ceil(rr); x++){
        for (let y = Math.floor(p[3] - rr); y <= Math.ceil(p[3] + rr); y++){
          const dy = y - p[3];
          if (x * x + dy * dy <= rr * rr + 0.15) this.put(x, y, z, col);
        }
      }
    }
    const pTip = this.sampleProf(prof, zEnd);
    const ty = Math.round(pTip[3]);
    this.put(0, ty, zEnd + 1, col);
    if (tipCol != null){
      this.put(0, ty, zEnd + 2, tipCol);
      this.put(0, ty, zEnd + 3, tipCol);
    }
  }
  /* Sculpted bubble canopy with frame bows and upper-left specular glint */
  canopy(prof, z0, z1, maxW, maxH, glassCol, glintCol, frameCol, yOff){
    const len = Math.max(1, z1 - z0);
    for (let z = z0; z <= z1; z++){
      const k = (z - z0) / len;
      const w = maxW * Math.sin(Math.PI * (0.18 + 0.74 * k));
      const h = maxH * Math.sin(Math.PI * (0.14 + 0.74 * k));
      const p = this.sampleProf(prof, z);
      const baseY = Math.round(p[3] + p[2] * 0.62 + (yOff || 0));
      for (let x = -Math.ceil(w); x <= Math.ceil(w); x++){
        for (let y = baseY; y <= baseY + Math.ceil(h); y++){
          const dx = x / (w || 0.5), dy = (y - baseY) / (h || 0.5);
          if (dx * dx + dy * dy <= 1.03){
            let cc = glassCol;
            if (dy > 0.48 && dx < 0.45 && k > 0.12 && k < 0.82) cc = glintCol;
            this.put(x, y, z, cc);
          }
        }
      }
    }
    const bowZs = [z0, Math.round(z0 + len * 0.48)];
    for (const bz of bowZs){
      const p = this.sampleProf(prof, bz);
      const by = Math.round(p[3] + p[2] * 0.62 + (yOff || 0));
      const w = Math.round(maxW * 0.9);
      for (let x = -w; x <= w; x++) this.put(x, by + 1, bz, frameCol);
      this.put(0, by + Math.ceil(maxH * 0.9), bz, frameCol);
    }
  }
  /* Cylindrical nacelle + glowing multi-ring afterburner nozzle */
  nacelle(cx, cy, zBack, zFront, rad, bodyCol, darkCol, glowOuter, glowInner){
    for (let z = zBack; z <= zFront; z++){
      const r = z <= zBack + 2 ? rad * 0.86 : rad;
      for (let ax = -Math.ceil(r); ax <= Math.ceil(r); ax++){
        for (let ay = -Math.ceil(r); ay <= Math.ceil(r); ay++){
          const d2 = ax * ax + ay * ay;
          if (d2 <= r * r){
            let c = d2 > r * r - 1.8 ? darkCol : bodyCol;
            if (ay < -1) c = darkCol;
            this.put(cx + ax, cy + ay, z, c);
          }
        }
      }
    }
    const nr = Math.ceil(rad);
    for (let ax = -nr; ax <= nr; ax++){
      for (let ay = -nr; ay <= nr; ay++){
        const d2 = ax * ax + ay * ay;
        if (d2 <= rad * rad){
          let c = darkCol;
          if (d2 < rad * rad * 0.22) c = glowInner;
          else if (d2 < rad * rad * 0.48) c = glowOuter;
          else if (d2 < rad * rad * 0.72) c = 4;
          this.put(cx + ax, cy + ay, zBack - 1, c);
        }
      }
    }
  }
  /* Underwing missile on pylon */
  missile(x, y, z0, z1, bodyCol, noseCol, finCol){
    for (let z = z0; z <= z1; z++){
      this.sym(x, y, z, bodyCol);
      this.sym(x, y - 1, z, finCol);
    }
    this.sym(x, y, z1 + 1, noseCol);
    this.sym(x, y + 1, Math.round((z0 + z1) * 0.5), finCol);
    this.sym(x, y, z0, finCol);
  }
  /* Subtle hull panel lines & tonal break-up */
  panelPass(primarySet, stepCol, darkCol, seamStep){
    const sx = this.sx, sy = this.sy, sz = this.sz;
    const st = seamStep || 9;
    for (let zi = 0; zi < sz; zi++){
      const z = zi - this.oz;
      for (let yi = 0; yi < sy; yi++){
        const y = yi - this.oy;
        for (let xi = 0; xi < sx; xi++){
          const i = (zi * sy + yi) * sx + xi;
          const c = this.grid[i];
          if (!primarySet.includes(c)) continue;
          const x = xi - this.ox;
          const h = Math.abs(Math.floor((x * 13 + z * 7 + y * 3) * 0.37)) % 11;
          if (z % st === 0 && y >= 0) this.grid[i] = darkCol;
          else if (h === 0 && c === primarySet[0]) this.grid[i] = stepCol;
          else if (z < -12 && h >= 8 && c === primarySet[0]) this.grid[i] = stepCol;
        }
      }
    }
  }
  /* Compile exposed faces with 26-neighbor AO & directional shading into BufferGeometry */
  toGeometry(){
    const pos = [], nor = [], col = [];
    const sx = this.sx, sy = this.sy, sz = this.sz;
    const grid = this.grid, pal = this.pal, sc = this.scale;

    const hasAt = (xi, yi, zi) => {
      if (xi < 0 || xi >= sx || yi < 0 || yi >= sy || zi < 0 || zi >= sz) return false;
      return grid[(zi * sy + yi) * sx + xi] >= 0;
    };

    for (let zi = 0; zi < sz; zi++){
      const fz = zi - this.oz;
      for (let yi = 0; yi < sy; yi++){
        const fy = yi - this.oy;
        for (let xi = 0; xi < sx; xi++){
          const ci = grid[(zi * sy + yi) * sx + xi];
          if (ci < 0) continue;
          const fx = xi - this.ox;

          let anyExposed = false;
          for (let di = 0; di < 6; di++){
            const d = DIRS[di];
            if (!hasAt(xi + d[0], yi + d[1], zi + d[2])){ anyExposed = true; break; }
          }
          if (!anyExposed) continue;

          let ao = 0;
          for (let dx = -1; dx <= 1; dx++){
            for (let dy = -1; dy <= 1; dy++){
              for (let dz = -1; dz <= 1; dz++){
                if ((dx | dy | dz) === 0) continue;
                if (hasAt(xi + dx, yi + dy, zi + dz)) ao++;
              }
            }
          }

          const ramp = pal[ci] || pal[0];
          for (let di = 0; di < 6; di++){
            const d = DIRS[di];
            if (hasAt(xi + d[0], yi + d[1], zi + d[2])) continue;
            const lum = d[0] * LX + d[1] * LY + d[2] * LZ;
            let sh = 1.98 + lum * 2.12;
            if (d[1] > 0) sh += 0.12;
            if (ao > 16) sh -= (ao - 16) * 0.14;
            sh = Math.max(0, Math.min(4, Math.round(sh)));
            const rgb = ramp[sh];
            const cr = rgb[0] / 255, cg = rgb[1] / 255, cb = rgb[2] / 255;

            const u = U_AX[di], v = V_AX[di];
            const q = [];
            for (let k = 0; k < 4; k++){
              const su = CORN[k][0] * 0.5, sv = CORN[k][1] * 0.5;
              q.push([
                (fx + d[0] * 0.5 + u[0] * su + v[0] * sv) * sc,
                (fy + d[1] * 0.5 + u[1] * su + v[1] * sv) * sc,
                (fz + d[2] * 0.5 + u[2] * su + v[2] * sv) * sc
              ]);
            }
            const tri = (a, b2, c2) => {
              pos.push(q[a][0], q[a][1], q[a][2], q[b2][0], q[b2][1], q[b2][2], q[c2][0], q[c2][1], q[c2][2]);
              nor.push(d[0], d[1], d[2], d[0], d[1], d[2], d[0], d[1], d[2]);
              col.push(cr, cg, cb, cr, cg, cb, cr, cg, cb);
            };
            tri(0, 1, 2);
            tri(0, 2, 3);
          }
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
}

const SHARED_CACHE = Object.create(null);

export function getCachedVoxelGeo(key, builderFn){
  if (!SHARED_CACHE[key]) SHARED_CACHE[key] = builderFn();
  return SHARED_CACHE[key];
}
