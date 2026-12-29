// Records the gameplay video frame by frame in headless Chrome, then encodes with AVFoundation (macOS).
//   node tools/record.mjs scan [from] [count]   look for a good match
//   node tools/record.mjs <seed> <workdir>       write video/gameplay.mp4
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const root = decodeURIComponent(new URL('..', import.meta.url).pathname), args = process.argv.slice(2);
const SPEED = 2.2, FPS = 30, prof = mkdtempSync(join(tmpdir(), 'gg-chrome-'));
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
  const opt = seed => `{size:'battle',foe:2,me:3,seed:${seed}}`;
  if (args[0] === 'scan') {
    await ev('window.GGNoDraw = true');
    for (let s = +args[1] || 1, e = s + (+args[2] || 20); s < e; s++) console.log(s, await ev(`(()=>{const c={take:[0,0,0],sleep:[0,0,0],wake:[0,0,0]};let low=99,flip=0,sg=0;const g=GGRecord({...${opt(s)},on:e=>{if(c[e.e])c[e.e][e.me]++}});let o,i=0;while(!(o=g.frame(${SPEED / FPS}))&&i++<12000){const p=g.G().sc.p,d=p[1]-p[2];if(g.G().t>30)low=Math.min(low,d);if(Math.abs(d)>.02&&Math.sign(d)!==sg){if(sg)flip++;sg=Math.sign(d)}}return (o===1?'WIN ':'loss ')+(g.G().t|0)+'s '+g.G().why+' low '+(low*100|0)+' flips '+flip+' take '+c.take.slice(1)+' sleep '+c.sleep.slice(1)+' wake '+c.wake.slice(1)})()`));
  } else {
    const dir = args[1]; mkdirSync(dir, { recursive: true }); mkdirSync(root + 'video', { recursive: true });
    await ev(`(()=>{const SP=${SPEED};let seen={},busy=0,g;const cap=(k,t,d=4,force)=>{const T=g.G().t;if(seen[k]||(!force&&T<busy))return;seen[k]=1;busy=T+d*SP;g.say(t,d*SP)};
      g=GGRecord({...${opt(+args[0])},on:e=>{
        if(e.e==='point'&&e.me===1)cap('pt','A vital point is sealed for 10 seconds. Time to make threats elsewhere',5);
        if(e.e==='take'&&e.me===1)cap('take','Attacks next to your own stones hit harder',4);
        if(e.e==='sleep')cap('sleep','Swamped stones fall asleep, but they are not gone',4.5);
        if(e.e==='wake')cap('wake','The fight moved, and a sleeping stone woke up',4.5,1);}});
      window.REC=(dt)=>{const T=g.G().t;if(T>0.3)cap('a','Place stones anywhere. Their influence claims ground',5.5);if(T>12)cap('b','Secure ground trains more soldiers. Stones facing the centre build strength',6);
        const o=g.frame(dt);if(o)cap('end',(o===1?'You win':'You lose')+' on share of the board',9,1);return o}})()`);
    let n = 0, tail = 0, over = 0; const t0 = Date.now();
    while (tail < FPS * 2.5) {
      over = await ev(`REC(${over ? 1 / FPS : SPEED / FPS})`); if (over) tail++;
      await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))'); // let the page finish painting
      const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
      writeFileSync(join(dir, String(n++).padStart(5, '0') + '.jpg'), Buffer.from(data, 'base64'));
    }
    execFileSync('python3', [root + 'tools/repair.py', dir, String(Math.ceil(FPS * 2))], { stdio: 'inherit' });
    console.log(n, 'frames in', ((Date.now() - t0) / 1000).toFixed(0) + 's');
    const enc = join(prof, 'encode');
    execFileSync('clang', ['-fobjc-arc', ...['Foundation', 'AVFoundation', 'CoreMedia', 'CoreVideo', 'ImageIO', 'CoreGraphics'].flatMap(f => ['-framework', f]), root + 'tools/encode.m', '-o', enc]);
    execFileSync(enc, [dir, String(n), String(FPS), root + 'video/gameplay.mp4', '420000'], { stdio: 'inherit' });
  }
} finally { done(); }
