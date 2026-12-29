// Records the gameplay video frame by frame in headless Chrome, then encodes with AVFoundation (macOS).
//   node tools/record.mjs scan [from] [count]   look for a good match
//   node tools/record.mjs <seed> <workdir>       write video/gameplay.mp4
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const root = decodeURIComponent(new URL('..', import.meta.url).pathname), args = process.argv.slice(2);
const SPEED = 1.6, FPS = 30, prof = mkdtempSync(join(tmpdir(), 'gg-chrome-'));
const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsu = await new Promise(r => { let b = ''; ch.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const port = new URL(wsu).port, tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((r, j) => { wait.set(++id, d => d.error ? j(new Error(d.error.message)) : r(d.result)); ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const done = () => { ws.close(); ch.once('exit', () => rmSync(prof, { recursive: true, force: true, maxRetries: 5 })); ch.kill(); };
try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1.5, mobile: true });
  await cdp('Page.enable'); await cdp('Page.navigate', { url: 'file://' + encodeURI(root + 'index.html') }); await new Promise(r => setTimeout(r, 1200));
  const opt = seed => `{size:'battle',foe:2,me:4,seed:${seed}}`;
  if (args[0] === 'scan') {
    for (let s = +args[1] || 1, e = s + (+args[2] || 20); s < e; s++) console.log(s, await ev(`(()=>{let low=99,c=[];const g=GGRecord({...${opt(s)},on:e=>{if(e.e==='capture')c.push((e.me===1?'+':'-')+e.ids.length+'@'+(g.G().t|0))}});let o,i=0;while(!(o=g.frame(${SPEED / FPS}))&&i++<9000){if(g.G().t>30){const p=GG.score(g.G()).p;low=Math.min(low,p[1]-p[2])}}return (o===1?'WIN ':'loss ')+(g.G().t|0)+'s '+g.G().why+' lowest lead '+low+' captures '+c.join(' ')})()`));
  } else {
    const dir = args[1]; mkdirSync(dir, { recursive: true }); mkdirSync(root + 'video', { recursive: true });
    await ev(`(()=>{let seen={},busy=0,g;const cap=(k,t,d=3.4,force)=>{const T=g.G().t;if(seen[k]||(!force&&T<busy))return;seen[k]=1;busy=T+d;g.say(t,d)};
      g=GGRecord({...${opt(+args[0])},on:e=>{const T=g.G().t;
        if(e.e==='take'&&e.was===2&&e.me===1)cap('fight','Taking an enemy star. Linked stars defend each other');
        if(e.e==='choke'&&e.me===1)cap('choke','Cut off! That group has no air left',4.5);
        if(e.e==='choke'&&e.me===2)cap('choked','We’re cut off. Link back up, fast');
        if(e.e==='capture'&&e.me===1)cap('cap','No air for five seconds, so it’s captured',4,1);
        if(e.e==='capture'&&e.me===2)cap('lost','Lost a group that ran out of air',3.5,1);}});
      window.REC=(dt)=>{const G=g.G();if(G.t>0.2)cap('a','Drag to send soldiers along the lines',5);if(G.t>9)cap('b','Claim ground. Empty stars are air for your groups',5);
        if(!G.over&&GG.gateOpen(G,1,1))cap('open','All three corners held. The gate is open!',4,1);
        const o=g.frame(dt);if(o)cap('end',o===1?'Through the gate. You win!':'Gate lost',9,1);return o}})()`);
    let n = 0, tail = 0, over = 0; const t0 = Date.now();
    while (tail < FPS * 2.5) {
      over = await ev(`REC(${over ? 1 / FPS : SPEED / FPS})`); if (over) tail++;
      const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true });
      writeFileSync(join(dir, String(n++).padStart(5, '0') + '.jpg'), Buffer.from(data, 'base64'));
    }
    console.log(n, 'frames in', ((Date.now() - t0) / 1000).toFixed(0) + 's');
    const enc = join(prof, 'encode');
    execFileSync('clang', ['-fobjc-arc', ...['Foundation', 'AVFoundation', 'CoreMedia', 'CoreVideo', 'ImageIO', 'CoreGraphics'].flatMap(f => ['-framework', f]), root + 'tools/encode.m', '-o', enc]);
    execFileSync(enc, [dir, String(n), String(FPS), root + 'video/gameplay.mp4', '420000'], { stdio: 'inherit' });
  }
} finally { done(); }
