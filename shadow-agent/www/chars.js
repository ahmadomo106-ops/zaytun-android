import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// الجندي الحقيقي (glb متحرك). إذا فشل التحميل نرجع للشخصية المبنية بالكود.
let SOLDIER = null;
try { SOLDIER = await new GLTFLoader().loadAsync('./assets/soldier.glb'); } catch (e) { console.warn('soldier.glb failed', e); }

import { clamp } from './core.js';
import { radialTex } from './textures.js';

// ---------------- مواد وهندسة مشتركة ----------------
const metal = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.38, metalness: 0.85 });
const metalLight = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.35, metalness: 0.9 });
const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.6, metalness: 0.0 });
const polymer = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.7, metalness: 0.1 });
const flashTex = radialTex();
const flashMat = new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffd9a0 });

const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());

function gadd(g, mat, geometry, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geometry, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
}
const bx = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cy = (r, l, s = 10) => geo(`c${r},${l},${s}`, () => new THREE.CylinderGeometry(r, r, l, s));

// ---------------- الأسلحة ----------------
// المحور +Z = اتجاه الماسورة، نقطة الأصل = قبضة اليد اليمنى
export const WEAPONS = {
  pistol: { name: 'مسدس', dmg: 30, rate: 0.26, mag: 12, reserve: 72, spread: 0.004, pellets: 1, kick: 0.5, vol: 0.4 },
  rifle: { name: 'بندقية', dmg: 22, rate: 0.1, mag: 30, reserve: 150, spread: 0.01, pellets: 1, kick: 0.35, vol: 0.55 },
  shotgun: { name: 'شوتغن', dmg: 13, rate: 0.85, mag: 6, reserve: 30, spread: 0.055, pellets: 8, kick: 1.3, vol: 0.8 },
  bar: { name: 'عتلة', melee: true }
};
export function makeWeapon(kind) {
  const g = new THREE.Group();
  let muzzleZ = 0.8, muzzleY = 0.06, gripL = new THREE.Vector3(0, 0, 0.3);
  let pose = { aim: [-0.2, 1.38, 0.15, 0], ready: [-0.26, 1.12, 0.2, 0.85] };
  if (kind === 'rifle') {
    gadd(g, metal, bx(0.05, 0.08, 0.42), 0, 0.06, 0.12);
    gadd(g, metalLight, bx(0.052, 0.02, 0.4), 0, 0.105, 0.12);
    gadd(g, wood, bx(0.056, 0.062, 0.26), 0, 0.045, 0.43);
    gadd(g, metal, cy(0.011, 0.3), 0, 0.06, 0.7, Math.PI / 2);
    gadd(g, metal, cy(0.008, 0.24), 0, 0.105, 0.5, Math.PI / 2);
    gadd(g, metal, bx(0.012, 0.045, 0.012), 0, 0.105, 0.82);
    gadd(g, metal, cy(0.016, 0.07), 0, 0.06, 0.87, Math.PI / 2);
    gadd(g, metal, bx(0.035, 0.022, 0.045), 0, 0.12, 0.2);
    gadd(g, wood, bx(0.046, 0.1, 0.28), 0, 0.035, -0.26, -0.08);
    gadd(g, metal, bx(0.05, 0.11, 0.015), 0, 0.03, -0.4, -0.08);
    gadd(g, polymer, bx(0.04, 0.115, 0.05), 0, -0.03, -0.01, 0.35);
    gadd(g, metal, bx(0.042, 0.15, 0.07), 0, -0.085, 0.2, -0.25);
    gadd(g, metal, bx(0.042, 0.1, 0.07), 0, -0.19, 0.24, -0.45);
    muzzleZ = 0.9; muzzleY = 0.06; gripL = new THREE.Vector3(0, 0.0, 0.26);
    pose = { aim: [-0.2, 1.4, 0.16, 0], ready: [-0.26, 1.13, 0.2, 0.8] };
  } else if (kind === 'pistol') {
    gadd(g, metalLight, bx(0.034, 0.042, 0.2), 0, 0.055, 0.075);
    gadd(g, metal, bx(0.03, 0.03, 0.15), 0, 0.02, 0.06);
    gadd(g, polymer, bx(0.033, 0.12, 0.048), 0, -0.04, -0.015, 0.18);
    gadd(g, metal, bx(0.02, 0.02, 0.05), 0, -0.01, 0.07);
    gadd(g, metal, bx(0.008, 0.012, 0.012), 0, 0.084, 0.17);
    gadd(g, metal, bx(0.02, 0.012, 0.012), 0, 0.084, -0.01);
    muzzleZ = 0.185; muzzleY = 0.055; gripL = new THREE.Vector3(0.012, -0.03, 0.03);
    pose = { aim: [-0.16, 1.42, 0.34, 0], ready: [-0.24, 1.15, 0.28, 0.9] };
  } else if (kind === 'shotgun') {
    gadd(g, metal, bx(0.05, 0.075, 0.32), 0, 0.06, 0.1);
    gadd(g, metal, cy(0.017, 0.62), 0, 0.07, 0.62, Math.PI / 2);
    gadd(g, metal, cy(0.014, 0.5), 0, 0.03, 0.55, Math.PI / 2);
    gadd(g, wood, bx(0.058, 0.055, 0.22), 0, 0.02, 0.36);
    gadd(g, metalLight, cy(0.02, 0.03), 0, 0.07, 0.93, Math.PI / 2);
    gadd(g, wood, bx(0.05, 0.1, 0.3), 0, 0.02, -0.26, -0.1);
    gadd(g, polymer, bx(0.045, 0.01, 0.06), 0, -0.01, -0.01);
    gadd(g, polymer, bx(0.038, 0.11, 0.05), 0, -0.03, -0.02, 0.3);
    gadd(g, metal, bx(0.01, 0.02, 0.01), 0, 0.12, 0.92);
    muzzleZ = 0.96; muzzleY = 0.07; gripL = new THREE.Vector3(0, 0.0, 0.26);
    pose = { aim: [-0.2, 1.4, 0.16, 0], ready: [-0.26, 1.13, 0.2, 0.8] };
  } else { // عتلة
    gadd(g, metal, cy(0.016, 0.8), 0, 0, 0.35, Math.PI / 2);
    gadd(g, metal, cy(0.016, 0.16), 0, 0.0, 0.73, 0.6);
    gadd(g, metalLight, bx(0.03, 0.02, 0.04), 0, 0, 0.78);
    muzzleZ = 0.2; muzzleY = 0; gripL = new THREE.Vector3(0, 0, 0.25);
    pose = { aim: [-0.2, 1.22, 0.3, 0.2], ready: [-0.2, 1.1, 0.25, 0.5] };
  }
  const WS = 1.25; gripL.multiplyScalar(WS); g.scale.setScalar(WS);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, muzzleY, muzzleZ); g.add(muzzle);
  const fl = new THREE.Sprite(flashMat); fl.scale.set(0.55, 0.55, 1); fl.visible = false; muzzle.add(fl);
  return { g, kind, muzzle, flash: fl, gripL, pose, melee: kind === 'bar' };
}

// ---------------- IK لذراع بعظمتين ----------------
const DOWN = new THREE.Vector3(0, -1, 0);
const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), t4 = new THREE.Vector3();
const tq = new THREE.Quaternion();
function solveArm(arm, shoulder, target, pole) {
  t1.copy(target).sub(shoulder);
  let dist = t1.length();
  const maxD = arm.L1 + arm.L2 - 0.004;
  if (dist > maxD) { t1.multiplyScalar(maxD / dist); dist = maxD; }
  if (dist < 0.1) { t1.setLength(0.1); dist = 0.1; }
  t2.copy(t1).normalize(); // dir
  const a = Math.acos(clamp((arm.L1 * arm.L1 + dist * dist - arm.L2 * arm.L2) / (2 * arm.L1 * dist), -1, 1));
  t3.copy(pole); t3.addScaledVector(t2, -t3.dot(t2)).normalize();
  t4.copy(shoulder).addScaledVector(t2, Math.cos(a) * arm.L1).addScaledVector(t3, Math.sin(a) * arm.L1); // elbow
  t3.copy(t4).sub(shoulder).normalize();
  arm.up.quaternion.setFromUnitVectors(DOWN, t3);
  t1.copy(shoulder).add(t1); // clamped target
  t3.copy(t1).sub(t4).normalize();
  tq.copy(arm.up.quaternion).invert();
  t3.applyQuaternion(tq);
  arm.fore.quaternion.setFromUnitVectors(DOWN, t3);
}

// ---------------- الإنسان ----------------
const SH_R = new THREE.Vector3(-0.22, 1.43, 0), SH_L = new THREE.Vector3(0.22, 1.43, 0);
const POLE_R = new THREE.Vector3(-0.6, -1, -0.5), POLE_L = new THREE.Vector3(0.6, -1, -0.5);
const tgtR = new THREE.Vector3(), tgtL = new THREE.Vector3(), tmpP = new THREE.Vector3();

export function makeHuman(o) {
  if (SOLDIER) return makeGLBHuman(o);
  return makeProcHuman(o);
}

const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _D = new THREE.Vector3(), _E = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion();
function aimBone(bone, from, to) {
  _q.setFromUnitVectors(from, to);
  bone.parent.getWorldQuaternion(_pq); bone.getWorldQuaternion(_wq);
  _wq.premultiply(_q);
  bone.quaternion.copy(_pq.invert().multiply(_wq));
  bone.updateMatrixWorld(true);
}
// حلّ IK لذراع بعظمتين (يشتغل بغض النظر عن محاور العظام)
function ikArm(arm, target, poleDir) {
  const { up, fore, hand } = arm;
  up.getWorldPosition(_A); fore.getWorldPosition(_B); hand.getWorldPosition(_C);
  const l1 = _A.distanceTo(_B), l2 = _B.distanceTo(_C);
  const dir = _D.copy(target).sub(_A); const dist = Math.min(Math.max(dir.length(), 0.08), l1 + l2 - 0.002); dir.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), hh = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pole = _E.copy(poleDir).addScaledVector(dir, -poleDir.dot(dir)).normalize();
  const elbow = new THREE.Vector3().copy(_A).addScaledVector(dir, a).addScaledVector(pole, hh);
  aimBone(up, _B.clone().sub(_A).normalize(), elbow.clone().sub(_A).normalize());
  fore.getWorldPosition(_B); hand.getWorldPosition(_C);
  aimBone(fore, _C.clone().sub(_B).normalize(), target.clone().sub(_B).normalize());
}
function findBone(root, re) { let r = null; root.traverse(o => { if (!r && o.isBone && re.test(o.name)) r = o; }); return r; }

function makeGLBHuman(o) {
  const g = new THREE.Group();
  const model = SkeletonUtils.clone(SOLDIER.scene);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sc = 1.82 / Math.max(0.5, box.max.y - box.min.y);
  model.scale.multiplyScalar(sc); model.position.y = -box.min.y * sc;
  g.add(model);
  const tint = new THREE.Color(o.tint != null ? o.tint : (o.shirt != null ? o.shirt : 0xffffff));
  const mats = [];
  model.traverse(m => {
    if (m.isMesh) {
      m.castShadow = true; m.frustumCulled = false;
      m.material = m.material.clone(); m.material.color.copy(new THREE.Color(0xffffff).lerp(tint, o.tintAmt == null ? 0.55 : o.tintAmt));
      m.material.roughness = 0.8; m.material.metalness = 0;
      mats.push(m.material);
    }
  });
  const mixer = new THREE.AnimationMixer(model);
  const act = {};
  for (const c of SOLDIER.animations) { if (/idle|walk|run/i.test(c.name)) { const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); act[c.name.toLowerCase()] = a; } }
  if (act.idle) act.idle.setEffectiveWeight(1);
  mixer.update(0);
  const mk = (side) => ({ up: findBone(model, new RegExp(side + 'Arm$')), fore: findBone(model, new RegExp(side + 'ForeArm$')), hand: findBone(model, new RegExp(side + 'Hand$')) });
  const armR = mk('Right'), armL = mk('Left');
  const wg = new THREE.Group(); g.add(wg);
  g.scale.setScalar(o.scale || 1);
  return { g, mats, glb: { mixer, act }, armR, armL, wg, weapon: null, phase: Math.random() * 6, aim: 0, recoil: 0, flashT: 0, hitT: 0, swing: 0, scale: o.scale || 1 };
}

function makeProcHuman(o) {
  const g = new THREE.Group();
  const mats = [];
  const M = (c, r = 0.85, me = 0) => { const x = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: me }); mats.push(x); return x; };
  const mShirt = M(o.shirt), mPants = M(o.pants || o.shirt), mSkin = M(o.skin, 0.7), mHair = M(o.hair, 0.9);
  const mBoot = M(0x121212, 0.7), mGlove = M(o.glove == null ? 0x1a1a1a : o.glove, 0.8), mVest = M(o.vest || 0x333333, 0.9);
  const add = (geom, mat, x, y, z, par, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; (par || g).add(m); return m; };

  add(geo('hips', () => new THREE.BoxGeometry(0.34, 0.2, 0.22)), mPants, 0, 0.96, 0);
  add(geo('belt', () => new THREE.BoxGeometry(0.355, 0.045, 0.235)), M(0x1a1612, 0.6), 0, 1.06, 0);
  add(geo('abd', () => new THREE.CylinderGeometry(0.15, 0.165, 0.22, 12)), mShirt, 0, 1.17, 0, null, 1.1, 1, 0.8);
  add(geo('chest', () => new THREE.CapsuleGeometry(0.17, 0.18, 4, 12)), mShirt, 0, 1.36, 0, null, 1.28, 1, 0.82);
  add(geo('sh', () => new THREE.SphereGeometry(0.078, 10, 8)), mShirt, 0.22, 1.44, 0);
  add(geo('sh', () => new THREE.SphereGeometry(0.078, 10, 8)), mShirt, -0.22, 1.44, 0);
  add(geo('neck', () => new THREE.CylinderGeometry(0.048, 0.056, 0.1, 8)), mSkin, 0, 1.58, 0);
  add(geo('head', () => new THREE.SphereGeometry(0.108, 18, 14)), mSkin, 0, 1.7, 0.005, null, 0.95, 1.2, 1.02);
  add(geo('nose', () => new THREE.BoxGeometry(0.02, 0.035, 0.03)), mSkin, 0, 1.68, 0.108);
  add(geo('ear', () => new THREE.SphereGeometry(0.02, 6, 6)), mSkin, 0.1, 1.7, 0); add(geo('ear', () => new THREE.SphereGeometry(0.02, 6, 6)), mSkin, -0.1, 1.7, 0);
  const dark = M(0x0a0a0a, 0.3, 0.2);
  if (o.glasses) {
    add(geo('gl', () => new THREE.BoxGeometry(0.19, 0.04, 0.03)), dark, 0, 1.715, 0.095);
  } else if (o.mask) {
    add(geo('mask', () => new THREE.SphereGeometry(0.114, 16, 12, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72)), M(o.mask, 0.95), 0, 1.7, 0.005, null, 0.95, 1.2, 1.02);
    add(geo('slit', () => new THREE.BoxGeometry(0.15, 0.032, 0.02)), mSkin, 0, 1.72, 0.1);
    add(geo('eye', () => new THREE.BoxGeometry(0.035, 0.012, 0.01)), dark, 0.035, 1.725, 0.112); add(geo('eye', () => new THREE.BoxGeometry(0.035, 0.012, 0.01)), dark, -0.035, 1.725, 0.112);
  } else {
    add(geo('eye', () => new THREE.BoxGeometry(0.035, 0.012, 0.01)), dark, 0.037, 1.715, 0.106); add(geo('eye', () => new THREE.BoxGeometry(0.035, 0.012, 0.01)), dark, -0.037, 1.715, 0.106);
    add(geo('brow', () => new THREE.BoxGeometry(0.045, 0.01, 0.01)), mHair, 0.037, 1.737, 0.106); add(geo('brow', () => new THREE.BoxGeometry(0.045, 0.01, 0.01)), mHair, -0.037, 1.737, 0.106);
  }
  if (o.helmet) {
    const hm = M(o.helmet, 0.6, 0.2);
    add(geo('hel', () => new THREE.SphereGeometry(0.128, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), hm, 0, 1.73, 0, null, 1, 1.05, 1.05);
    add(geo('brim', () => new THREE.CylinderGeometry(0.135, 0.14, 0.02, 14)), hm, 0, 1.745, 0.01);
  } else {
    add(geo('hair', () => new THREE.SphereGeometry(0.114, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), mHair, 0, 1.725, -0.005, null, 0.97, 1.15, 1.05);
  }
  if (o.vest) {
    add(geo('vest', () => new THREE.BoxGeometry(0.44, 0.36, 0.27)), mVest, 0, 1.33, 0);
    for (let i = -1; i <= 1; i++) add(geo('pouch', () => new THREE.BoxGeometry(0.095, 0.11, 0.05)), M(0x2b2f27, 0.9), i * 0.12, 1.22, 0.15);
  }
  if (o.tie) {
    add(geo('collar', () => new THREE.BoxGeometry(0.13, 0.04, 0.02)), M(0xf0f0f0), 0, 1.52, 0.1);
    add(geo('tie', () => new THREE.BoxGeometry(0.04, 0.24, 0.012)), M(0xb8222e, 0.6), 0, 1.36, 0.14);
  }
  if (o.pack) add(geo('pack', () => new THREE.BoxGeometry(0.3, 0.36, 0.14)), M(o.pack, 0.9), 0, 1.3, -0.2);

  // ذراعان
  const mkArm = (side) => {
    const up = new THREE.Group(); up.position.set(side * 0.22, 1.43, 0); g.add(up);
    add(geo('ua', () => new THREE.CapsuleGeometry(0.05, 0.21, 4, 8)), mShirt, 0, -0.155, 0, up);
    const fore = new THREE.Group(); fore.position.set(0, -0.31, 0); up.add(fore);
    add(geo('fa', () => new THREE.CapsuleGeometry(0.043, 0.2, 4, 8)), mShirt, 0, -0.145, 0, fore);
    add(geo('hand', () => new THREE.SphereGeometry(0.05, 10, 8)), mGlove, 0, -0.3, 0, fore);
    return { up, fore, L1: 0.31, L2: 0.3 };
  };
  const armR = mkArm(-1), armL = mkArm(1);
  // ساقان
  const mkLeg = (side) => {
    const th = new THREE.Group(); th.position.set(side * 0.1, 0.95, 0); g.add(th);
    add(geo('th', () => new THREE.CapsuleGeometry(0.085, 0.26, 4, 8)), mPants, 0, -0.215, 0, th);
    const sh = new THREE.Group(); sh.position.set(0, -0.43, 0); th.add(sh);
    add(geo('sh2', () => new THREE.CapsuleGeometry(0.065, 0.26, 4, 8)), mPants, 0, -0.2, 0, sh);
    add(geo('boot', () => new THREE.BoxGeometry(0.115, 0.1, 0.27)), mBoot, 0, -0.42, 0.045, sh);
    return { th, sh };
  };
  const legs = [mkLeg(1), mkLeg(-1)];

  const wg = new THREE.Group(); g.add(wg);
  g.scale.setScalar(o.scale || 1);
  return { g, mats, armR, armL, legs, wg, weapon: null, phase: Math.random() * 6, aim: 0, recoil: 0, flashT: 0, hitT: 0, swing: 0, scale: o.scale || 1 };
}

export function equip(h, kind) {
  if (h.weapon) { h.wg.remove(h.weapon.g); }
  h.weapon = makeWeapon(kind);
  h.wg.add(h.weapon.g);
  h.kind = kind;
}

export function flashMuzzle(h) { if (h.weapon) { h.flashT = 0.05; h.weapon.flash.visible = true; h.weapon.flash.material.rotation = Math.random() * 6; h.recoil = 1; } }

export function updateHuman(h, dt, speed, aimWant) {
  h.phase += dt * speed * 1.6;
  const amp = Math.min(1, speed / 3.5), s = Math.sin(h.phase), c = Math.cos(h.phase);
  if (h.glb) {
    const A = h.glb.act, mv = Math.min(1, speed / 1.2), rn = Math.min(1, Math.max(0, (speed - 3) / 2.5));
    if (A.idle) A.idle.setEffectiveWeight(1 - mv);
    if (A.walk) A.walk.setEffectiveWeight(mv * (1 - rn));
    if (A.run) A.run.setEffectiveWeight(mv * rn);
    const ts = Math.min(1.6, Math.max(0.7, speed / 2.4)); if (A.walk) A.walk.setEffectiveTimeScale(ts); if (A.run) A.run.setEffectiveTimeScale(Math.max(0.8, speed / 4.5));
    h.glb.mixer.update(dt);
  } else {
  h.legs[0].th.rotation.x = -0.62 * s * amp; h.legs[0].sh.rotation.x = amp * (0.12 + 0.95 * Math.max(0, c));
  h.legs[1].th.rotation.x = 0.62 * s * amp; h.legs[1].sh.rotation.x = amp * (0.12 + 0.95 * Math.max(0, -c));
  }
  h.aim += (aimWant - h.aim) * Math.min(1, dt * 9);
  const w = h.weapon;
  if (w) {
    const a = w.pose.aim, r = w.pose.ready, k = h.aim;
    let px = r[0] + (a[0] - r[0]) * k, py = r[1] + (a[1] - r[1]) * k, pz = r[2] + (a[2] - r[2]) * k, rx = r[3] + (a[3] - r[3]) * k;
    py += Math.sin(h.phase * 2) * 0.014 * amp * (1 - k * 0.6);
    pz -= h.recoil * 0.07; rx -= h.recoil * 0.1;
    h.recoil = Math.max(0, h.recoil - dt * 9);
    if (h.swing > 0) { // ضربة قريبة
      h.swing -= dt; const u = 1 - Math.max(0, h.swing) / 0.3;
      px = -0.12; py = 1.45 - u * 0.5; pz = 0.18 + u * 0.28; rx = -1.9 + u * 3.1;
    }
    h.wg.position.set(px, py, pz); h.wg.rotation.set(rx, 0, 0);
    h.wg.updateMatrix();
    tgtR.set(px, py, pz);
    const gl = w.gripL, sn = Math.sin(rx), cs = Math.cos(rx);
    tgtL.set(px + gl.x, py + gl.y * cs - gl.z * sn, pz + gl.y * sn + gl.z * cs);
    if (w.melee && h.swing <= 0) { tgtL.set(0.25, 1.05 + Math.sin(h.phase) * 0.04 * amp, 0.06 - Math.sin(h.phase) * 0.12 * amp); }
    if (h.glb) {
      h.g.updateMatrixWorld(true);
      const sc = h.scale;
      const pr = tmpP.copy(POLE_R).applyQuaternion(h.g.quaternion), pl = new THREE.Vector3().copy(POLE_L).applyQuaternion(h.g.quaternion);
      ikArm(h.armR, h.g.localToWorld(tgtR.clone().multiplyScalar(1)), pr);
      ikArm(h.armL, h.g.localToWorld(tgtL.clone().multiplyScalar(1)), pl);
    } else {
      solveArm(h.armR, SH_R, tgtR, POLE_R);
      solveArm(h.armL, SH_L, tgtL, POLE_L);
    }
    if (h.flashT > 0) { h.flashT -= dt; if (h.flashT <= 0) w.flash.visible = false; }
  }
  if (h.hitT > 0) { h.hitT -= dt; const on = h.hitT > 0; for (const m of h.mats) { m.emissive.setHex(on ? 0xff2200 : 0x000000); m.emissiveIntensity = on ? 0.7 : 0; } }
  h.g.position.y = (h.baseY || 0) + (h.glb ? 0 : Math.abs(Math.sin(h.phase)) * 0.03 * amp + Math.sin(performance.now() / 900 + h.phase) * 0.004);
}
