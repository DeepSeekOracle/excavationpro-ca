/* Weapons and damage for Mission mode: layered tracers + muzzle flash, whistling bombs,
   homing missiles with glowing flame plume, 5-stage dithered pixel explosions, expanding
   ground shockwave rings, flying flaming debris chunks and rising smoke columns. */

import * as THREE from '../vendor/three.module.js';
import { sfx } from './sfx.js?v=20261208b';

function canvasTex(w, h, draw){
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
  return t;
}

function makeBoomFrames(){
  const specs = [
    [[14, '#FFFFFF'], [12, '#FFF3C4'], [9, '#FFC24B']],
    [[15, '#F07A24'], [12, '#FFC24B'], [8, '#FFF3C4'], [4, '#FFFFFF']],
    [[15, '#C03A1E'], [13, '#F07A24'], [9, '#FFC24B'], [5, '#FFF3C4']],
    [[14, '#4A4E56'], [11, '#C03A1E'], [7, '#F07A24']],
    [[13, '#383C44'], [9, '#565C66']]
  ];
  return specs.map((rings, f) => canvasTex(32, 32, (g) => {
    for (const [r, col] of rings){
      g.fillStyle = col;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++){
        const d = Math.hypot(x, y);
        if (f >= 3 && d < r * 0.34) continue;
        const edge = r - (f >= 2 ? ((x * 5 + y * 7 + f * 3) & 3) * 0.65 : 0);
        if (d <= edge && (d < edge - 1.1 || ((x + y + f) & 1) === 0)) g.fillRect(16 + x, 16 + y, 1, 1);
      }
    }
  }));
}

const BOOM_FRAMES = makeBoomFrames();

const TEX = {
  boom: BOOM_FRAMES[1],
  ring: canvasTex(32, 32, (g) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++){
      const d = Math.hypot(x - 15.5, y - 15.5);
      if (d >= 12.2 && d <= 14.8){
        g.fillStyle = (d >= 13.0 && d <= 14.0) ? '#FFF3C4' : '#FFB347';
        g.fillRect(x, y, 1, 1);
      }
    }
  }),
  spark: canvasTex(6, 6, (g) => {
    g.fillStyle = '#FF7A28'; g.fillRect(1, 0, 4, 6); g.fillRect(0, 1, 6, 4);
    g.fillStyle = '#FFF3C4'; g.fillRect(2, 2, 2, 2);
  }),
  muzzle: canvasTex(12, 12, (g) => {
    g.fillStyle = '#FFB347'; g.fillRect(5, 0, 2, 12); g.fillRect(0, 5, 12, 2);
    g.fillStyle = '#FFF8DC'; g.fillRect(3, 3, 6, 6);
    g.fillStyle = '#FFFFFF'; g.fillRect(4, 4, 4, 4);
  }),
  smoke: canvasTex(24, 24, (g) => {
    g.fillStyle = '#4A4A4A';
    for (let y=0;y<24;y++) for (let x=0;x<24;x++){
      const dx=(x-11.5)/11, dy=(y-11.5)/11;
      const d=dx*dx+dy*dy;
      if (d < 1 && ((x*7+y*13) % 5 !== 0)) g.fillRect(x,y,1,1);
    }
    g.fillStyle = '#2E2E2E';
    for (let y=14;y<22;y++) for (let x=6;x<18;x++) if (((x+y)%3)===0) g.fillRect(x,y,1,1);
  }),
  bomb: canvasTex(12, 18, (g) => {
    g.fillStyle = '#222A18'; g.fillRect(3, 1, 6, 15);
    g.fillStyle = '#5E6E46'; g.fillRect(4, 2, 4, 10);
    g.fillStyle = '#8FA068'; g.fillRect(4, 3, 2, 7);
    g.fillStyle = '#FFB347'; g.fillRect(4, 5, 4, 1);     // yellow ordnance band
    g.fillStyle = '#3C4630'; g.fillRect(2, 12, 8, 2); g.fillRect(3, 14, 2, 3); g.fillRect(7, 14, 2, 3);
    g.fillStyle = '#E8F1F8'; g.fillRect(5, 0, 2, 2);
  }),
  missile: canvasTex(18, 8, (g) => {
    g.fillStyle = '#182028'; g.fillRect(1, 2, 16, 4);
    g.fillStyle = '#E8F1F8'; g.fillRect(3, 3, 10, 2);
    g.fillStyle = '#E0574C'; g.fillRect(13, 2, 3, 4);
    g.fillStyle = '#FFF3C4'; g.fillRect(0, 3, 3, 2);
    g.fillStyle = '#FF8A28'; g.fillRect(2, 2, 2, 4);
    g.fillStyle = '#8A98A8'; g.fillRect(4, 1, 2, 6);
  }),
  blast: canvasTex(32, 32, (g) => {
    g.fillStyle = '#FFE9B8';
    for (let y=0;y<32;y++) for (let x=0;x<32;x++){
      const dx=(x-15.5)/15, dy=(y-15.5)/15;
      if (dx*dx+dy*dy < 1 && ((x*3+y*5)%4)) g.fillRect(x,y,1,1);
    }
  }),
};

function sprite(texture, scale, color, additive){
  const m = new THREE.SpriteMaterial({
    map: texture, transparent: true, depthWrite: false, fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  if (color) m.color.set(color);
  const s = new THREE.Sprite(m);
  s.scale.set(scale, scale, 1);
  return s;
}

export function createCombat(scene){
  const tracers = [];   // {line, life}
  const bombs = [];     // {sprite, pos, vel, life}
  const missiles = [];  // {sprite, flame, pos, vel, target, life}
  const booms = [];     // {sprite, t, life, size, isFrame}
  const rings = [];     // {mesh, t, life, maxSize}
  const sparks = [];    // {sprite, pos, vel, t, life, size}
  const smokes = [];    // {sprite, t, life, vy, size}

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
  const tracerMat = new THREE.LineBasicMaterial({ color: 0xFFF0B4, transparent: true, opacity: 0.98, fog: true });
  const redTracerMat = new THREE.LineBasicMaterial({ color: 0xFF5244, transparent: true, opacity: 0.98, fog: true });

  /* ray vs axis-aligned box, returns distance or -1 */
  function rayBox(ox, oy, oz, dx, dy, dz, box, pad){
    const p = pad || 0;
    let tmin = 0, tmax = 1e9;
    const axes = [[ox, dx, box.x0-p, box.x1+p], [oy, dy, box.y0-p, box.y1+p], [oz, dz, box.z0-p, box.z1+p]];
    for (const [o, d, lo, hi] of axes){
      if (Math.abs(d) < 1e-6){
        if (o < lo || o > hi) return -1;
      } else {
        let t1 = (lo - o)/d, t2 = (hi - o)/d;
        if (t1 > t2){ const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return -1;
      }
    }
    return tmin;
  }

  function addTracer(x0,y0,z0, x1,y1,z1){
    const line = new THREE.Line(lineGeo.clone(), tracerMat);
    const p = line.geometry.attributes.position;
    p.setXYZ(0, x0,y0,z0); p.setXYZ(1, x1,y1,z1);
    p.needsUpdate = true;
    scene.add(line);
    tracers.push({ line, life: 0.14 });
    // brief nose muzzle flash sprite
    const mf = sprite(TEX.muzzle, 24, null, true);
    mf.position.set(x0, y0, z0);
    scene.add(mf);
    booms.push({ sprite: mf, t: 0, life: 0.055, size: 24, isFlash: true });
  }

  function addSparks(x, y, z, count, speed){
    for (let i = 0; i < count; i++){
      const a = Math.random() * Math.PI * 2;
      const elev = 0.25 + Math.random() * 0.85;
      const sp = (speed || 180) * (0.45 + Math.random() * 0.85);
      const s = sprite(TEX.spark, 8 + Math.random() * 6, null, true);
      s.position.set(x, Math.max(2, y), z);
      scene.add(s);
      sparks.push({
        sprite: s,
        pos: new THREE.Vector3(x, Math.max(2, y), z),
        vel: new THREE.Vector3(Math.cos(a) * sp, elev * sp * 0.9, Math.sin(a) * sp),
        t: 0, life: 0.35 + Math.random() * 0.35, size: 10
      });
    }
  }

  function addGroundRing(x, y, z, maxSize){
    const mat = new THREE.MeshBasicMaterial({
      map: TEX.ring, transparent: true, opacity: 0.92, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, Math.max(1.5, y + 1.5), z);
    mesh.scale.setScalar(maxSize * 0.25);
    scene.add(mesh);
    rings.push({ mesh, t: 0, life: 0.38, maxSize });
  }

  function boom(x, y, z, size){
    const sz = size || 120;
    // primary 5-frame dithered pixel fireball
    const s = sprite(BOOM_FRAMES[0], sz * 0.65);
    s.position.set(x, Math.max(4, y), z);
    scene.add(s);
    booms.push({ sprite: s, t: 0, life: 0.48, size: sz * 1.15, isFrame: true });

    // hot additive flash core
    const fl = sprite(TEX.muzzle, sz * 0.75, null, true);
    fl.position.set(x, Math.max(6, y + 4), z);
    scene.add(fl);
    booms.push({ sprite: fl, t: 0, life: 0.14, size: sz * 0.9, isFlash: true });

    // expanding ground shockwave ring + flaming debris chunks
    if (sz >= 70){
      addGroundRing(x, Math.min(8, y), z, sz * 1.65);
      addSparks(x, Math.max(4, y), z, sz >= 130 ? 16 : 9, sz >= 130 ? 240 : 170);
    }

    // secondary offset blast pocket for big bomb/building kills
    if (sz >= 130){
      const s2 = sprite(BOOM_FRAMES[0], sz * 0.5);
      s2.position.set(x + (Math.random()-0.5)*36, Math.max(6, y + 8), z + (Math.random()-0.5)*36);
      scene.add(s2);
      booms.push({ sprite: s2, t: -0.09, life: 0.44, size: sz * 0.85, isFrame: true });
    }

    // billowing smoke column
    const puffs = sz >= 130 ? 5 : 3;
    for (let i = 0; i < puffs; i++){
      const sm = sprite(TEX.smoke, sz * 0.38);
      sm.position.set(x + (Math.random()-0.5)*22, y + 8 + i * 6, z + (Math.random()-0.5)*22);
      sm.material.opacity = 0.78;
      scene.add(sm);
      smokes.push({ sprite: sm, t: -i * 0.10, life: 2.1, vy: 18 + i * 3, size: sz * 0.38 });
    }
  }

  return {
    gun(origin, dir, range, targets, dmg){
      let best = range, hit = null;
      for (const t of targets){
        if (!t.alive) continue;
        const d = rayBox(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, t.box, 8);
        if (d >= 0 && d < best){ best = d; hit = t; }
      }
      const ex = origin.x + dir.x * Math.min(best, range);
      const ey = origin.y + dir.y * Math.min(best, range);
      const ez = origin.z + dir.z * Math.min(best, range);
      addTracer(origin.x, origin.y, origin.z, ex, ey, ez);
      if (hit){
        hit.hp -= dmg;
        addSparks(ex, ey, ez, 4, 130);
        return { target: hit, killed: hit.hp <= 0 };
      }
      return { target: null, killed: null };
    },

    bomb(pos, vel){
      const s = sprite(TEX.bomb, 12);
      s.position.copy(pos);
      scene.add(s);
      bombs.push({ sprite: s, pos: pos.clone(), vel: vel.clone(), life: 6 });
      sfx.bombDrop();
    },

    missile(pos, dir, target, opts){
      const o = opts || {};
      const s = sprite(TEX.missile, 12);
      s.position.copy(pos);
      scene.add(s);
      const fl = sprite(TEX.muzzle, 16, 0xFFB347, true);
      fl.position.copy(pos);
      scene.add(fl);
      missiles.push({
        sprite: s, flame: fl, pos: pos.clone(), vel: dir.clone().multiplyScalar(720), target, life: 7,
        blastRadius: o.radius || 95, blastDmg: o.dmg || 120, boomSize: o.boomSize || 105
      });
    },

    update(dt, ctx){
      for (let i = tracers.length - 1; i >= 0; i--){
        const t = tracers[i];
        t.life -= dt;
        t.line.material.opacity = Math.max(0, t.life / 0.085);
        if (t.life <= 0){ scene.remove(t.line); t.line.geometry.dispose(); tracers.splice(i, 1); }
      }

      for (let i = bombs.length - 1; i >= 0; i--){
        const b = bombs[i];
        b.vel.y -= 220 * dt;
        b.pos.addScaledVector(b.vel, dt);
        b.sprite.position.copy(b.pos);
        b.life -= dt;
        let hitY = 0, hitT = null;
        for (const t of ctx.targets){
          if (!t.alive) continue;
          const bx = b.pos.x, by = b.pos.y, bz = b.pos.z;
          if (bx > t.box.x0-2 && bx < t.box.x1+2 && bz > t.box.z0-2 && bz < t.box.z1+2 && by < t.box.y1){
            hitT = t; hitY = Math.max(0, by); break;
          }
        }
        if (b.pos.y <= hitY || b.life <= 0 || hitT){
          scene.remove(b.sprite); b.sprite.material.dispose();
          boom(b.pos.x, hitY, b.pos.z, 160);
          ctx.onBlast(b.pos.x, hitY, b.pos.z, 190, 300);
          bombs.splice(i, 1);
        }
      }

      for (let i = missiles.length - 1; i >= 0; i--){
        const m = missiles[i];
        m.life -= dt;
        if (m.target && !m.target.alive) m.target = null;
        if (m.target){
          const tp = m.target.center;
          const dx = tp.x - m.pos.x, dy = tp.y - m.pos.y, dz = tp.z - m.pos.z;
          const dist = Math.hypot(dx, dy, dz);
          // Restore cruise speed after the turn. Lerping onto a zero offset
          // parks the missile and its smoke sits on one spot until life ends.
          if (dist > 1){
            const inv = 720 / dist;
            const want = new THREE.Vector3(dx * inv, dy * inv, dz * inv);
            m.vel.lerp(want, Math.min(1, 4.4 * dt));
            const sp = m.vel.length();
            if (sp > 1) m.vel.multiplyScalar(720 / sp);
          }
        }
        m.pos.addScaledVector(m.vel, dt);
        m.sprite.position.copy(m.pos);
        if (m.flame){
          m.flame.position.copy(m.pos).addScaledVector(m.vel, -0.012);
          const sc = 13 + Math.random() * 8;
          m.flame.scale.set(sc, sc, 1);
        }
        if (Math.random() < 0.72){
          const sm = sprite(TEX.smoke, 14);
          sm.position.copy(m.pos);
          sm.material.opacity = 0.56;
          scene.add(sm);
          smokes.push({ sprite: sm, t: 0, life: 0.72, vy: 5, size: 14 });
        }
        let hitT = null;
        for (const t of ctx.targets){
          if (!t.alive) continue;
          if (m.pos.x > t.box.x0 && m.pos.x < t.box.x1 && m.pos.z > t.box.z0 && m.pos.z < t.box.z1 &&
              m.pos.y > 0 && m.pos.y < t.box.y1){ hitT = t; break; }
        }
        if (hitT || m.pos.y <= 2 || m.life <= 0 || m.vel.lengthSq() < 6400){
          scene.remove(m.sprite); m.sprite.material.dispose();
          if (m.flame){ scene.remove(m.flame); m.flame.material.dispose(); }
          boom(m.pos.x, Math.max(2, m.pos.y), m.pos.z, m.boomSize || 105);
          ctx.onBlast(m.pos.x, Math.max(0, m.pos.y), m.pos.z, m.blastRadius || 95, m.blastDmg || 120);
          missiles.splice(i, 1);
        }
      }

      // explosions (5-frame dithered pixel animation + flash bursts)
      for (let i = booms.length - 1; i >= 0; i--){
        const b = booms[i];
        b.t += dt;
        if (b.t < 0){ b.sprite.visible = false; continue; }
        b.sprite.visible = true;
        const k = Math.min(1, b.t / b.life);
        if (b.isFrame){
          const fi = Math.min(BOOM_FRAMES.length - 1, Math.floor(k * BOOM_FRAMES.length));
          if (b.sprite.material.map !== BOOM_FRAMES[fi]){
            b.sprite.material.map = BOOM_FRAMES[fi];
            b.sprite.material.needsUpdate = true;
          }
          const sc = b.size * (0.45 + k * 0.85);
          b.sprite.scale.set(sc, sc, 1);
          b.sprite.material.opacity = k < 0.75 ? 1 : (1 - (k - 0.75) / 0.25);
        } else {
          const sc = b.size * (0.6 + k * 0.7);
          b.sprite.scale.set(sc, sc, 1);
          b.sprite.material.opacity = 1 - k;
        }
        if (!(k < 1)){ scene.remove(b.sprite); b.sprite.material.dispose(); booms.splice(i, 1); }
      }

      // expanding shockwave rings
      for (let i = rings.length - 1; i >= 0; i--){
        const r = rings[i];
        r.t += dt;
        const k = Math.min(1, r.t / r.life);
        r.mesh.scale.setScalar(r.maxSize * (0.22 + k * 0.92));
        r.mesh.material.opacity = (1 - k) * 0.9;
        if (!(k < 1)){ scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); rings.splice(i, 1); }
      }

      // flying flaming debris. Landed chunks used to bounce and rest on the
      // ground as bright embers. They now vanish on contact.
      for (let i = sparks.length - 1; i >= 0; i--){
        const sp = sparks[i];
        sp.t += dt;
        sp.vel.y -= 320 * dt;
        sp.pos.addScaledVector(sp.vel, dt);
        const landed = sp.pos.y < 1.2;
        if (landed) sp.pos.y = 1.2;
        sp.sprite.position.copy(sp.pos);
        const k = Math.min(1, sp.t / sp.life);
        sp.sprite.material.opacity = landed ? 0 : (1 - k);
        sp.sprite.scale.setScalar(sp.size * (1 - k * 0.5));
        if (landed || !(k < 1)){ scene.remove(sp.sprite); sp.sprite.material.dispose(); sparks.splice(i, 1); }
      }

      for (let i = smokes.length - 1; i >= 0; i--){
        const s = smokes[i];
        s.t += dt;
        if (s.t < 0){ s.sprite.visible = false; continue; }
        s.sprite.visible = true;
        s.sprite.position.y += s.vy * dt;
        const k = s.t / s.life;
        s.sprite.material.opacity = Math.max(0, 0.74 * (1 - k));
        const sc = (s.size || 30) * (0.7 + Math.max(0, k) * 1.7);
        s.sprite.scale.set(sc, sc, 1);
        if (!(k < 1)){ scene.remove(s.sprite); s.sprite.material.dispose(); smokes.splice(i, 1); }
      }
    },

    blast(x, y, z, size){ boom(x, y, z, size || 120); },
    boom(x, y, z, size){ boom(x, y, z, size || 120); },

    puff(x, y, z, size, life){
      const sm = sprite(TEX.smoke, size || 18);
      sm.position.set(x, y, z);
      sm.material.opacity = 0.55;
      scene.add(sm);
      smokes.push({ sprite: sm, t: 0, life: life || 1.1, vy: 10, size: size || 18 });
    },

    tracer(x0,y0,z0,x1,y1,z1, color){
      const line = new THREE.Line(lineGeo.clone(), color === 'red' ? redTracerMat : tracerMat);
      const p = line.geometry.attributes.position;
      p.setXYZ(0, x0,y0,z0); p.setXYZ(1, x1,y1,z1);
      p.needsUpdate = true;
      scene.add(line);
      tracers.push({ line, life: 0.11 });
    },

    reset(){
      for (const t of tracers){ scene.remove(t.line); }
      for (const b of bombs){ scene.remove(b.sprite); }
      for (const m of missiles){ scene.remove(m.sprite); if (m.flame) scene.remove(m.flame); }
      for (const b of booms){ scene.remove(b.sprite); }
      for (const r of rings){ scene.remove(r.mesh); }
      for (const sp of sparks){ scene.remove(sp.sprite); }
      for (const s of smokes){ scene.remove(s.sprite); }
      tracers.length = 0; bombs.length = 0; missiles.length = 0;
      booms.length = 0; rings.length = 0; sparks.length = 0; smokes.length = 0;
    }
  };
}
