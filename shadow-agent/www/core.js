import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export { THREE };

export const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rand = (a, b) => a + Math.random() * (b - a);
export function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }

// ---------------- renderer ----------------
export const canvas = $('c');
export let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.body.innerHTML = '<p style="padding:20px">جهازك لا يدعم WebGL</p>';
  throw e;
}
export const quality = { pr: Math.min(devicePixelRatio || 1, 1.6) };
renderer.setPixelRatio(quality.pr);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9cc3ea, 60, 260);
export const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 600);
export function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(quality.pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// بيئة انعكاسات خفيفة تعطي المعادن والزجاج مظهر أصدق
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

export const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x4d4a45, 0.9);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xfff0d2, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 240;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
export const sunOffset = new THREE.Vector3(40, 70, 25);

export const muzzleLight = new THREE.PointLight(0xffc477, 0, 14, 2);
scene.add(muzzleLight);

// ---------------- sky ----------------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color(0x3d7bc4) }, hor: { value: new THREE.Color(0xbcd6ee) },
    sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) }, sunCol: { value: new THREE.Color(0xfff0d0) }, time: { value: 0 }, cloud: { value: 0.55 }
  },
  vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec3 vP; uniform vec3 top,hor,sunCol,sunDir; uniform float time,cloud;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p*=2.;a*=.5;}return v;}
  void main(){
    vec3 d=normalize(vP); float t=clamp(d.y,0.,1.);
    vec3 col=mix(hor,top,pow(t,.5));
    float sd=max(dot(d,normalize(sunDir)),0.);
    col+=sunCol*(pow(sd,900.)*4.+pow(sd,14.)*.28);
    if(d.y>0.02){ vec2 uv=d.xz/(d.y+.3)*1.7+vec2(time*.012,0.); float c=smoothstep(.48,.85,fbm(uv)); col=mix(col,mix(vec3(1.),sunCol,.25),c*cloud*smoothstep(0.,.25,d.y)); }
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), skyMat);
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

export function setAtmosphere(a) {
  skyMat.uniforms.top.value.set(a.top); skyMat.uniforms.hor.value.set(a.hor);
  skyMat.uniforms.sunCol.value.set(a.sunCol); skyMat.uniforms.cloud.value = a.cloud == null ? 0.55 : a.cloud;
  const dir = new THREE.Vector3(...a.sunPos).normalize(); skyMat.uniforms.sunDir.value.copy(dir);
  sunOffset.copy(dir).multiplyScalar(90);
  sun.color.set(a.sunCol); sun.intensity = a.sunInt;
  hemi.color.set(a.hemiSky); hemi.groundColor.set(a.hemiGround); hemi.intensity = a.hemiInt;
  scene.fog.color.set(a.hor); scene.fog.near = a.fog[0]; scene.fog.far = a.fog[1];
  renderer.toneMappingExposure = a.exposure || 1.05;
}
export function updateSky(time) { skyMat.uniforms.time.value = time; sky.position.copy(camera.position); }

// ---------------- level group & colliders ----------------
export const levelGroup = new THREE.Group();
scene.add(levelGroup);
export const colliders = [];
export const world = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
export function addCollider(minX, maxX, minZ, maxZ, h) { colliders.push({ minX, maxX, minZ, maxZ, h }); }
export function clearLevel() {
  colliders.length = 0;
  const mats = new Set(), geos = new Set(), texs = new Set();
  levelGroup.traverse(o => {
    if (o.geometry) geos.add(o.geometry);
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { mats.add(m); for (const k in m) if (m[k] && m[k].isTexture) texs.add(m[k]); });
  });
  levelGroup.clear();
  geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); texs.forEach(t => t.dispose());
}

export function resolveCircle(p, r) {
  for (const c of colliders) {
    if (p.x < c.minX - r || p.x > c.maxX + r || p.z < c.minZ - r || p.z > c.maxZ + r) continue;
    const cx = clamp(p.x, c.minX, c.maxX), cz = clamp(p.z, c.minZ, c.maxZ);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-6) { const dd = Math.sqrt(d2), k = (r - dd) / dd; p.x += dx * k; p.z += dz * k; }
      else {
        const l = p.x - c.minX, rr = c.maxX - p.x, t = p.z - c.minZ, b = c.maxZ - p.z, m = Math.min(l, rr, t, b);
        if (m === l) p.x = c.minX - r; else if (m === rr) p.x = c.maxX + r; else if (m === t) p.z = c.minZ - r; else p.z = c.maxZ + r;
      }
    }
  }
  p.x = clamp(p.x, world.minX, world.maxX); p.z = clamp(p.z, world.minZ, world.maxZ);
}
export function blocked(x, z, r) {
  if (x < world.minX || x > world.maxX || z < world.minZ || z > world.maxZ) return true;
  for (const c of colliders) if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
  return false;
}
export function rayBox(ox, oy, oz, dx, dy, dz, c) {
  let tmin = 0, tmax = 1e9;
  const o = [ox, oy, oz], dd = [dx, dy, dz], lo = [c.minX, 0, c.minZ], hi = [c.maxX, c.h, c.maxZ];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dd[a]) < 1e-8) { if (o[a] < lo[a] || o[a] > hi[a]) return null; }
    else {
      let t1 = (lo[a] - o[a]) / dd[a], t2 = (hi[a] - o[a]) / dd[a];
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}
export function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
  const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0.2 ? t : null;
}
export function blockedRay(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
  if (L < 0.01) return false;
  const ux = dx / L, uy = dy / L, uz = dz / L;
  for (const c of colliders) { const t = rayBox(ax, ay, az, ux, uy, uz, c); if (t !== null && t < L - 0.3) return true; }
  return false;
}
