import * as THREE from 'three';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R0 = mulberry(7);
const rnd = (a, b) => a + R0() * (b - a);
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }

// ---------------- renderer ----------------
const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  document.body.innerHTML = '<p style="padding:20px">جهازك لا يدعم WebGL</p>';
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const SKY = 0x9cc3ea;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 70, 240);
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 400);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x4d4a45, 1.0));
const sun = new THREE.DirectionalLight(0xfff0d2, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera;
sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 220;
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

// ---------------- world constants ----------------
const P = 54, B = 40, N = 6, RW = 14, ORG = -155, LIM = 166;
const colliders = [];
function addCollider(minX, maxX, minZ, maxZ, h) { colliders.push({ minX, maxX, minZ, maxZ, h }); }

// ---------------- textures ----------------
function noiseTex(base, amt, size, rep) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * size / 6; i++) {
    const v = Math.floor(Math.random() * amt);
    g.fillStyle = `rgba(${v},${v},${v},0.35)`;
    g.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function windowTex(base) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const on = Math.random() < 0.22;
    const gr = g.createLinearGradient(0, y * 32 + 7, 0, y * 32 + 25);
    if (on) { gr.addColorStop(0, '#ffe7a3'); gr.addColorStop(1, '#e0b560'); }
    else { gr.addColorStop(0, '#5d7694'); gr.addColorStop(1, '#1f2c3c'); }
    g.fillStyle = gr; g.fillRect(x * 32 + 6, y * 32 + 7, 20, 18);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x * 32 + 6, y * 32 + 25, 20, 2);
  }
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, 128, 2);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function dashTex() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#e8d34a'; g.fillRect(0, 0, 8, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------- city ----------------
function buildCity() {
  const half = N * P / 2 + 60;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ map: noiseTex('#33363b', 60, 256, 120), roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  const dt = dashTex();
  const roadCenters = [];
  for (let i = -1; i < N; i++) roadCenters.push(ORG + i * P + B + RW / 2);
  const span = N * P + RW;
  for (const rc of roadCenters) {
    const t1 = dt.clone(); t1.needsUpdate = true; t1.repeat.set(1, span / 8);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.35, span), new THREE.MeshBasicMaterial({ map: t1, transparent: true }));
    m.rotation.x = -Math.PI / 2; m.position.set(rc, 0.03, 0); scene.add(m);
    const t2 = dt.clone(); t2.needsUpdate = true; t2.repeat.set(1, span / 8);
    const m2 = new THREE.Mesh(new THREE.PlaneGeometry(0.35, span), new THREE.MeshBasicMaterial({ map: t2, transparent: true }));
    m2.rotation.x = -Math.PI / 2; m2.rotation.z = Math.PI / 2; m2.position.set(0, 0.031, rc); scene.add(m2);
  }

  const walkMat = new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: 1 });
  const wallColors = ['#b9a88f', '#9aa3ad', '#a07a62', '#c9c2b4', '#7e8a97', '#8c7b6b'];
  const texes = wallColors.map(windowTex);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 1 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.8 });

  function addBuilding(cx, cz, w, d, h, ci) {
    const mx = new THREE.MeshStandardMaterial({ map: texes[ci].clone(), roughness: 0.9 });
    mx.map.repeat.set(Math.max(1, Math.round(d / 12)), Math.max(1, Math.round(h / 12))); mx.map.needsUpdate = true;
    const mz = new THREE.MeshStandardMaterial({ map: texes[ci].clone(), roughness: 0.9 });
    mz.map.repeat.set(Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 12))); mz.map.needsUpdate = true;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mx, mx, roofMat, roofMat, mz, mz]);
    mesh.position.set(cx, h / 2, cz); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
    const ac = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 2.4), acMat);
    ac.position.set(cx + rnd(-w / 4, w / 4), h + 0.7, cz + rnd(-d / 4, d / 4)); ac.castShadow = true; scene.add(ac);
    addCollider(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, h);
  }

  const trees = [], lamps = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const bx = ORG + i * P, bz = ORG + j * P, cx = bx + B / 2, cz = bz + B / 2;
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(B + 3, B + 3), walkMat);
    sw.rotation.x = -Math.PI / 2; sw.position.set(cx, 0.02, cz); sw.receiveShadow = true; scene.add(sw);
    const r = R0();
    if (r < 0.14) {
      for (let k = 0; k < 9; k++) trees.push([cx + rnd(-16, 16), cz + rnd(-16, 16), rnd(0.9, 1.4)]);
      const grass = new THREE.Mesh(new THREE.PlaneGeometry(B - 4, B - 4), new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 1 }));
      grass.rotation.x = -Math.PI / 2; grass.position.set(cx, 0.04, cz); grass.receiveShadow = true; scene.add(grass);
    } else if (r < 0.5) {
      addBuilding(cx, cz, rnd(30, 36), rnd(30, 36), rnd(24, 64), Math.floor(R0() * 6));
    } else {
      for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
        if (R0() < 0.15) continue;
        addBuilding(cx + qx * 10, cz + qz * 10, rnd(13, 16), rnd(13, 16), rnd(9, 40), Math.floor(R0() * 6));
      }
    }
    if (R0() < 0.7) trees.push([bx + 0.5, bz + rnd(6, 34), 1]);
    if (R0() < 0.7) trees.push([bx + B - 0.5, bz + rnd(6, 34), 1]);
    lamps.push([bx - 0.5, bz - 0.5], [bx + B + 0.5, bz + B + 0.5]);
  }

  // instanced trees
  const trunkG = new THREE.CylinderGeometry(0.18, 0.25, 2.2, 6); trunkG.translate(0, 1.1, 0);
  const crownG = new THREE.IcosahedronGeometry(1.5, 1); crownG.translate(0, 3.4, 0);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x5a3e2b, roughness: 1 }), trees.length);
  const crowns = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), trees.length);
  const d = new THREE.Object3D(), col = new THREE.Color();
  trees.forEach((t, i) => {
    d.position.set(t[0], 0, t[1]); d.scale.setScalar(t[2]); d.rotation.set(0, R0() * 6, 0); d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix); crowns.setMatrixAt(i, d.matrix);
    crowns.setColorAt(i, col.setHSL(0.25 + R0() * 0.08, 0.5, 0.28 + R0() * 0.1));
    addCollider(t[0] - 0.45, t[0] + 0.45, t[1] - 0.45, t[1] + 0.45, 4);
  });
  for (const m of [trunks, crowns]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }

  // instanced lamps
  const poleG = new THREE.CylinderGeometry(0.07, 0.1, 6, 6); poleG.translate(0, 3, 0);
  const headG = new THREE.BoxGeometry(0.9, 0.12, 0.35); headG.translate(0.4, 6.1, 0);
  const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x2b2f35 }), lamps.length);
  const heads = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe9a0, emissiveIntensity: 0.6 }), lamps.length);
  lamps.forEach((l, i) => { d.position.set(l[0], 0, l[1]); d.scale.setScalar(1); d.rotation.set(0, 0, 0); d.updateMatrix(); poles.setMatrixAt(i, d.matrix); heads.setMatrixAt(i, d.matrix); });
  for (const m of [poles, heads]) { m.frustumCulled = false; scene.add(m); }

  // cars
  const cars = [];
  const carColors = [0xb3262d, 0x1f4e8c, 0xd8d8d8, 0x222428, 0xc98b1c, 0x3d7a4a, 0x7c7f86];
  for (let tries = 0; tries < 400 && cars.length < 46; tries++) {
    const vertical = R0() < 0.5;
    const rc = roadCenters[Math.floor(R0() * roadCenters.length)];
    const along = rnd(-LIM + 10, LIM - 10), side = (R0() < 0.5 ? -1 : 1) * 3.7;
    if (roadCenters.some(r => Math.abs(along - r) < 10)) continue;
    const x = vertical ? rc + side : along, z = vertical ? along : rc + side;
    if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 6)) continue;
    cars.push({ x, z, vertical, color: carColors[Math.floor(R0() * carColors.length)] });
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const bodyI = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.5 }), cars.length);
  const cabI = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ color: 0x1b242e, roughness: 0.2, metalness: 0.6 }), cars.length);
  const skirtI = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 1 }), cars.length);
  cars.forEach((c, i) => {
    const rot = c.vertical ? 0 : Math.PI / 2, s = Math.sin(rot), co = Math.cos(rot);
    const set = (mesh, ox, y, oz, sx, sy, sz, color) => {
      d.position.set(c.x + s * oz + co * ox, y, c.z + co * oz - s * ox); d.rotation.set(0, rot, 0); d.scale.set(sx, sy, sz); d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
      if (color !== undefined) mesh.setColorAt(i, col.setHex(color));
    };
    set(bodyI, 0, 0.7, 0, 1.9, 0.7, 4.2, c.color);
    set(cabI, 0, 1.25, -0.2, 1.6, 0.55, 2.2);
    set(skirtI, 0, 0.28, 0, 1.95, 0.3, 3.6);
    const hx = c.vertical ? 0.95 : 2.1, hz = c.vertical ? 2.1 : 0.95;
    addCollider(c.x - hx, c.x + hx, c.z - hz, c.z + hz, 1.6);
  });
  for (const m of [bodyI, cabI, skirtI]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
}
buildCity();

// ---------------- collision / rays ----------------
function resolveCircle(p, r) {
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
  p.x = clamp(p.x, -LIM, LIM); p.z = clamp(p.z, -LIM, LIM);
}
function blocked(x, z, r) {
  for (const c of colliders) if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
  return false;
}
function rayBox(ox, oy, oz, dx, dy, dz, c) {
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
function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
  const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0.2 ? t : null;
}
function blockedRay(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
  if (L < 0.01) return false;
  const ux = dx / L, uy = dy / L, uz = dz / L;
  for (const c of colliders) { const t = rayBox(ax, ay, az, ux, uy, uz, c); if (t !== null && t < L - 0.3) return true; }
  return false;
}

// ---------------- humanoids ----------------
const G = {
  torso: new THREE.CapsuleGeometry(0.19, 0.38, 4, 8),
  head: new THREE.SphereGeometry(0.12, 14, 10),
  hair: new THREE.SphereGeometry(0.128, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  leg: new THREE.CapsuleGeometry(0.085, 0.6, 3, 6),
  arm: new THREE.CapsuleGeometry(0.06, 0.4, 3, 6),
  hand: new THREE.SphereGeometry(0.06, 8, 6),
  boot: new THREE.BoxGeometry(0.13, 0.09, 0.24),
  vest: new THREE.BoxGeometry(0.5, 0.42, 0.3),
  gun: new THREE.BoxGeometry(0.06, 0.42, 0.09),
  flash: new THREE.SphereGeometry(0.1, 8, 6)
};
const gunMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.5, metalness: 0.6 });
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd36b });

function makeHuman(o) {
  const g = new THREE.Group();
  const mk = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const mShirt = mk(o.shirt), mPants = mk(o.pants), mSkin = mk(o.skin), mHair = mk(o.hair), mVest = mk(o.vest || o.shirt), mBoot = mk(0x141414);
  const mats = [mShirt, mPants, mSkin, mHair, mVest, mBoot];
  const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; (parent || g).add(m); return m; };
  const torso = add(G.torso, mShirt, 0, 1.2, 0); torso.scale.set(1.2, 1, 0.8);
  if (o.vest) { add(G.vest, mVest, 0, 1.27, 0); }
  const head = add(G.head, mSkin, 0, 1.72, 0.01); head.scale.y = 1.15;
  const hair = add(G.hair, mHair, 0, 1.74, 0); hair.rotation.x = -0.15;
  const pivot = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); return p; };
  const legL = pivot(-0.11, 0.93), legR = pivot(0.11, 0.93);
  for (const l of [legL, legR]) { add(G.leg, mPants, 0, -0.43, 0, l); add(G.boot, mBoot, 0, -0.84, 0.04, l); }
  const armL = pivot(-0.28, 1.46), armR = pivot(0.28, 1.46);
  for (const a of [armL, armR]) { add(G.arm, mShirt, 0, -0.27, 0, a); add(G.hand, mSkin, 0, -0.52, 0, a); }
  const gun = new THREE.Mesh(G.gun, gunMat); gun.position.set(0, -0.62, 0.02); gun.castShadow = true; armR.add(gun);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, -0.86, 0); armR.add(muzzle);
  const fl = new THREE.Mesh(G.flash, flashMat); fl.position.set(0, -0.9, 0); fl.visible = false; armR.add(fl);
  g.scale.setScalar(o.scale || 1);
  return { g, legL, legR, armL, armR, muzzle, fl, mats, phase: 0, flashT: 0, hitT: 0, scale: o.scale || 1 };
}
function animateHuman(h, dt, speed, aiming) {
  h.phase += dt * speed * 1.7;
  const s = Math.sin(h.phase) * Math.min(1, speed / 4) * 0.85;
  h.legL.rotation.x = s; h.legR.rotation.x = -s;
  if (aiming) {
    h.armR.rotation.x = -Math.PI / 2 + 0.04; h.armR.rotation.z = 0;
    h.armL.rotation.x = -1.35; h.armL.rotation.z = 0.35;
  } else {
    h.armR.rotation.x = -s * 0.7; h.armR.rotation.z = 0;
    h.armL.rotation.x = s * 0.7; h.armL.rotation.z = 0;
  }
  if (h.flashT > 0) { h.flashT -= dt; h.fl.visible = h.flashT > 0; }
  if (h.hitT > 0) { h.hitT -= dt; const on = h.hitT > 0; for (const m of h.mats) { m.emissive.setHex(on ? 0xff2200 : 0x000000); m.emissiveIntensity = on ? 0.7 : 0; } }
  h.g.position.y = Math.abs(Math.sin(h.phase)) * 0.035 * Math.min(1, speed / 4);
}
function flashMuzzle(h) { h.flashT = 0.05; h.fl.visible = true; }

// ---------------- effects ----------------
const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1); tracerGeo.translate(0, 0, 0.5);
for (let i = 0; i < 28; i++) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a }));
  m.visible = false; scene.add(m); tracers.push({ m, life: 0 });
}
let tracerIdx = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function tracer(a, b, color) {
  const t = tracers[tracerIdx++ % tracers.length];
  t.m.position.copy(a); t.m.lookAt(b); t.m.scale.z = Math.max(0.1, a.distanceTo(b)); t.m.material.color.setHex(color || 0xffe08a);
  t.m.visible = true; t.life = 0.07;
}
const sparks = [];
const sparkGeo = new THREE.SphereGeometry(0.12, 6, 5);
for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true })); m.visible = false; scene.add(m); sparks.push({ m, life: 0 }); }
let sparkIdx = 0;
function spark(p, col) { const s = sparks[sparkIdx++ % sparks.length]; s.m.position.copy(p); s.m.material.color.setHex(col || 0xffc860); s.life = 0.18; s.m.visible = true; }

// ---------------- audio ----------------
let ac = null; const bufs = {};
function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } return ac; }
function sfx(kind, vol) {
  const a = ac; if (!a) return;
  if (!bufs[kind]) {
    const dur = kind === 'shot' ? 0.14 : kind === 'hit' ? 0.06 : 0.18, n = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, kind === 'shot' ? 3 : 2);
    bufs[kind] = buf;
  }
  const s = a.createBufferSource(); s.buffer = bufs[kind];
  const gn = a.createGain(); gn.gain.value = clamp(vol == null ? 0.5 : vol, 0, 1);
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'shot' ? 1600 : kind === 'melee' ? 500 : 3200;
  s.connect(f); f.connect(gn); gn.connect(a.destination); s.start();
}

// ---------------- state ----------------
const MISSIONS = [
  { name: 'تنظيف الحي', brief: 'عصابة مسلّحة سيطرت على وسط المدينة. أزل 8 مسلّحين.', total: 8, alive: 4, brute: 0 },
  { name: 'الاقتحام', brief: 'قوات أكثر وعناصر مدرّعة تهاجم بالقتال القريب. أزل 14 عدواً.', total: 14, alive: 6, brute: 0.35 },
  { name: 'زعيم العصابة', brief: 'زعيم العصابة ظهر مع حرسه. أزل الجميع وأسقط الزعيم.', total: 12, alive: 5, brute: 0.35, boss: true }
];
const TYPES = {
  thug: { hp: 60, speed: 3.3, range: 14, ranged: true, dmg: 7, rate: 1.1, scale: 1, o: { shirt: 0x5b5446, pants: 0x2a2f38, skin: 0xc79a77, hair: 0x1a1410, vest: 0x2f3a2c } },
  brute: { hp: 130, speed: 4.8, range: 1.7, ranged: false, dmg: 14, rate: 0.9, scale: 1.08, o: { shirt: 0x8a2b2b, pants: 0x1c1c1f, skin: 0xb8896a, hair: 0x0e0e0e } },
  boss: { hp: 450, speed: 3.0, range: 16, ranged: true, dmg: 10, rate: 0.45, scale: 1.25, o: { shirt: 0x15151a, pants: 0x0d0d10, skin: 0xa87b5c, hair: 0xb8b8b8, vest: 0x5a4a1a } }
};
let state = 'menu', lvl = 0, M = MISSIONS[0], time = 0;
let maxLvl = 0; try { maxLvl = +localStorage.getItem('shadow3d_max') || 0; } catch (e) { }
const enemies = [], pickups = [];
let spawned = 0, kills = 0, spawnT = 0;

const player = { x: 0, z: 0, yaw: 0, hp: 100, mag: 30, reserve: 90, reloadT: 0, fireCd: 0, aimT: 0, meleeCd: 0, meleeT: 0, speed: 0 };
const pHuman = makeHuman({ shirt: 0x1d2430, pants: 0x20242b, skin: 0xd2a782, hair: 0x2a1c12, vest: 0x2c3340 });
scene.add(pHuman.g);

let camYaw = 0, camPitch = 0.18, lookDX = 0, lookDY = 0;
const keys = {}, joy = { x: 0, y: 0 };
let fireHeld = false;

// ---------------- enemies ----------------
function spawnEnemy(kind) {
  const T = TYPES[kind];
  let x = 0, z = 0, ok = false;
  const roadC = i => ORG + i * P + B + RW / 2;
  for (let t = 0; t < 40 && !ok; t++) {
    const vertical = Math.random() < 0.5, rc = roadC(Math.floor(Math.random() * (N + 1)) - 1);
    const along = rand(-LIM + 6, LIM - 6), off = rand(-3.5, 3.5);
    x = vertical ? rc + off : along; z = vertical ? along : rc + off;
    const dist = Math.hypot(x - player.x, z - player.z);
    ok = dist > 32 && dist < 75 && !blocked(x, z, 0.8);
  }
  if (!ok) return false;
  const h = makeHuman({ ...T.o, scale: T.scale });
  h.g.position.set(x, 0, z); scene.add(h.g);
  enemies.push({ kind, T, h, x, z, hp: T.hp, dead: false, deadT: 0, cd: rand(0.5, 1.5), los: true, losT: 0, stuckT: 0, lastX: x, lastZ: z, chkT: 0, sideT: 0, sideDir: 1, yaw: 0, shootAnim: 0 });
  spawned++;
  return true;
}
function removeEnemy(e) { scene.remove(e.h.g); for (const m of e.h.mats) m.dispose(); }

function damagePlayer(n) {
  if (state !== 'play') return;
  player.hp = Math.max(0, player.hp - n);
  const v = $('vig'); v.classList.add('on'); setTimeout(() => v.classList.remove('on'), 120);
  if (player.hp <= 0) lose();
}
function hitMarker(head) {
  const h = $('hitm'); h.className = 'on' + (head ? ' head' : ''); setTimeout(() => { h.className = ''; }, 90);
}
function killEnemy(e) {
  e.dead = true; e.deadT = 0; kills++;
  if (Math.random() < 0.35) dropPickup(e.x, e.z, Math.random() < 0.5 ? 'hp' : 'ammo');
  if (e.kind === 'boss') toast('💀 سقط زعيم العصابة!');
  if (kills >= M.total) win();
}
function hurtEnemy(e, dmg, head) {
  if (e.dead) return;
  e.hp -= dmg; e.h.hitT = 0.12; sfx('hit', 0.3); hitMarker(head);
  if (e.hp <= 0) killEnemy(e);
}

function updateEnemy(e, dt) {
  const h = e.h;
  if (e.dead) {
    e.deadT += dt;
    const k = Math.min(1, e.deadT / 0.45);
    h.g.rotation.x = -k * 1.45; h.g.position.y = 0.18 * k;
    if (e.deadT > 6) e.remove = true;
    return;
  }
  const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz) || 0.001;
  const T = e.T;
  e.losT -= dt;
  if (e.losT <= 0) { e.losT = 0.25; e.los = !blockedRay(e.x, 1.5, e.z, player.x, 1.4, player.z); }
  let mx = 0, mz = 0, moving = false;
  const toward = () => { mx = dx / d; mz = dz / d; };
  if (T.ranged) {
    if (d > T.range + 4 || !e.los) toward();
    else if (d < T.range - 6) { mx = -dx / d; mz = -dz / d; }
    else { mx = -dz / d * e.sideDir * 0.5; mz = dx / d * e.sideDir * 0.5; }
  } else if (d > T.range) toward();
  if (mx || mz) {
    if (e.sideT > 0) { e.sideT -= dt; const c = Math.cos(1.2 * e.sideDir), s = Math.sin(1.2 * e.sideDir); const nx = mx * c - mz * s, nz = mx * s + mz * c; mx = nx; mz = nz; }
    e.x += mx * T.speed * dt; e.z += mz * T.speed * dt; moving = true;
    resolveCircle(e, 0.42);
  }
  e.chkT += dt;
  if (e.chkT > 0.6) {
    if (moving && Math.hypot(e.x - e.lastX, e.z - e.lastZ) < 0.5 && d > T.range + 2) { e.sideT = 1.2; e.sideDir = Math.random() < 0.5 ? -1 : 1; }
    e.lastX = e.x; e.lastZ = e.z; e.chkT = 0;
  }
  const want = Math.atan2(dx, dz);
  e.yaw += angDiff(want, e.yaw) * Math.min(1, dt * 8);
  h.g.rotation.y = e.yaw; h.g.position.x = e.x; h.g.position.z = e.z;
  e.cd -= dt; e.shootAnim -= dt;
  if (T.ranged) {
    if (e.cd <= 0 && d < 48 && e.los) {
      e.cd = T.rate * rand(0.8, 1.3); e.shootAnim = 0.4;
      h.muzzle.getWorldPosition(_a); flashMuzzle(h);
      const hitP = clamp(0.62 - d / 70, 0.12, 0.5) * (player.speed > 2 ? 0.75 : 1);
      if (Math.random() < hitP) { _b.set(player.x, 1.3, player.z); damagePlayer(T.dmg); }
      else _b.set(player.x + rand(-2, 2), rand(0.2, 2), player.z + rand(-2, 2));
      tracer(_a, _b, 0xff8a6b); sfx('shot', clamp(0.5 - d / 120, 0.08, 0.4));
    }
  } else if (d < T.range + 0.4 && e.cd <= 0) {
    e.cd = T.rate; e.shootAnim = 0.3; damagePlayer(T.dmg); sfx('melee', 0.5);
  }
  animateHuman(h, dt, moving ? T.speed : 0, e.shootAnim > 0 || (T.ranged && e.los && d < 30));
  if (!T.ranged && e.shootAnim > 0) { h.armR.rotation.x = -2.2 + e.shootAnim * 3; }
}

// ---------------- pickups ----------------
const pkGeo = new THREE.BoxGeometry(0.5, 0.35, 0.35);
function dropPickup(x, z, type) {
  const m = new THREE.Mesh(pkGeo, new THREE.MeshStandardMaterial({ color: type === 'hp' ? 0xffffff : 0x5b6b2a, emissive: type === 'hp' ? 0xff3333 : 0xaaaa22, emissiveIntensity: 0.5 }));
  m.position.set(x, 0.6, z); scene.add(m); pickups.push({ m, type, x, z, t: 0 });
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; p.t += dt; p.m.rotation.y += dt * 2; p.m.position.y = 0.6 + Math.sin(p.t * 3) * 0.1;
    if (Math.hypot(p.x - player.x, p.z - player.z) < 1.6) {
      if (p.type === 'hp') { if (player.hp >= 100) continue; player.hp = Math.min(100, player.hp + 35); toast('➕ صحة'); }
      else { player.reserve += 30; toast('🔫 ذخيرة +30'); }
      scene.remove(p.m); pickups.splice(i, 1);
    }
  }
}

// ---------------- player actions ----------------
const dirV = new THREE.Vector3();
function playerShoot() {
  if (player.reloadT > 0 || player.fireCd > 0) return;
  if (player.mag <= 0) { startReload(); return; }
  player.mag--; player.fireCd = 0.12; player.aimT = 1.5;
  camera.getWorldDirection(dirV);
  const o = camera.position;
  let best = null, bestA = 0.08;
  for (const e of enemies) {
    if (e.dead) continue;
    const tx = e.x - o.x, ty = 1.3 * e.h.scale - o.y, tz = e.z - o.z, dist = Math.hypot(tx, ty, tz);
    if (dist > 60) continue;
    const ang = Math.acos(clamp((dirV.x * tx + dirV.y * ty + dirV.z * tz) / dist, -1, 1));
    if (ang < bestA && !blockedRay(o.x, o.y, o.z, e.x, ty + o.y, e.z)) { best = e; bestA = ang; }
  }
  if (best) dirV.set(best.x - o.x, 1.3 * best.h.scale - o.y, best.z - o.z).normalize();
  dirV.x += rand(-0.008, 0.008); dirV.y += rand(-0.008, 0.008); dirV.normalize();
  let tBest = 90, hitE = null, head = false;
  for (const c of colliders) { const t = rayBox(o.x, o.y, o.z, dirV.x, dirV.y, dirV.z, c); if (t !== null && t < tBest) tBest = t; }
  for (const e of enemies) {
    if (e.dead) continue;
    const s = e.h.scale;
    const th = raySphere(o, dirV, e.x, 1.72 * s, e.z, 0.2 * s), tb = raySphere(o, dirV, e.x, 1.15 * s, e.z, 0.5 * s);
    if (th !== null && th < tBest) { tBest = th; hitE = e; head = true; }
    if (tb !== null && tb < tBest) { tBest = tb; hitE = e; head = false; }
  }
  _b.set(o.x + dirV.x * tBest, o.y + dirV.y * tBest, o.z + dirV.z * tBest);
  pHuman.muzzle.getWorldPosition(_a); flashMuzzle(pHuman);
  tracer(_a, _b); sfx('shot', 0.55);
  if (hitE) hurtEnemy(hitE, head ? 50 : 22, head); else if (tBest < 90) spark(_b);
  if (player.mag <= 0) startReload();
}
function startReload() {
  if (player.reloadT > 0 || player.mag >= 30 || player.reserve <= 0) return;
  player.reloadT = 1.4; toast('إعادة التعبئة…');
}
function playerMelee() {
  if (player.meleeCd > 0 || state !== 'play') return;
  player.meleeCd = 0.6; player.meleeT = 0.3; sfx('melee', 0.5);
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
    if (d < 2.6 && Math.abs(angDiff(Math.atan2(dx, dz), player.yaw)) < 1.1) {
      hurtEnemy(e, 45, false); e.x += dx / d * 1.2; e.z += dz / d * 1.2; resolveCircle(e, 0.42); break;
    }
  }
}

// ---------------- mission flow ----------------
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1600); }
function showOverlay(html) { const o = $('overlay'); o.innerHTML = html; o.classList.remove('hide'); }
function hideOverlay() { $('overlay').classList.add('hide'); }
function clearWorld() {
  for (const e of enemies) removeEnemy(e); enemies.length = 0;
  for (const p of pickups) scene.remove(p.m); pickups.length = 0;
}
function startMission(i) {
  audio(); if (ac && ac.state === 'suspended') ac.resume();
  lvl = i; M = MISSIONS[i]; clearWorld();
  Object.assign(player, { x: 0, z: 0, yaw: 0, hp: 100, mag: 30, reserve: 90, reloadT: 0, fireCd: 0, aimT: 0, meleeCd: 0 });
  camYaw = 0; camPitch = 0.18; spawned = 0; kills = 0; spawnT = 1; time = 0;
  state = 'play'; hideOverlay();
}
function lose() {
  state = 'over';
  showOverlay(`<div class="card"><h2>💀 سقطت في المعركة</h2><p>قتلت ${kills} من ${M.total}. جرّب تتحرك أكثر وتستخدم المباني كغطاء.</p>
  <button class="pri" data-a="start" data-i="${lvl}">إعادة المحاولة</button><button data-a="menu">القائمة</button></div>`);
}
function win() {
  state = 'over';
  const st = player.hp > 70 ? 3 : player.hp > 35 ? 2 : 1;
  if (lvl + 1 < MISSIONS.length && lvl + 1 > maxLvl) { maxLvl = lvl + 1; try { localStorage.setItem('shadow3d_max', maxLvl); } catch (e) { } }
  const next = lvl + 1 < MISSIONS.length;
  showOverlay(`<div class="card"><h2>✅ تمت المهمة</h2><div class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</div>
  <p>الصحة المتبقية: ${Math.round(player.hp)}%</p>
  ${next ? `<button class="pri" data-a="start" data-i="${lvl + 1}">المهمة التالية</button>` : '<p>🎉 أنهيت كل المهمات!</p>'}
  <button data-a="start" data-i="${lvl}">إعادة المهمة</button><button data-a="menu">القائمة</button></div>`);
}
function menu() {
  state = 'menu'; clearWorld();
  const btns = MISSIONS.map((m, i) => `<button data-a="brief" data-i="${i}" ${i > maxLvl ? 'disabled' : ''}>${i + 1}. ${m.name} ${i > maxLvl ? '🔒' : ''}</button>`).join('');
  showOverlay(`<div class="card"><h1>🕵️ العميل الظل</h1><p>أكشن وقتال في مدينة مفتوحة.<br>العصا: حركة · اسحب على الشاشة: دوران الكاميرا · 🔫 إطلاق (التصويب التلقائي يساعدك) · 🥊 ضربة قريبة · 🔄 تعبئة</p>${btns}</div>`);
}
$('overlay').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const a = b.dataset.a, i = +b.dataset.i;
  if (a === 'menu') menu();
  else if (a === 'brief') { showOverlay(`<div class="card"><h2>المهمة ${i + 1}: ${MISSIONS[i].name}</h2><p>${MISSIONS[i].brief}</p><button class="pri" data-a="start" data-i="${i}">ابدأ</button><button data-a="menu">رجوع</button></div>`); }
  else if (a === 'start') startMission(i);
});

// ---------------- input ----------------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (k === 'r') startReload(); if (k === 'e' || k === 'f') playerMelee();
  if (k === ' ') fireHeld = true;
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; if (k === ' ') fireHeld = false; });
let lookId = null, lx = 0, ly = 0;
canvas.addEventListener('pointerdown', e => { if (lookId !== null) return; lookId = e.pointerId; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; lookDX += e.clientX - lx; lookDY += e.clientY - ly; lx = e.clientX; ly = e.clientY; });
const lookEnd = e => { if (e.pointerId === lookId) lookId = null; };
canvas.addEventListener('pointerup', lookEnd); canvas.addEventListener('pointercancel', lookEnd);

const jz = $('joy'), kn = $('knob'); let jid = null;
function jm(e) {
  const r = jz.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy; const R = r.width / 2 - 6, dd = Math.hypot(dx, dy);
  if (dd > R) { dx *= R / dd; dy *= R / dd; }
  joy.x = dx / R; joy.y = dy / R; kn.style.transform = `translate(${dx}px,${dy}px)`;
}
jz.addEventListener('pointerdown', e => { jid = e.pointerId; jz.setPointerCapture(jid); jm(e); });
jz.addEventListener('pointermove', e => { if (e.pointerId === jid) jm(e); });
const jend = e => { if (e.pointerId === jid) { jid = null; joy.x = joy.y = 0; kn.style.transform = ''; } };
jz.addEventListener('pointerup', jend); jz.addEventListener('pointercancel', jend);
const bF = $('bFire');
bF.addEventListener('pointerdown', () => { fireHeld = true; bF.classList.add('on'); audio(); });
const fOff = () => { fireHeld = false; bF.classList.remove('on'); };
bF.addEventListener('pointerup', fOff); bF.addEventListener('pointercancel', fOff); bF.addEventListener('pointerleave', fOff);
$('bMelee').addEventListener('pointerdown', playerMelee);
$('bReload').addEventListener('pointerdown', startReload);

// ---------------- update ----------------
function update(dt) {
  time += dt;
  const TST = window.__test || {};
  camYaw -= lookDX * 0.0045; camPitch = clamp(camPitch + lookDY * 0.0035, -0.3, 0.7); lookDX = lookDY = 0;
  if (keys.arrowleft) camYaw += dt * 2; if (keys.arrowright) camYaw -= dt * 2;
  if (keys.arrowup) camPitch = clamp(camPitch - dt, -0.3, 0.7); if (keys.arrowdown) camPitch = clamp(camPitch + dt, -0.3, 0.7);
  let ix = joy.x + (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + (TST.mx || 0);
  let iz = joy.y + (keys.s ? 1 : 0) - (keys.w ? 1 : 0) + (TST.mz || 0);
  const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
  const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
  const mvx = sy * (-iz) + (-cy) * ix, mvz = cy * (-iz) + sy * ix;
  const firing = fireHeld || TST.fire;
  const spd = (firing || player.aimT > 0 ? 4.2 : 6.2) * Math.min(1, m);
  player.speed = spd;
  player.x += mvx * spd * dt; player.z += mvz * spd * dt; resolveCircle(player, 0.45);
  const target = (firing || player.aimT > 0) ? camYaw : (m > 0.1 ? Math.atan2(mvx, mvz) : player.yaw);
  player.yaw += angDiff(target, player.yaw) * Math.min(1, dt * 12);
  player.fireCd -= dt; player.aimT -= dt; player.meleeCd -= dt; player.meleeT -= dt;
  if (player.reloadT > 0) { player.reloadT -= dt; if (player.reloadT <= 0) { const n = Math.min(30 - player.mag, player.reserve); player.mag += n; player.reserve -= n; } }
  if (firing) playerShoot();

  // spawning
  spawnT -= dt;
  const alive = enemies.filter(e => !e.dead).length;
  if (spawnT <= 0 && alive < M.alive && spawned < M.total) {
    spawnT = 1.2;
    let kind = 'thug';
    if (M.boss && spawned === M.total - 1) kind = 'boss';
    else if (Math.random() < M.brute) kind = 'brute';
    spawnEnemy(kind);
  }
  for (const e of enemies) updateEnemy(e, dt);
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].remove) { removeEnemy(enemies[i]); enemies.splice(i, 1); }
  updatePickups(dt);
}

function updateCamera(dt) {
  const sy = Math.sin(camYaw), cy = Math.cos(camYaw), sp = Math.sin(camPitch), cp = Math.cos(camPitch);
  const dir = new THREE.Vector3(sy * cp, -sp, cy * cp);
  const right = new THREE.Vector3(-cy, 0, sy);
  const head = new THREE.Vector3(player.x, 1.55, player.z);
  const want = head.clone().addScaledVector(dir, -4.6).addScaledVector(right, 0.8);
  want.y = Math.max(0.5, want.y);
  const v = want.clone().sub(head), L = v.length(); v.divideScalar(L);
  let tmax = L;
  for (const c of colliders) { const t = rayBox(head.x, head.y, head.z, v.x, v.y, v.z, c); if (t !== null && t < tmax) tmax = Math.max(0.9, t - 0.4); }
  camera.position.copy(head).addScaledVector(v, tmax);
  camera.lookAt(camera.position.x + dir.x * 10, camera.position.y + dir.y * 10, camera.position.z + dir.z * 10);
}

// ---------------- minimap ----------------
const mm = $('mm'), mg = mm.getContext('2d');
const mmStatic = document.createElement('canvas'); mmStatic.width = mmStatic.height = 220;
(function () {
  const g = mmStatic.getContext('2d'); g.fillStyle = '#1b1f26'; g.fillRect(0, 0, 220, 220);
  const s = 220 / (LIM * 2 + 10);
  g.fillStyle = '#58606c';
  for (const c of colliders) if (c.h > 6) g.fillRect((c.minX + LIM + 5) * s, (c.minZ + LIM + 5) * s, (c.maxX - c.minX) * s, (c.maxZ - c.minZ) * s);
})();
let mmT = 0;
function drawMinimap() {
  const S = 220, z = 0.55, s = S / (LIM * 2 + 10) * 3.2;
  mg.clearRect(0, 0, S, S); mg.save(); mg.beginPath(); mg.arc(S / 2, S / 2, S / 2, 0, 7); mg.clip();
  mg.translate(S / 2, S / 2); mg.rotate(camYaw + Math.PI); // الأعلى = اتجاه الكاميرا
  const k = S / (LIM * 2 + 10), f = 3.2;
  mg.drawImage(mmStatic, (-(player.x + LIM + 5)) * k * f, (-(player.z + LIM + 5)) * k * f, S * f, S * f);
  mg.fillStyle = '#ff4d4d';
  for (const e of enemies) if (!e.dead) { mg.beginPath(); mg.arc((e.x - player.x) * k * f, (e.z - player.z) * k * f, 4, 0, 7); mg.fill(); }
  mg.fillStyle = '#3ddc84';
  for (const p of pickups) { mg.fillRect((p.x - player.x) * k * f - 3, (p.z - player.z) * k * f - 3, 6, 6); }
  mg.restore();
  mg.fillStyle = '#4de1ff'; mg.beginPath(); mg.moveTo(S / 2, S / 2 - 9); mg.lineTo(S / 2 - 6, S / 2 + 6); mg.lineTo(S / 2 + 6, S / 2 + 6); mg.closePath(); mg.fill();
}

// ---------------- HUD ----------------
let lastObj = '', lastAmmo = '';
function hud() {
  const obj = state === 'play' ? `${M.name} — الأعداء: ${kills}/${M.total}` : '';
  if (obj !== lastObj) { $('obj').textContent = obj; lastObj = obj; }
  $('hp').firstElementChild.style.width = player.hp + '%';
  const am = player.reloadT > 0 ? '…' : `${player.mag} / ${player.reserve}`;
  if (am !== lastAmmo) { $('ammo').textContent = am; lastAmmo = am; }
}

// ---------------- loop ----------------
let last = performance.now(), frames = 0, fpsT = 0, fps = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  frames++; fpsT += dt; if (fpsT >= 1) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  if (state === 'play') update(dt);
  else { camYaw += dt * 0.12; }
  // player model
  pHuman.g.position.x = player.x; pHuman.g.position.z = player.z; pHuman.g.rotation.y = player.yaw;
  const aiming = player.aimT > 0 || fireHeld;
  animateHuman(pHuman, dt, state === 'play' ? player.speed : 0, aiming);
  if (player.meleeT > 0) pHuman.armR.rotation.x = -2.4 + player.meleeT * 6;
  for (const t of tracers) if (t.life > 0) { t.life -= dt; if (t.life <= 0) t.m.visible = false; }
  for (const s of sparks) if (s.life > 0) { s.life -= dt; if (s.life <= 0) s.m.visible = false; }
  updateCamera(dt);
  sun.position.set(player.x + 40, 70, player.z + 25); sun.target.position.set(player.x, 0, player.z);
  hud();
  mmT += dt; if (mmT > 0.07) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(loop);
menu();

// واجهة للفحص الآلي
window.__start = i => startMission(i || 0);
window.__game = { get fps() { return fps; }, get state() { return state; }, get kills() { return kills; }, get hp() { return player.hp; }, get enemies() { return enemies.filter(e => !e.dead).length; }, get spawned() { return spawned; }, get pos() { return [player.x, player.z]; }, colliders: () => colliders.length, calls: () => renderer.info.render.calls, tris: () => renderer.info.render.triangles };
