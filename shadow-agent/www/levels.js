import { THREE, levelGroup, addCollider, world, mulberry, setAtmosphere, colliders, blocked } from './core.js';
import * as TX from './textures.js';

const std = o => new THREE.MeshStandardMaterial(o);
const facadeBase = new Map(), facadeCache = new Map();
function facadeMat(style, wall, rx, ry) {
  const key = `${style}|${wall}|${rx}|${ry}`;
  let m = facadeCache.get(key);
  if (!m) {
    const bk = style + wall;
    if (!facadeBase.has(bk)) facadeBase.set(bk, TX.facadeTex(wall, style));
    const t = facadeBase.get(bk).clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    m = std({ map: t, roughness: 0.82, metalness: 0.05 }); facadeCache.set(key, m);
  }
  return m;
}
function put(geo, mat, x, y, z, o = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx;
  m.castShadow = o.shadow !== false; m.receiveShadow = true; levelGroup.add(m); return m;
}
function solid(x, z, w, d, h, mat, o = {}) {
  const m = put(new THREE.BoxGeometry(w, h, d), mat, x, (o.y0 || 0) + h / 2, z, o);
  if (!o.nocol) addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, (o.y0 || 0) + h);
  return m;
}
function inst(geo, mat, items, o = {}) {
  if (!items.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, items.length), d = new THREE.Object3D(), col = new THREE.Color();
  items.forEach((it, i) => {
    d.position.set(it.x, it.y, it.z); d.rotation.set(0, it.ry || 0, 0); d.scale.set(it.sx || 1, it.sy || 1, it.sz || 1); d.updateMatrix();
    m.setMatrixAt(i, d.matrix); if (it.color !== undefined) m.setColorAt(i, col.set(it.color));
  });
  m.castShadow = o.shadow !== false; m.receiveShadow = true; m.frustumCulled = false; levelGroup.add(m); return m;
}
function groundPlane(size, mat, y = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; levelGroup.add(m); return m;
}
function dashTex(len) {
  const c = document.createElement('canvas'); c.width = 8; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#e8d34a'; g.fillRect(0, 0, 8, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, len / 8); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const UNIT = new THREE.BoxGeometry(1, 1, 1);

// ======================= المرحلة 1: وسط المدينة =======================
function buildCity() {
  facadeBase.clear(); facadeCache.clear();
  const P = 54, B = 40, N = 6, RW = 14, ORG = -155, LIM = 166;
  world.minX = world.minZ = -LIM; world.maxX = world.maxZ = LIM;
  const R0 = mulberry(11), rnd = (a, b) => a + R0() * (b - a);

  const at = TX.asphaltTex(150);
  groundPlane(1000, std({ map: at, bumpMap: at, bumpScale: 0.8, roughness: 0.92 }));
  const roadCenters = []; for (let i = -1; i < N; i++) roadCenters.push(ORG + i * P + B + RW / 2);
  const span = N * P + RW;
  for (const rc of roadCenters) {
    const dm = new THREE.MeshBasicMaterial({ map: dashTex(span), transparent: true });
    put(new THREE.PlaneGeometry(0.35, span), dm, rc, 0.03, 0, { rx: -Math.PI / 2, shadow: false });
    const dm2 = new THREE.MeshBasicMaterial({ map: dashTex(span), transparent: true });
    const h = put(new THREE.PlaneGeometry(0.35, span), dm2, 0, 0.031, rc, { shadow: false }); h.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  }
  // خطوط مشاة عند التقاطعات
  const stripes = [];
  for (const rx of roadCenters) for (const rz of roadCenters) {
    for (let k = -2; k <= 2; k++) {
      const o = k * 1.5;
      stripes.push({ x: rx + o, y: 0.04, z: rz - RW / 2 - 1.2, sx: 0.7, sy: 0.02, sz: 3 }, { x: rx + o, y: 0.04, z: rz + RW / 2 + 1.2, sx: 0.7, sy: 0.02, sz: 3 },
        { x: rx - RW / 2 - 1.2, y: 0.04, z: rz + o, sx: 3, sy: 0.02, sz: 0.7 }, { x: rx + RW / 2 + 1.2, y: 0.04, z: rz + o, sx: 3, sy: 0.02, sz: 0.7 });
    }
  }
  inst(UNIT, std({ color: 0xe6e6e6, roughness: 0.9 }), stripes, { shadow: false });

  const walkMat = std({ map: TX.paverTex(11), roughness: 0.95 });
  const curbMat = std({ color: 0xb9bbbf, roughness: 0.9 });
  const roofMat = std({ color: 0x45484e, roughness: 0.95 });
  const acMat = std({ color: 0x9aa0a6, roughness: 0.7, metalness: 0.4 });
  const tankMat = std({ color: 0x6b5a48, roughness: 0.9 });
  const corniceMat = std({ color: 0xc8c6c0, roughness: 0.9 });
  const styles = [['brick', '#a35b44'], ['plain', '#c3b49a'], ['plain', '#a6adb6'], ['glass', '#6a7f96'], ['brick', '#8a5642'], ['plain', '#d8d4c8'], ['glass', '#4f6075'], ['plain', '#b09a80']];
  const awnings = [], trees = [], lamps = [], extras = [];
  const awnCols = [0xb3262d, 0x1f4e8c, 0x2d7a46, 0xc98b1c, 0x6b2f86];

  function building(cx, cz, w, d, h, si) {
    const [style, wall] = styles[si % styles.length];
    const gh = 3.8, rxw = Math.max(1, Math.round(w / 6.4)), rxd = Math.max(1, Math.round(d / 6.4)), ry = Math.max(1, Math.round((h - gh) / 6.6));
    const fx = facadeMat(style, wall, rxd, ry), fz = facadeMat(style, wall, rxw, ry);
    const rf = std({ color: 0x4a4d52, roughness: 1 });
    const up = new THREE.Mesh(new THREE.BoxGeometry(w, h - gh, d), [fx, fx, rf, rf, fz, fz]);
    up.position.set(cx, gh + (h - gh) / 2, cz); up.castShadow = up.receiveShadow = true; levelGroup.add(up);
    const sf = std({ map: (() => { const t = TX.storefrontTex(Math.floor(R0() * 10)); t.repeat.set(rxw, 1); return t; })(), roughness: 0.7 });
    const sf2 = std({ map: (() => { const t = TX.storefrontTex(Math.floor(R0() * 10)); t.repeat.set(rxd, 1); return t; })(), roughness: 0.7 });
    const lo = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, gh, d + 0.3), [sf2, sf2, corniceMat, corniceMat, sf, sf]);
    lo.position.set(cx, gh / 2, cz); lo.castShadow = lo.receiveShadow = true; levelGroup.add(lo);
    put(new THREE.BoxGeometry(w + 0.7, 0.5, d + 0.7), corniceMat, cx, h + 0.25, cz);
    put(new THREE.BoxGeometry(w + 0.4, 0.3, d + 0.4), corniceMat, cx, gh + 0.15, cz);
    addCollider(cx - w / 2 - 0.15, cx + w / 2 + 0.15, cz - d / 2 - 0.15, cz + d / 2 + 0.15, h);
    for (let a = 0; a < 3; a++) put(new THREE.BoxGeometry(2.6, 1.3, 2.2), acMat, cx + rnd(-w / 3, w / 3), h + 0.65 + 0.5, cz + rnd(-d / 3, d / 3));
    if (R0() < 0.4) { const x = cx + rnd(-w / 4, w / 4), z = cz + rnd(-d / 4, d / 4); put(new THREE.CylinderGeometry(1.4, 1.4, 2.4, 10), tankMat, x, h + 1.7, z); put(new THREE.ConeGeometry(1.5, 0.8, 10), roofMat, x, h + 3.3, z); }
    if (h > 36) { put(new THREE.CylinderGeometry(0.08, 0.12, 9, 5), std({ color: 0x333 }), cx, h + 5, cz); }
    for (const [ox, oz, w2] of [[0, d / 2 + 0.9, w], [0, -d / 2 - 0.9, w], [w / 2 + 0.9, 0, d], [-w / 2 - 0.9, 0, d]]) {
      const n = w2 > 20 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * 10;
        if (R0() < 0.65) awnings.push({ x: cx + ox + (ox === 0 ? o : 0), y: gh - 0.4, z: cz + oz + (oz === 0 ? o : 0), ry: ox === 0 ? 0 : Math.PI / 2, sx: 6, sy: 0.12, sz: 1.8, color: awnCols[Math.floor(R0() * awnCols.length)] });
      }
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const bx = ORG + i * P, bz = ORG + j * P, cx = bx + B / 2, cz = bz + B / 2;
    put(new THREE.PlaneGeometry(B + 4, B + 4), walkMat, cx, 0.02, cz, { shadow: false });
    for (const [x, z, w, d] of [[cx, cz - B / 2 - 2, B + 4, 0.35], [cx, cz + B / 2 + 2, B + 4, 0.35], [cx - B / 2 - 2, cz, 0.35, B + 4], [cx + B / 2 + 2, cz, 0.35, B + 4]])
      put(new THREE.BoxGeometry(w, 0.18, d), curbMat, x, 0.09, z, { shadow: false });
    const r = R0();
    if (r < 0.14) {
      put(new THREE.PlaneGeometry(B - 4, B - 4), std({ map: TX.grassTex(8), roughness: 1 }), cx, 0.05, cz, { shadow: false });
      for (let k = 0; k < 10; k++) trees.push([cx + rnd(-16, 16), cz + rnd(-16, 16), rnd(0.9, 1.5)]);
      for (let k = 0; k < 3; k++) { const x = cx + rnd(-12, 12), z = cz + rnd(-12, 12); extras.push({ x, y: 0.25, z, sx: 1.8, sy: 0.5, sz: 0.6, color: 0x6b4a2b, ry: R0() * 3 }); addCollider(x - 1, x + 1, z - 1, z + 1, 0.9); }
    } else if (r < 0.5) building(cx, cz, rnd(30, 36), rnd(30, 36), rnd(24, 68), Math.floor(R0() * 8));
    else for (const qx of [-1, 1]) for (const qz of [-1, 1]) { if (R0() < 0.15) continue; building(cx + qx * 10, cz + qz * 10, rnd(13, 16), rnd(13, 16), rnd(10, 42), Math.floor(R0() * 8)); }
    if (R0() < 0.7) trees.push([bx + 0.5, bz + rnd(6, 34), 1]);
    if (R0() < 0.7) trees.push([bx + B - 0.5, bz + rnd(6, 34), 1]);
    lamps.push([bx - 0.8, bz - 0.8], [bx + B + 0.8, bz + B + 0.8]);
    for (const [x, z] of [[bx - 1, bz + rnd(8, 32)], [bx + B + 1, bz + rnd(8, 32)]]) { if (R0() < 0.5) { extras.push({ x, y: 0.5, z, sx: 0.5, sy: 1, sz: 0.5, color: 0x8b1a14 }); addCollider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 1); } }
  }
  inst(UNIT, std({ roughness: 0.6 }), awnings);
  inst(UNIT, std({ roughness: 0.8 }), extras);

  // أشجار
  const trunkG = new THREE.CylinderGeometry(0.18, 0.26, 2.4, 7); trunkG.translate(0, 1.2, 0);
  const crownG = new THREE.IcosahedronGeometry(1.6, 1); crownG.translate(0, 3.6, 0);
  const crown2 = new THREE.IcosahedronGeometry(1.1, 1); crown2.translate(0.6, 4.4, 0.3);
  const d = new THREE.Object3D(), col = new THREE.Color();
  const trunks = new THREE.InstancedMesh(trunkG, std({ color: 0x5a3e2b, roughness: 1 }), trees.length);
  const crowns = new THREE.InstancedMesh(crownG, std({ color: 0xffffff, roughness: 0.9, flatShading: true }), trees.length);
  const crowns2 = new THREE.InstancedMesh(crown2, std({ color: 0xffffff, roughness: 0.9, flatShading: true }), trees.length);
  trees.forEach((t, i) => {
    d.position.set(t[0], 0, t[1]); d.scale.setScalar(t[2]); d.rotation.set(0, R0() * 6, 0); d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix); crowns.setMatrixAt(i, d.matrix); crowns2.setMatrixAt(i, d.matrix);
    const c = col.setHSL(0.24 + R0() * 0.08, 0.5, 0.26 + R0() * 0.1); crowns.setColorAt(i, c); crowns2.setColorAt(i, c);
    addCollider(t[0] - 0.45, t[0] + 0.45, t[1] - 0.45, t[1] + 0.45, 4);
  });
  for (const m of [trunks, crowns, crowns2]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; levelGroup.add(m); }

  // أعمدة إنارة
  const poleG = new THREE.CylinderGeometry(0.07, 0.1, 6.2, 6); poleG.translate(0, 3.1, 0);
  const headG = new THREE.BoxGeometry(1.0, 0.14, 0.38); headG.translate(0.45, 6.2, 0);
  const lampItems = lamps.map(l => ({ x: l[0], y: 0, z: l[1] }));
  inst(poleG, std({ color: 0x2b2f35, metalness: 0.6, roughness: 0.5 }), lampItems);
  inst(headG, std({ color: 0xfff2c0, emissive: 0xffe9a0, emissiveIntensity: 0.5 }), lampItems);
  // إشارات مرور
  const tl = [], tlh = [];
  for (const rx of roadCenters) for (const rz of roadCenters) { tl.push({ x: rx + RW / 2 + 0.6, y: 2.6, z: rz + RW / 2 + 0.6, sx: 0.14, sy: 5.2, sz: 0.14 }); tlh.push({ x: rx + RW / 2 + 0.6, y: 5.0, z: rz + RW / 2 + 0.6, sx: 0.4, sy: 1.1, sz: 0.4, color: 0x1a1a1a }); }
  inst(UNIT, std({ color: 0x2b2f35, metalness: 0.5, roughness: 0.5 }), tl); inst(UNIT, std({ roughness: 0.6 }), tlh);

  // سيارات
  const cars = [], carCols = [0xb3262d, 0x1f4e8c, 0xd8d8d8, 0x222428, 0xc98b1c, 0x3d7a4a, 0x7c7f86, 0xf0f0f0];
  for (let tries = 0; tries < 500 && cars.length < 52; tries++) {
    const vertical = R0() < 0.5, rc = roadCenters[Math.floor(R0() * roadCenters.length)];
    const along = rnd(-LIM + 10, LIM - 10), side = (R0() < 0.5 ? -1 : 1) * 3.7;
    if (roadCenters.some(r => Math.abs(along - r) < 11)) continue;
    const x = vertical ? rc + side : along, z = vertical ? along : rc + side;
    if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 6.5)) continue;
    cars.push({ x, z, vertical, color: carCols[Math.floor(R0() * carCols.length)] });
  }
  const bodyI = [], cabI = [], skirtI = [], wheelI = [], lightI = [];
  cars.forEach(c => {
    const rot = c.vertical ? 0 : Math.PI / 2, s = Math.sin(rot), co = Math.cos(rot);
    const P2 = (ox, oz) => [c.x + s * oz + co * ox, c.z + co * oz - s * ox];
    let p = P2(0, 0); bodyI.push({ x: p[0], y: 0.72, z: p[1], ry: rot, sx: 1.9, sy: 0.62, sz: 4.3, color: c.color });
    p = P2(0, -0.25); cabI.push({ x: p[0], y: 1.24, z: p[1], ry: rot, sx: 1.65, sy: 0.55, sz: 2.2 });
    p = P2(0, 0); skirtI.push({ x: p[0], y: 0.34, z: p[1], ry: rot, sx: 1.8, sy: 0.3, sz: 3.7 });
    for (const [ox, oz] of [[0.9, 1.35], [-0.9, 1.35], [0.9, -1.35], [-0.9, -1.35]]) { p = P2(ox, oz); wheelI.push({ x: p[0], y: 0.36, z: p[1], ry: rot }); }
    for (const ox of [-0.65, 0.65]) { p = P2(ox, 2.16); lightI.push({ x: p[0], y: 0.8, z: p[1], ry: rot, sx: 0.4, sy: 0.15, sz: 0.06 }); }
    const hx = c.vertical ? 0.95 : 2.15, hz = c.vertical ? 2.15 : 0.95;
    addCollider(c.x - hx, c.x + hx, c.z - hz, c.z + hz, 1.6);
  });
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14); wg.rotateZ(Math.PI / 2);
  inst(UNIT, std({ color: 0xffffff, roughness: 0.28, metalness: 0.6 }), bodyI);
  inst(UNIT, std({ color: 0x1b242e, roughness: 0.15, metalness: 0.7 }), cabI);
  inst(UNIT, std({ color: 0x0c0c0e, roughness: 1 }), skirtI);
  inst(wg, std({ color: 0x151515, roughness: 0.9 }), wheelI);
  inst(UNIT, std({ color: 0xfff6d0, emissive: 0xffeeb0, emissiveIntensity: 0.4 }), lightI, { shadow: false });

  // أفق بعيد
  const sky = [];
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2, r = 270 + R0() * 30, w = rnd(24, 44), h = rnd(60, 150);
    const m = facadeMat(i % 2 ? 'glass' : 'plain', i % 2 ? '#5d7289' : '#9aa3ad', Math.round(w / 6.4), Math.round(h / 6.6));
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m); b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); levelGroup.add(b);
  }
  setAtmosphere({ top: 0x3a78c2, hor: 0xbcd6ee, sunPos: [40, 70, 25], sunCol: 0xfff0d2, sunInt: 2.7, hemiSky: 0xbfd9ff, hemiGround: 0x4d4a45, hemiInt: 0.9, fog: [80, 280], cloud: 0.6 });
  return { start: [0, 0], type: 'kill', spawn: { total: 14, alive: 5, brute: 0.2 }, text: 'تطهير وسط المدينة' };
}

// ======================= المرحلة 2: الميناء =======================
function buildPort() {
  facadeBase.clear(); facadeCache.clear();
  const H = 105;
  world.minX = world.minZ = -H; world.maxX = world.maxZ = H;
  const R0 = mulberry(23), rnd = (a, b) => a + R0() * (b - a);
  const ct = TX.concreteTex(40, '#9a9ca2');
  groundPlane(2 * H + 30, std({ map: ct, bumpMap: ct, bumpScale: 0.6, roughness: 0.93 }));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), std({ color: 0x1d5272, roughness: 0.12, metalness: 0.35 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.6; levelGroup.add(water);
  const quay = std({ color: 0x7c7f86, roughness: 0.95 });
  for (const [x, z, w, d] of [[0, H + 15, 2 * H + 60, 3], [0, -H - 15, 2 * H + 60, 3], [H + 15, 0, 3, 2 * H + 60], [-H - 15, 0, 3, 2 * H + 60]]) put(new THREE.BoxGeometry(w, 1, d), quay, x, -0.1, z, { shadow: false });
  groundPlane(2 * H + 30, std({ color: 0x000000, transparent: true, opacity: 0 }), -5);

  // خطوط صفراء
  const ln = std({ color: 0xe0c13a, roughness: 0.9 });
  for (let i = -3; i <= 3; i++) { put(new THREE.PlaneGeometry(0.3, 2 * H), ln, i * 30 + 15, 0.03, 0, { rx: -Math.PI / 2, shadow: false }); }

  const palette = [0xb3382c, 0x2a5da8, 0xd8a31f, 0x2f7d4a, 0xe8e8e8, 0x7a3d8f, 0xc76a1b, 0x3b3f46];
  const cItems = [];
  const cg = new THREE.BoxGeometry(1, 1, 1);
  const cmat = std({ map: TX.containerTex('#d8d8d8'), roughness: 0.55, metalness: 0.45, color: 0xffffff });
  const lanesX = [-90, -60, -30, 0, 30, 60, 90], lanesZ = [-80, -55, -30, -5, 20, 45, 70];
  for (let gx = 0; gx < lanesX.length - 1; gx++) for (let gz = 0; gz < lanesZ.length - 1; gz++) {
    const cx = (lanesX[gx] + lanesX[gx + 1]) / 2, cz = (lanesZ[gz] + lanesZ[gz + 1]) / 2;
    if (Math.abs(cx) < 20 && cz > 55) continue; // منطقة البداية
    if (R0() < 0.28) continue;
    const along = R0() < 0.5, n = 1 + Math.floor(R0() * 2), rows = 1 + Math.floor(R0() * 3), lv = 1 + Math.floor(R0() * 3);
    const cl = 12.2, cw = 2.6, ch = 2.6;
    const W = (along ? cl * n : (cw + 0.3) * rows), D = (along ? (cw + 0.3) * rows : cl * n);
    for (let a = 0; a < n; a++) for (let r = 0; r < rows; r++) for (let l = 0; l < lv; l++) {
      const ox = along ? (a - (n - 1) / 2) * cl : (r - (rows - 1) / 2) * (cw + 0.3), oz = along ? (r - (rows - 1) / 2) * (cw + 0.3) : (a - (n - 1) / 2) * cl;
      cItems.push({ x: cx + ox, y: ch / 2 + l * ch, z: cz + oz, ry: along ? 0 : Math.PI / 2, sx: cl, sy: ch, sz: cw, color: palette[Math.floor(R0() * palette.length)] });
    }
    addCollider(cx - W / 2, cx + W / 2, cz - D / 2, cz + D / 2, lv * ch);
  }
  // الصندوق ممدود على X افتراضياً
  inst(cg, cmat, cItems);

  // مستودعات
  const wmat = TX.corrugatedTex('#6d7f8f');
  for (const [x, z, w, d] of [[-70, -92, 50, 20], [10, -92, 50, 20], [75, 85, 40, 18]]) {
    const t1 = wmat.clone(); t1.needsUpdate = true; t1.repeat.set(w / 6, 1); const t2 = wmat.clone(); t2.needsUpdate = true; t2.repeat.set(d / 6, 1);
    const m1 = std({ map: t1, roughness: 0.55, metalness: 0.5 }), m2 = std({ map: t2, roughness: 0.55, metalness: 0.5 }), rf = std({ color: 0x555a60, roughness: 0.7, metalness: 0.4 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 11, d), [m2, m2, rf, rf, m1, m1]); b.position.set(x, 5.5, z); b.castShadow = b.receiveShadow = true; levelGroup.add(b);
    addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 11);
    for (let k = -1; k <= 1; k += 2) put(new THREE.BoxGeometry(8, 7, 0.3), std({ color: 0x3a3f46, roughness: 0.6, metalness: 0.5 }), x + k * 12, 3.5, z + d / 2 + 0.2);
  }
  // رافعات ضخمة
  const steel = std({ color: 0xd9a21b, roughness: 0.5, metalness: 0.6 });
  for (const cz of [-20, 40]) {
    const cx = H - 18;
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { solid(cx + lx * 14, cz + lz * 9, 1.4, 1.4, 26, steel); }
    put(new THREE.BoxGeometry(34, 2.4, 3), steel, cx, 26.5, cz - 9); put(new THREE.BoxGeometry(34, 2.4, 3), steel, cx, 26.5, cz + 9);
    put(new THREE.BoxGeometry(3, 2.4, 22), steel, cx - 14, 26.5, cz); put(new THREE.BoxGeometry(3, 2.4, 22), steel, cx + 14, 26.5, cz);
    put(new THREE.BoxGeometry(5, 4, 5), std({ color: 0x3a3f46, metalness: 0.5, roughness: 0.5 }), cx, 28.5, cz);
    put(new THREE.BoxGeometry(70, 1.6, 1.6), steel, cx + 20, 30, cz);
  }
  // مستلزمات
  const crateMat = std({ color: 0x8a6a40, roughness: 0.85 }), barrelMat = std({ color: 0x2c4a7a, roughness: 0.5, metalness: 0.5 });
  const bar = std({ color: 0xb8b9bd, roughness: 0.9 });
  for (let i = 0; i < 36; i++) {
    const x = rnd(-H + 8, H - 8), z = rnd(-H + 8, H - 8); if (blocked(x, z, 2) || (Math.abs(x) < 10 && z > 60)) continue;
    const k = R0(); if (k < 0.45) solid(x, z, 1.6, 1.6, 1.6, crateMat, { ry: R0() * 3 });
    else if (k < 0.7) { put(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 12), barrelMat, x, 0.55, z); addCollider(x - 0.45, x + 0.45, z - 0.45, z + 0.45, 1.1); }
    else solid(x, z, 4.2, 0.9, 1.1, bar, { ry: 0 });
  }
  // أعمدة إنارة عالية
  const mast = std({ color: 0x33373d, metalness: 0.6, roughness: 0.5 });
  for (const [x, z] of [[-45, -45], [45, -45], [-45, 30], [45, 30], [0, 0], [-90, 90], [90, -90]]) { put(new THREE.CylinderGeometry(0.15, 0.22, 14, 6), mast, x, 7, z); put(new THREE.BoxGeometry(2.2, 0.3, 1), std({ color: 0xfff2c0, emissive: 0xffe0a0, emissiveIntensity: 0.6 }), x, 14, z); }

  // أهداف: براميل متفجرة
  const targets = [];
  const barrelRed = std({ color: 0xb3201a, roughness: 0.45, metalness: 0.5 }), band = std({ color: 0xf0e2c0, roughness: 0.6 });
  const cands = [[-60, -40], [55, -60], [-70, 40], [70, 0], [0, -40], [-30, 70], [40, 40], [-95, -90]];
  for (const [px, pz] of cands) {
    if (targets.length >= 4) break;
    let x = px, z = pz, ok = false;
    for (let t = 0; t < 60 && !ok; t++) { if (!blocked(x, z, 3)) ok = true; else { x = px + rnd(-14, 14); z = pz + rnd(-14, 14); } }
    if (!ok) continue;
    const grp = new THREE.Group(); grp.position.set(x, 0, z);
    for (const [bx, bz, by] of [[-0.5, 0, 0], [0.5, 0, 0], [0, 0.9, 0], [0, -0.9, 0], [0, 0, 1.1]]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 14), barrelRed); b.position.set(bx, 0.55 + by, bz); b.castShadow = true; grp.add(b);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 14), band); r.position.set(bx, 0.55 + by, bz); grp.add(r);
    }
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 40, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    beacon.position.y = 20; grp.add(beacon);
    levelGroup.add(grp); addCollider(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 0.5);
    targets.push({ x, z, hp: 90, dead: false, group: grp, r: 1.3, y: 0.9 });
  }
  setAtmosphere({ top: 0x4673ad, hor: 0xf1c9a0, sunPos: [-70, 40, 35], sunCol: 0xffc88a, sunInt: 2.9, hemiSky: 0xd6c0a6, hemiGround: 0x453f38, hemiInt: 0.85, fog: [70, 240], cloud: 0.5, exposure: 1.0 });
  return { start: [0, 90], type: 'targets', targets, spawn: { total: 999, alive: 5, brute: 0.3 }, text: 'دمّر الشحنات المتفجرة' };
}

// ======================= المرحلة 3: قاعدة العدو =======================
function buildBase() {
  facadeBase.clear(); facadeCache.clear();
  const H = 100;
  world.minX = world.minZ = -H; world.maxX = world.maxZ = H;
  const R0 = mulberry(31), rnd = (a, b) => a + R0() * (b - a);
  const dt = TX.dirtTex(60);
  groundPlane(900, std({ map: dt, bumpMap: dt, bumpScale: 0.5, roughness: 1 }));
  const conc = TX.concreteTex(8, '#8a8d93');
  const concMat = std({ map: conc, roughness: 0.9 });
  const olive = TX.camoTex(1);
  // ساحات إسمنتية
  for (const [x, z, w, d] of [[0, -20, 70, 50], [-55, 40, 50, 40], [60, 45, 50, 40]]) put(new THREE.PlaneGeometry(w, d), std({ map: (() => { const t = TX.concreteTex(w / 10, '#7d8087'); return t; })(), roughness: 0.95 }), x, 0.03, z, { rx: -Math.PI / 2, shadow: false });
  // سور
  const wallH = 5, wt = 2;
  const wmat = std({ map: (() => { const t = TX.concreteTex(20, '#9b9ea4'); t.repeat.set(30, 1); return t; })(), roughness: 0.9 });
  for (const [x, z, w, d] of [[0, -H + 1, 2 * H, wt], [-H + 1, 0, wt, 2 * H], [H - 1, 0, wt, 2 * H], [-55, H - 1, 90, wt], [55, H - 1, 90, wt]]) solid(x, z, w, d, wallH, wmat);
  // أبراج مراقبة
  const wood = std({ color: 0x5b4630, roughness: 0.9 }), dark = std({ color: 0x2f3a2a, roughness: 0.8 });
  for (const [x, z] of [[-90, -90], [90, -90], [-90, 90], [90, 90], [0, -90]]) {
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(new THREE.BoxGeometry(0.5, 12, 0.5), wood, x + lx * 2, 6, z + lz * 2);
    put(new THREE.BoxGeometry(6.4, 3.2, 6.4), dark, x, 13.4, z); put(new THREE.BoxGeometry(7.4, 0.4, 7.4), wood, x, 15.2, z); addCollider(x - 3, x + 3, z - 3, z + 3, 12);
  }
  // مباني
  function hut(x, z, w, d, h, mat) {
    const t1 = (mat.map || null);
    solid(x, z, w, d, h, mat); put(new THREE.BoxGeometry(w + 0.6, 0.4, d + 0.6), std({ color: 0x4a4e44, roughness: 0.9 }), x, h + 0.2, z);
    for (let k = 0; k < Math.floor(w / 8); k++) put(new THREE.BoxGeometry(2, 3, 0.2), std({ color: 0x1b1f22, roughness: 0.5 }), x - w / 2 + 5 + k * 8, 2.2, z + d / 2 + 0.11);
  }
  const bm = std({ map: (() => { const t = TX.concreteTex(4, '#6c7560'); return t; })(), roughness: 0.9 });
  hut(0, -40, 44, 26, 14, concMat);
  put(new THREE.BoxGeometry(8, 8, 8), std({ color: 0x3c4046, roughness: 0.7, metalness: 0.4 }), 0, 18, -40); // برج على السطح
  for (const [x, z, w, d] of [[-60, -20, 30, 11], [60, -20, 30, 11], [-60, 5, 30, 11], [60, 5, 30, 11]]) hut(x, z, w, d, 6, bm);
  hut(-60, 40, 24, 14, 8, bm); hut(70, 50, 22, 12, 7, bm);
  // خزانات وقود
  const tank = std({ color: 0xb8b8b0, roughness: 0.45, metalness: 0.6 });
  for (const [x, z] of [[30, 70], [42, 70], [54, 70]]) { put(new THREE.CylinderGeometry(5, 5, 8, 20), tank, x, 4, z); addCollider(x - 5, x + 5, z - 5, z + 5, 8); }
  // مهبط مروحية
  put(new THREE.CircleGeometry(12, 32), std({ color: 0x404348, roughness: 0.9 }), 0, 0.05, 60, { rx: -Math.PI / 2, shadow: false });
  put(new THREE.RingGeometry(9, 10, 32), std({ color: 0xe6e6e6, roughness: 0.9 }), 0, 0.06, 60, { rx: -Math.PI / 2, shadow: false });
  // شاحنات
  const truckM = std({ map: olive, roughness: 0.8 });
  for (const [x, z, r] of [[-25, 20, 0], [25, 25, 0.4], [-30, -70, 1.57], [35, -70, 1.57], [-85, -30, 1.57]]) {
    const w = r > 1 ? 9 : 4.5, d = r > 1 ? 4.5 : 9;
    put(new THREE.BoxGeometry(2.6, 2.6, 3), dark, x + (r > 1 ? 3 : 0), 1.9, z + (r > 1 ? 0 : -3));
    solid(x + (r > 1 ? -1 : 0), z + (r > 1 ? 0 : 1), r > 1 ? 6 : 3.2, r > 1 ? 3.2 : 6, 2.8, truckM, { y0: 0.6 });
  }
  // أكياس رمل
  const sand = std({ color: 0x9b8a62, roughness: 1 });
  for (let i = 0; i < 26; i++) {
    const x = rnd(-85, 85), z = rnd(-85, 85); if (blocked(x, z, 3) || (Math.abs(x) < 8 && z > 70)) continue;
    const a = R0() < 0.5; solid(x, z, a ? 5 : 1.2, a ? 1.2 : 5, 1.1, sand);
  }
  // براميل وصناديق
  const crate = std({ color: 0x4c5a3a, roughness: 0.85 }), drum = std({ color: 0x3a4a30, roughness: 0.5, metalness: 0.5 });
  for (let i = 0; i < 34; i++) {
    const x = rnd(-90, 90), z = rnd(-90, 90); if (blocked(x, z, 2) || (Math.abs(x) < 8 && z > 70)) continue;
    if (R0() < 0.5) solid(x, z, 1.8, 1.8, 1.8, crate, { ry: R0() * 3 }); else { put(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 12), drum, x, 0.55, z); addCollider(x - 0.45, x + 0.45, z - 0.45, z + 0.45, 1.1); }
  }
  // خيام
  const tent = std({ color: 0x66704a, roughness: 1 });
  for (const [x, z] of [[-30, 60], [-18, 66], [20, -75]]) { const t = put(new THREE.ConeGeometry(4.5, 3.4, 4), tent, x, 1.7, z, { ry: Math.PI / 4 }); addCollider(x - 3.2, x + 3.2, z - 3.2, z + 3.2, 2.2); }
  // أشجار خارج السور
  const treeMat = std({ color: 0x2f5a2c, roughness: 1, flatShading: true });
  for (let i = 0; i < 70; i++) {
    const a = R0() * Math.PI * 2, r = rnd(112, 190), x = Math.cos(a) * r, z = Math.sin(a) * r;
    put(new THREE.CylinderGeometry(0.4, 0.55, 5, 6), std({ color: 0x4a3626, roughness: 1 }), x, 2.5, z);
    put(new THREE.ConeGeometry(3.4, 11, 7), treeMat, x, 10, z);
  }
  setAtmosphere({ top: 0x25345e, hor: 0xee8a54, sunPos: [60, 17, -45], sunCol: 0xff9a58, sunInt: 2.4, hemiSky: 0x8a7ca0, hemiGround: 0x3a2f2a, hemiInt: 0.75, fog: [60, 210], cloud: 0.75, exposure: 1.0 });
  return { start: [0, 85], type: 'kill', spawn: { total: 18, alive: 6, brute: 0.3, boss: true }, text: 'اقتحام القاعدة' };
}

export const LEVELS = [
  { name: 'وسط المدينة', brief: 'عصابة مسلّحة سيطرت على شوارع وسط المدينة. تحرك بين المباني والسيارات واستخدمها كغطاء، وأزل المسلّحين.', build: buildCity },
  { name: 'الميناء', brief: 'العدو يخزّن شحنات متفجرة بين حاويات الميناء. دمّرها بإطلاق النار عليها (وانتبه من الانفجار)، والحرّاس بيعودوا باستمرار.', build: buildPort },
  { name: 'قاعدة العدو', brief: 'اقتحم القاعدة عند الغروب. أبراج وحرّاس وعناصر مدرّعة، وفي النهاية يظهر زعيم العصابة. أزلهم جميعاً.', build: buildBase }
];
