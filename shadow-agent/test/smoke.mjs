import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = path.resolve('www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(r);
}).listen(8123);

const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync('shots', { recursive: true });
const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=960,540']
});
const pg = await b.newPage();
await pg.setViewport({ width: 960, height: 540 });
pg.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
pg.on('requestfailed', r => errs.push('reqfail: ' + r.url()));
pg.on('response', r => { if (r.status() >= 400) errs.push('http' + r.status() + ': ' + r.url()); });
await pg.goto('http://localhost:8123/', { waitUntil: 'load' });
await sleep(6000);
await pg.screenshot({ path: 'shots/0-menu.png' });
const report = [];
if (await pg.evaluate(() => typeof window.__start === 'function')) {
  for (let i = 0; i < 3; i++) {
    await pg.evaluate(n => { window.__test = {}; window.__start(n); }, i);
    await sleep(7000);
    await pg.screenshot({ path: `shots/L${i + 1}-a.png` });
    await pg.evaluate(() => { window.__test = { mx: 0, mz: -1, fire: true, yaw: 3.14 }; });
    await sleep(6000);
    await pg.screenshot({ path: `shots/L${i + 1}-b.png` });
    if (i === 1) { await pg.evaluate(() => window.__game.explodeAll()); await sleep(600); await pg.screenshot({ path: 'shots/L2-boom.png' }); }
    await pg.evaluate(() => { window.__test = { fire: true, yaw: 3.14 }; window.__game.switchWeapon(2); });
    await sleep(2500);
    await pg.screenshot({ path: `shots/L${i + 1}-c.png` });
    if (i === 0 || i === 2) { await pg.evaluate(() => { window.__test = { close: true, fire: false }; window.__game.switchWeapon(0); }); await sleep(1500); await pg.screenshot({ path: `shots/L${i + 1}-close-rifle.png` }); await pg.evaluate(() => window.__game.switchWeapon(1)); await sleep(1200); await pg.screenshot({ path: `shots/L${i + 1}-close-pistol.png` }); await pg.evaluate(() => window.__game.switchWeapon(2)); await sleep(1200); await pg.screenshot({ path: `shots/L${i + 1}-close-shotgun.png` }); }
    report.push(await pg.evaluate(() => ({ fps: Math.round(window.__game.fps), state: window.__game.state, kills: window.__game.kills, hp: Math.round(window.__game.hp), enemies: window.__game.enemies, spawned: window.__game.spawned, colliders: window.__game.colliders(), calls: window.__game.calls(), tris: window.__game.tris() })));
  }
}
console.log('::notice title=smoke::' + JSON.stringify(report));
for (const e of [...new Set(errs)].slice(0, 10)) console.log('::error title=smoke-error::' + e.slice(0, 500));
await b.close(); srv.close();
process.exit(errs.length ? 1 : 0);
