import * as THREE from 'three';

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// ترقية الخامة بصورة حقيقية (Poly Haven CC0) إذا وُجدت، وإلا تبقى الخامة المرسومة بالكود
function upg(t, role) {
  const im = new Image();
  im.onload = () => { t.image = im; t.needsUpdate = true; };
  im.onerror = () => {};
  im.src = './assets/tex/' + role + '.jpg';
  return t;
}
function speckle(g, w, h, n, alpha, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, size * (0.5 + Math.random()), size * (0.5 + Math.random()));
  }
}

export function asphaltTex(rep) {
  const [c, g] = cv(512, 512);
  g.fillStyle = '#51545a'; g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 26000, 0.35, 2);
  for (let i = 0; i < 5; i++) { // رقع أسفلت
    g.fillStyle = `rgba(${20 + Math.random() * 40},${20 + Math.random() * 40},${25 + Math.random() * 40},0.16)`;
    g.fillRect(Math.random() * 400, Math.random() * 400, 40 + Math.random() * 110, 30 + Math.random() * 90);
  }
  g.strokeStyle = 'rgba(15,15,18,0.55)'; g.lineWidth = 1.2; // شقوق
  for (let i = 0; i < 9; i++) {
    let x = Math.random() * 512, y = Math.random() * 512; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (Math.random() - 0.5) * 50; y += (Math.random() - 0.3) * 40; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 6; i++) { // بقع زيت
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30 + Math.random() * 30);
    gr.addColorStop(0, 'rgba(10,10,12,0.35)'); gr.addColorStop(1, 'rgba(10,10,12,0)');
    g.save(); g.translate(Math.random() * 512, Math.random() * 512); g.fillStyle = gr; g.fillRect(-70, -70, 140, 140); g.restore();
  }
  const t = tex(c, rep, rep); return upg(t, 'road');
}
export function paverTex(rep, base = '#9c9fa5') {
  const [c, g] = cv(256, 256);
  g.fillStyle = '#6b6e74'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = 120 + Math.random() * 40;
    g.fillStyle = `rgb(${v},${v + 2},${v + 6})`; g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29);
  }
  speckle(g, 256, 256, 4000, 0.22, 2);
  return upg(tex(c, rep, rep), 'paver');
}
export function concreteTex(rep, base = '#8d9097') {
  const [c, g] = cv(512, 512);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 22000, 0.25, 2);
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * 512, gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,18,12,0.16)');
    g.fillStyle = gr; g.fillRect(x, 0, 4 + Math.random() * 10, 512);
  }
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  return upg(tex(c, rep, rep), 'concrete');
}
export function dirtTex(rep) {
  const [c, g] = cv(512, 512);
  g.fillStyle = '#7d6b52'; g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 30000, 0.22, 3);
  for (let i = 0; i < 14; i++) {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60 + Math.random() * 60);
    gr.addColorStop(0, `rgba(${60 + Math.random() * 40},${50 + Math.random() * 30},30,0.25)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(Math.random() * 512, Math.random() * 512); g.fillStyle = gr; g.fillRect(-130, -130, 260, 260); g.restore();
  }
  return upg(tex(c, rep, rep), 'dirt');
}
export function grassTex(rep) {
  const [c, g] = cv(256, 256);
  g.fillStyle = '#4b7a37'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `hsla(${85 + Math.random() * 35},${40 + Math.random() * 25}%,${24 + Math.random() * 22}%,0.6)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 3 + Math.random() * 3);
  }
  return upg(tex(c, rep, rep), 'grass');
}

// واجهة مبنى: 2 عمود × 2 طابق من النوافذ
export function facadeTex(wall, style = 'plain') {
  const [c, g] = cv(256, 256);
  g.fillStyle = wall; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 5000, 0.12, 2);
  if (style === 'brick') {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) {
      const o = (y % 2) * 8, v = Math.random() * 28 - 14;
      g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 220 : 0},${v > 0 ? 200 : 0},${Math.abs(v) / 140})`;
      g.fillRect(x * 16 + o, y * 8, 15, 7);
    }
    g.fillStyle = 'rgba(30,20,15,0.35)';
    for (let y = 0; y < 32; y++) g.fillRect(0, y * 8 + 7, 256, 1);
  }
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * 256, gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.09)');
    g.fillStyle = gr; g.fillRect(x, 0, 3 + Math.random() * 7, 256);
  }
  const glass = style === 'glass';
  const ww = glass ? 112 : 70, wh = glass ? 108 : 84;
  for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) {
    const x = k * 128 + (128 - ww) / 2, y = r * 128 + (128 - wh) / 2 + 3;
    g.fillStyle = glass ? '#20262e' : '#e9e5dc'; g.fillRect(x - 5, y - 5, ww + 10, wh + 10);
    const lit = Math.random() < 0.16, gr = g.createLinearGradient(x, y, x + ww * 0.6, y + wh);
    if (lit) { gr.addColorStop(0, '#ffe5a8'); gr.addColorStop(1, '#d9a652'); }
    else { gr.addColorStop(0, '#9cc0e2'); gr.addColorStop(0.5, '#4f7094'); gr.addColorStop(1, '#1c2a3a'); }
    g.fillStyle = gr; g.fillRect(x, y, ww, wh);
    g.fillStyle = glass ? '#20262e' : '#e9e5dc'; g.fillRect(x + ww / 2 - 2, y, 4, wh); g.fillRect(x, y + wh * 0.46, ww, 3);
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(x - 8, y + wh + 5, ww + 16, 6);
    g.fillStyle = 'rgba(255,255,255,0.13)'; g.beginPath(); g.moveTo(x + 4, y + wh); g.lineTo(x + ww * 0.5, y); g.lineTo(x + ww * 0.72, y); g.lineTo(x + ww * 0.24, y + wh); g.fill();
    if (!lit && !glass && Math.random() < 0.4) { // ستارة
      g.fillStyle = 'rgba(230,220,200,0.55)'; g.fillRect(x, y, ww * (0.3 + Math.random() * 0.3), wh);
    }
  }
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, 126, 256, 4);
  return tex(c);
}
const SHOPS = ['CAFÉ', 'BANK', 'مطعم', 'صيدلية', 'MARKET', 'HOTEL', 'PIZZA', 'مكتبة', 'FASHION', 'DONER'];
export function storefrontTex(i) {
  const [c, g] = cv(256, 128);
  g.fillStyle = '#2c2f36'; g.fillRect(0, 0, 256, 128);
  const hue = (i * 47) % 360;
  g.fillStyle = `hsl(${hue},55%,38%)`; g.fillRect(0, 0, 256, 34);
  g.fillStyle = '#fff'; g.font = 'bold 22px system-ui,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(SHOPS[i % SHOPS.length], 128, 18);
  for (let k = 0; k < 2; k++) {
    const x = k * 128 + 10, gr = g.createLinearGradient(0, 42, 0, 116);
    gr.addColorStop(0, '#7fa2c4'); gr.addColorStop(1, '#27394c');
    g.fillStyle = '#d8d4cc'; g.fillRect(x - 4, 40, 112, 80);
    g.fillStyle = Math.random() < 0.5 ? '#f2d58a' : gr; g.fillRect(x, 44, 104, 72);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 50, 44, 4, 72);
  }
  g.fillStyle = '#555a62'; g.fillRect(0, 120, 256, 8);
  return tex(c);
}
export function containerTex(color) {
  const [c, g] = cv(256, 128);
  g.fillStyle = color; g.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 8) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 6, 3, 116); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 3, 6, 2, 116); }
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, 256, 6); g.fillRect(0, 122, 256, 6);
  speckle(g, 256, 128, 2500, 0.3, 2);
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(120,60,20,0.25)'; g.fillRect(Math.random() * 240, 100 + Math.random() * 20, 10 + Math.random() * 20, 3 + Math.random() * 6); }
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = 'bold 14px monospace'; g.fillText('MSKU ' + Math.floor(1000000 + Math.random() * 8999999), 12, 22);
  return tex(c);
}
export function corrugatedTex(color) {
  const [c, g] = cv(128, 128);
  g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 6) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, 0, 2, 128); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 2, 0, 2, 128); }
  speckle(g, 128, 128, 1500, 0.3, 2);
  return tex(c);
}
export function camoTex(rep) {
  const [c, g] = cv(256, 256);
  g.fillStyle = '#5a6340'; g.fillRect(0, 0, 256, 256);
  const cols = ['#3f4a2c', '#7a7a52', '#2e3320', '#6a5a3a'];
  for (let i = 0; i < 60; i++) {
    g.fillStyle = cols[i % cols.length]; g.beginPath();
    g.ellipse(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 30, 8 + Math.random() * 20, Math.random() * 3, 0, 7); g.fill();
  }
  speckle(g, 256, 256, 3000, 0.2, 2);
  return tex(c, rep, rep);
}
export function radialTex() {
  const [c, g] = cv(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,214,120,0.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return tex(c, 1, 1);
}
