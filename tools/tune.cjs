// AI-vs-AI matches: node tools/tune.cjs [games] [size]
const GG = require('../src/sim.js'); Object.assign(GG.T, JSON.parse(process.env.T || '{}')); if (process.env.L5) Object.assign(GG.LEVELS[4], JSON.parse(process.env.L5)); if (process.env.L4) Object.assign(GG.LEVELS[3], JSON.parse(process.env.L4)); const N = +process.argv[2] || 60;
function play(size, a, b, seed) {
  const G = GG.newGame({ size, seed }), A = [GG.makeAI(1, a, seed), GG.makeAI(2, b, seed + 5)];
  let cap = 0, choke = 0;
  while (!G.over && G.t < 900) { const o = G.t * 30 & 1; GG.think(G, A[o]); GG.think(G, A[1 - o]); GG.step(G, 1 / 30);
    for (const e of G.ev) { if (e.e === 'capture') cap++; if (e.e === 'choke') choke++; } G.ev.length = 0; }
  return { w: G.over, t: G.t, why: G.why, cap, choke };
}
function row(size, a, b) {
  const r = []; for (let i = 0; i < N; i++) r.push(play(size, a, b, 1000 + i * 17));
  const ts = r.map(x => x.t).sort((x, y) => x - y), av = k => (r.reduce((s, x) => s + x[k], 0) / N).toFixed(1);
  console.log(size.padEnd(9), `L${a + 1} v L${b + 1}`, 'P1 win', (r.filter(x => x.w === 1).length / N * 100).toFixed(0) + '%', 'median', ts[N >> 1].toFixed(0) + 's', 'p10-90', ts[N / 10 | 0].toFixed(0) + '-' + ts[N * .9 | 0].toFixed(0), 'gate', '(' + ts[ts.length-1].toFixed(0) + ' max)', (r.filter(x => x.why === 'gate').length / N * 100).toFixed(0) + '%', 'chokes', av('choke'), 'captures', av('cap'));
}
for (const size of process.argv[3] ? [process.argv[3]] : ['skirmish', 'battle', 'war']) { if (process.env.PAIRS) { process.env.PAIRS.split(' ').forEach(p => row(size, +p[0] - 1, +p[1] - 1)); continue; } for (let l = 0; l < 4; l++) row(size, l + 1, l); row(size, 2, 2); row(size, 4, 4); }
