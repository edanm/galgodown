// Inlines src/* and the video into a single index.html:  node tools/build.mjs
import { readFileSync as r, writeFileSync, existsSync } from 'node:fs';
const d = new URL('..', import.meta.url).pathname, f = decodeURIComponent(d);
const vid = f + 'video/gameplay.mp4';
let h = r(f + 'src/index.html', 'utf8');
h = h.replace('/*SIM*/', () => r(f + 'src/sim.js', 'utf8')).replace('/*UI*/', () => r(f + 'src/ui.js', 'utf8'))
  .replace('/*VIDEO*/', () => existsSync(vid) ? r(vid).toString('base64') : '');
writeFileSync(f + 'index.html', h); console.log('index.html', (h.length / 1e6).toFixed(2), 'MB');
