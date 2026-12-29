// AI-vs-AI matches:  node tools/tune.cjs [games] [size]
// PAIRS="54 33" picks levels, A='{"reply":0}' / B='{...}' override player 1 / player 2.
const GG = require('../src/sim.js');
Object.assign(GG.T, JSON.parse(process.env.T || '{}'));
const N = +process.argv[2] || 30, size = process.argv[3] || 'normal';
const oa = JSON.parse(process.env.A || '{}'), ob = JSON.parse(process.env.B || '{}');
function play(a, b, seed) {
  const G = GG.newGame({ size, seed }), A = [GG.makeAI(1, a, seed), GG.makeAI(2, b, seed + 5)];
  Object.assign(A[0].L, oa); Object.assign(A[1].L, ob);
  const c = { send: 0, grow: 0, lost: 0, safe: 0 }; let flips = 0, sign = 0, k = 0;
  while (!G.over) {
    GG.think(G, A[k & 1]); GG.think(G, A[1 - (k++ & 1)]); GG.step(G, 0.1);
    for (const e of G.ev) if (e.e in c) c[e.e]++; G.ev.length = 0;
    const d = G.share[1] - G.share[2]; if (Math.abs(d) > 0.02 && Math.sign(d) !== sign) { if (sign) flips++; sign = Math.sign(d); }
  }
  return { w: G.over, p: G.share, camps: G.camps.length, flips, ...c };
}
for (const pair of (process.env.PAIRS || '21 32 43 54').split(' ')) {
  const r = []; for (let i = 0; i < N; i++) r.push(play(pair[0] - 1, pair[1] - 1, 1000 + i * 17));
  const av = f => r.reduce((s, x) => s + f(x), 0) / N;
  console.log(size, `L${pair[0]} v L${pair[1]}`, 'P1 win', (av(x => x.w === 1) * 100).toFixed(0) + '%', 'ground', (av(x => x.p[1]) * 100).toFixed(0), (av(x => x.p[2]) * 100).toFixed(0),
    'camps', av(x => x.camps).toFixed(0), 'moves', av(x => x.send).toFixed(0), 'grow', av(x => x.grow).toFixed(1), 'destroyed', av(x => x.lost).toFixed(1), 'rescued', av(x => x.safe).toFixed(1), 'leadflips', av(x => x.flips).toFixed(1));
}
