// Galgodown rules + AI. No DOM in here, so matches can be run headless (see tools/tune.cjs).
// The whole game: tap to send a squad, which builds a camp that colours the ground around it.
// A camp swallowed by the other colour is destroyed after a countdown. Most ground wins.
const GG = (() => {
  const W = 100, H = 150, CELL = 2.5, SPEED = 40, BUILD = 1.5, TH = 0.55, EDGE = 1.15, TOUCH = 7.5;
  const T = { refill: 3.5, max: 4, start: 3, fall: 5 };
  const SIZES = { short: { time: 75 }, normal: { time: 150 }, long: { time: 240 } };
  const POWER = [0, 9, 20, 36]; // strength of a camp at level 1, 2, 3
  const radius = level => 8 + 2.2 * Math.sqrt(POWER[level]);
  const force = level => Math.sqrt(POWER[level]);
  const fall = (c, x, y) => { const R = radius(c.level), d2 = (c.x - x) ** 2 + (c.y - y) ** 2; return d2 >= R * R ? 0 : force(c.level) * (1 - d2 / (R * R)); };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clampX = x => Math.max(4, Math.min(W - 4, x)), clampY = y => Math.max(4, Math.min(H - 4, y));
  const camp = (G, owner, x, y, level, build = 0) => ({ id: G.nid++, owner, x, y, level, build, danger: 0, flash: 0 });

  // Boards have 180-degree symmetry: both sides start with the same position.
  function newGame(o = {}) {
    const seed = o.seed ?? (Math.random() * 1e9) | 0, R = rng(seed);
    const G = { camps: [], marches: [], squads: [0, T.start, T.start], t: 0, limit: o.limit ?? SIZES[o.size || 'normal'].time, over: 0, ev: [], seed, nid: 1, beat: 0, share: [0, 0, 0], passive: !!o.passive };
    if (o.camps) o.camps.forEach(([owner, x, y, level]) => G.camps.push(camp(G, owner, x, y, level)));
    else { const hx = 24 + R() * 52, hy = H - 18 - R() * 8; G.camps.push(camp(G, 1, hx, hy, 2), camp(G, 2, W - hx, H - hy, 2)); }
    G.share = share(G.camps);
    return G;
  }

  function fields(camps, cell) {
    const cw = Math.round(W / cell), ch = Math.round(H / cell), f = [null, new Float32Array(cw * ch), new Float32Array(cw * ch)];
    for (const c of camps) if (!c.build) addField(f[c.owner], c, cell, 1);
    return f;
  }
  function addField(arr, c, cell, sign) {
    const cw = Math.round(W / cell), ch = Math.round(H / cell), R = radius(c.level);
    const x0 = Math.max(0, (c.x - R) / cell | 0), x1 = Math.min(cw - 1, (c.x + R) / cell | 0), y0 = Math.max(0, (c.y - R) / cell | 0), y1 = Math.min(ch - 1, (c.y + R) / cell | 0);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) arr[j * cw + i] += sign * fall(c, (i + 0.5) * cell, (j + 0.5) * cell);
  }
  const owns = (a, b) => a > TH && a > b * EDGE;
  function share(camps) { // fraction of the field each side holds
    const [, a, b] = fields(camps, CELL), out = [0, 0, 0];
    for (let k = 0; k < a.length; k++) { if (owns(a[k], b[k])) out[1]++; else if (owns(b[k], a[k])) out[2]++; }
    out[1] /= a.length; out[2] /= a.length; return out;
  }
  // Is this camp swallowed: does the other side push harder on it than its own side does?
  function swallowed(camps, c) {
    let own = 0, foe = 0;
    for (const d of camps) { if (d.build && d !== c) continue; const v = fall(d, c.x, c.y); if (d.owner === c.owner) own += v; else foe += v; }
    return foe > own;
  }
  function campAt(camps, x, y, r = TOUCH) {
    let best = null, bd = r * r;
    for (const c of camps) { const d = (c.x - x) ** 2 + (c.y - y) ** 2; if (d < bd) { bd = d; best = c; } }
    return best;
  }
  // What would a squad sent here do? Used by the player's preview, the AI and the narrator.
  function preview(G, o, x, y, camps = G.camps) {
    x = clampX(x); y = clampY(y);
    const hit = campAt(camps, x, y);
    if (hit && hit.owner !== o) return { kind: 'enemy', x: hit.x, y: hit.y, camp: hit };
    if (hit && hit.level >= 3) return { kind: 'max', x: hit.x, y: hit.y, camp: hit };
    const c = hit ? { ...hit, level: hit.level + 1, build: 0, id: hit.id } : { id: -1, owner: o, x, y, level: 1, build: 0, danger: 0 };
    const after = camps.map(d => d === hit ? c : { ...d, build: 0 }); if (!hit) after.push(c);
    const takes = after.filter(d => d.owner !== o && swallowed(after, d));
    const saves = camps.filter(d => d.owner === o && swallowed(camps, d)).map(d => after[camps.indexOf(d)]).filter(d => !swallowed(after, d));
    // once the camps it swallows are gone, is the new one still safe?
    const left = after.filter(d => !takes.includes(d));
    return { kind: hit ? 'grow' : 'build', x: c.x, y: c.y, camp: c, after, takes, saves, risky: swallowed(left, c) };
  }

  function source(G, o, x, y) {
    let best = null, bd = Infinity;
    for (const c of G.camps) if (c.owner === o) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd && d > 1) { bd = d; best = c; } }
    return best || { x: W / 2, y: o === 1 ? H : 0 };
  }
  // Send one squad. Returns '' on success, otherwise why not.
  function place(G, o, x, y) {
    if (G.over) return 'over';
    if (G.squads[o] < 1) return 'empty';
    x = clampX(x); y = clampY(y);
    const hit = campAt(G.camps, x, y);
    if (hit) { if (hit.owner !== o) return 'enemy'; if (hit.level >= 3) return 'max'; x = hit.x; y = hit.y; }
    const from = source(G, o, x, y), dur = Math.max(0.5, Math.hypot(from.x - x, from.y - y) / SPEED);
    G.squads[o] -= 1;
    G.marches.push({ id: G.nid++, owner: o, x0: from.x, y0: from.y, tx: x, ty: y, t: 0, dur });
    G.ev.push({ e: 'send', me: o, x, y });
    return '';
  }
  function arrive(G, m) {
    const hit = campAt(G.camps, m.tx, m.ty, TOUCH - 1);
    if (hit && hit.owner !== m.owner) { G.squads[m.owner] = Math.min(T.max, G.squads[m.owner] + 1); G.ev.push({ e: 'bounce', me: m.owner, x: m.tx, y: m.ty }); }
    else if (hit) { if (hit.level < 3) hit.level++; hit.flash = 1; G.ev.push({ e: 'grow', me: m.owner, x: hit.x, y: hit.y }); }
    else { G.camps.push(camp(G, m.owner, m.tx, m.ty, 1, BUILD)); G.ev.push({ e: 'arrive', me: m.owner, x: m.tx, y: m.ty }); }
  }

  function step(G, dt) {
    if (G.over) return;
    G.t += dt;
    for (const o of [1, 2]) if (!(G.passive && o === 2)) G.squads[o] = Math.min(T.max, G.squads[o] + dt / T.refill);
    for (const m of G.marches) m.t += dt;
    const due = G.marches.filter(m => m.t >= m.dur);
    if (due.length) { G.marches = G.marches.filter(m => m.t < m.dur); due.forEach(m => arrive(G, m)); }
    for (const c of G.camps) if (c.build) { c.build = Math.max(0, c.build - dt); if (!c.build) G.ev.push({ e: 'built', me: c.owner, x: c.x, y: c.y }); }
    G.beat += dt;
    if (G.beat < 0.1) return;
    const span = G.beat; G.beat = 0;
    for (const c of G.camps) {
      if (c.build) continue;
      if (swallowed(G.camps, c)) { if (!c.danger) G.ev.push({ e: 'danger', me: c.owner, x: c.x, y: c.y }); c.danger += span; }
      else if (c.danger) { c.danger = Math.max(0, c.danger - span * 2); if (!c.danger) G.ev.push({ e: 'safe', me: c.owner, x: c.x, y: c.y }); }
    }
    const dead = G.camps.filter(c => c.danger >= T.fall);
    if (dead.length) { G.camps = G.camps.filter(c => c.danger < T.fall); dead.forEach(c => G.ev.push({ e: 'lost', me: c.owner, x: c.x, y: c.y, level: c.level })); }
    G.share = share(G.camps);
    if (G.limit && G.t >= G.limit) {
      const d = G.share[1] - G.share[2];
      if (Math.abs(d) > 0.003) G.over = d > 0 ? 1 : 2;
      else if (G.t > G.limit + 20) G.over = G.camps.filter(c => c.owner === 1).length >= G.camps.filter(c => c.owner === 2).length ? 1 : 2;
      if (G.over) G.ev.push({ e: 'over' });
    }
  }

  // ---- AI. Same refill, same speed, no hidden bonus. Levels differ in how quickly they act,
  // how noisy their judgement is, and how much they understand.
  const LEVELS = [
    { name: 'Cadet',       wait: 3.5, noise: 0.9,  take: 0,   safe: 0,   grow: 0.3, reply: 0 },
    { name: 'Soldier',     wait: 2.2, noise: 0.55, take: 0.3, safe: 0.2, grow: 0.6, reply: 0 },
    { name: 'Toon Leader', wait: 1.2, noise: 0.3,  take: 0.7, safe: 0.6, grow: 1,   reply: 0 },
    { name: 'Commander',   wait: 1.5, noise: 0.1,  take: 1,   safe: 2,   grow: 2,   reply: 0 },
    { name: 'Strategos',   wait: 2.3, noise: 0.03, take: 1,   safe: 3,   grow: 2,   reply: 0.5 },
  ];
  const AC = 5;
  function makeAI(me, level, seed) { return { me, L: { ...LEVELS[level] }, R: rng(seed ^ (me * 7919)), next: 0.8 + me * 0.2 }; }
  // Every placement worth considering, best first.
  function ideas(G, camps, me, L, R) {
    const foe = 3 - me, built = camps.map(c => ({ ...c, build: 0 })), f = fields(built, AC), cands = [], out = [];
    const soft = (a, b) => (owns(a, b) ? 1 : owns(b, a) ? -1 : 0) + 0.12 * (a / (a + 2) - b / (b + 2));
    const ox = R() * 9, oy = R() * 9;
    for (let y = 5 + oy; y < H - 4; y += 9) for (let x = 5 + ox; x < W - 4; x += 9) cands.push([x, y]);
    for (const c of built) cands.push(c.owner === me ? [c.x, c.y] : [c.x + (R() - 0.5) * 22, c.y + (R() - 0.5) * 22]);
    for (const [x, y] of cands) {
      const p = preview(G, me, x, y, built);
      if (p.kind === 'enemy' || p.kind === 'max') continue;
      // ground gained, counting the camps this would destroy as already gone
      const next = p.after.filter(c => !(L.take && p.takes.includes(c)) && !(p.risky && L.safe && c === p.camp));
      const g = fields(next, AC); let area = 0;
      for (let k = 0; k < g[me].length; k++) area += soft(g[me][k], g[foe][k]) - soft(f[me][k], f[foe][k]);
      let v = area;
      v += L.take * p.takes.reduce((s, c) => s + 6 + c.level * 4, 0);
      v += L.safe * p.saves.reduce((s, c) => s + 8 + c.level * 4, 0);
      if (p.risky) v -= L.safe * 10;
      if (p.kind === 'grow') v = v * L.grow - 2;
      v *= 1 + (R() - 0.5) * 2 * L.noise;
      out.push({ v, x: p.x, y: p.y, p });
    }
    return out.sort((a, b) => b.v - a.v);
  }
  function think(G, A) {
    const { me, L, R } = A, foe = 3 - me;
    if (G.over || G.t < A.next || G.squads[me] < 1) return;
    A.next = G.t + L.wait * (0.6 + R() * 0.8);
    const camps = G.camps.slice(); // the board once everything in flight has landed
    for (const m of G.marches) {
      const hit = campAt(camps, m.tx, m.ty);
      if (!hit) camps.push({ id: 0, owner: m.owner, x: m.tx, y: m.ty, level: 1, build: 0, danger: 0 });
      else if (hit.owner === m.owner && hit.level < 3) camps[camps.indexOf(hit)] = { ...hit, level: hit.level + 1 };
    }
    const all = ideas(G, camps, me, L, R);
    let best = all[0];
    if (L.reply && best && G.squads[foe] >= 1) { // what is their best answer to each of my top ideas?
      const theirs = cs => { const a = ideas(G, cs, foe, { ...L, noise: 0 }, () => 0.5)[0]; return a ? Math.max(0, a.v) : 0; };
      const before = theirs(camps); let bs = -Infinity;
      for (const c of all.slice(0, 7)) { const s = c.v - L.reply * (theirs(c.p.after.filter(d => !c.p.takes.includes(d))) - before); if (s > bs) { bs = s; best = c; } }
    }
    if (best && (best.v > 1 || G.squads[me] >= T.max - 0.2)) (A.send || place)(G, me, best.x, best.y);
  }

  return { T, W, H, CELL, SPEED, BUILD, TH, TOUCH, SIZES, LEVELS, rng, radius, force, fall, fields, share, swallowed, campAt, preview, source, newGame, place, step, makeAI, think };
})();
if (typeof module !== 'undefined') module.exports = GG;
