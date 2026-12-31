// Galgodown rules + AI. No DOM in here, so matches can be run headless (see tools/tune.cjs).
//  1. Every camp takes the ground around it, and grows as fast as the ground that is its alone.
//  2. Friendly camps close together share ground (slower) but wall each other in (harder to take).
//  3. Drag soldiers from a camp: to empty ground builds a camp, to an enemy attacks, to your own reinforces.
//  4. Fights are one for one. Capture the enemy HQ to win; if time runs out, most ground wins.
//  Rocks, factories and bunkers are optional extras; a map code restores a map and its extras.
const GG = (() => {
  const W = 100, H = 150, R = 20, SNAP = 7, SPACE = 11, SPEED = 9, GRID = 4, NEAR = 27, CELL = 2, FULL = Math.PI * R * R / (CELL * CELL);
  const T = { hq: 3, grow: 1.1, least: 0.15, factory: 0.7, wall: 8, walls: 2, cap: 60, cost: 5, start: 30, garrison: 10, fort: 30, bunker: 25, mend: 2, speed: SPEED };
  const SIZES = { short: { time: 120 }, normal: { time: 210 }, long: { time: 330 } };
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
  const clampX = x => Math.max(7, Math.min(W - 7, x)), clampY = y => Math.max(7, Math.min(H - 7, y));
  const inRock = (rocks, x, y, pad = 0) => rocks.some(k => (k.x - x) ** 2 + (k.y - y) ** 2 < (k.r + pad) ** 2);
  function segDist(px, py, a, b) { // distance from a point to the segment a-b
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
  }
  const clear = (rocks, a, b, pad = 1) => !rocks.some(k => segDist(k.x, k.y, a, b) < k.r + pad);
  // ---- marching around rocks: straight if possible, else A* on a coarse grid, then straightened
  function route(G, from, to) {
    const rocks = G.rocks;
    if (clear(rocks, from, to)) return [[to.x, to.y]];
    const cw = Math.round(W / GRID), ch = Math.round(H / GRID), at = p => Math.min(ch - 1, p.y / GRID | 0) * cw + Math.min(cw - 1, p.x / GRID | 0);
    const pt = k => ({ x: (k % cw + 0.5) * GRID, y: ((k / cw | 0) + 0.5) * GRID }), start = at(from), goal = at(to);
    const cost = new Float32Array(cw * ch).fill(Infinity), prev = new Int16Array(cw * ch).fill(-1), done = new Uint8Array(cw * ch), open = [start]; cost[start] = 0;
    while (open.length) {
      let bi = 0, bv = Infinity; for (let i = 0; i < open.length; i++) { const v = cost[open[i]] + d(pt(open[i]), to); if (v < bv) { bv = v; bi = i; } }
      const u = open.splice(bi, 1)[0]; if (u === goal) break; if (done[u]) continue; done[u] = 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = u % cw + dx, y = (u / cw | 0) + dy; if (x < 0 || y < 0 || x >= cw || y >= ch) continue;
        const v = y * cw + x, p = pt(v); if (done[v] || v !== goal && inRock(rocks, p.x, p.y, 1.5)) continue;
        const c = cost[u] + Math.hypot(dx, dy); if (c < cost[v]) { cost[v] = c; prev[v] = u; open.push(v); }
      }
    }
    const cells = []; for (let k = prev[goal]; k >= 0 && k !== start; k = prev[k]) cells.unshift(pt(k));
    cells.push({ x: to.x, y: to.y });
    const path = []; let cur = from;
    for (let i = 0; i < cells.length;) {
      let j = cells.length - 1; while (j > i && !clear(rocks, cur, cells[j], 0.5)) j--;
      cur = cells[j]; path.push([cur.x, cur.y]); i = j + 1;
    }
    return path;
  }
  const pathLen = (from, path) => path.reduce((a, [x, y]) => [a[0] + Math.hypot(x - a[1], y - a[2]), x, y], [0, from.x, from.y])[0];

  // ---------- ground. Every spot belongs to the nearest held camp within reach; rocks belong to nobody.
  function ground(camps, cell, rocks = []) {
    const cw = Math.round(W / cell), ch = Math.round(H / cell), own = new Int16Array(cw * ch).fill(-1), best = new Float32Array(cw * ch).fill(R * R);
    for (const k of rocks) for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (((x + 0.5) * cell - k.x) ** 2 + ((y + 0.5) * cell - k.y) ** 2 < k.r * k.r) best[y * cw + x] = 0;
    camps.forEach((c, i) => {
      if (!c.owner) return;
      const x0 = Math.max(0, (c.x - R) / cell | 0), x1 = Math.min(cw - 1, (c.x + R) / cell | 0), y0 = Math.max(0, (c.y - R) / cell | 0), y1 = Math.min(ch - 1, (c.y + R) / cell | 0);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const q = ((x + 0.5) * cell - c.x) ** 2 + ((y + 0.5) * cell - c.y) ** 2, k = y * cw + x;
        if (q < best[k]) { best[k] = q; own[k] = i; }
      }
    });
    return { own, best, cw, ch };
  }
  const neighbours = (camps, c) => c.owner ? camps.filter(o => o !== c && o.owner === c.owner && d(o, c) <= NEAR) : [];
  // Each camp's land (1 = a whole circle to itself), its neighbours, and each side's share of the field.
  function survey(G) {
    const g = ground(G.camps, CELL, G.rocks), n = G.camps.map(() => 0), share = [0, 0, 0];
    let open = 0; for (let k = 0; k < g.own.length; k++) if (g.best[k] > 0) open++;
    for (const i of g.own) if (i >= 0) n[i]++;
    G.camps.forEach((c, i) => { c.land = Math.min(1, n[i] / FULL); c.friends = neighbours(G.camps, c).length; share[c.owner] += n[i] / open; });
    G.share = share; G.version = (G.version || 0) + 1;
  }
  const hqOf = (G, o) => G.camps.find(c => c.hq === o);
  // how fast a camp grows: the headquarters is a fast fixed source, the rest live off their own ground
  const landRate = land => T.grow * Math.max(T.least, land);
  const rate = (G, c) => !c.owner ? 0 : (c.hq === c.owner ? T.hq : landRate(c.land)) + (c.kind === 'factory' ? T.factory : 0);
  // walls: fixed for an HQ or bunker, otherwise earned from close friends
  const maxWall = c => c.hq && c.hq === c.owner ? T.fort : (c.kind === 'bunker' ? T.bunker : 0) + T.wall * Math.min(T.walls, c.friends || 0);
  const grown = (G, c, t) => c.n >= T.cap ? c.n : Math.min(T.cap, c.n + rate(G, c) * t);
  const army = (G, o) => G.camps.concat(G.squads).reduce((s, c) => s + (c.owner === o ? c.n : 0), 0);
  const income = (G, o) => G.camps.reduce((s, c) => s + (c.owner === o && c.n < T.cap ? rate(G, c) : 0), 0);
  const defence = c => c.n + Math.floor(c.wall);
  const camp = (G, owner, x, y, n, kind = '', hq = 0) => ({ id: G.nid++, owner, x, y, n, kind, hq, wall: hq ? T.fort : kind === 'bunker' ? T.bunker : 0, land: 0, friends: 0, flash: 0 });

  // ---------- maps and codes
  const MAPS = ['Open Ground', 'The Ridge', 'Crossroads', 'The Narrows', 'Scattered Rocks', 'Twin Passes'];
  const EXTRAS = ['rocks', 'factories', 'bunkers'];
  const DEFAULTS = { rocks: true, factories: true, bunkers: false };
  // A map code is six characters: which extras are on, then the seed.
  const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', SEEDS = 32 ** 5;
  function encode(seed, extras) {
    let out = ABC[EXTRAS.reduce((m, k, i) => m | (extras[k] ? 1 << i : 0), 0)], v = seed;
    for (let i = 0; i < 5; i++) { out += ABC[v % 32]; v = v / 32 | 0; }
    return out;
  }
  function decode(code) {
    const t = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (t.length !== 6 || [...t].some(ch => !ABC.includes(ch)) || ABC.indexOf(t[0]) > 15) return null;
    const mask = ABC.indexOf(t[0]); let seed = 0; for (let i = 5; i > 0; i--) seed = seed * 32 + ABC.indexOf(t[i]);
    return { seed, extras: Object.fromEntries(EXTRAS.map((k, i) => [k, !!(mask & 1 << i)])) };
  }
  function makeMap(G, R_) { // mirrored through the centre so neither side is favoured
    const style = R_() * MAPS.length | 0, rocks = [], mirror = p => ({ ...p, x: W - p.x, y: H - p.y });
    const free = (x, y, r) => G.camps.every(c => Math.hypot(c.x - x, c.y - y) > r + 16) && rocks.every(k => Math.hypot(k.x - x, k.y - y) > k.r + r + 11);
    const rock = (x, y, r) => { const a = { x, y, r }, b = mirror(a); if (!free(x, y, r) || !free(b.x, b.y, r) || Math.hypot(x - b.x, y - b.y) < 2 * r + 11 && Math.hypot(x - b.x, y - b.y) > 1) return; rocks.push(a); if (Math.hypot(x - b.x, y - b.y) > 1) rocks.push(b); };
    if (style === 1) { rock(12, 68, 9); rock(27, 71, 8); }
    if (style === 2) { rock(22, 52, 10); rock(78, 52, 10); }
    if (style === 3) { rock(10, 75, 10); rock(27, 75, 10); }
    if (style === 4) for (let i = 0; i < 40 && rocks.length < 8; i++) rock(10 + R_() * 80, 30 + R_() * 45, 4 + R_() * 4);
    if (style === 5) { rock(50, 75, 11); rock(9, 75, 9); }
    if (style === 0) rock(14 + R_() * 72, 35 + R_() * 30, 6 + R_() * 4);
    G.rocks = rocks; G.map = MAPS[style];
    const site = (x, y, kind) => G.camps.push(camp(G, 0, x, y, T.garrison, kind));
    const spot = (x, y) => !inRock(rocks, x, y, 9) && G.camps.every(c => Math.hypot(c.x - x, c.y - y) > 26);
    const kinds = R_() < 0.5 ? ['factory', 'bunker'] : ['bunker', 'factory'];
    if (spot(W / 2, H / 2)) site(W / 2, H / 2, 'factory');
    const pairs = 1 + (R_() < 0.6);
    for (let i = 0, made = 0; i < 80 && made < pairs; i++) {
      const x = 14 + R_() * 72, y = 40 + R_() * 34, m = mirror({ x, y });
      if (spot(x, y) && spot(m.x, m.y) && Math.hypot(x - m.x, y - m.y) > 26) { site(x, y, kinds[made]); site(m.x, m.y, kinds[made]); made++; }
    }
  }
  function newGame(o = {}) {
    const from = o.code && decode(o.code), seed = (from ? from.seed : o.seed ?? Math.random() * SEEDS | 0) % SEEDS, Rn = rng(seed);
    const extras = { ...DEFAULTS, ...(from ? from.extras : o.extras) };
    const G = { extras, code: encode(seed, extras), camps: [], rocks: o.rocks || [], map: '', home: [null, null, null], squads: [], t: 0, limit: o.limit ?? SIZES[o.size || 'normal'].time, over: 0, why: '', ev: [], seed, nid: 1, passive: !!o.passive };
    if (o.camps) o.camps.forEach(([owner, x, y, n, kind, hq]) => G.camps.push(camp(G, owner, x, y, n, kind, hq ? owner : 0)));
    else {
      const hx = 24 + Rn() * 52, hy = H - 18 - Rn() * 8;
      G.camps.push(camp(G, 1, hx, hy, T.start, '', 1), camp(G, 2, W - hx, H - hy, T.start, '', 2));
      makeMap(G, Rn);
      // the whole layout is always drawn, then switched-off extras are removed: toggling never reshuffles a map
      if (!extras.rocks) G.rocks = [];
      G.camps = G.camps.filter(c => c.owner || (c.kind === 'factory' ? extras.factories : extras.bunkers));
    }
    for (const o_ of [1, 2]) { const h = hqOf(G, o_); if (h) G.home[o_] = { x: h.x, y: h.y }; }
    survey(G);
    for (const c of G.camps) c.wall = maxWall(c);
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
    let c = campAt(G.camps, x, y, SPACE);
    if (c) return { x: c.x, y: c.y, camp: c };
    for (const k of G.rocks) { // aimed at rock: slide to its edge
      const q = Math.hypot(x - k.x, y - k.y); if (q < k.r + 4) { const a = q ? (x - k.x) / q : 1, b = q ? (y - k.y) / q : 0; x = clampX(k.x + a * (k.r + 4)); y = clampY(k.y + b * (k.r + 4)); }
    }
    return { x, y, camp: null };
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
    const path = route(G, from, to);
    G.squads.push({ id: G.nid++, owner: o, n, x: from.x, y: from.y, path, i: 0, tx: to.x, ty: to.y });
    G.ev.push({ e: 'send', me: o, x: from.x, y: from.y, n });
    return '';
  }
  function arrive(G, q) {
    const c = campAt(G.camps, q.tx, q.ty, SPACE - 1);
    if (!c) {
      if (q.n > T.cost) { G.camps.push(camp(G, q.owner, q.tx, q.ty, q.n - T.cost)); G.ev.push({ e: 'built', me: q.owner, x: q.tx, y: q.ty }); survey(G); }
      else G.ev.push({ e: 'fizzle', me: q.owner, x: q.tx, y: q.ty });
      return;
    }
    if (c.owner === q.owner) { c.n += q.n; c.flash = 1; G.ev.push({ e: 'join', me: q.owner, x: c.x, y: c.y, n: q.n }); return; }
    const wall = Math.floor(c.wall), total = c.n + wall; // one for one; bunker walls take the first hits
    if (q.n > total) {
      G.ev.push({ e: 'taken', me: q.owner, was: c.owner, x: c.x, y: c.y, n: Math.floor(c.n), kind: c.kind });
      const headquarters = c.hq && c.hq === c.owner;
      c.n = q.n - total; c.wall = 0; c.owner = q.owner; c.flash = 1;
      if (headquarters) { G.over = q.owner; G.why = 'hq'; }
      survey(G);
    } else {
      c.wall -= Math.min(wall, q.n); c.n = Math.max(0, c.n - Math.max(0, q.n - wall)); c.flash = 0.6;
      G.ev.push({ e: 'hit', me: q.owner, x: c.x, y: c.y, n: q.n });
    }
  }

  function step(G, dt) {
    if (G.over) return;
    G.t += dt;
    for (const c of G.camps) {
      if (!(G.passive && c.owner === 2)) c.n = grown(G, c, dt);
      c.wall = Math.min(maxWall(c), c.wall + T.mend * dt); // walls get rebuilt, and fall when friends are lost
    }
    for (const q of G.squads) {
      let m = T.speed * dt;
      while (m > 0 && !q.done) {
        const [px, py] = q.path[q.i], dx = px - q.x, dy = py - q.y, L = Math.hypot(dx, dy);
        if (L <= m) { q.x = px; q.y = py; m -= L; if (++q.i >= q.path.length) { q.i--; q.done = true; } }
        else { q.x += dx / L * m; q.y += dy / L * m; m = 0; }
      }
    }
    // squads that run into each other fight in the open
    for (const a of G.squads) if (a.owner === 1 && a.n > 0) for (const b of G.squads) if (b.owner === 2 && b.n > 0 && a.n > 0 && d(a, b) < 4) {
      const k = Math.min(a.n, b.n); a.n -= k; b.n -= k; G.ev.push({ e: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, n: k });
    }
    const due = G.squads.filter(q => q.done && q.n > 0);
    G.squads = G.squads.filter(q => !q.done && q.n > 0);
    for (const q of due) if (!G.over) arrive(G, q);
    if (!G.over && G.limit && G.t >= G.limit) {
      const gap = G.share[1] - G.share[2];
      G.over = Math.abs(gap) > 0.003 ? (gap > 0 ? 1 : 2) : army(G, 1) >= army(G, 2) ? 1 : 2; G.why = 'time';
    }
    if (G.over) G.ev.push({ e: 'over' });
  }

  // What would happen if these camps all sent soldiers to (x, y)? Used by the preview, AI and narrator.
  function forecast(G, o, ids, x, y, frac) {
    const to = aim(G, x, y), src = ids.map(id => G.camps.find(c => c.id === id)).filter(c => c && c.owner === o && c !== to.camp);
    let n = 0, eta = 0; for (const c of src) { n += Math.max(0, amount(c, frac)); eta = Math.max(eta, pathLen(c, route(G, c, to)) / T.speed); }
    const out = { to, src, n, eta };
    if (!to.camp) {
      const big = Math.max(0, ...src.map(c => amount(c, frac)));
      const me = { x: to.x, y: to.y, owner: o, kind: '', hq: 0 }, after = G.camps.concat(me), g = ground(after, CELL, G.rocks);
      let mine = 0; for (const i of g.own) if (i === after.length - 1) mine++;
      const near = neighbours(after, me), land = Math.min(1, mine / FULL);
      return { ...out, kind: 'build', ok: big > T.cost, stay: Math.max(0, n - T.cost * src.length), land, rate: landRate(land), near, walls: T.wall * Math.min(T.walls, near.length) };
    }
    if (to.camp.owner === o) return { ...out, kind: 'join', ok: n > 0, after: Math.floor(to.camp.n + n) };
    const c = to.camp, def = Math.floor((G.passive && c.owner === 2 ? c.n : grown(G, c, eta)) + Math.floor(c.wall));
    return { ...out, kind: 'attack', ok: n > 0, def, need: def + 1, wins: n > def, left: Math.max(0, n - def) };
  }
  // Every camp with soldiers on the way: will the attackers take it?
  function threats(G) {
    const out = [];
    for (const c of G.camps) {
      const near = q => Math.hypot(q.tx - c.x, q.ty - c.y) < SPACE - 1, inc = G.squads.filter(q => q.owner !== c.owner && near(q));
      if (!inc.length) continue;
      const n = inc.reduce((s, q) => s + q.n, 0), eta = Math.max(...inc.map(q => Math.hypot(q.x - c.x, q.y - c.y) / T.speed));
      const help = G.squads.filter(q => q.owner === c.owner && near(q)).reduce((s, q) => s + q.n, 0), def = grown(G, c, eta) + Math.floor(c.wall) + help;
      out.push({ camp: c, n, def: Math.floor(def), wins: n > def });
    }
    return out;
  }

  // ---------- AI. Same growth, same speed, no hidden bonus. Levels differ in how quickly they act,
  // how noisy their judgement is, how much they keep at home and whether they coordinate.
  const LEVELS = [
    { name: 'Cadet',       wait: 6,   noise: 0.9,  keep: 0,    defend: 0, team: 2, margin: 1.6, attack: 0.5, far: 0.2, wall: 0 },
    { name: 'Soldier',     wait: 4,   noise: 0.55, keep: 0.2,  defend: 0, team: 3, margin: 1.4, attack: 0.8, far: 0.5, wall: 0.3 },
    { name: 'Toon Leader', wait: 2.6, noise: 0.3,  keep: 0.3,  defend: 1, team: 2, margin: 1.3, attack: 1,   far: 0.8, wall: 0.7 },
    { name: 'Commander',   wait: 1.6, noise: 0.15, keep: 0.45, defend: 1, team: 4, margin: 1.2, attack: 1.3, far: 1, wall: 1 },
    { name: 'Strategos',   wait: 0.9, noise: 0.04, keep: 0.55, defend: 1, team: 6, margin: 1.12, attack: 1.6, far: 2, wall: 1.3 },
  ];
  function makeAI(me, level, seed) { return { me, L: { ...LEVELS[level] }, R: rng(seed ^ (me * 7919)), next: 1 + me * 0.15 }; }
  function outlook(G) { // how each camp will stand once everything on the march has landed
    return G.camps.map(c => {
      const inc = G.squads.filter(q => Math.hypot(q.tx - c.x, q.ty - c.y) < SPACE - 1).map(q => ({ t: Math.hypot(q.tx - q.x, q.ty - q.y) / T.speed, o: q.owner, n: q.n })).sort((a, b) => a.t - b.t);
      let o = c.owner, n = c.n, t = 0, fell = 0, short = 0;
      for (const a of inc) {
        n = Math.min(Math.max(n, T.cap), n + rate(G, c) * (a.t - t)); t = a.t;
        const wall = o === c.owner ? Math.floor(c.wall) : 0;
        if (a.o === o) n += a.n; else if (a.n > n + wall) { if (o === c.owner) { fell = a.t; short = a.n - n - wall; } n = a.n - n - wall; o = a.o; } else n -= Math.max(0, a.n - wall);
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
    const order = A.send || send, noisy = v => v * (1 + (Rnd() - 0.5) * 2 * L.noise), walk = (a, b) => pathLen(a, route(G, a, b)) / T.speed;
    const threat = p => theirs.reduce((m, e) => { const q = d(e, p); return q < 55 ? Math.max(m, e.n * (1 - q / 70)) : m; }, 0);
    const spare = new Map(mine.map(c => { const o = out[G.camps.indexOf(c)]; return [c, o.o !== me ? 0 : Math.max(0, Math.floor(Math.min(c.n - 1, o.n - 1) - threat(c) * L.keep * (c.hq === me ? 1.4 : 1)))]; }));
    const left = G.limit ? G.limit - G.t : 999, moves = [];
    const gather = (to, need, maxEta) => { // nearest camps able to muster this many
      const use = []; let have = 0, eta = 0, tried = 0;
      for (const c of mine.filter(c => c !== to && spare.get(c) > 1).sort((a, b) => d(a, to) - d(b, to))) {
        const e = walk(c, to); if (e > maxEta) continue;
        const want = typeof need === 'function' ? need(e) : need, k = Math.max(Math.min(spare.get(c), Math.ceil(want - have)), Math.min(4, spare.get(c)));
        use.push([c, k]); have += k; eta = Math.max(eta, e);
        if (have >= want) return { use, have, eta };
        if (++tried >= L.team) break;
      }
      return null;
    };
    G.camps.forEach((c, i) => {
      const o = out[i];
      if (c.owner === me && o.o !== me && (L.defend || c.hq === me)) { // rescue; losing the HQ loses the game
        const g = gather(c, o.short + 2, o.fell + 0.5);
        if (g) moves.push({ v: noisy(c.hq === me ? 99 : (4 + rate(G, c) * 14) / (g.have + 8) * 3), to: c, use: g.use });
      } else if (c.owner !== me && o.o !== me) { // attack an enemy, or claim a neutral prize
        const g = gather(c, e => Math.ceil((Math.min(T.cap, o.n + rate(G, c) * e) + Math.floor(c.wall)) * L.margin) + 2, 16);
        if (!g || g.eta > left) return;
        const prize = 0.6 + (c.kind === 'factory' ? T.factory : 0);
        let worth = 8 + prize * 16 + (c.owner ? rate(G, c) * 14 : 0);
        if (c.hq === foe) worth += 90;
        moves.push({ v: noisy(worth * L.attack / (g.have + 10 + g.eta * 2)), to: c, use: g.use });
      }
    });
    // build: a site is worth the growth it adds (after what it takes from my own camps), the ground, and the walls
    const ox = Rnd() * 8, oy = Rnd() * 8, sites = G.camps.concat(G.squads.filter(q => !campAt(G.camps, q.tx, q.ty, SPACE)).map(q => ({ x: q.tx, y: q.ty })));
    const cur = ground(G.camps, 4, G.rocks), full = Math.PI * R * R / 16, count = G.camps.map(() => 0);
    for (const i of cur.own) if (i >= 0) count[i]++;
    for (let y = 8 + oy; y < H - 7; y += 8) for (let x = 8 + ox; x < W - 7; x += 8) {
      const p = { x, y, owner: me };
      if (sites.some(s => d(s, p) < SPACE + 1) || inRock(G.rocks, x, y, 5)) continue;
      let src = null; for (const c of mine) if (spare.get(c) >= T.cost + 4 && (!src || d(c, p) < d(src, p))) src = c;
      if (!src) break;
      const taken = new Map(); let got = 0, newGround = 0;
      const x0 = Math.max(0, (x - R) / 4 | 0), x1 = Math.min(cur.cw - 1, (x + R) / 4 | 0), y0 = Math.max(0, (y - R) / 4 | 0), y1 = Math.min(cur.ch - 1, (y + R) / 4 | 0);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const k = j * cur.cw + i, q = ((i + 0.5) * 4 - x) ** 2 + ((j + 0.5) * 4 - y) ** 2; if (q >= cur.best[k]) continue;
        got++; const old = cur.own[k];
        if (old < 0) newGround += 1; else { taken.set(old, (taken.get(old) || 0) + 1); if (G.camps[old].owner === foe) newGround += 1.8; }
      }
      let gain = landRate(Math.min(1, got / full)), starve = 0;
      for (const [i, n] of taken) { const c = G.camps[i]; if (c.hq) continue; const lost = landRate(Math.min(1, count[i] / full)) - landRate(Math.min(1, (count[i] - n) / full)); if (c.owner === me) gain -= lost; else starve += lost; }
      const near = mine.filter(c => d(c, p) <= NEAR).length;
      const danger = threat(p), garr = Math.ceil(Math.max(4, danger * L.keep - T.wall * Math.min(T.walls, near) * L.wall)), cost = T.cost + garr;
      if (cost > spare.get(src)) continue;
      const eta = d(src, p) / T.speed; if (eta > left) continue;
      const worth = 18 * gain + 14 * starve * L.far + 0.12 * newGround * L.far + 2.5 * L.wall * Math.min(T.walls, near);
      moves.push({ v: noisy(worth / (cost + 8 + eta * 2 + L.keep * Math.max(0, danger - garr))), to: p, use: [[src, cost]] });
    }
    moves.sort((a, b) => b.v - a.v);
    let best = moves[0];
    if (!best || best.v < 0.55) { // nothing worth it: move idle soldiers up to the front
      const full = mine.filter(c => spare.get(c) > T.cap * 0.6).sort((a, b) => b.n - a.n)[0];
      const goal = theirs.find(c => c.hq === foe);
      const front = goal && mine.slice().sort((a, b) => d(a, goal) - d(b, goal))[0];
      if (full && front && front !== full) best = { to: front, use: [[full, spare.get(full)]] };
      else if (!full) return;
    }
    if (best) for (const [c, k] of best.use) order(G, me, c.id, best.to.x, best.to.y, 0.5, k);
  }

  return { R, NEAR, ground, survey, neighbours, landRate, maxWall, EXTRAS, DEFAULTS, encode, decode, T, W, H, SNAP, SPACE, SPEED, SIZES, LEVELS, MAPS, rng, rate, army, income, defence, hqOf, route, clear, inRock, campAt, aim, amount, send, newGame, step, forecast, threats, outlook, makeAI, think };
})();
if (typeof module !== 'undefined') module.exports = GG;
