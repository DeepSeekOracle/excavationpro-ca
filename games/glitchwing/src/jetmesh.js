import * as THREE from '../vendor/three.module.js';
import { KESTREL_FACES as F, KESTREL_PAL as P } from './ship.js?v=20261208b';
import { mountUpgradedAirframe } from './aircraft_assets.js?v=20261208b';

const U = [[0,1,0],[0,1,0],[1,0,0],[1,0,0],[1,0,0],[1,0,0]];
const V = [[0,0,1],[0,0,-1],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0]];
const N = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const CORN = [[-1,-1],[1,-1],[1,1],[-1,1]];

export function buildJetGeometry(){
  const pos = [], col = [];
  const push = (x,y,z,r,g,b) => { pos.push(x,y,z); col.push(r,g,b); };

  for (let i=0;i<F.length;i+=6){
    const x=F[i], y=F[i+1], z=F[i+2], d=F[i+3], ci=F[i+4], sh=F[i+5];
    const c = P[ci][sh];
    const r = (c & 255)/255, g = ((c>>8) & 255)/255, b = ((c>>16) & 255)/255;
    const n = N[d], u = U[d], v = V[d];
    const q = [];
    for (let k=0;k<4;k++){
      const su = CORN[k][0]*0.5, sv = CORN[k][1]*0.5;
      q.push([
        x + n[0]*0.5 + u[0]*su + v[0]*sv,
        y + n[1]*0.5 + u[1]*su + v[1]*sv,
        z + n[2]*0.5 + u[2]*su + v[2]*sv
      ]);
    }
    const tri = (a,b2,c2) => {
      push(q[a][0],q[a][1],q[a][2], r,g,b);
      push(q[b2][0],q[b2][1],q[b2][2], r,g,b);
      push(q[c2][0],q[c2][1],q[c2][2], r,g,b);
    };
    tri(0,1,2); tri(0,2,3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

export function createJetMesh(){
  const geo = buildJetGeometry();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
  const fallback = new THREE.Mesh(geo, mat);
  const group = new THREE.Group();     // heading
  const bank = new THREE.Group();      // roll + pitch
  const mounted = mountUpgradedAirframe('kestrel', bank, fallback, { fog: true, outlinePx: 1.05 });
  group.add(bank);
  return { group, bank, mesh: mounted.mesh };
}
