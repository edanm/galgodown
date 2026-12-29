// Galgodown rules + AI. No DOM in here, so matches can be run headless (see tools/tune.cjs).
// Three ideas from Go: territory pays now, influence (thickness) pays later, and a stone that
// looks dead is only asleep until somebody settles it.
const GG = (() => {
  const W = 100, H = 150, CELL = 2.5, SPEED = 30, MERGE = 6.5, ROOT = 3, MAXN = 60, TH = 0.55, EDGE = 1.15;
  const T = { base: 1.1, land: 4.5, pointIncome: 0.3, pointScore: 0.03, seal: 10, thick: 0.13, cap: 60, start: 24, mercy: 0.38 };
  const SIZES = { skirmish: { time: 90, points: 1 }, battle: { time: 180, points: 3 }, war: { time: 300, points: 5 } };
  const radius = n => 8 + 2.2 * Math.sqrt(n);
  const force = n => Math.sqrt(n);
  // influence of one stone at a distance
  const fall = (s, x, y) => { const R = radius(s.n), d2 = (s.x - x) ** 2 + (s.y - y) ** 2; return d2 >= R * R ? 0 : force(s.n) * (1 - d2 / (R * R)); };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clampX = x => Math.max(3, Math.min(W - 3, x)), clampY = y => Math.max(3, Math.min(H - 3, y));

  function newStone(G, owner, x, y, n, root = 0) { return { id: G.nid++, owner, x, y, n, root, dorm: false, flash: 0 }; }
  // Boards have 180-degree symmetry: same homes and same vital points for both sides.
  function newGame(o = {}) {
    const seed = o.seed ?? (Math.random() * 1e9) | 0, R = rng(seed), size = SIZES[o.size || 'battle'];
    const G = { stones: [], swarms: [], points: [], res: [0, T.start, T.start], t: 0, limit: o.limit ?? size.time, over: 0, why: '', ev: [], seed, nid: 1, lead: 0, dirty: 0, passive: !!o.passive,
      fa: null, fb: null, sc: null };
    if (o.stones) o.stones.forEach(([owner, x, y, n]) => G.stones.push(newStone(G, owner, x, y, n)));
    else {
      const hx = 22 + R() * 56, hy = H - 16 - R() * 8;
      G.stones.push(newStone(G, 1, hx, hy, 20), newStone(G, 2, W - hx, H - hy, 20));
    }
    const pt = (x, y) => G.points.push({ x, y, owner: 0, seal: 0 });
    if (o.points) o.points.forEach(p => pt(...p));
    else {
      if (size.points % 2) pt(W / 2, H / 2);
      const pairs = size.points >> 1;
      for (let i = 0; i < pairs; i++) {
        const x = i ? 20 + R() * 60 : 12 + R() * 16, y = i ? 38 + R() * 14 : H / 2 - 12 + R() * 24;
        pt(x, y); pt(W - x, H - y);
      }
      if (size.points === 1) G.points[0].seal = 0;
    }
    for (let i = 0; i < 20; i++) sleepCheck(G); // hand-made positions may start with sleepers
    G.ev.length = 0; refresh(G);
    return G;
  }

  // ---- fields
  function fields(stones, cell) {
    const cw = Math.round(W / cell), ch = Math.round(H / cell), f = [null, new Float32Array(cw * ch), new Float32Array(cw * ch)];
    for (const s of stones) if (!s.dorm && !s.root) addField(f[s.owner], s, cell, 1);
    return f;
  }
  function addField(arr, s, cell, sign) {
    const cw = Math.round(W / cell), ch = Math.round(H / cell), R = radius(s.n);
    const x0 = Math.max(0, (s.x - R) / cell | 0), x1 = Math.min(cw - 1, (s.x + R) / cell | 0);
    const y0 = Math.max(0, (s.y - R) / cell | 0), y1 = Math.min(ch - 1, (s.y + R) / cell | 0);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) arr[j * cw + i] += sign * fall(s, (i + 0.5) * cell, (j + 0.5) * cell);
  }
  const cellOwner = (a, b) => a > TH && a > b * EDGE ? 1 : b > TH && b > a * EDGE ? 2 : 0;
  // Area share held by each side, how much of it is secure (no enemy reach), and vital points.
  function measure(G) {
    const [, a, b] = fields(G.stones, CELL), cw = W / CELL, own = [0, 0, 0], sec = [0, 0, 0], map = new Uint8Array(a.length);
    const asleep = G.stones.filter(s => s.dorm);
    for (let k = 0; k < a.length; k++) {
      let o = cellOwner(a[k], b[k]); if (!o) continue;
      const x = (k % cw + 0.5) * CELL, y = ((k / cw | 0) + 0.5) * CELL;
      // ground around a sleeping enemy stone is still unsettled
      if (asleep.some(s => s.owner !== o && (s.x - x) ** 2 + (s.y - y) ** 2 < 56)) continue;
      const safe = (o === 1 ? b[k] : a[k]) < 0.25;
      map[k] = o + (safe ? 2 : 0); own[o]++; if (safe) sec[o]++;
    }
    const N = a.length, p = [0, 0, 0];
    for (const o of [1, 2]) p[o] = own[o] / N + T.pointScore * G.points.filter(q => q.owner === o).length;
    return { p, area: [0, own[1] / N, own[2] / N], secure: [0, sec[1] / N, sec[2] / N], map, a, b };
  }
  function refresh(G) { G.sc = measure(G); G.dirty = 0; }
  const income = (G, o) => G.passive && o === 2 ? 0 : T.base + T.land * G.sc.secure[o] + T.pointIncome * G.points.filter(q => q.owner === o).length;

  // Friendly influence from *other* stones at a point: thickness. It helps both attack and defence.
  function thickness(stones, o, x, y, skip) {
    let v = 0; for (const s of stones) if (s.owner === o && s !== skip && !s.dorm && !s.root) v += fall(s, x, y);
    return v;
  }
  const boost = t => 1 + T.thick * Math.min(5, t);
  const sealedPoint = (G, x, y) => G.points.find(p => p.seal > 0 && (p.x - x) ** 2 + (p.y - y) ** 2 < 100);
  function stoneAt(stones, x, y, r = MERGE) {
    let best = null, bd = r * r;
    for (const s of stones) { const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  }
  // What would happen if n soldiers of side o landed here. Used by play, preview and AI alike.
  function outcome(G, stones, o, x, y, n) {
    const s = stoneAt(stones, x, y);
    if (!s) return { kind: 'new' };
    if (s.owner === o) return { kind: 'feed', s };
    const att = boost(thickness(stones, o, s.x, s.y)), def = boost(thickness(stones, s.owner, s.x, s.y, s)), dmg = n * att / def;
    return { kind: 'attack', s, att, def, dmg, wins: dmg > s.n, left: Math.min(MAXN, (dmg - s.n) * def / att), need: Math.floor(s.n * def / att) + 1 };
  }
  function resolve(G, o, x, y, n, quiet) {
    const r = outcome(G, G.stones, o, x, y, n), ev = e => { if (!quiet) G.ev.push(e); };
    if (r.kind !== 'new' && sealedPoint(G, r.s.x, r.s.y) && r.kind === 'attack') { G.res[o] = Math.min(T.cap, G.res[o] + n); ev({ e: 'bounce', me: o, x, y }); return r; }
    if (r.kind === 'new') { G.stones.push(newStone(G, o, x, y, n, ROOT)); ev({ e: 'land', me: o, x, y, n }); }
    else if (r.kind === 'feed') { r.s.n = Math.min(MAXN, r.s.n + n); ev({ e: 'feed', me: o, x: r.s.x, y: r.s.y, n }); }
    else if (r.wins) {
      ev({ e: 'take', me: o, was: r.s.owner, x: r.s.x, y: r.s.y, n: Math.ceil(r.s.n) });
      r.s.owner = o; r.s.n = Math.max(1, r.left); r.s.root = 1.2; r.s.dorm = false; r.s.flash = 1;
    } else { const k = r.dmg * r.def / r.att; r.s.n = Math.max(0.6, r.s.n - r.dmg); ev({ e: 'hit', me: o, x: r.s.x, y: r.s.y, n: k }); }
    G.dirty = 1; return r;
  }

  function source(G, o, x, y) {
    let best = null, bd = Infinity;
    for (const s of G.stones) if (s.owner === o && !s.dorm) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
    return best || { x: W / 2, y: o === 1 ? H : 0 };
  }
  function place(G, o, x, y, n) {
    x = clampX(x); y = clampY(y); n = Math.floor(n);
    if (G.over || n < 1 || G.res[o] < n) return false;
    const s = stoneAt(G.stones, x, y);
    if (s && s.owner !== o && sealedPoint(G, s.x, s.y)) return false;
    if (s) { x = s.x; y = s.y; }
    const from = source(G, o, x, y), dur = Math.max(0.35, Math.hypot(from.x - x, from.y - y) / SPEED);
    G.res[o] -= n;
    G.swarms.push({ id: G.nid++, owner: o, x0: from.x, y0: from.y, tx: x, ty: y, n, t: 0, dur });
    G.ev.push({ e: 'send', me: o, n, x, y });
    return true;
  }

  // A stone sleeps while enemy influence on it outweighs friendly influence (its own included).
  function sleepCheck(G) {
    let pick = null, worst = 0;
    for (const s of G.stones) {
      if (s.root) continue;
      const own = thickness(G.stones, s.owner, s.x, s.y, s) + force(s.n), foe = thickness(G.stones, 3 - s.owner, s.x, s.y);
      const v = s.dorm ? own - foe * 1.02 : foe - own * 1.08;
      if (v > worst) { worst = v; pick = s; }
    }
    if (!pick) return;
    pick.dorm = !pick.dorm; pick.flash = 1; G.dirty = 1;
    G.ev.push({ e: pick.dorm ? 'sleep' : 'wake', me: pick.owner, x: pick.x, y: pick.y });
  }
  function pointCheck(G) {
    for (const p of G.points) {
      if (p.seal > 0) continue;
      const on = G.stones.filter(s => !s.dorm && !s.root && (s.x - p.x) ** 2 + (s.y - p.y) ** 2 < 56);
      if (on.some(s => s.owner === p.owner)) continue;
      const o = on.length ? on[0].owner : 0;
      if (o !== p.owner) { p.owner = o; if (o) p.seal = T.seal; G.dirty = 1; G.ev.push({ e: 'point', me: o, x: p.x, y: p.y }); }
    }
  }

  let beat = 0;
  function step(G, dt) {
    if (G.over) return;
    G.t += dt;
    for (const o of [1, 2]) G.res[o] = Math.min(T.cap, G.res[o] + income(G, o) * dt);
    for (const p of G.points) p.seal = Math.max(0, p.seal - dt);
    for (const s of G.stones) if (s.root) { s.root = Math.max(0, s.root - dt); if (!s.root) G.dirty = 1; }
    for (const q of G.swarms) q.t += dt;
    const due = G.swarms.filter(q => q.t >= q.dur);
    if (due.length) { G.swarms = G.swarms.filter(q => q.t < q.dur); for (const q of due) resolve(G, q.owner, q.tx, q.ty, q.n); }
    G.beat = (G.beat || 0) + dt;
    if (G.beat >= 0.1) {
      G.beat = 0; sleepCheck(G); pointCheck(G);
      if (G.dirty) refresh(G);
      if (G.limit) {
        const d = G.sc.p[1] - G.sc.p[2];
        // a lead too big to come back from ends the game early
        G.lead = G.t > G.limit * 0.5 && Math.abs(d) > T.mercy ? G.lead + 0.1 : 0;
        if (G.lead > 10) { G.over = d > 0 ? 1 : 2; G.why = 'mercy'; G.ev.push({ e: 'over' }); }
        else if (G.t >= G.limit) {
          if (Math.abs(d) > 0.004) { G.over = d > 0 ? 1 : 2; G.why = 'time'; }
          else {
            const m = [0, G.res[1], G.res[2]]; G.stones.forEach(s => m[s.owner] += s.n);
            if (G.t > G.limit + 20 || Math.abs(m[1] - m[2]) > 4) { G.over = m[1] >= m[2] ? 1 : 2; G.why = 'army'; }
          }
          if (G.over) G.ev.push({ e: 'over' });
        }
      }
    }
  }

  // ---- AI. Same income, same speed, no hidden bonus. Levels differ in how often they act,
  // how noisy their judgement is, and how much of the board they understand.
  const LEVELS = [
    { name: 'Cadet',       period: 4.6, noise: 0.9,  inf: 0,    attack: 0.3, defend: 0, safety: 0,   reply: 0, sizes: [5, 12], floor: 4 },
    { name: 'Soldier',     period: 3.2, noise: 0.55, inf: 0.1,  attack: 0.7, defend: 0, safety: 0.2, reply: 0, sizes: [5, 12], floor: 6 },
    { name: 'Toon Leader', period: 2.6, noise: 0.5,  inf: 0.2,  attack: 0.9, defend: 0, safety: 0.4, reply: 0,   sizes: [5, 12],     floor: 8 },
    { name: 'Commander',   period: 1.5, noise: 0.18, inf: 0.3,  attack: 1,   defend: 1, safety: 1,   reply: 0,   sizes: [9, 16],     floor: 40 },
    { name: 'Strategos',   period: 0.9, noise: 0.08, inf: 0.3,  attack: 1,   defend: 1, safety: 1.2, reply: 0.5, sizes: [5, 9, 16],  floor: 20 },
  ];
  const AC = 5, ACW = W / AC, ACH = H / AC, sat = v => v / (v + 2.5);
  function makeAI(me, level, seed) { return { me, L: { ...LEVELS[level] }, R: rng(seed ^ (me * 7919)), next: 0.4 + me * 0.13 }; }

  // A position as the AI sees it: judge any single placement for one side.
  function reader(G, V, me, L) {
    const foe = 3 - me, f = fields(V.stones, AC), fm = f[me], fo = f[foe], early = G.limit ? Math.max(0, 1 - G.t / G.limit) : 1;
    // worth of one cell: owned ground, ground nobody can contest, and reach into open space
    const cellV = (a, b) => {
      let v = 0;
      if (a > TH && a > b * EDGE) v = b < 0.25 ? 1 + 0.9 * early : 1; else if (b > TH && b > a * EDGE) v = a < 0.25 ? -1 - 0.9 * early : -1;
      return v + L.inf * (0.35 + early) * 1.1 * (sat(a) - sat(b));
    };
    const pointV = stones => {
      let v = 0;
      for (const p of G.points) {
        let o = 0;
        for (const s of stones) if (!s.dorm && (s.x - p.x) ** 2 + (s.y - p.y) ** 2 < 56) { o = s.owner; if (o === p.owner) break; }
        v += (o === me ? 1 : o === foe ? -1 : 0) * 30;
      }
      return v;
    };
    const basePoints = pointV(V.stones), changed = new Map(); // cell -> [a, b] while trying a move
    const poke = (s, sign) => {
      const Rr = radius(s.n), x0 = Math.max(0, (s.x - Rr) / AC | 0), x1 = Math.min(ACW - 1, (s.x + Rr) / AC | 0), y0 = Math.max(0, (s.y - Rr) / AC | 0), y1 = Math.min(ACH - 1, (s.y + Rr) / AC | 0);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const w = fall(s, (i + 0.5) * AC, (j + 0.5) * AC); if (!w) continue;
        const k = j * ACW + i; let c = changed.get(k); if (!c) changed.set(k, c = [fm[k], fo[k]]);
        c[s.owner === me ? 0 : 1] += sign * w;
      }
    };
    return function score(x, y, n) {
      const out = outcome(G, V.stones, me, x, y, n);
      if (out.kind === 'attack' && (!L.attack || sealedPoint(G, out.s.x, out.s.y))) return null;
      let stones = V.stones.slice(), mine, old = null, bonus = 0;
      if (out.kind === 'new') { mine = { owner: me, x, y, n, dorm: false }; stones.push(mine); }
      else {
        old = out.s; const i = stones.indexOf(old);
        if (out.kind === 'feed') mine = { ...old, n: Math.min(MAXN, old.n + n), dorm: false };
        else if (out.wins) mine = { ...old, owner: me, n: Math.max(1, out.left), dorm: false };
        else mine = { ...old, n: Math.max(0.6, old.n - out.dmg) };
        stones[i] = mine;
        if (out.kind === 'attack') bonus += (out.wins ? old.n + 6 : out.dmg * 0.6) * L.attack * 0.9;
      }
      changed.clear();
      if (old && !old.dorm) poke(old, -1);
      // will it (and its neighbours) be awake afterwards?
      const awake = s => thickness(stones, s.owner, s.x, s.y, s) + force(s.n) >= thickness(stones, 3 - s.owner, s.x, s.y) * 1.05;
      if (mine.owner === me || !mine.dorm) mine.dorm = !awake(mine);
      if (!mine.dorm) poke(mine, 1);
      const reach = radius(mine.n) + 6;
      for (let i = 0; i < stones.length; i++) {
        const s = stones[i];
        if (s === mine || Math.abs(s.x - x) > reach || Math.abs(s.y - y) > reach) continue;
        const up = awake(s);
        if (up === !s.dorm) continue;
        const t = { ...s, dorm: !up }; stones[i] = t; poke(s, up ? 1 : -1);
        bonus += (s.owner === me ? 1 : -1) * (up ? 1 : -1) * Math.min(20, s.n) * 0.5;
      }
      let gain = 0; for (const [k, c] of changed) gain += cellV(c[0], c[1]) - cellV(fm[k], fo[k]);
      gain += pointV(stones) - basePoints + bonus;
      // could the opponent simply take it straight back?
      if (L.safety && mine.owner === me) {
        const def = boost(thickness(stones, me, mine.x, mine.y, mine)), att = boost(thickness(stones, foe, mine.x, mine.y));
        const need = mine.n * def / att, strike = G.res[foe] * 0.8;
        const near = stones.some(s => s.owner === foe && !s.dorm && (s.x - mine.x) ** 2 + (s.y - mine.y) ** 2 < 900);
        if (near && strike > need) gain -= L.safety * (10 + mine.n * 0.6) * Math.min(1, (strike - need) / 12);
      }
      return { gain, out, mine, stones };
    };
  }
  // Every placement worth considering, best first, valued per soldier spent.
  function ideas(G, V, me, L, R, res, around) {
    const score = reader(G, V, me, L), all = [], cands = [];
    const add = (x, y) => { if (!around || (x - around.x) ** 2 + (y - around.y) ** 2 < 900) cands.push([clampX(x), clampY(y)]); };
    const ox = R() * 9, oy = R() * 9;
    for (let y = 4 + oy; y < H - 3; y += 9.5) for (let x = 4 + ox; x < W - 3; x += 9.5) add(x, y);
    for (const s of V.stones) add(s.x, s.y);
    for (const p of G.points) add(p.x, p.y);
    for (const [x, y] of cands) for (const size of L.sizes) {
      const n = Math.min(size, Math.floor(res)); if (n < 5) continue;
      const r = score(x, y, n); if (!r) continue;
      const src = source(V, me, x, y), dist = Math.hypot(src.x - x, src.y - y);
      // value per soldier spent, gently preferring quick, nearby moves
      const v = (r.gain - dist * 0.08) / Math.pow(n + 6, 0.75) * (1 + (R() - 0.5) * 2 * L.noise);
      all.push({ v, x, y, n });
      if (size >= res) break;
    }
    return all.sort((a, b) => b.v - a.v);
  }
  function think(G, A) {
    const { me, L, R } = A, foe = 3 - me;
    if (G.t < A.next || G.over) return;
    A.next = G.t + L.period * (0.7 + R() * 0.6);
    const res = G.res[me]; if (res < 5) return;
    // the board as it will look once everything in flight has arrived
    const V = { stones: G.stones.map(s => ({ ...s, root: 0 })), points: G.points, res: [0, 0, 0], ev: [], nid: G.nid };
    for (const q of [...G.swarms].sort((a, b) => (a.dur - a.t) - (b.dur - b.t))) if (q.owner === me || L.defend) {
      resolve(V, q.owner, q.tx, q.ty, q.n, true); V.stones.forEach(s => s.root = 0);
    }
    const all = ideas(G, V, me, L, R, res);
    let best = all[0];
    if (L.reply && best) { // read one move further: what is their best answer to each of my top ideas?
      const read = reader(G, V, me, L); let bs = -Infinity;
      const theirs = stones => { const a = ideas(G, { ...V, stones }, foe, { ...L, noise: 0, safety: 0, sizes: [9, 16, 25] }, () => 0.5, G.res[foe] + 3)[0]; return a ? Math.max(0, a.v) : 0; };
      const before = theirs(V.stones);
      for (const c of all.slice(0, L.width || 8)) {
        if (c !== all[0] && c.v < L.floor * 0.12) continue; // never trade a good move for a timid one
        const r = read(c.x, c.y, c.n); if (!r) continue;
        // a good move gains for me and takes away their best reply
        const sc = c.v - L.reply * (theirs(r.stones) - before);
        if (sc > bs) { bs = sc; best = c; }
      }
    }
    const pressure = res > T.cap - 8;
    if (best && (best.v > L.floor * 0.12 || pressure && best.v > 0)) (A.send || place)(G, me, best.x, best.y, best.n);
  }

  return { T, W, H, CELL, SPEED, MERGE, ROOT, MAXN, TH, SIZES, LEVELS, rng, radius, force, fall, fields, newGame, measure, refresh, income, thickness, boost, outcome, stoneAt, sealedPoint, resolve, source, place, step, makeAI, think };
})();
if (typeof module !== 'undefined') module.exports = GG;
