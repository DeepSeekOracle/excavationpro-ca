/* ExcavationPro Lattice City 3D v1.0 — 3-Switch 60 FPS Razor-Sharp 3D Pixel-Art Pipeline:
   Switch 1: 1:1 Pixel Grid + Nearest-Neighbor Texture Enforcement (zero mipmap/MSAA blur)
   Switch 2: 3-Step Quantized Arcade Cel Lighting (MeshToonMaterial + 3-band Nearest gradientMap)
   Switch 3: Hull-Only Watertight 1px Binary Silhouette Outline (clip-space exact 1px via
             position-welded smooth outline normals) + Supersonic Blue-Violet Outer Sheath
             & 6 X-Wave Mach Shock-Diamond Afterburner Shader. */

import * as THREE from '../vendor/three.module.js';

let TOON_GRAD_3 = null;

/* 3-band arcade lighting ramp (cool shadow / crisp midtone / sunlit highlight), pure Nearest */
export function getArcadeGradientMap(){
  if (TOON_GRAD_3) return TOON_GRAD_3;
  // 3-step quantized bands: shadow (126), mid (204), highlight (255)
  const data = new Uint8Array([
    126, 126, 138, 255,
    206, 206, 212, 255,
    255, 255, 250, 255
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  TOON_GRAD_3 = tex;
  return tex;
}

/* Enforce Switch 1 & 2: Pure Nearest texture sampling + 3-step quantized arcade cel lighting */
export function applyArcadeCelMaterial(root, opts){
  if (!root || typeof root.traverse !== 'function') return root;
  const o = opts || {};
  const grad = getArcadeGradientMap();
  const fog = o.fog !== undefined ? !!o.fog : true;
  const disposeOld = !!o.disposeOld;

  root.traverse((node) => {
    if (!node.isMesh) return;
    if (node.userData.isOutline || node.userData.isRotorBlur || node.userData.isAfterburner) return;
    const oldMat = node.material;
    if (oldMat && oldMat.blending === THREE.AdditiveBlending) return;
    if (oldMat && oldMat.userData && oldMat.userData.isArcadeCel){
      oldMat.fog = fog;
      return;
    }

    const src = Array.isArray(oldMat) ? oldMat[0] : oldMat;
    const map = src && src.map ? src.map : null;
    if (map){
      map.magFilter = THREE.NearestFilter;
      map.minFilter = THREE.NearestFilter;
      map.generateMipmaps = false;
      map.anisotropy = 1;
      map.needsUpdate = true;
    }

    const hasVertexColors = !!(node.geometry && node.geometry.attributes && node.geometry.attributes.color);
    const mat = new THREE.MeshToonMaterial({
      color: (src && src.color) ? src.color.clone() : new THREE.Color(0xffffff),
      map: map || null,
      vertexColors: hasVertexColors && !map,
      gradientMap: grad,
      side: THREE.DoubleSide,
      fog,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0
    });
    mat.userData.isArcadeCel = true;
    node.material = mat;

    if (disposeOld && oldMat && typeof oldMat.dispose === 'function' && !oldMat.userData?.shared){
      oldMat.dispose();
    }
  });
  return root;
}

/* Compute watertight position-welded smooth normals for inverted-hull 1px outlines
   so hard-faceted meshes never split at sharp wing/fuselage creases! Cached per geometry. */
const OUTLINE_GEO_CACHE = new WeakMap();

function getOutlineGeometry(srcGeo){
  if (!srcGeo || !srcGeo.attributes || !srcGeo.attributes.position) return null;
  let cached = OUTLINE_GEO_CACHE.get(srcGeo);
  if (cached) return cached;

  const pos = srcGeo.attributes.position;
  let nor = srcGeo.attributes.normal;
  if (!nor){
    srcGeo.computeVertexNormals();
    nor = srcGeo.attributes.normal;
  }

  // Accumulate face/vertex normals per quantized spatial vertex key
  const acc = new Map();
  const count = pos.count;
  const qScale = 100; // 0.01u spatial weld precision
  for (let i = 0; i < count; i++){
    const k = `${Math.round(pos.getX(i) * qScale)},${Math.round(pos.getY(i) * qScale)},${Math.round(pos.getZ(i) * qScale)}`;
    let v = acc.get(k);
    if (!v){ v = [0, 0, 0]; acc.set(k, v); }
    v[0] += nor.getX(i);
    v[1] += nor.getY(i);
    v[2] += nor.getZ(i);
  }
  for (const v of acc.values()){
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    v[0] /= len; v[1] /= len; v[2] /= len;
  }

  const smooth = new Float32Array(count * 3);
  for (let i = 0; i < count; i++){
    const k = `${Math.round(pos.getX(i) * qScale)},${Math.round(pos.getY(i) * qScale)},${Math.round(pos.getZ(i) * qScale)}`;
    const v = acc.get(k);
    smooth[i * 3]     = v[0];
    smooth[i * 3 + 1] = v[1];
    smooth[i * 3 + 2] = v[2];
  }

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', pos);
  outGeo.setAttribute('aSmoothNormal', new THREE.BufferAttribute(smooth, 3));
  if (srcGeo.index) outGeo.setIndex(srcGeo.index);
  outGeo.boundingSphere = srcGeo.boundingSphere ? srcGeo.boundingSphere.clone() : null;
  OUTLINE_GEO_CACHE.set(srcGeo, outGeo);
  return outGeo;
}

const _vpTmp = new THREE.Vector2();

function createOutlineMaterial(colorHex, pxWidth){
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor:    { value: new THREE.Color(colorHex != null ? colorHex : 0x070B12) },
      uViewport: { value: new THREE.Vector2(640, 360) },
      uPx:       { value: pxWidth != null ? pxWidth : 1.05 },
      uOpacity:  { value: 1.0 }
    },
    vertexShader: /* glsl */`
      attribute vec3 aSmoothNormal;
      uniform vec2 uViewport;
      uniform float uPx;
      void main() {
        vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 viewN = normalize(normalMatrix * aSmoothNormal);
        vec4 clipN = projectionMatrix * vec4(viewN, 0.0);
        vec2 dir = clipN.xy;
        float len = length(dir);
        if (len > 1e-5) {
          dir /= len;
          // Exact screen-pixel clip-space extrusion (binary 1px contour at any camera distance!)
          clipPos.xy += dir * (uPx * 2.0 / max(uViewport, vec2(1.0))) * clipPos.w;
        }
        // Subtle depth bias so backface shell never z-fights forward faces
        clipPos.z += 0.00025 * clipPos.w;
        gl_Position = clipPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        if (uOpacity < 0.05) discard;
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: true,
    transparent: false
  });
}

/* Switch 3A: Attach a hull-only binary 1px ink silhouette outline to metallic airframe meshes.
   Explicitly excludes afterburner plumes, rotor blur discs, additive FX, and existing outlines. */
export function attachHullOutline(root, opts){
  if (!root || typeof root.traverse !== 'function') return root;
  const o = opts || {};
  const color = o.color != null ? o.color : 0x080C14;
  const px = o.px != null ? o.px : 1.05;

  const targets = [];
  root.traverse((node) => {
    if (!node.isMesh) return;
    if (node.userData.isOutline || node.userData.isRotorBlur || node.userData.isAfterburner) return;
    if (node.material && node.material.blending === THREE.AdditiveBlending) return;
    if (node.userData.hasHullOutline) return;
    targets.push(node);
  });

  for (const mesh of targets){
    const outGeo = getOutlineGeometry(mesh.geometry);
    if (!outGeo) continue;
    const outMat = createOutlineMaterial(color, px);
    const outMesh = new THREE.Mesh(outGeo, outMat);
    outMesh.name = (mesh.name || 'hull') + '_outline';
    outMesh.userData.isOutline = true;
    outMesh.frustumCulled = false;
    outMesh.onBeforeRender = function(renderer){
      renderer.getDrawingBufferSize(_vpTmp);
      if (_vpTmp.x > 0 && _vpTmp.y > 0){
        outMat.uniforms.uViewport.value.set(_vpTmp.x, _vpTmp.y);
      }
    };
    mesh.add(outMesh);
    mesh.userData.hasHullOutline = true;
    mesh.userData.outlineMesh = outMesh;
  }
  return root;
}

/* ============================================================================
   Switch 3B: Supersonic Blue-Violet Outer Sheath + 6 X-Wave Mach Shock-Diamond
   Volumetric Afterburner Plume (crossed X-fin quads, 1 draw call per nozzle!)
   ============================================================================ */

let MACH_PLUME_GEO = null;

function getMachPlumeGeometry(){
  if (MACH_PLUME_GEO) return MACH_PLUME_GEO;
  // Unit plume extending from z = 0 (nozzle exit) to z = -1 (tail tip), width = 1 (-0.5..+0.5)
  // Two orthogonal crossed quads (horizontal XZ + vertical YZ) so plume reads 3D from EVERY angle!
  const pos = [];
  const uv = [];
  const idx = [];

  // Quad 1: horizontal plane (X in [-0.5, 0.5], Y = 0, Z in [0, -1])
  pos.push(
    -0.5, 0,  0.0,
     0.5, 0,  0.0,
     0.5, 0, -1.0,
    -0.5, 0, -1.0
  );
  uv.push(0, 0,  1, 0,  1, 1,  0, 1);
  idx.push(0, 1, 2,  0, 2, 3);

  // Quad 2: vertical plane (X = 0, Y in [-0.5, 0.5], Z in [0, -1])
  pos.push(
    0, -0.5,  0.0,
    0,  0.5,  0.0,
    0,  0.5, -1.0,
    0, -0.5, -1.0
  );
  uv.push(0, 0,  1, 0,  1, 1,  0, 1);
  idx.push(4, 5, 6,  4, 6, 7);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  MACH_PLUME_GEO = geo;
  return geo;
}

export function createMachAfterburner(opts){
  const o = opts || {};
  const width = o.width != null ? o.width : 8.6;
  const length = o.length != null ? o.length : 30.0;
  const opacity = o.opacity != null ? o.opacity : 0.96;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:    { value: Math.random() * 10.0 },
      uBoost:   { value: 0.45 },
      uOpacity: { value: opacity }
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uBoost;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        // Quantize UVs to crisp pixel-art texel grid (16x48 steps) so exhaust matches 360p pixel aesthetic!
        vec2 q = vec2(floor(vUv.x * 16.0 + 0.5) / 16.0, floor(vUv.y * 48.0 + 0.5) / 48.0);
        float z = q.y;                  // 0 = nozzle throat, 1 = tail tip
        float r = abs(q.x - 0.5) * 2.0; // 0 = centerline, 1 = edge

        // Supersonic tapered jet plume envelope with subtle high-freq vibration
        float flutter = 0.04 * sin(z * 18.0 - uTime * 38.0);
        float env = max(0.02, pow(1.0 - z, 0.72) * (0.94 + flutter));
        if (r > env) discard;
        float nr = r / env;

        // 6 X-wave Mach shock diamonds pulsing along the supersonic exhaust core!
        float wavePhase = z * 6.0 - uTime * (1.8 + uBoost * 1.4);
        float cell = fract(wavePhase);
        float cellIdx = floor(z * 6.0);
        float diamondFade = smoothstep(1.0, 0.12, z);
        // X-wave diamond distance: |dz| + |nr| forms crisp supersonic shock diamonds!
        float dz = abs(cell - 0.5) * 2.0;
        float diamondShape = max(0.0, 1.0 - (dz * 0.92 + nr * 1.38));
        float diamond = smoothstep(0.18, 0.65, diamondShape) * diamondFade;
        // Crossing oblique shock X-rays between diamonds
        float xWave = max(0.0, 1.0 - abs(dz - nr * 0.85) * 3.8) * diamondFade * (1.0 - nr * 0.6);

        // Electric blue-violet outer sheath (#2B3BFF -> #7D54FF -> #B88BFF)
        vec3 sheathDeep   = vec3(0.17, 0.24, 0.98);
        vec3 sheathViolet = vec3(0.56, 0.34, 1.00);
        vec3 shockAmber   = vec3(1.00, 0.74, 0.42);
        vec3 coreWhite    = vec3(0.98, 0.96, 1.00);

        float sheathMask = smoothstep(1.0, 0.15, nr) * smoothstep(1.0, 0.04, z);
        vec3 col = mix(sheathDeep, sheathViolet, smoothstep(0.85, 0.20, nr));
        // Nozzle throat hot blue-white ignition flare
        float throat = smoothstep(0.18, 0.0, z) * smoothstep(0.82, 0.15, nr);
        col = mix(col, vec3(0.62, 0.78, 1.00), throat * 0.85);
        // Add oblique X-waves & crisp warm-white Mach shock diamond cores!
        col = mix(col, shockAmber, clamp(xWave * 0.65 + diamond * 0.55, 0.0, 1.0));
        col = mix(col, coreWhite, clamp(diamond * 0.92 + throat * 0.75, 0.0, 1.0));

        // Boost intensifies brightness and shock-diamond contrast
        col *= (0.95 + uBoost * 0.42);
        float alpha = clamp((sheathMask * 0.82 + diamond * 0.90 + xWave * 0.35) * uOpacity, 0.0, 1.0);
        if (alpha < 0.06) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(getMachPlumeGeometry(), mat);
  mesh.scale.set(width, width, length);
  mesh.userData.isAfterburner = true;
  mesh.userData.baseWidth = width;
  mesh.userData.baseLength = length;
  mesh.userData.baseOpacity = opacity;
  mesh.renderOrder = 3;
  return mesh;
}

export function updateMachAfterburner(mesh, time, lengthScale, boost, opacity){
  if (!mesh || !mesh.material || !mesh.material.uniforms) return;
  const u = mesh.material.uniforms;
  u.uTime.value = time;
  if (boost != null) u.uBoost.value = boost;
  if (opacity != null) u.uOpacity.value = opacity;
  const bw = mesh.userData.baseWidth || 8.6;
  const bl = mesh.userData.baseLength || 30.0;
  const ls = lengthScale != null ? lengthScale : 1.0;
  const ws = 0.88 + Math.min(0.45, Math.max(0, (ls - 0.7) * 0.25));
  mesh.scale.set(bw * ws, bw * ws, bl * ls);
}
