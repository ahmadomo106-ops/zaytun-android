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
pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
pg.on('requestfailed', r => errs.push('reqfail: ' + r.url()));
await pg.goto('http://localhost:8123/', { waitUntil: 'load' });
await sleep(4000);
await pg.screenshot({ path: 'shots/1-menu.png' });
const ok = await pg.evaluate(() => typeof window.__start === 'function');
const info = { loaded: ok };
if (ok) {
  await pg.evaluate(() => window.__start(0));
  await sleep(6000);
  await pg.screenshot({ path: 'shots/2-play.png' });
  await pg.evaluate(() => { window.__test = { mx: 0, mz: -1, fire: true }; });
  await sleep(8000);
  await pg.screenshot({ path: 'shots/3-action.png' });
  Object.assign(info, await pg.evaluate(() => ({ fps: Math.round(window.__game.fps), state: window.__game.state, kills: window.__game.kills, hp: window.__game.hp, enemies: window.__game.enemies, spawned: window.__game.spawned, pos: window.__game.pos, colliders: window.__game.colliders(), calls: window.__game.calls(), tris: window.__game.tris() })));
}
console.log('::notice title=smoke::' + JSON.stringify(info));
for (const e of [...new Set(errs)].slice(0, 10)) console.log('::error title=smoke-error::' + e.slice(0, 400));
await b.close(); srv.close();
process.exit(errs.length ? 1 : 0);
