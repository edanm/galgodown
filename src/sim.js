// Galgodown rules + AI. No DOM in here, so matches can be run headless (see tools/tune.cjs).
//  1. Camps grow soldiers at 1 to 3 arrows' speed: +1 arrow for being alone, +1 for being in the enemy's half.
//  2. Drag soldiers from a camp: to empty ground builds a camp, to an enemy attacks, to your own reinforces.
//  3. Fights are one for one. With supply links on, linked camps rush to help each other.
//  4. Most ground when time runs out wins; wiping the enemy out wins at once.
//  Rocks, factories, bunkers and links are optional extras; a map code restores a map and its extras.
const GG = (() => {
  const W = 100, H = 150, R = 19, SNAP = 7, SPACE = 10, SPEED = 10, LINK = 30, CUT = 6.5, GRID = 4;
  const T = { grow: [0, 0.7, 1.0, 1.4], cap: 60, cost: 5, start: 30, help: 0.5, factory: 1.0, bunker: 25, mend: 1.2, garrison: 10, speed: SPEED, home: '' };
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
  const camp = (G, owner, x, y, n, kind = '') => ({ id: G.nid++, owner, x, y, n, kind, wall: kind === 'bunker' ? T.bunker : 0, land: 0, flash: 0 });

  const inRock = (rocks, x, y, pad = 0) => rocks.some(k => (k.x - x) ** 2 + (k.y - y) ** 2 < (k.r + pad) ** 2);
  function segDist(px, py, a, b) { // distance from a point to the segment a-b
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
  }
  const clear = (rocks, a, b, pad = 1) => !rocks.some(k => segDist(k.x, k.y, a, b) < k.r + pad);
  // Ground: every spot belongs to the nearest held camp within reach. Rocks belong to nobody.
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
  // Supply lines between friendly camps. An enemy camp sitting on a line cuts it.
  function links(camps, rocks) {
    const out = [];
    for (let i = 0; i < camps.length; i++) for (let j = i + 1; j < camps.length; j++) {
      const a = camps[i], b = camps[j];
      if (!a.owner || a.owner !== b.owner || d(a, b) > LINK || !clear(rocks, a, b, 0)) continue;
      const cut = camps.find(c => c.owner && c.owner !== a.owner && segDist(c.x, c.y, a, b) < CUT);
      out.push({ a, b, owner: a.owner, cut: cut || null });
    }
    return out;
  }
  // Why a camp grows as it does: alone (no working link) and away (in the enemy's half) each add an arrow.
  const away = c => c.owner === 1 ? c.y < H / 2 - 1 : c.owner === 2 ? c.y > H / 2 + 1 : false;
  function standing(c, ls) {
    if (!c.owner) return { alone: false, away: false, tier: 0 };
    const alone = !ls.some(l => !l.cut && (l.a === c || l.b === c)), far = away(c);
    return { alone, away: far, tier: 1 + alone + far };
  }
  const CELL = 2, FULL = Math.PI * R * R / (CELL * CELL);
  function survey(G) { // each camp's land (1 = a full circle to itself), each side's share, and the links
    const g = ground(G.camps, CELL, G.rocks), n = G.camps.map(() => 0), share = [0, 0, 0];
    let open = 0; for (let k = 0; k < g.own.length; k++) if (g.best[k] > 0) open++;
    for (const i of g.own) if (i >= 0) n[i]++;
    G.camps.forEach((c, i) => { c.land = Math.min(1, n[i] / FULL); share[c.owner] += n[i] / open; });
    G.share = share; G.links = links(G.camps, G.rocks); G.dirty = false;
    for (const c of G.camps) Object.assign(c, standing(c, G.links));
  }
  const rate = c => c.owner ? T.grow[c.tier] + (c.kind === 'factory' ? T.factory : 0) : 0;
  const grown = (c, t) => c.n >= T.cap ? c.n : Math.min(T.cap, c.n + rate(c) * t);
  const income = (G, o) => G.camps.reduce((s, c) => s + (c.owner === o && c.n < T.cap ? rate(c) : 0), 0);
  // Who would rush to help this camp, and how many each would send.
  const helpers = (G, c) => !G.extras.links ? [] : G.links.filter(l => !l.cut && (l.a === c || l.b === c)).map(l => { const h = l.a === c ? l.b : l.a; return [h, Math.floor(h.n * T.help)]; }).filter(h => h[1] > 0);
  const extra = (G, c) => Math.floor(c.wall) + helpers(G, c).reduce((s, h) => s + h[1], 0);
  const defence = (G, c) => c.n + extra(G, c);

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

  const MAPS = ['Open Ground', 'The Ridge', 'Crossroads', 'The Narrows', 'Scattered Rocks', 'Twin Passes'];
  // Random rocks and prizes, mirrored through the centre so neither side is favoured.
  const EXTRAS = ['rocks', 'factories', 'bunkers', 'links'];
  const DEFAULTS = { rocks: true, factories: true, bunkers: false, links: true };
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
  function makeMap(G, R_) {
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
    const site = (x, y, kind) => { G.camps.push(camp(G, 0, x, y, T.garrison, kind)); };
    const spot = (x, y) => !inRock(rocks, x, y, 8) && G.camps.every(c => Math.hypot(c.x - x, c.y - y) > 24);
    const kinds = R_() < 0.5 ? ['factory', 'bunker'] : ['bunker', 'factory'];
    if (spot(W / 2, H / 2)) site(W / 2, H / 2, 'factory');
    const pairs = 1 + (R_() < 0.6);
    for (let i = 0, made = 0; i < 80 && made < pairs; i++) {
      const x = 12 + R_() * 76, y = 40 + R_() * 34, m = mirror({ x, y });
      if (spot(x, y) && spot(m.x, m.y) && Math.hypot(x - m.x, y - m.y) > 24) { site(x, y, kinds[made]); site(m.x, m.y, kinds[made]); made++; }
    }
  }
  // Boards have 180-degree symmetry.
  function newGame(o = {}) {
    const from = o.code && decode(o.code), seed = (from ? from.seed : o.seed ?? Math.random() * SEEDS | 0) % SEEDS, Rn = rng(seed);
    const extras = { ...DEFAULTS, ...(from ? from.extras : o.extras) };
    const G = { extras, code: encode(seed, extras), camps: [], rocks: o.rocks || [], links: [], map: '', squads: [], t: 0, limit: o.limit ?? SIZES[o.size || 'normal'].time, over: 0, why: '', ev: [], seed, nid: 1, share: [0, 0, 0], passive: !!o.passive, version: 0 };
    if (o.camps) o.camps.forEach(([owner, x, y, n, kind]) => G.camps.push(camp(G, owner, x, y, n, kind)));
    else { const hx = 24 + Rn() * 52, hy = H - 20 - Rn() * 10; G.camps.push(camp(G, 1, hx, hy, T.start, T.home), camp(G, 2, W - hx, H - hy, T.start, T.home));
      makeMap(G, Rn);
      // the whole layout is always drawn, then switched-off extras are removed: toggling never reshuffles a map
      if (!extras.rocks) G.rocks = [];
      G.camps = G.camps.filter(c => c.owner || (c.kind === 'factory' ? extras.factories : extras.bunkers));
    }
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
    if (c) return { x: c.x, y: c.y, camp: c };
    for (const k of G.rocks) { // aimed at rock: slide to its edge
      const q = Math.hypot(x - k.x, y - k.y); if (q < k.r + 3) { const a = q ? (x - k.x) / q : 1, b = q ? (y - k.y) / q : 0; x = clampX(k.x + a * (k.r + 3)); y = clampY(k.y + b * (k.r + 3)); }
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
      if (q.n > T.cost) { G.camps.push(camp(G, q.owner, q.tx, q.ty, q.n - T.cost)); G.ev.push({ e: 'built', me: q.owner, x: q.tx, y: q.ty }); survey(G); G.version++; }
      else G.ev.push({ e: 'fizzle', me: q.owner, x: q.tx, y: q.ty });
      return;
    }
    if (c.owner === q.owner) { c.n += q.n; c.flash = 1; G.ev.push({ e: 'join', me: q.owner, x: c.x, y: c.y, n: q.n }); return; }
    // a fight: one for one. Bunker walls count first, then help from linked camps, then the camp itself.
    const help = helpers(G, c), wall = Math.floor(c.wall), total = c.n + wall + help.reduce((s, h) => s + h[1], 0);
    for (const [h, k] of help) G.ev.push({ e: 'help', me: h.owner, x: h.x, y: h.y, tx: c.x, ty: c.y, n: k });
    if (q.n > total) {
      G.ev.push({ e: 'taken', me: q.owner, was: c.owner, x: c.x, y: c.y, n: Math.floor(c.n), kind: c.kind });
      for (const [h, k] of help) h.n -= k;
      c.n = q.n - total; c.wall = 0; c.owner = q.owner; c.flash = 1; survey(G); G.version++;
    } else {
      let left = Math.max(0, q.n - wall); c.wall -= Math.min(wall, q.n); const sum = help.reduce((s, h) => s + h[1], 0), use = Math.min(left, sum);
      for (const [h, k] of help) h.n -= use * k / sum;
      c.n = Math.max(0, c.n - (left - use)); c.flash = 0.6; G.ev.push({ e: 'hit', me: q.owner, x: c.x, y: c.y, n: q.n });
    }
  }

  function step(G, dt) {
    if (G.over) return;
    G.t += dt;
    for (const c of G.camps) {
      if (!(G.passive && c.owner === 2)) c.n = grown(c, dt);
      if (c.kind === 'bunker') c.wall = Math.min(T.bunker, c.wall + T.mend * dt); // broken walls get rebuilt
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
    for (const a of G.squads) if (a.owner === 1 && a.n > 0) for (const b of G.squads) if (b.owner === 2 && b.n > 0 && a.n > 0 && d(a, b) < 3.5) {
      const k = Math.min(a.n, b.n); a.n -= k; b.n -= k; G.ev.push({ e: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, n: k });
    }
    const due = G.squads.filter(q => q.done && q.n > 0);
    G.squads = G.squads.filter(q => !q.done && q.n > 0);
    due.forEach(q => arrive(G, q));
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
    let n = 0, eta = 0; for (const c of src) { n += Math.max(0, amount(c, frac)); eta = Math.max(eta, pathLen(c, route(G, c, to)) / T.speed); }
    const out = { to, src, n, eta };
    if (!to.camp) {
      // a single squad must be bigger than the digging cost
      const big = Math.max(0, ...src.map(c => amount(c, frac)));
      const after = G.camps.concat({ x: to.x, y: to.y, owner: o }), g = ground(after, 4, G.rocks), before = ground(G.camps, 4, G.rocks).own;
      let mine = 0, open = 0; for (let k = 0; k < g.own.length; k++) { if (g.best[k] > 0) open++; const a = g.own[k] < 0 ? 0 : after[g.own[k]].owner, b = before[k] < 0 ? 0 : G.camps[before[k]].owner; if (a === o && b !== o) mine++; }
      const all = links(after, G.rocks), me = after[after.length - 1];
      const st = { alone: !all.some(l => !l.cut && (l.a === me || l.b === me)), away: away({ owner: o, y: to.y }) };
      return { ...out, ...st, tier: 1 + st.alone + st.away, kind: 'build', ok: big > T.cost, gain: mine / open, stay: Math.max(0, n - T.cost * src.length),
        links: all.filter(l => !l.cut && (l.a === me || l.b === me)), cuts: all.filter(l => l.cut === me) };
    }
    if (to.camp.owner === o) return { ...out, kind: 'join', ok: n > 0, after: Math.floor(to.camp.n + n) };
    const c = to.camp, def = Math.floor((G.passive && c.owner === 2 ? c.n : grown(c, eta)) + extra(G, c));
    return { ...out, kind: 'attack', ok: n > 0, def, need: def + 1, wins: n > def, left: Math.max(0, n - def) };
  }
  // Every camp with soldiers on the way: will the attackers take it?
  function threats(G) {
    const out = [];
    for (const c of G.camps) {
      const inc = G.squads.filter(q => q.owner !== c.owner && Math.hypot(q.tx - c.x, q.ty - c.y) < SPACE - 1);
      if (!inc.length) continue;
      const by = inc[0].owner, n = inc.reduce((s, q) => s + q.n, 0), eta = Math.max(...inc.map(q => Math.hypot(q.x - c.x, q.y - c.y) / T.speed));
      const own = G.squads.filter(q => q.owner === c.owner && Math.hypot(q.tx - c.x, q.ty - c.y) < SPACE - 1).reduce((s, q) => s + q.n, 0);
      out.push({ camp: c, by, n, def: Math.floor(grown(c, eta) + extra(G, c) + own), wins: n > grown(c, eta) + extra(G, c) + own });
    }
    return out;
  }

  // ---- AI. Same growth, same speed, no hidden bonus. Levels differ in how quickly they act,
  // how noisy their judgement is, how much they keep at home and whether they coordinate.
  const LEVELS = [
    { name: 'Cadet',       wait: 5,   noise: 0.8,  keep: 0,   defend: 0, team: 1, margin: 1.6, attack: 0.5, expand: 1,   least: 14, link: 0, prize: 0.3, growth: 0.3, calm: 75, raid: 1 },
    { name: 'Soldier',     wait: 3.2, noise: 0.5,  keep: 0.2, defend: 0, team: 1, margin: 1.4, attack: 0.8, expand: 1,   least: 12, link: 0.3, prize: 0.6, growth: 0.6, calm: 60, raid: 1 },
    { name: 'Toon Leader', wait: 2,   noise: 0.3,  keep: 0.3, defend: 1, team: 3, margin: 1.25, attack: 1.3,  expand: 0.9,   least: 11, link: 0.6, prize: 1.1, growth: 1, calm: 50, raid: 1 },
    { name: 'Commander',   wait: 1.5, noise: 0.18, keep: 0.45, defend: 1, team: 3, margin: 1.2, attack: 1.5, expand: 0.7,   least: 11, link: 1, prize: 1.7, growth: 1, calm: 45, raid: 1 },
    { name: 'Strategos',   wait: 0.8, noise: 0.04, keep: 0.5, defend: 1, team: 6, margin: 1.15, attack: 2.4, expand: 0.6,   least: 10, link: 1, prize: 2.2, growth: 1, calm: 40, raid: 1 },
  ];
  function makeAI(me, level, seed) { return { me, L: { ...LEVELS[level] }, R: rng(seed ^ (me * 7919)), next: 1 + me * 0.15 }; }
  // How each camp will stand once everything on the march has landed.
  function outlook(G) {
    return G.camps.map(c => {
      const inc = G.squads.filter(q => Math.hypot(q.tx - c.x, q.ty - c.y) < SPACE - 1).map(q => ({ t: Math.hypot(q.tx - q.x, q.ty - q.y) / T.speed, o: q.owner, n: q.n })).sort((a, b) => a.t - b.t);
      let o = c.owner, n = c.n, t = 0, fell = 0, short = 0; const x = extra(G, c);
      for (const a of inc) {
        n = Math.min(Math.max(n, T.cap), n + rate(c) * (a.t - t)); t = a.t;
        const help = o === c.owner ? x : 0;
        if (a.o === o) n += a.n; else if (a.n > n + help) { if (o === c.owner) { fell = a.t; short = a.n - n - help; } n = a.n - n - help; o = a.o; } else n -= Math.max(0, a.n - help);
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
    const walk = (a, b) => pathLen(a, route(G, a, b));
    const spare = new Map(mine.map(c => { const i = G.camps.indexOf(c); return [c, out[i].o !== me ? 0 : Math.max(0, Math.floor(Math.min(c.n - 1, out[i].n - 1) - Math.max(0, threat(c) - extra(G, c) * L.link) * L.keep))]; }));
    const left = G.limit ? G.limit - G.t : 999, moves = [];
    const gather = (to, need, maxEta) => { // nearest camps able to muster this many
      const use = []; let have = 0, eta = 0;
      for (const c of mine.filter(c => c !== to && spare.get(c) > 1).sort((a, b) => d(a, to) - d(b, to)).slice(0, L.team)) {
        const e = walk(c, to) / T.speed; if (e > maxEta) continue;
        const need_ = typeof need === 'function' ? need(e) : need, k = Math.min(spare.get(c), Math.ceil(need_ - have));
        const send_ = Math.max(k, Math.min(4, spare.get(c))); use.push([c, send_]); have += send_; eta = e;
        if (have >= need_) return { use, have, eta };
      }
      return null;
    };
    G.camps.forEach((c, i) => {
      const o = out[i];
      if (c.owner === me && o.o !== me && L.defend) { // rescue
        const g = gather(c, o.short + 2, o.fell + 0.5);
        if (g) moves.push({ v: noisy((8 + c.land * 25) / (g.have + 8) * 3), to: c, use: g.use });
      } else if (c.owner !== me && o.o !== me) { // attack an enemy, or claim a neutral prize
        if (c.owner && !c.away && G.t < L.calm) return; // early on, only camps that invade are attacked
        const g = gather(c, e => Math.ceil((Math.min(T.cap, o.n + rate(c) * e) + extra(G, c)) * L.margin) + 2, 7);
        if (!g || g.eta > left) return;
        let worth = c.owner ? 8 + c.land * 30 + (theirs.length === 1 ? 20 : 0) : 14;
        worth += c.kind === 'factory' ? 30 * L.prize : c.kind === 'bunker' ? 14 * L.prize : 0;
        if (c.owner) worth += 8 * L.link * G.links.filter(l => !l.cut && (l.a === c || l.b === c)).length;
        moves.push({ v: noisy(worth * L.attack / (g.have + 8 + g.eta * 4)), to: c, use: g.use });
      }
    });
    // expansion: the best open ground per soldier spent
    const cur = ground(G.camps, 4, G.rocks), sites = G.camps.concat(G.squads.filter(q => q.n > T.cost && !campAt(G.camps, q.tx, q.ty, SPACE)).map(q => ({ x: q.tx, y: q.ty })));
    const ox = Rnd() * 9, oy = Rnd() * 9;
    for (let y = 6 + oy; y < H - 5; y += 9) for (let x = 6 + ox; x < W - 5; x += 9) {
      const p = { x, y };
      if (sites.some(s => d(s, p) < SPACE + 3) || inRock(G.rocks, x, y, 4)) continue;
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
      // what would it add to my growth? it may also take 'alone' away from a neighbour
      let linkedNew = false, lost = 0;
      for (const c of mine) if (d(c, p) <= LINK && clear(G.rocks, c, p, 0)) { linkedNew = true; if (c.alone) lost += T.grow[c.tier] - T.grow[c.tier - 1]; }
      const over = me === 1 ? y < H / 2 - 1 : y > H / 2 + 1;
      if (over && !L.raid) continue;
      const born = 1 + !linkedNew + over, more = T.grow[born] - lost;
      // a new camp is worth more if it joins the network, or cuts theirs
      let ties = 0, cuts = 0;
      for (const c of mine) if (d(c, p) <= LINK && clear(G.rocks, c, p, 0)) ties++;
      for (const l of G.links) if (l.owner === foe && !l.cut && segDist(p.x, p.y, l.a, l.b) < CUT) cuts++;
      const risk = L.keep * Math.max(0, threat(p) - garr) * 0.5;
      moves.push({ v: noisy((gain * 0.55 + more * 14 * L.growth + L.link * (4 * Math.min(2, ties) + 10 * cuts)) * L.expand / (cost + 8 + eta * 4 + risk)), to: p, use: [[src, cost]] });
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

  return { EXTRAS, DEFAULTS, encode, decode, standing, T, W, H, R, SNAP, SPACE, SPEED, LINK, CUT, SIZES, LEVELS, MAPS, rng, ground, links, survey, rate, income, helpers, extra, defence, route, clear, inRock, threats, campAt, aim, amount, send, newGame, step, forecast, outlook, makeAI, think };
})();
if (typeof module !== 'undefined') module.exports = GG;
