// Inlines src/* into a single index.html:  node tools/build.mjs
import { readFileSync as r, writeFileSync } from 'node:fs';
const d = new URL('..', import.meta.url).pathname, f = decodeURIComponent(d);
let h = r(f + 'src/index.html', 'utf8');
h = h.replace('/*SIM*/', () => r(f + 'src/sim.js', 'utf8')).replace('/*UI*/', () => r(f + 'src/ui.js', 'utf8'));
writeFileSync(f + 'index.html', h); console.log('index.html', (h.length / 1e6).toFixed(2), 'MB');
