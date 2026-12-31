// AI-vs-AI matches:  node tools/tune.cjs [games] [size]
// PAIRS="54 33" picks levels, A='{"far":0}' / B='{...}' override player 1 / player 2.
const GG = require('../src/sim.js');
Object.assign(GG.T, JSON.parse(process.env.T || '{}'));
const N = +process.argv[2] || 30, size = process.argv[3] || 'normal';
const oa = JSON.parse(process.env.A || '{}'), ob = JSON.parse(process.env.B || '{}');
function play(a, b, seed) {
  const G = GG.newGame({ size, seed, extras: JSON.parse(process.env.X || '{}') }), A = [GG.makeAI(1, a, seed), GG.makeAI(2, b, seed + 5)];
  Object.assign(A[0].L, oa); Object.assign(A[1].L, ob);
  const c = { built: 0, taken: 0, hit: 0 }; let flips = 0, sign = 0, k = 0;
  while (!G.over) {
    GG.think(G, A[k & 1]); GG.think(G, A[1 - (k++ & 1)]); GG.step(G, 0.1);
    for (const e of G.ev) if (e.e in c) c[e.e]++; G.ev.length = 0;
    const d = G.share[1] - G.share[2]; if (Math.abs(d) > 0.03 && Math.sign(d) !== sign) { if (sign) flips++; sign = Math.sign(d); }
  }
  return { w: G.over, t: G.t, hq: G.why === 'hq', camps: G.camps.length, g1: G.share[1] * 100, g2: G.share[2] * 100, flips, ...c };
}
for (const pair of (process.env.PAIRS || '21 32 43 54').split(' ')) {
  const r = []; for (let i = 0; i < N; i++) r.push(play(pair[0] - 1, pair[1] - 1, 1000 + i * 17));
  const av = f => r.reduce((s, x) => s + f(x), 0) / N, ts = r.map(x => x.t).sort((a, b) => a - b);
  console.log(size, `L${pair[0]} v L${pair[1]}`, 'P1 win', (av(x => x.w === 1) * 100).toFixed(0) + '%', 'len', ts[0].toFixed(0) + '/' + ts[N >> 1].toFixed(0) + '/' + ts[N - 1].toFixed(0),
    'hq', (av(x => x.hq) * 100).toFixed(0) + '%', 'camps', av(x => x.camps).toFixed(0), 'ground', av(x => x.g1).toFixed(0), av(x => x.g2).toFixed(0), 'taken', av(x => x.taken).toFixed(1), 'flips', av(x => x.flips).toFixed(1));
}
