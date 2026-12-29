// Galgodown rules + AI. No DOM in here, so matches can be run headless (see tools/tune.cjs).
//  1. Camps grow soldiers, as fast as the ground they own.
//  2. Drag soldiers from a camp: to empty ground builds a camp, to an enemy attacks, to your own reinforces.
//  3. Most ground when time runs out wins; wiping the enemy out wins at once.
const GG = (() => {
  const W = 100, H = 150, R = 19, SNAP = 7, SPACE = 10, SPEED = 17;
  const T = { rate: 1.1, cap: 60, cost: 5, start: 30, guard: 1.5, speed: SPEED };
  const SIZES = { short: { time: 90 }, normal: { time: 180 }, long: { time: 300 } };
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clampX = x => Math.max(5, Math.min(W - 5, x)), clampY = y => Math.max(5, Math.min(H - 5, y));
  const camp = (G, owner, x, y, n) => ({ id: G.nid++, owner, x, y, n, land: 0, flash: 0 });

  // Ground: every spot belongs to the nearest camp within reach. Returns, per cell, the camp index or -1.
  function ground(camps, cell) {
    const cw = Math.round(W / cell), ch = Math.round(H / cell), own = new Int16Array(cw * ch).fill(-1), best = new Float32Array(cw * ch).fill(R * R);
    camps.forEach((c, i) => {
      const x0 = Math.max(0, (c.x - R) / cell | 0), x1 = Math.min(cw - 1, (c.x + R) / cell | 0), y0 = Math.max(0, (c.y - R) / cell | 0), y1 = Math.min(ch - 1, (c.y + R) / cell | 0);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const q = ((x + 0.5) * cell - c.x) ** 2 + ((y + 0.5) * cell - c.y) ** 2, k = y * cw + x;
        if (q < best[k]) { best[k] = q; own[k] = i; }
      }
    });
    return { own, best, cw, ch };
  }
  const CELL = 2, FULL = Math.PI * R * R / (CELL * CELL);
  function survey(G) { // each camp's land (1 = a full circle to itself) and each side's share
    const g = ground(G.camps, CELL), n = G.camps.map(() => 0), share = [0, 0, 0];
    for (const i of g.own) if (i >= 0) n[i]++;
    G.camps.forEach((c, i) => { c.land = Math.min(1, n[i] / FULL); share[c.owner] += n[i] / g.own.length; });
    G.share = share; G.dirty = false;
  }
  const rate = c => T.rate * c.land;
  const grown = (c, t) => c.n >= T.cap ? c.n : Math.min(T.cap, c.n + rate(c) * t);
  const income = (G, o) => G.camps.reduce((s, c) => s + (c.owner === o && c.n < T.cap ? rate(c) : 0), 0);

  // Boards have 180-degree symmetry.
  function newGame(o = {}) {
    const seed = o.seed ?? (Math.random() * 1e9) | 0, Rn = rng(seed);
    const G = { camps: [], squads: [], t: 0, limit: o.limit ?? SIZES[o.size || 'normal'].time, over: 0, why: '', ev: [], seed, nid: 1, share: [0, 0, 0], passive: !!o.passive, version: 0 };
    if (o.camps) o.camps.forEach(([owner, x, y, n]) => G.camps.push(camp(G, owner, x, y, n)));
    else { const hx = 24 + Rn() * 52, hy = H - 20 - Rn() * 10; G.camps.push(camp(G, 1, hx, hy, T.start), camp(G, 2, W - hx, H - hy, T.start)); }
    survey(G);
    return G;
  }

  function campAt(camps, x, y, r = SNAP) {
    let best = null, bd = r * r;
    for (const c of camps) { const q = (c.x - x) ** 2 + (c.y - y) ** 2; if (q < bd) { bd = q; best = c; } }
    return best;
  }
  // Where would soldiers aimed here end up: at a camp, or a building site.
  function aim(G, x, y) {
    x = clampX(x); y = clampY(y);
    const c = campAt(G.camps, x, y, SPACE);
    return c ? { x: c.x, y: c.y, camp: c } : { x, y, camp: null };
  }
  const amount = (c, frac) => Math.floor(frac >= 1 ? c.n - 1 : c.n * frac);
  // Send soldiers out of a camp. Returns '' on success, otherwise why not.
  function send(G, o, fromId, x, y, frac = 0.5, count) {
    if (G.over) return 'over';
    const from = G.camps.find(c => c.id === fromId);
    if (!from || from.owner !== o) return 'notyours';
    const to = aim(G, x, y);
    if (to.camp === from) return 'same';
    const n = Math.min(count ?? amount(from, frac), Math.floor(from.n));
    if (n < 1) return 'none';
    if (!to.camp && n <= T.cost) return 'small';
    from.n -= n;
    G.squads.push({ id: G.nid++, owner: o, n, x: from.x, y: from.y, x0: from.x, y0: from.y, tx: to.x, ty: to.y });
    G.ev.push({ e: 'send', me: o, x: from.x, y: from.y, n });
    return '';
  }
  function arrive(G, q) {
    const c = campAt(G.camps, q.tx, q.ty, q.n ? SPACE - 1 : 0);
    if (!c) {
      if (q.n > T.cost) { G.camps.push(camp(G, q.owner, q.tx, q.ty, q.n - T.cost)); G.dirty = true; G.ev.push({ e: 'built', me: q.owner, x: q.tx, y: q.ty }); }
      else G.ev.push({ e: 'fizzle', me: q.owner, x: q.tx, y: q.ty });
    } else if (c.owner === q.owner) { c.n += q.n; c.flash = 1; G.ev.push({ e: 'join', me: q.owner, x: c.x, y: c.y, n: q.n }); }
    else if (q.n > c.n * T.guard) {
      G.ev.push({ e: 'taken', me: q.owner, was: c.owner, x: c.x, y: c.y, n: Math.floor(c.n) });
      c.n = q.n - c.n * T.guard; c.owner = q.owner; c.flash = 1; G.dirty = true;
    } else { c.n -= q.n / T.guard; c.flash = 0.6; G.ev.push({ e: 'hit', me: q.owner, x: c.x, y: c.y, n: q.n }); }
  }

  function step(G, dt) {
    if (G.over) return;
    G.t += dt;
    for (const c of G.camps) if (!(G.passive && c.owner === 2)) c.n = grown(c, dt);
    for (const q of G.squads) {
      const dx = q.tx - q.x, dy = q.ty - q.y, L = Math.hypot(dx, dy), m = T.speed * dt;
      if (L <= m) { q.x = q.tx; q.y = q.ty; q.done = true; } else { q.x += dx / L * m; q.y += dy / L * m; }
    }
    // squads that run into each other fight in the open
    for (const a of G.squads) if (a.owner === 1 && a.n > 0) for (const b of G.squads) if (b.owner === 2 && b.n > 0 && a.n > 0 && d(a, b) < 3.5) {
      const k = Math.min(a.n, b.n); a.n -= k; b.n -= k; G.ev.push({ e: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, n: k });
    }
    const due = G.squads.filter(q => q.done && q.n > 0);
    G.squads = G.squads.filter(q => !q.done && q.n > 0);
    due.forEach(q => arrive(G, q));
    if (G.dirty) { survey(G); G.version++; }
    const alive = o => G.camps.some(c => c.owner === o) || G.squads.some(q => q.owner === o && q.n > T.cost);
    if (!G.passive) for (const o of [1, 2]) if (!alive(o) && !G.over) { G.over = 3 - o; G.why = 'wipe'; }
    if (!G.over && G.limit && G.t >= G.limit) {
      const men = o => G.camps.concat(G.squads).reduce((s, c) => s + (c.owner === o ? c.n : 0), 0), diff = G.share[1] - G.share[2];
      G.over = Math.abs(diff) > 0.003 ? (diff > 0 ? 1 : 2) : men(1) >= men(2) ? 1 : 2; G.why = 'time';
    }
    if (G.over) G.ev.push({ e: 'over' });
  }

  // What would happen if these camps all sent soldiers to (x, y)? Used by the preview, AI and narrator.
  function forecast(G, o, ids, x, y, frac) {
    const to = aim(G, x, y), src = ids.map(id => G.camps.find(c => c.id === id)).filter(c => c && c.owner === o && c !== to.camp);
    let n = 0, eta = 0; for (const c of src) { n += Math.max(0, amount(c, frac)); eta = Math.max(eta, d(c, to) / T.speed); }
    const out = { to, src, n, eta };
    if (!to.camp) {
      // a single squad must be bigger than the digging cost
      const big = Math.max(0, ...src.map(c => amount(c, frac)));
      const after = G.camps.concat({ x: to.x, y: to.y, owner: o }), g = ground(after, 4);
      let mine = 0, theirs = 0; const before = ground(G.camps, 4).own;
      for (let k = 0; k < g.own.length; k++) { const a = g.own[k] < 0 ? 0 : after[g.own[k]].owner, b = before[k] < 0 ? 0 : G.camps[before[k]].owner; if (a === o && b !== o) { mine++; if (b) theirs++; } }
      return { ...out, kind: 'build', ok: big > T.cost, gain: mine / g.own.length, steals: theirs / g.own.length, stay: Math.max(0, n - T.cost * src.length) };
    }
    if (to.camp.owner === o) return { ...out, kind: 'join', ok: n > 0, after: Math.floor(to.camp.n + n) };
    const def = Math.floor(G.passive && to.camp.owner === 2 ? to.camp.n : grown(to.camp, eta));
    const need = Math.floor(def * T.guard) + 1;
    return { ...out, kind: 'attack', ok: n > 0, def, need, wins: n >= need, left: Math.max(0, Math.floor(n - def * T.guard)) };
  }

  // ---- AI. Same growth, same speed, no hidden bonus. Levels differ in how quickly they act,
  // how noisy their judgement is, how much they keep at home and whether they coordinate.
  const LEVELS = [
    { name: 'Cadet',       wait: 5,   noise: 0.8,  keep: 0,   defend: 0, team: 1, margin: 1.6, attack: 0.5, expand: 1,   least: 14 },
    { name: 'Soldier',     wait: 3.2, noise: 0.5,  keep: 0.2, defend: 0, team: 1, margin: 1.4, attack: 0.8, expand: 1,   least: 12 },
    { name: 'Toon Leader', wait: 2,   noise: 0.3,  keep: 0.3, defend: 1, team: 3, margin: 1.25, attack: 1.3,  expand: 1,   least: 11 },
    { name: 'Commander',   wait: 1.5, noise: 0.18, keep: 0.45, defend: 1, team: 3, margin: 1.2, attack: 1.5, expand: 1,   least: 11 },
    { name: 'Strategos',   wait: 0.8, noise: 0.04, keep: 0.5, defend: 1, team: 6, margin: 1.15, attack: 2.4, expand: 1,   least: 10 },
  ];
  function makeAI(me, level, seed) { return { me, L: { ...LEVELS[level] }, R: rng(seed ^ (me * 7919)), next: 1 + me * 0.15 }; }
  // How each camp will stand once everything on the march has landed.
  function outlook(G) {
    return G.camps.map(c => {
      const inc = G.squads.filter(q => Math.hypot(q.tx - c.x, q.ty - c.y) < SPACE - 1).map(q => ({ t: Math.hypot(q.tx - q.x, q.ty - q.y) / T.speed, o: q.owner, n: q.n })).sort((a, b) => a.t - b.t);
      let o = c.owner, n = c.n, t = 0, fell = 0, short = 0;
      for (const a of inc) {
        n = Math.min(Math.max(n, T.cap), n + rate(c) * (a.t - t)); t = a.t;
        if (a.o === o) n += a.n; else if (a.n > n * T.guard) { if (o === c.owner) { fell = a.t; short = a.n / T.guard - n; } n = a.n - n * T.guard; o = a.o; } else n -= a.n / T.guard;
      }
      return { o, n, t, fell, short };
    });
  }
  function think(G, A) {
    const { me, L, R: Rnd } = A, foe = 3 - me;
    if (G.over || G.t < A.next) return;
    A.next = G.t + L.wait * (0.6 + Rnd() * 0.8);
    const out = outlook(G), mine = G.camps.filter(c => c.owner === me), theirs = G.camps.filter(c => c.owner === foe);
    if (!mine.length) return;
    const order = A.send || send, noisy = v => v * (1 + (Rnd() - 0.5) * 2 * L.noise);
    const threat = p => theirs.reduce((m, e) => { const q = d(e, p); return q < 45 ? Math.max(m, e.n * (1 - q / 60)) : m; }, 0);
    const spare = new Map(mine.map(c => { const i = G.camps.indexOf(c); return [c, out[i].o !== me ? 0 : Math.max(0, Math.floor(Math.min(c.n - 1, out[i].n - 1) - threat(c) * L.keep))]; }));
    const left = G.limit ? G.limit - G.t : 999, moves = [];
    const gather = (to, need, maxEta) => { // nearest camps able to muster this many
      const use = []; let have = 0, eta = 0;
      for (const c of mine.filter(c => c !== to && spare.get(c) > 1).sort((a, b) => d(a, to) - d(b, to)).slice(0, L.team)) {
        const e = d(c, to) / T.speed; if (e > maxEta) break;
        const need_ = typeof need === 'function' ? need(e) : need, k = Math.min(spare.get(c), Math.ceil(need_ - have));
        use.push([c, k]); have += k; eta = e;
        if (have >= need_) return { use, have, eta };
      }
      return null;
    };
    G.camps.forEach((c, i) => {
      const o = out[i];
      if (c.owner === me && o.o !== me && L.defend) { // rescue
        const g = gather(c, o.short + 2, o.fell + 0.5);
        if (g) moves.push({ v: noisy((8 + c.land * 25) / (g.have + 8) * 3), to: c, use: g.use });
      } else if (c.owner === foe && o.o === foe) { // attack
        const g = gather(c, e => Math.ceil(Math.min(T.cap, o.n + rate(c) * e) * T.guard * L.margin) + 2, 6);
        if (!g || g.eta > left) return;
        let worth = 8 + c.land * 30 + (theirs.length === 1 ? 20 : 0);
        moves.push({ v: noisy(worth * L.attack / (g.have + 8 + g.eta * 4)), to: c, use: g.use });
      }
    });
    // expansion: the best open ground per soldier spent
    const cur = ground(G.camps, 4), sites = G.camps.concat(G.squads.filter(q => q.n > T.cost && !campAt(G.camps, q.tx, q.ty, SPACE)).map(q => ({ x: q.tx, y: q.ty })));
    const ox = Rnd() * 9, oy = Rnd() * 9;
    for (let y = 6 + oy; y < H - 5; y += 9) for (let x = 6 + ox; x < W - 5; x += 9) {
      const p = { x, y };
      if (sites.some(s => d(s, p) < SPACE + 3)) continue;
      let src = null; for (const c of mine) if (spare.get(c) >= L.least && (!src || d(c, p) < d(src, p))) src = c;
      if (!src) break;
      let gain = 0;
      const x0 = Math.max(0, (x - R) / 4 | 0), x1 = Math.min(cur.cw - 1, (x + R) / 4 | 0), y0 = Math.max(0, (y - R) / 4 | 0), y1 = Math.min(cur.ch - 1, (y + R) / 4 | 0);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const k = j * cur.cw + i, q = ((i + 0.5) * 4 - x) ** 2 + ((j + 0.5) * 4 - y) ** 2; if (q >= cur.best[k]) continue;
        const who = cur.own[k] < 0 ? 0 : G.camps[cur.own[k]].owner; gain += who === 0 ? 1 : who === foe ? 1.8 : 0.08;
      }
      const garr = Math.ceil(Math.max(L.least - T.cost, threat(p) * L.keep * 1.4)), cost = Math.max(L.least, T.cost + garr);
      if (cost > spare.get(src)) continue;
      const eta = d(src, p) / T.speed; if (eta > left) continue;
      const risk = L.keep * Math.max(0, threat(p) - garr) * 0.5;
      moves.push({ v: noisy(gain * 1.15 * L.expand / (cost + 8 + eta * 4 + risk)), to: p, use: [[src, cost]] });
    }
    moves.sort((a, b) => b.v - a.v);
    let best = moves[0];
    if (!best || best.v < 0.55) { // nothing worth it: move idle soldiers up to the front
      const full = mine.filter(c => spare.get(c) > T.cap * 0.6).sort((a, b) => b.n - a.n)[0];
      const front = theirs.length && mine.slice().sort((a, b) => Math.min(...theirs.map(e => d(a, e))) - Math.min(...theirs.map(e => d(b, e))))[0];
      if (full && front && front !== full) best = { to: front, use: [[full, spare.get(full)]] };
      else if (!full) return;
    }
    if (best) for (const [c, k] of best.use) order(G, me, c.id, best.to.x, best.to.y, 0.5, k);
  }

  return { T, W, H, R, SNAP, SPACE, SPEED, SIZES, LEVELS, rng, ground, survey, rate, income, campAt, aim, amount, send, newGame, step, forecast, outlook, makeAI, think };
})();
if (typeof module !== 'undefined') module.exports = GG;
