import { THREE, $, clamp, rand, angDiff, scene, camera, renderer, quality, resize, resolveCircle, blocked, rayBox, raySphere, blockedRay, colliders, world, clearLevel, updateSky, sun, sunOffset, muzzleLight } from './core.js';
import { LEVELS } from './levels.js';
import { WEAPONS, makeHuman, equip, updateHuman, flashMuzzle } from './chars.js';

// ---------------- الحالة ----------------
let state = 'menu', lvl = 0, L = null, loadedLvl = -1, time = 0;
let maxLvl = 0; try { maxLvl = +localStorage.getItem('shadow3d_max') || 0; } catch (e) { }
const enemies = [], pickups = [];
let targets = [], spawned = 0, kills = 0, spawnT = 0, destroyed = 0;
const WORDER = ['rifle', 'pistol', 'shotgun'];
const player = { x: 0, z: 0, yaw: 0, hp: 100, reloadT: 0, fireCd: 0, aimT: 0, meleeCd: 0, speed: 0, cur: 0, w: null };
function resetWeapons() { player.w = { pistol: { mag: 12, reserve: 60 }, rifle: { mag: 30, reserve: 150 }, shotgun: { mag: 6, reserve: 30 } }; player.cur = 0; }
resetWeapons();
const pHuman = makeHuman({ shirt: 0x1b1e24, pants: 0x1b1e24, skin: 0xd2a782, hair: 0x2a1c12, glasses: true, tie: true, glove: 0x111111 });
equip(pHuman, 'rifle'); scene.add(pHuman.g);
const curW = () => WORDER[player.cur];

let camYaw = 0, camPitch = 0.16, camKick = 0, lookDX = 0, lookDY = 0, shake = 0;
const keys = {}, joy = { x: 0, y: 0 };
let fireHeld = false;

// ---------------- الأعداء ----------------
const OUT = [
  { shirt: 0x4a5238, pants: 0x3a3f30, skin: 0xc79a77, hair: 0x1a1410, vest: 0x2f3a2c, helmet: 0x3b4430 },
  { shirt: 0x59503f, pants: 0x2a2f38, skin: 0xb8896a, hair: 0x111111, vest: 0x30343a, mask: 0x1a1a1a },
  { shirt: 0x3a4048, pants: 0x23262c, skin: 0xd0a380, hair: 0x3a2a1a, vest: 0x44403a, helmet: 0x2d3138 },
  { shirt: 0x6b3b30, pants: 0x2b2b30, skin: 0xa87b5c, hair: 0x0e0e0e, mask: 0x2a1f1a }
];
const TYPES = {
  thug: { hp: 60, speed: 3.3, range: 15, ranged: true, dmg: 7, rate: 0.95, weapon: 'pistol', scale: 1, vol: 0.3 },
  rifleman: { hp: 70, speed: 3.0, range: 22, ranged: true, dmg: 5, rate: 0.2, burst: 4, weapon: 'rifle', scale: 1, vol: 0.32 },
  brute: { hp: 140, speed: 4.9, range: 1.8, ranged: false, dmg: 15, rate: 0.9, weapon: 'bar', scale: 1.1, vol: 0.4 },
  boss: { hp: 520, speed: 3.0, range: 18, ranged: true, dmg: 11, rate: 0.16, burst: 5, weapon: 'rifle', scale: 1.25, vol: 0.5 }
};
function spawnEnemy(kind) {
  const T = TYPES[kind];
  let x = 0, z = 0, ok = false;
  for (let t = 0; t < 60 && !ok; t++) {
    x = rand(world.minX + 4, world.maxX - 4); z = rand(world.minZ + 4, world.maxZ - 4);
    const dist = Math.hypot(x - player.x, z - player.z);
    ok = dist > 30 && dist < 85 && !blocked(x, z, 0.9);
  }
  if (!ok) return false;
  const o = { ...OUT[Math.floor(Math.random() * OUT.length)], scale: T.scale };
  if (kind === 'boss') Object.assign(o, { shirt: 0x15151a, pants: 0x0d0d10, vest: 0x5a4a1a, helmet: 0x111111, mask: 0, hair: 0xb8b8b8 });
  if (kind === 'brute') Object.assign(o, { shirt: 0x7a2a2a, vest: 0, helmet: 0, mask: 0x1a1a1a });
  const h = makeHuman(o); equip(h, T.weapon);
  h.g.position.set(x, 0, z); scene.add(h.g);
  enemies.push({ kind, T, h, x, z, hp: T.hp, dead: false, deadT: 0, cd: rand(0.4, 1.4), los: true, losT: 0, lastX: x, lastZ: z, chkT: 0, sideT: 0, sideDir: Math.random() < 0.5 ? 1 : -1, yaw: 0, burst: 0 });
  spawned++;
  return true;
}
function removeEnemy(e) { scene.remove(e.h.g); for (const m of e.h.mats) m.dispose(); }

function damagePlayer(n) {
  if (state !== 'play') return;
  player.hp = Math.max(0, player.hp - n); shake = Math.min(1, shake + 0.25);
  const v = $('vig'); v.classList.add('on'); setTimeout(() => v.classList.remove('on'), 120);
  if (player.hp <= 0) lose();
}
function hitMarker(head) { const h = $('hitm'); h.className = 'on' + (head ? ' head' : ''); setTimeout(() => { h.className = ''; }, 90); }
function killEnemy(e) {
  e.dead = true; e.deadT = 0; kills++;
  if (Math.random() < 0.4) dropPickup(e.x, e.z, Math.random() < 0.45 ? 'hp' : 'ammo');
  if (e.kind === 'boss') toast('💀 سقط زعيم العصابة!');
  checkWin();
}
function hurtEnemy(e, dmg, head) {
  if (e.dead) return;
  e.hp -= dmg; e.h.hitT = 0.12; sfx('hit', 0.3); hitMarker(head);
  if (e.hp <= 0) killEnemy(e);
}
function checkWin() {
  if (state !== 'play') return;
  if (L.type === 'kill' && kills >= L.spawn.total) win();
  if (L.type === 'targets' && destroyed >= targets.length) win();
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function updateEnemy(e, dt) {
  const h = e.h, T = e.T;
  if (e.dead) {
    e.deadT += dt; const k = Math.min(1, e.deadT / 0.5);
    h.g.rotation.x = -k * 1.5; h.g.position.y = 0.16 * k * e.h.scale;
    if (e.deadT > 7) e.remove = true;
    return;
  }
  const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz) || 0.001;
  e.losT -= dt;
  if (e.losT <= 0) { e.losT = 0.25; e.los = !blockedRay(e.x, 1.5, e.z, player.x, 1.4, player.z); }
  let mx = 0, mz = 0, moving = false;
  if (T.ranged) {
    if (d > T.range + 4 || !e.los) { mx = dx / d; mz = dz / d; }
    else if (d < T.range - 7) { mx = -dx / d; mz = -dz / d; }
    else { mx = -dz / d * e.sideDir * 0.5; mz = dx / d * e.sideDir * 0.5; }
  } else if (d > T.range) { mx = dx / d; mz = dz / d; }
  if (mx || mz) {
    if (e.sideT > 0) { e.sideT -= dt; const c = Math.cos(1.2 * e.sideDir), s = Math.sin(1.2 * e.sideDir); const nx = mx * c - mz * s, nz = mx * s + mz * c; mx = nx; mz = nz; }
    e.x += mx * T.speed * dt; e.z += mz * T.speed * dt; moving = true; resolveCircle(e, 0.42);
  }
  e.chkT += dt;
  if (e.chkT > 0.6) {
    if (moving && Math.hypot(e.x - e.lastX, e.z - e.lastZ) < 0.5 && d > T.range + 2) { e.sideT = 1.2; e.sideDir = Math.random() < 0.5 ? -1 : 1; }
    e.lastX = e.x; e.lastZ = e.z; e.chkT = 0;
  }
  e.yaw += angDiff(Math.atan2(dx, dz), e.yaw) * Math.min(1, dt * 8);
  h.g.rotation.y = e.yaw; h.g.position.x = e.x; h.g.position.z = e.z;
  e.cd -= dt;
  const aimWant = (T.ranged && e.los && d < 34) ? 1 : (!T.ranged ? 0 : 0.2);
  updateHuman(h, dt, moving ? T.speed : 0, aimWant);
  if (T.ranged) {
    if (e.cd <= 0 && d < 50 && e.los && h.aim > 0.6) {
      e.burst++; e.cd = T.rate * rand(0.85, 1.2);
      if (T.burst && e.burst % T.burst === 0) e.cd += rand(0.7, 1.4);
      h.g.updateMatrixWorld(true); h.weapon.muzzle.getWorldPosition(_a); flashMuzzle(h);
      const hitP = clamp(0.6 - d / 75, 0.1, 0.45) * (player.speed > 2 ? 0.75 : 1);
      if (Math.random() < hitP) { _b.set(player.x, 1.3, player.z); damagePlayer(T.dmg); }
      else _b.set(player.x + rand(-2.2, 2.2), rand(0.2, 2), player.z + rand(-2.2, 2.2));
      tracer(_a, _b, 0xff8a6b); sfx('shot', clamp(T.vol - d / 130, 0.06, 0.5));
    }
  } else if (d < T.range + 0.5 && e.cd <= 0) {
    e.cd = T.rate; h.swing = 0.3; damagePlayer(T.dmg); sfx('melee', 0.5);
  }
}

// ---------------- أهداف الانفجار ----------------
const booms = [];
const boomGeo = new THREE.SphereGeometry(1, 16, 12);
const boomLight = new THREE.PointLight(0xff8a30, 0, 45, 2); scene.add(boomLight);
let boomLightT = 0;
function explode(t) {
  if (t.dead) return;
  t.dead = true; destroyed++;
  if (t.group.parent) t.group.parent.remove(t.group);
  for (let i = colliders.length - 1; i >= 0; i--) { const c = colliders[i]; if (Math.abs((c.minX + c.maxX) / 2 - t.x) < 0.01 && Math.abs((c.minZ + c.maxZ) / 2 - t.z) < 0.01) colliders.splice(i, 1); }
  const m = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, depthWrite: false }));
  m.position.set(t.x, 1.2, t.z); scene.add(m); booms.push({ m, life: 0.55, t: 0 });
  boomLight.position.set(t.x, 3, t.z); boomLightT = 0.5;
  shake = Math.min(1, shake + 0.8 * Math.max(0, 1 - Math.hypot(t.x - player.x, t.z - player.z) / 40));
  sfx('boom', 0.9);
  for (const e of enemies) { if (e.dead) continue; const d = Math.hypot(e.x - t.x, e.z - t.z); if (d < 11) hurtEnemy(e, 220 * (1 - d / 11), false); }
  const dp = Math.hypot(player.x - t.x, player.z - t.z); if (dp < 9) damagePlayer(Math.round(45 * (1 - dp / 9)));
  for (const o of targets) if (!o.dead && Math.hypot(o.x - t.x, o.z - t.z) < 7) o.hp -= 200;
  toast(`💥 تم تدمير شحنة (${destroyed}/${targets.length})`);
  for (const o of targets) if (!o.dead && o.hp <= 0) setTimeout(() => { if (!o.dead && state === 'play') explode(o); }, 250);
  checkWin();
}

// ---------------- مؤثرات ----------------
const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.03, 0.03, 1); tracerGeo.translate(0, 0, 0.5);
for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a })); m.visible = false; scene.add(m); tracers.push({ m, life: 0 }); }
let tIdx = 0;
function tracer(a, b, color) {
  const t = tracers[tIdx++ % tracers.length];
  t.m.position.copy(a); t.m.lookAt(b); t.m.scale.z = Math.max(0.1, a.distanceTo(b)); t.m.material.color.setHex(color || 0xffe08a); t.m.visible = true; t.life = 0.06;
}
const sparks = [];
const sparkGeo = new THREE.SphereGeometry(0.1, 6, 5);
for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true })); m.visible = false; scene.add(m); sparks.push({ m, life: 0 }); }
let sIdx = 0;
function spark(p, col) { const s = sparks[sIdx++ % sparks.length]; s.m.position.copy(p); s.m.material.color.setHex(col || 0xffc860); s.life = 0.16; s.m.visible = true; }

// ---------------- صوت ----------------
let ac = null; const bufs = {};
function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } return ac; }
function sfx(kind, vol) {
  const a = ac; if (!a) return;
  if (!bufs[kind]) {
    const dur = kind === 'boom' ? 0.9 : kind === 'shot' ? 0.14 : kind === 'hit' ? 0.06 : 0.18, n = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, kind === 'shot' ? 3 : kind === 'boom' ? 1.6 : 2);
    bufs[kind] = buf;
  }
  const s = a.createBufferSource(); s.buffer = bufs[kind];
  const gn = a.createGain(); gn.gain.value = clamp(vol == null ? 0.5 : vol, 0, 1);
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'shot' ? 1700 : kind === 'melee' ? 500 : kind === 'boom' ? 350 : 3200;
  s.connect(f); f.connect(gn); gn.connect(a.destination); s.start();
}

// ---------------- العناصر الملتقطة ----------------
const pkGeo = new THREE.BoxGeometry(0.5, 0.35, 0.35);
function dropPickup(x, z, type) {
  const m = new THREE.Mesh(pkGeo, new THREE.MeshStandardMaterial({ color: type === 'hp' ? 0xffffff : 0x5b6b2a, emissive: type === 'hp' ? 0xff3333 : 0xaaaa22, emissiveIntensity: 0.6 }));
  m.position.set(x, 0.6, z); scene.add(m); pickups.push({ m, type, x, z, t: 0 });
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; p.t += dt; p.m.rotation.y += dt * 2; p.m.position.y = 0.6 + Math.sin(p.t * 3) * 0.1;
    if (Math.hypot(p.x - player.x, p.z - player.z) < 1.6) {
      if (p.type === 'hp') { if (player.hp >= 100) continue; player.hp = Math.min(100, player.hp + 35); toast('➕ صحة'); }
      else { for (const k of WORDER) player.w[k].reserve += Math.round(WEAPONS[k].mag * 1.5); toast('🔫 ذخيرة'); }
      scene.remove(p.m); pickups.splice(i, 1);
    }
  }
}

// ---------------- أفعال اللاعب ----------------
const dirV = new THREE.Vector3();
function castBullet(o, dir) {
  let tBest = 120, hitE = null, head = false, hitT = null;
  for (const c of colliders) { const t = rayBox(o.x, o.y, o.z, dir.x, dir.y, dir.z, c); if (t !== null && t < tBest) tBest = t; }
  for (const e of enemies) {
    if (e.dead) continue;
    const s = e.h.scale, th = raySphere(o, dir, e.x, 1.72 * s, e.z, 0.2 * s), tb = raySphere(o, dir, e.x, 1.2 * s, e.z, 0.5 * s);
    if (th !== null && th < tBest) { tBest = th; hitE = e; head = true; hitT = null; }
    if (tb !== null && tb < tBest) { tBest = tb; hitE = e; head = false; hitT = null; }
  }
  for (const t of targets) {
    if (t.dead) continue;
    const tt = raySphere(o, dir, t.x, t.y, t.z, t.r);
    if (tt !== null && tt < tBest) { tBest = tt; hitT = t; hitE = null; }
  }
  return { t: tBest, e: hitE, head, target: hitT };
}
function playerShoot() {
  const wk = curW(), W = WEAPONS[wk], ws = player.w[wk];
  if (player.reloadT > 0 || player.fireCd > 0) return;
  if (ws.mag <= 0) { startReload(); return; }
  ws.mag--; player.fireCd = W.rate; player.aimT = 1.6;
  camera.getWorldDirection(dirV);
  const o = camera.position;
  let best = null, bestA = 0.09;
  for (const e of enemies) {
    if (e.dead) continue;
    const tx = e.x - o.x, ty = 1.3 * e.h.scale - o.y, tz = e.z - o.z, dist = Math.hypot(tx, ty, tz);
    if (dist > 70) continue;
    const ang = Math.acos(clamp((dirV.x * tx + dirV.y * ty + dirV.z * tz) / dist, -1, 1));
    if (ang < bestA && !blockedRay(o.x, o.y, o.z, e.x, o.y + ty, e.z)) { best = e; bestA = ang; }
  }
  const base = new THREE.Vector3().copy(dirV);
  if (best) base.set(best.x - o.x, 1.3 * best.h.scale - o.y, best.z - o.z).normalize();
  pHuman.g.updateMatrixWorld(true); pHuman.weapon.muzzle.getWorldPosition(_a); flashMuzzle(pHuman);
  muzzleLight.position.copy(_a); muzzleLight.intensity = 6; muzzleLight.userData.t = 0.05;
  let hitAny = null;
  for (let p = 0; p < W.pellets; p++) {
    const dv = base.clone(); dv.x += rand(-W.spread, W.spread); dv.y += rand(-W.spread, W.spread); dv.z += rand(-W.spread, W.spread); dv.normalize();
    const r = castBullet(o, dv);
    _b.set(o.x + dv.x * r.t, o.y + dv.y * r.t, o.z + dv.z * r.t);
    tracer(_a, _b);
    if (r.e) hurtEnemy(r.e, W.dmg * (r.head ? 2.2 : 1), r.head);
    else if (r.target) { r.target.hp -= W.dmg * 1.5; hitMarker(false); if (r.target.hp <= 0 && !r.target.dead) hitAny = r.target; }
    else if (r.t < 119) spark(_b);
  }
  if (hitAny) explode(hitAny);
  camKick += 0.012 * W.kick; shake = Math.min(1, shake + 0.03 * W.kick);
  sfx('shot', W.vol);
  if (ws.mag <= 0) startReload();
}
function startReload() {
  const ws = player.w[curW()], W = WEAPONS[curW()];
  if (player.reloadT > 0 || ws.mag >= W.mag || ws.reserve <= 0) return;
  player.reloadT = curW() === 'shotgun' ? 2.0 : 1.4; toast('إعادة التعبئة…');
}
function switchWeapon(i) {
  if (state !== 'play') return;
  player.cur = ((i == null ? player.cur + 1 : i) % WORDER.length + WORDER.length) % WORDER.length; player.reloadT = 0;
  equip(pHuman, curW()); toast(WEAPONS[curW()].name);
}
function playerMelee() {
  if (player.meleeCd > 0 || state !== 'play') return;
  player.meleeCd = 0.6; pHuman.swing = 0.3; sfx('melee', 0.5);
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
    if (d < 2.6 && Math.abs(angDiff(Math.atan2(dx, dz), player.yaw)) < 1.1) { hurtEnemy(e, 50, false); e.x += dx / d * 1.3; e.z += dz / d * 1.3; resolveCircle(e, 0.42); break; }
  }
}

// ---------------- سير المهمة ----------------
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1600); }
function showOverlay(html) { const o = $('overlay'); o.innerHTML = html; o.classList.remove('hide'); }
function hideOverlay() { $('overlay').classList.add('hide'); }
function clearWorld() {
  for (const e of enemies) removeEnemy(e); enemies.length = 0;
  for (const p of pickups) scene.remove(p.m); pickups.length = 0;
  for (const b of booms) scene.remove(b.m); booms.length = 0;
}
const mmStatic = document.createElement('canvas'); mmStatic.width = mmStatic.height = 256;
function buildMinimap() {
  const g = mmStatic.getContext('2d'), W = world.maxX - world.minX + 10;
  g.fillStyle = '#1b1f26'; g.fillRect(0, 0, 256, 256);
  const s = 256 / W; g.fillStyle = '#59616d';
  for (const c of colliders) if (c.h > 2.5 || (c.maxX - c.minX) > 3) g.fillRect((c.minX - world.minX + 5) * s, (c.minZ - world.minZ + 5) * s, Math.max(1, (c.maxX - c.minX) * s), Math.max(1, (c.maxZ - c.minZ) * s));
}
function loadLevel(i) {
  clearWorld(); clearLevel();
  L = LEVELS[i].build(); loadedLvl = i;
  targets = L.targets || [];
  buildMinimap();
}
function startMission(i) {
  audio(); if (ac && ac.state === 'suspended') ac.resume();
  lvl = i; loadLevel(i); resetWeapons(); equip(pHuman, curW());
  Object.assign(player, { x: L.start[0], z: L.start[1], yaw: Math.PI, hp: 100, reloadT: 0, fireCd: 0, aimT: 0, meleeCd: 0 });
  camYaw = Math.PI; camPitch = 0.16; spawned = 0; kills = 0; destroyed = 0; spawnT = 1; time = 0;
  state = 'play'; hideOverlay();
}
function lose() {
  state = 'over';
  showOverlay(`<div class="card"><h2>💀 سقطت في المعركة</h2><p>جرّب تستخدم المباني والسيارات كغطاء، وبدّل السلاح حسب المسافة.</p>
  <button class="pri" data-a="start" data-i="${lvl}">إعادة المحاولة</button><button data-a="menu">القائمة</button></div>`);
}
function win() {
  state = 'over';
  const st = player.hp > 70 ? 3 : player.hp > 35 ? 2 : 1;
  if (lvl + 1 < LEVELS.length && lvl + 1 > maxLvl) { maxLvl = lvl + 1; try { localStorage.setItem('shadow3d_max', maxLvl); } catch (e) { } }
  const next = lvl + 1 < LEVELS.length;
  showOverlay(`<div class="card"><h2>✅ تمت المهمة</h2><div class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</div>
  <p>الصحة المتبقية: ${Math.round(player.hp)}%</p>
  ${next ? `<button class="pri" data-a="start" data-i="${lvl + 1}">المهمة التالية</button>` : '<p>🎉 أنهيت كل المهمات!</p>'}
  <button data-a="start" data-i="${lvl}">إعادة المهمة</button><button data-a="menu">القائمة</button></div>`);
}
function menu() {
  state = 'menu';
  if (loadedLvl !== 0) loadLevel(0);
  clearWorld(); player.x = L.start[0]; player.z = L.start[1];
  const btns = LEVELS.map((m, i) => `<button data-a="brief" data-i="${i}" ${i > maxLvl ? 'disabled' : ''}>${i + 1}. ${m.name} ${i > maxLvl ? '🔒' : ''}</button>`).join('');
  showOverlay(`<div class="card"><h1>🕵️ العميل الظل</h1><p>أكشن وقتال بمنظور الشخص الثالث.<br>العصا: حركة · اسحب على الشاشة: الكاميرا · 🔫 إطلاق · 🥊 ضربة · 🔄 تعبئة · 🔁 تبديل السلاح</p>${btns}</div>`);
}
$('overlay').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const a = b.dataset.a, i = +b.dataset.i;
  if (a === 'menu') menu();
  else if (a === 'brief') showOverlay(`<div class="card"><h2>المهمة ${i + 1}: ${LEVELS[i].name}</h2><p>${LEVELS[i].brief}</p><button class="pri" data-a="start" data-i="${i}">ابدأ</button><button data-a="menu">رجوع</button></div>`);
  else if (a === 'start') startMission(i);
});

// ---------------- الإدخال ----------------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (k === 'r') startReload(); if (k === 'e' || k === 'f') playerMelee(); if (k === 'q') switchWeapon();
  if (k === '1' || k === '2' || k === '3') switchWeapon(+k - 1);
  if (k === ' ') fireHeld = true;
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; if (k === ' ') fireHeld = false; });
const canvas = $('c');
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
$('bSwitch').addEventListener('pointerdown', () => switchWeapon());

// ---------------- التحديث ----------------
function update(dt) {
  time += dt;
  const TST = window.__test || {};
  camYaw -= lookDX * 0.0045; camPitch = clamp(camPitch + lookDY * 0.0035, -0.25, 0.7); lookDX = lookDY = 0;
  if (keys.arrowleft) camYaw += dt * 2; if (keys.arrowright) camYaw -= dt * 2;
  if (keys.arrowup) camPitch = clamp(camPitch - dt, -0.25, 0.7); if (keys.arrowdown) camPitch = clamp(camPitch + dt, -0.25, 0.7);
  if (TST.yaw != null) camYaw = TST.yaw;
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
  player.fireCd -= dt; player.aimT -= dt; player.meleeCd -= dt;
  if (player.reloadT > 0) { player.reloadT -= dt; if (player.reloadT <= 0) { const k = curW(), ws = player.w[k], n = Math.min(WEAPONS[k].mag - ws.mag, ws.reserve); ws.mag += n; ws.reserve -= n; } }
  if (firing) playerShoot();

  spawnT -= dt;
  const alive = enemies.filter(e => !e.dead).length;
  if (spawnT <= 0 && alive < L.spawn.alive && spawned < L.spawn.total) {
    spawnT = 1.3;
    let kind = Math.random() < 0.5 ? 'thug' : 'rifleman';
    if (L.spawn.boss && spawned === L.spawn.total - 1) kind = 'boss';
    else if (Math.random() < L.spawn.brute) kind = 'brute';
    spawnEnemy(kind);
  }
  for (const e of enemies) updateEnemy(e, dt);
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].remove) { removeEnemy(enemies[i]); enemies.splice(i, 1); }
  updatePickups(dt);
}

const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _head = new THREE.Vector3(), _want = new THREE.Vector3(), _v = new THREE.Vector3();
let fov = 65;
function updateCamera(dt) {
  const TS = window.__test;
  if (TS && TS.close) { // زاوية فحص قريبة (للاختبار الآلي فقط)
    const sy0 = Math.sin(player.yaw), cy0 = Math.cos(player.yaw);
    camera.position.set(player.x + sy0 * 2.3 - cy0 * 1.1, 1.45, player.z + cy0 * 2.3 + sy0 * 1.1);
    camera.lookAt(player.x, 1.3, player.z); return;
  }
  camKick *= Math.max(0, 1 - dt * 10);
  shake = Math.max(0, shake - dt * 2.2);
  const pitch = camPitch + camKick;
  const sy = Math.sin(camYaw), cy = Math.cos(camYaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  _dir.set(sy * cp, -sp, cy * cp); _right.set(-cy, 0, sy);
  _head.set(player.x, 1.55, player.z);
  _want.copy(_head).addScaledVector(_dir, -3.9).addScaledVector(_right, 0.85); _want.y = Math.max(0.5, _want.y);
  _v.copy(_want).sub(_head); const Ld = _v.length(); _v.divideScalar(Ld);
  let tmax = Ld;
  for (const c of colliders) { const t = rayBox(_head.x, _head.y, _head.z, _v.x, _v.y, _v.z, c); if (t !== null && t < tmax) tmax = Math.max(0.9, t - 0.4); }
  camera.position.copy(_head).addScaledVector(_v, tmax);
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake * 0.25; camera.position.y += (Math.random() - 0.5) * shake * 0.25; }
  camera.lookAt(camera.position.x + _dir.x * 10, camera.position.y + _dir.y * 10, camera.position.z + _dir.z * 10);
  const wantFov = (player.aimT > 0 && state === 'play') ? 58 : 65;
  fov += (wantFov - fov) * Math.min(1, dt * 8);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

// ---------------- الخريطة المصغّرة ----------------
const mm = $('mm'), mg = mm.getContext('2d');
let mmT = 0;
function drawMinimap() {
  const S = 220, Wd = world.maxX - world.minX + 10, f = 3.4, k = S / Wd;
  mg.clearRect(0, 0, S, S); mg.save(); mg.beginPath(); mg.arc(S / 2, S / 2, S / 2, 0, 7); mg.clip();
  mg.translate(S / 2, S / 2); mg.rotate(camYaw + Math.PI);
  const px = (player.x - world.minX + 5) * k * f, pz = (player.z - world.minZ + 5) * k * f;
  mg.drawImage(mmStatic, -px, -pz, S * f, S * f);
  mg.fillStyle = '#ff4d4d';
  for (const e of enemies) if (!e.dead) { mg.beginPath(); mg.arc((e.x - player.x) * k * f, (e.z - player.z) * k * f, 4, 0, 7); mg.fill(); }
  mg.fillStyle = '#ffd54a';
  for (const t of targets) if (!t.dead) { mg.beginPath(); mg.arc((t.x - player.x) * k * f, (t.z - player.z) * k * f, 6, 0, 7); mg.fill(); }
  mg.fillStyle = '#3ddc84';
  for (const p of pickups) mg.fillRect((p.x - player.x) * k * f - 3, (p.z - player.z) * k * f - 3, 6, 6);
  mg.restore();
  mg.fillStyle = '#4de1ff'; mg.beginPath(); mg.moveTo(S / 2, S / 2 - 9); mg.lineTo(S / 2 - 6, S / 2 + 6); mg.lineTo(S / 2 + 6, S / 2 + 6); mg.closePath(); mg.fill();
}

// ---------------- الواجهة ----------------
let lastObj = '', lastAmmo = '', lastW = '';
function hud() {
  let obj = '';
  if (state === 'play') obj = L.type === 'targets' ? `${LEVELS[lvl].name} — الشحنات: ${destroyed}/${targets.length}` : `${LEVELS[lvl].name} — الأعداء: ${kills}/${L.spawn.total}`;
  if (obj !== lastObj) { $('obj').textContent = obj; lastObj = obj; }
  $('hp').firstElementChild.style.width = player.hp + '%';
  const ws = player.w[curW()], am = player.reloadT > 0 ? '…' : `${ws.mag} / ${ws.reserve}`;
  if (am !== lastAmmo) { $('ammo').textContent = am; lastAmmo = am; }
  const wn = WEAPONS[curW()].name; if (wn !== lastW) { $('wname').textContent = wn; lastW = wn; }
}

// ---------------- الحلقة ----------------
let last = performance.now(), frames = 0, fpsT = 0, fps = 60, lowT = 0, highT = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  frames++; fpsT += dt;
  if (fpsT >= 1) {
    fps = frames / fpsT; frames = 0; fpsT = 0;
    if (state === 'play' && !window.__test) {
      if (fps < 28) { lowT++; highT = 0; } else if (fps > 56) { highT++; lowT = 0; } else { lowT = 0; highT = 0; }
      if (lowT >= 2 && quality.pr > 0.7) { quality.pr = Math.max(0.7, quality.pr - 0.2); resize(); lowT = 0; }
      if (highT >= 6 && quality.pr < 1.6) { quality.pr = Math.min(1.6, quality.pr + 0.1); resize(); highT = 0; }
    }
  }
  if (state === 'play') update(dt); else camYaw += dt * 0.12;
  pHuman.g.position.x = player.x; pHuman.g.position.z = player.z; pHuman.g.rotation.y = player.yaw;
  updateHuman(pHuman, dt, state === 'play' ? player.speed : 0, (player.aimT > 0 || fireHeld) ? 1 : 0);
  for (const t of tracers) if (t.life > 0) { t.life -= dt; if (t.life <= 0) t.m.visible = false; }
  for (const s of sparks) if (s.life > 0) { s.life -= dt; if (s.life <= 0) s.m.visible = false; }
  for (let i = booms.length - 1; i >= 0; i--) {
    const b = booms[i]; b.t += dt; const u = b.t / b.life;
    b.m.scale.setScalar(0.5 + u * 8); b.m.material.opacity = Math.max(0, 0.9 * (1 - u));
    if (u >= 1) { scene.remove(b.m); b.m.material.dispose(); booms.splice(i, 1); }
  }
  if (boomLightT > 0) { boomLightT -= dt; boomLight.intensity = Math.max(0, boomLightT * 900); }
  if (muzzleLight.userData.t > 0) { muzzleLight.userData.t -= dt; if (muzzleLight.userData.t <= 0) muzzleLight.intensity = 0; }
  updateCamera(dt);
  sun.position.set(player.x + sunOffset.x, sunOffset.y, player.z + sunOffset.z); sun.target.position.set(player.x, 0, player.z);
  updateSky(time + now / 1000);
  hud();
  mmT += dt; if (mmT > 0.08) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
}
loadLevel(0);
renderer.setAnimationLoop(loop);
menu();

// واجهة للفحص الآلي
window.__start = i => startMission(i || 0);
window.__game = {
  get fps() { return fps; }, get state() { return state; }, get kills() { return kills; }, get hp() { return player.hp; }, get pr() { return quality.pr; },
  get enemies() { return enemies.filter(e => !e.dead).length; }, get spawned() { return spawned; }, get pos() { return [player.x, player.z]; },
  colliders: () => colliders.length, calls: () => renderer.info.render.calls, tris: () => renderer.info.render.triangles,
  teleport: (x, z) => { player.x = x; player.z = z; }, switchWeapon: i => switchWeapon(i), targets: () => targets.length,
  explodeAll: () => { for (const t of targets) if (!t.dead) explode(t); }
};
