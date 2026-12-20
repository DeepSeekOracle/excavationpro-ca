/* Enemy air force: two airframes, patrol areas, pursuit AI and air-to-air weapons.
   Enemy jets expose the same target shape as a building (alive / hp / center / box) so the player's
   gun, missiles and bomb blast all work on them without special cases. */

import * as THREE from '../vendor/three.module.js';
import { mountUpgradedAirframe } from './aircraft_assets.js?v=20261220a';

function wrapEnemyGlb(glbId, fallbackMesh){
  const g = new THREE.Group();
  mountUpgradedAirframe(glbId, g, fallbackMesh, { fog: true, outlinePx: 1.05 });
  return g;
}

function disposeEnemyRoot(root){
  if (!root) return;
  if (typeof root.traverse === 'function'){
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry && !o.userData?.sharedGlb && !o.userData?.isOutline && typeof o.geometry.dispose === 'function'){
        o.geometry.dispose();
      }
      if (o.material){
        if (Array.isArray(o.material)) o.material.forEach(m => m && m.dispose && m.dispose());
        else if (typeof o.material.dispose === 'function') o.material.dispose();
      }
    });
  }
}

const COL = {
  hull: '#B8A87C', hullMid: '#8A7A5A', hullDark: '#463E2C',
  canopy: '#7FB0C8', red: '#C03A1E', tail: '#7A6A4A',
  black: '#1A1A1F', black2: '#26262C', black3: '#3A3A42', glow: '#E0574C',
};

class Build {
  constructor(){ this.pos=[]; this.nor=[]; this.col=[]; }
  add(geo, color, x, y, z, rotY){
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().makeRotationY(rotY || 0);
    m.setPosition(x, y, z);
    g.applyMatrix4(m);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    const c = new THREE.Color(color);
    for (let i=0;i<p.length;i+=3){
      this.pos.push(p[i],p[i+1],p[i+2]);
      this.nor.push(n[i],n[i+1],n[i+2]);
      const k = n[i+1] > 0.5 ? 1.14 : (n[i+1] < -0.5 ? 0.44 : 0.74);
      this.col.push(Math.min(1,c.r*k), Math.min(1,c.g*k), Math.min(1,c.b*k));
    }
    geo.dispose();
  }
  box(w,h,d,x,y,z,color,rotY){ this.add(new THREE.BoxGeometry(w,h,d), color, x,y,z, rotY); }
  /* convex polygon in XZ, extruded in Y (flat plate) — used for wings and tails */
  plate(pts, y, thick, color){
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i=1;i<pts.length;i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    geo.rotateX(Math.PI/2);
    geo.translate(0, y, 0);
    this.add(geo, color, 0, 0, 0);
  }
  mesh(){
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos,3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor,3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col,3));
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
  }
}

/* ---- Hornet: a plain fighter, swept wings, single tail ---- */
export function hornetMesh(){
  const b = new Build();
  // wings: cropped delta with a leading-edge root extension, tips cut square
  b.plate([[7,12],[27,-4],[27,-13],[13,-19],[-13,-19],[-27,-13],[-27,-4],[-7,12]], -3, 2, COL.hullMid);
  // hostile red wingtip flashes + flap seam so fighters read sharply over sea & sand
  b.box(5, 1.2, 8, -23, -1.6, -9, COL.red);
  b.box(5, 1.2, 8,  23, -1.6, -9, COL.red);
  b.box(10, 0.8, 2, -16, -1.6, -15, COL.hullDark);
  b.box(10, 0.8, 2,  16, -1.6, -15, COL.hullDark);

  // horizontal stabilisers
  b.plate([[0,-19],[13,-31],[-13,-31]], -3, 2, COL.hullDark);
  // fuselage: four steps to a point
  b.box(13, 9, 30, 0, 1, -4, COL.hull);
  b.box(11, 8, 10, 0, 1, 15, COL.hull);
  b.box(7, 6, 7, 0, 1, 22, COL.hullMid);
  b.box(3, 4, 4, 0, 1, 26.5, COL.hullDark);
  // dorsal spine + nose anti-glare stripe
  b.box(11, 1, 28, 0, 5.7, -4, '#D8CA9E');
  b.box(5, 1.2, 6, 0, 5.2, 16, COL.hullDark);
  // bubble canopy, blue with specular glint
  b.box(8, 4, 12, 0, 6.5, 6, COL.canopy);
  b.box(6, 2, 5, 0, 8.2, 8, '#AED8EE');
  // intake under the nose + wing pods
  b.box(9, 6, 11, 0, -3.2, 8, COL.hullDark);
  b.box(2.5, 2.5, 10, -14, -4, -3, COL.hullDark);
  b.box(2.5, 2.5, 10,  14, -4, -3, COL.hullDark);
  // single fin, stepped
  b.box(4, 16, 3, 0, 11.5, -17, COL.tail);
  b.box(3, 12, 3, 0, 9.5, -21.5, COL.tail);
  b.box(4, 1.4, 4, 0, 19.4, -17, COL.red);           // fin flash
  // engine + nozzle + subtle orange core
  b.box(9, 7, 8, 0, 1, -19, COL.hullDark);
  b.box(6, 5, 2, 0, 1, -23, '#2B2824');
  b.box(4, 3, 1.2, 0, 1, -24.2, '#F07A24');
  return wrapEnemyGlb('enemy_hornet', b.mesh());
}

/* ---- Stealth: black arrowhead, no vertical tail ---- */
export function stealthMesh(){
  const b = new Build();
  b.plate([[0,32],[40,-20],[0,-28],[-40,-20]], -2, 4, COL.black);   // main body
  b.plate([[0,20],[26,-16],[-26,-16]], 2, 2, COL.black2);           // raised spine
  b.plate([[0,24],[12,6],[-12,6]], 3.2, 1, COL.black3);             // faceted nose deck
  // hostile red leading-edge chevron accents
  b.box(3, 1.2, 12, -26, 0.2, -8, COL.red, -0.68);
  b.box(3, 1.2, 12,  26, 0.2, -8, COL.red,  0.68);
  b.box(8, 3, 18, 0, 3, 2, COL.black3);
  b.box(5, 2, 7, 0, 4.4, 8, '#FF6854');                             // bright visor slit
  b.box(3, 1, 3, 0, 5.2, 9, '#FFC24B');                             // glint
  b.box(2, 2, 12, -24, 1.6, -16, COL.black3);
  b.box(2, 2, 12, 24, 1.6, -16, COL.black3);
  b.box(18, 1.4, 3, 0, -0.2, -24, COL.glow);                        // tail exhaust glow
  b.box(12, 1.0, 2, 0, 0.2, -25.2, '#FFC24B');                      // hot core
  return wrapEnemyGlb('enemy_stealth', b.mesh());
}

/* ---- Heavy Gunship: twin-boom armored destroyer for arcade mid-boss waves ---- */
export function gunshipMesh(){
  const b = new Build();
  const armor = '#5A646E', armorHi = '#84909C', armorDk = '#323840', accent = '#C83B28';
  // wide heavy main wing
  b.plate([[0,10],[38,2],[42,-10],[22,-16],[-22,-16],[-42,-10],[-38,2]], -2, 3, armor);
  // red wing warning stripes
  b.box(7, 1.2, 16, -26, 0.2, -4, accent);
  b.box(7, 1.2, 16,  26, 0.2, -4, accent);
  // central armored cockpit pod
  b.box(14, 10, 34, 0, 1, 2, armorHi);
  b.box(10, 7, 10, 0, 0.5, 21, armor);
  b.box(10, 4, 13, 0, 6.2, 5, '#7FD0E8');
  b.box(6, 2, 6, 0, 7.6, 7, '#CBEFFF');
  // nose quad cannons
  b.box(2, 2, 12, -4, 0, 29, '#1E2228');
  b.box(2, 2, 12,  4, 0, 29, '#1E2228');
  b.box(1.5, 1.5, 10, -1.5, -2, 28, '#1E2228');
  b.box(1.5, 1.5, 10,  1.5, -2, 28, '#1E2228');
  // twin engine booms extending back to a bridge tailplane
  for (const side of [-1, 1]){
    const x = side * 17;
    b.box(9, 8, 44, x, 0, -10, armorDk);
    b.box(10, 9, 14, x, 0, 12, armorHi);      // armored engine cowling
    b.box(8, 7, 4, x, 0, 20, '#2A2D33');      // intake face
    b.box(5, 5, 2, x, 0, 22, '#FFB347');      // spinner / nose ring
    b.box(3, 12, 10, x, 6, -30, armor);       // twin vertical fins
    b.box(3.4, 2, 10, x, 11.5, -30, accent);  // fin flash
    b.box(5, 4, 2, x, 0, -32, '#F07A24');     // exhaust glow
  }
  // connecting horizontal tail stabilizer
  b.box(38, 2.5, 9, 0, 2, -29, armorHi);
  // dorsal twin gun turret
  b.box(8, 4, 8, 0, 6.5, -10, armorDk);
  b.box(1.5, 1.5, 10, -2, 8, -4, '#1A1E24');
  b.box(1.5, 1.5, 10,  2, 8, -4, '#1A1E24');
  return wrapEnemyGlb('enemy_gunship', b.mesh());
}

/* ---- Citadel Overlord: quad-engine imperial flagship airfortress ---- */
export function overlordMesh(){
  const b = new Build();
  b.box(22, 11, 46, 0, 1, 2, '#383E4C');
  b.box(64, 3, 24, 0, 0, -2, '#C82A2E');
  b.box(10, 5, 16, 0, 7, 6, '#F07A24');
  return wrapEnemyGlb('enemy_overlord', b.mesh());
}

const KIND = {
  hornet:   { hp: 60,  speed: 240, turn: 38, fire: 560, gunDmg: 1.6, missile: false, scale: 1.25, pts: 55,  rad: 26, isBoss: false, label: 'HORNET' },
  stealth:  { hp: 80,  speed: 285, turn: 42, fire: 600, gunDmg: 1.8, missile: true,  scale: 1.32, pts: 85,  rad: 28, isBoss: false, label: 'STEALTH' },
  gunship:  { hp: 260, speed: 195, turn: 26, fire: 780, gunDmg: 2.6, missile: true,  scale: 1.55, pts: 320, rad: 40, isBoss: true,  label: 'HEAVY GUNSHIP' },
  overlord: { hp: 460, speed: 185, turn: 22, fire: 860, gunDmg: 3.2, missile: true,  scale: 1.95, pts: 550, rad: 52, isBoss: true,  label: 'CITADEL OVERLORD' },
};

export function createAirForce(scene, opts){
  const jets = [];
  const worldSize = (opts && opts.worldSize) || 65536;
  const onWave = (opts && opts.onWave) || null;
  const squads = (opts.squads || []).map((s, i) => ({
    x: s.x, z: s.z, r: s.r, name: s.name,
    baseWanted: s.wanted != null ? s.wanted : (i < 3 ? 1 : 1),
    wanted: s.wanted != null ? s.wanted : 1,
    boss: s.boss || null,
    bossDeadAt: -999,
    spawnAt: 0
  }));
  let t = 0, escalate = 0, stealthAlive = 0, difficulty = 1, bonus = 0;
  let wavesOn = false, waveT = 0, waveIdx = 0, hunterSquad = null;

  function makeJet(kind, squad){
    const mesh = kind === 'stealth'
      ? stealthMesh()
      : (kind === 'overlord' ? overlordMesh() : (kind === 'gunship' ? gunshipMesh() : hornetMesh()));
    const cfg = KIND[kind] || KIND.hornet;
    mesh.scale.setScalar(cfg.scale);
    scene.add(mesh);
    const ang = Math.random()*Math.PI*2;
    const j = {
      kind, cfg, mesh, squad, alive: true, isAir: true, isBoss: !!cfg.isBoss,
      label: cfg.label, pts: cfg.pts, h: cfg.isBoss ? 22 : 12,
      x: squad.x + Math.cos(ang)*squad.r*0.5,
      z: squad.z + Math.sin(ang)*squad.r*0.5,
      y: cfg.isBoss ? 128 : 110, heading: ang + Math.PI/2, speed: cfg.speed*0.7,
      hp: cfg.hp, maxHp: cfg.hp, state: 'patrol',
      patrolAng: ang, fireCd: 0, missileCd: cfg.isBoss ? 8 : (12 + Math.random()*10),
      sigCd: cfg.isBoss ? 7.5 : 0, sigState: 'idle', sigT: 0, sigTarget: null,
      sigName: kind === 'overlord' ? 'TRIPLE SEEKER SALVO' : (kind === 'gunship' ? 'FLAK BARRAGE RING' : ''),
      sigHint: kind === 'overlord' ? 'FLARE [G] / BREAK' : (kind === 'gunship' ? 'BOOST / ROLL [Q]' : ''),
      center: new THREE.Vector3(), box: { x0:0,x1:0,y0:0,y1:0,z0:0,z1:0 },
      deadAt: 0, alertT: 0
    };
    if (kind === 'stealth') stealthAlive++;
    jets.push(j);
    return j;
  }

  function kill(j){
    if (!j.alive) return;
    j.alive = false;
    j.deadAt = t;
    if (j.isBoss && j.squad) j.squad.bossDeadAt = t;
    scene.remove(j.mesh);
    disposeEnemyRoot(j.mesh);
    if (j.kind === 'stealth') stealthAlive--;
  }

  function despawn(j){
    if (!j.alive) return;
    j.alive = false;
    j.deadAt = -999; // instant re-spawn when player returns to this sector
    scene.remove(j.mesh);
    disposeEnemyRoot(j.mesh);
    if (j.kind === 'stealth') stealthAlive--;
  }

  return {
    jets, squads,
    get t(){ return t; },

    setWaves(on){ wavesOn = !!on; if (wavesOn && waveT <= 0) waveT = 18; },

    setBonus(b){
      bonus = Math.max(0, b | 0);
      const extra = Math.min(2, Math.floor(bonus / 50));
      for (let i=0;i<squads.length;i++) squads[i].wanted = Math.min(4, squads[i].baseWanted + extra);
    },

    setDifficulty(level){
      difficulty = Math.max(1, level | 0);
      for (const j of jets){
        scene.remove(j.mesh);
        disposeEnemyRoot(j.mesh);
      }
      jets.length = 0; stealthAlive = 0; t = 0; escalate = 0;
      const diffExtra = difficulty >= 5 ? 1 : 0;
      for (let i=0;i<squads.length;i++){
        squads[i].wanted = Math.min(4, squads[i].baseWanted + diffExtra);
        squads[i].spawnAt = 0;
      }
    },

    reset(){
      for (const j of jets){
        scene.remove(j.mesh);
        disposeEnemyRoot(j.mesh);
      }
      jets.length = 0;
      stealthAlive = 0; t = 0; escalate = 0;
      for (let i=0;i<squads.length;i++){ squads[i].wanted = squads[i].baseWanted; squads[i].spawnAt = 0; }
    },

    update(dt, ctx){
      t += dt;
      const P = ctx.player;
      const cap = Math.min(16, 10 + (difficulty - 1));

      // Prune stale dead entries from jets array so long open-world sessions never grow unbounded
      if (jets.length > 64){
        for (let i = jets.length - 1; i >= 0; i--){
          if (!jets[i].alive && t - jets[i].deadAt > 40) jets.splice(i, 1);
        }
      }

      // Escalation: gradually add reinforcements to nearby squads over long sorties
      const interval = Math.max(90, 150 - (difficulty-1)*12);
      if (t > escalate + interval){
        escalate += interval;
        const nearSquads = squads.filter(s => Math.hypot(s.x - P.x, s.z - P.z) < 15000);
        if (nearSquads.length){
          const s = nearSquads[Math.floor(Math.random()*nearSquads.length)];
          if (s.wanted < 4) s.wanted++;
        }
      }

      // Open-world dynamic regional spawning: keep squads within 13.5 KM active, despawn distant idle patrols
      let totalAlive = 0;
      for (const j of jets){
        if (!j.alive) continue;
        const dP = Math.hypot(P.x - j.x, P.z - j.z);
        if ((dP > 19000 && j.state !== 'pursue') || (j.isHunter && dP > 13000)){
          despawn(j);
        } else {
          totalAlive++;
        }
      }

      for (const s of squads){
        if (totalAlive >= cap) break;
        const dSquad = Math.hypot(s.x - P.x, s.z - P.z);
        if (dSquad > 13500) continue;
        // Regional Heavy Gunship / Citadel Overlord air boss over major cities & bunkers
        if (s.boss){
          const bossUp = jets.some(j => j.alive && j.squad === s && j.isBoss);
          if (!bossUp && t - (s.bossDeadAt || -999) > 180 && t > s.spawnAt){
            makeJet(s.boss, s);
            s.spawnAt = t + 2;
            totalAlive++;
          }
        }
        const alive = jets.filter(j => j.alive && j.squad === s && !j.isBoss).length;
        const pending = jets.some(j => !j.alive && !j.isBoss && j.squad === s && t - j.deadAt < 28);
        if (alive < s.wanted && !pending && t > s.spawnAt){
          const stealthWant = Math.floor(bonus / 75) + (s.baseWanted >= 2 ? 1 : 0);
          const squadStealth = jets.filter(j => j.alive && j.squad === s && j.kind === 'stealth').length;
          makeJet(squadStealth < stealthWant ? 'stealth' : 'hornet', s);
          s.spawnAt = t + 2;
          totalAlive++;
        }
      }

      // ---- Escalating hunter waves: spawn off the player's shoulder and chase ----
      if (wavesOn && P.mode !== 'landed' && P.mode !== 'land' && P.mode !== 'takeoff'){
        if (!hunterSquad){
          hunterSquad = { x: P.x, z: P.z, r: 6000, name: 'HUNTERS', baseWanted: 0, wanted: 0,
            boss: null, bossDeadAt: -999, spawnAt: 1e9 };
        }
        hunterSquad.x = P.x; hunterSquad.z = P.z;
        waveT -= dt;
        if (waveT <= 0){
          const lvl = 1 + Math.floor(t / 75);           // difficulty climbs every 75 s of sortie
          const aliveHunters = jets.filter(j => j.alive && j.isHunter).length;
          if (aliveHunters < 8){
            const n = Math.min(7, 3 + Math.floor(lvl / 2));
            const ang0 = Math.random() * Math.PI * 2;
            for (let i = 0; i < n; i++){
              const ang = ang0 + (i / n) * Math.PI * 2 * 0.8;
              hunterSquad.x = P.x + Math.cos(ang) * 2600;
              hunterSquad.z = P.z + Math.sin(ang) * 2600;
              let kind = 'hornet';
              if (lvl >= 6 && i === 0 && Math.random() < 0.4) kind = 'gunship';
              else if (lvl >= 4 && Math.random() < 0.35) kind = 'stealth';
              const j = makeJet(kind, hunterSquad);
              j.isHunter = true;
              j.state = 'pursue';
              j.speedMul = 1.35;
              j.hp = Math.round(j.hp * (1 + (lvl - 1) * 0.16));
              j.maxHp = j.hp;
            }
            waveIdx++;
            if (onWave) onWave({ n, level: lvl, index: waveIdx });
            waveT = Math.max(18, 38 - lvl * 2);
          } else {
            waveT = 6;
          }
        }
      }

      // Safe-zone check across all friendly airfields
      let inBase = false;
      if (ctx.bases && ctx.bases.length){
        for (const b of ctx.bases){
          if (Math.hypot(P.x - b.x, P.z - b.z) < (b.r || 1700)){ inBase = true; break; }
        }
      } else if (ctx.base){
        inBase = Math.hypot(P.x - ctx.base.x, P.z - ctx.base.z) < ctx.base.r;
      }

      for (const j of jets){
        if (!j.alive) continue;
        const dx = P.x - j.x, dz = P.z - j.z;
        const distP = Math.hypot(dx, dz);
        const homeDx = j.squad.x - j.x, homeDz = j.squad.z - j.z;
        const homeDist = Math.hypot(homeDx, homeDz);

        // state
        if (j.alertT > 0) j.alertT -= dt;
        if (inBase) j.state = 'return';
        else if (j.alertT > 0) j.state = 'pursue';
        else if (distP < (j.kind === 'stealth' ? 3200 : 2400)) j.state = 'pursue';
        else if (j.state === 'pursue' && distP > 2800) j.state = 'return';
        else if (j.state === 'return' && homeDist < 160) j.state = 'patrol';
        if (j.isHunter && !inBase) j.state = 'pursue';

        let want = j.heading;
        let speed = j.cfg.speed * (j.speedMul || 1);

        if (j.state === 'pursue'){
          want = Math.atan2(dx, dz);
        } else if (j.state === 'return'){
          want = Math.atan2(homeDx, homeDz);
          speed = j.cfg.speed * 0.92;
        } else {
          j.patrolAng += dt * 0.18;
          const tx = j.squad.x + Math.cos(j.patrolAng)*j.squad.r*0.55;
          const tz = j.squad.z + Math.sin(j.patrolAng)*j.squad.r*0.55;
          want = Math.atan2(tx - j.x, tz - j.z);
          speed = j.cfg.speed * 0.8;
        }

        let d = ((want - j.heading) % (Math.PI*2));
        if (d > Math.PI) d -= Math.PI*2;
        if (d < -Math.PI) d += Math.PI*2;
        const maxTurn = j.cfg.turn * Math.PI/180 * dt;
        j.heading += Math.max(-maxTurn, Math.min(maxTurn, d));

        j.speed = speed;
        j.x += Math.sin(j.heading)*j.speed*dt;
        j.z += Math.cos(j.heading)*j.speed*dt;
        j.y += (P.y - j.y) * Math.min(1, dt*0.8);

        // keep inside the full open-world theater bounds
        j.x = Math.max(150, Math.min(worldSize - 150, j.x));
        j.z = Math.max(150, Math.min(worldSize - 150, j.z));

        // pose
        j.mesh.position.set(j.x, j.y, j.z);
        j.mesh.rotation.y = j.heading;
        j.mesh.rotation.z = Math.max(-0.6, Math.min(0.6, -d*2.2));

        // hit box + lock centre
        const rad = j.cfg.rad || 26;
        j.center.set(j.x, j.y, j.z);
        j.box.x0 = j.x - rad; j.box.x1 = j.x + rad;
        j.box.z0 = j.z - rad; j.box.z1 = j.z + rad;
        j.box.y0 = j.y - (j.isBoss ? 14 : 8); j.box.y1 = j.y + (j.isBoss ? 14 : 8);

        // guns
        j.fireCd -= dt;
        const aim = Math.abs(d) < (j.isBoss ? 0.55 : 0.22) && distP < j.cfg.fire && !inBase;
        if (aim && j.fireCd <= 0){
          j.fireCd = j.isBoss ? 0.22 : 0.15;
          if (ctx.tracer) ctx.tracer(j);
          if (Math.random() < 0.60) ctx.onPlayerHit(j.cfg.gunDmg, j);
        }

        // stealth & boss missiles
        if (j.cfg.missile && j.state === 'pursue' && !inBase){
          j.missileCd -= dt;
          if (j.missileCd <= 0 && distP < (j.isBoss ? 1700 : 1400)){
            j.missileCd = j.isBoss ? 18 : 30;
            ctx.spawnMissile(j);
          }
        }

        // Desert Sortie regional boss telegraphed signature specials
        if (j.isBoss && j.state === 'pursue' && !inBase){
          if (j.sigState === 'tele'){
            j.sigT -= dt;
            if (j.sigT <= 0){
              j.sigState = 'fire';
              j.sigT = 0.85;
              if (ctx.onBossSpecialFire) ctx.onBossSpecialFire(j);
            }
          } else if (j.sigState === 'fire'){
            j.sigT -= dt;
            if (j.sigT <= 0){
              j.sigState = 'idle';
              j.sigTarget = null;
              j.sigCd = j.kind === 'overlord' ? 12.5 : 11.0;
            }
          } else {
            j.sigCd -= dt;
            if (j.sigCd <= 0 && distP < (j.kind === 'overlord' ? 1900 : 1600)){
              j.sigState = 'tele';
              j.sigT = j.kind === 'overlord' ? 1.40 : 1.35;
              j.sigTarget = { x: P.x, y: P.y, z: P.z, r: 195 };
              if (ctx.onBossSpecialTele) ctx.onBossSpecialTele(j);
            }
          }
        } else if (j.isBoss && j.sigState !== 'idle'){
          j.sigState = 'idle'; j.sigTarget = null;
        }
      }
    },

    /* returns true if a player round connected */
    hitAt(x, y, z, radius, dmg){
      for (const j of jets){
        if (!j.alive) continue;
        const d = Math.hypot(j.x - x, j.y - y, j.z - z);
        if (d < radius){
          j.hp -= dmg;
          if (j.hp <= 0) kill(j);
          return j.alive ? 'hit' : 'kill';
        }
      }
      return null;
    },

    spawnDebug(kind, x, z, heading){
      const squad = { x, z, r: 400, name: 'QA', wanted: 0, spawnAt: 1e9 };
      const j = makeJet(kind, squad);
      j.x = x; j.z = z;
      j.heading = heading == null ? 0 : heading;
      j.state = 'pursue';
      return j;
    },

    /* bombing a town pulls every patrol in range onto the player */
    alert(x, z, r){
      for (const j of jets){
        if (!j.alive) continue;
        if (Math.hypot(j.x - x, j.z - z) < (r || 3500)) j.alertT = 22;
      }
    },

    killNow(j){
      kill(j);
    },

    damageJet(j, dmg){
      if (!j.alive) return;
      j.hp -= dmg;
      if (j.hp <= 0) kill(j);
    }
  };
}