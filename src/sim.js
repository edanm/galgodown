// Galgodown rules + AI. No DOM in here, so matches can be run headless (see tools/tune.mjs).
const GG = (() => {
  const W = 100, H = 158, SPEED = 18, AIR = 5;
  // Star kinds: growth per second, soldier cap, garrison while neutral, draw radius, territory value for the AI
  const KIND = [
    { grow: 0.45, cap: 16, hold: 3, r: 4.0, val: 6 },
    { grow: 0.7, cap: 26, hold: 7, r: 5.0, val: 9 },
    { grow: 1.0, cap: 40, hold: 13, r: 6.1, val: 13 },
    { grow: 1.3, cap: 60, hold: 20, r: 6.6, val: 90 }, // gate
  ];
  const SIZES = {
    skirmish: { n: 14, time: 150 },
    battle: { n: 22, time: 240 },
    war: { n: 32, time: 330 },
  };
  const LEVELS = [
    { name: 'Cadet',       period: 3.6, acts: 1, noise: 0.9,  breath: 0,   defend: 0, reserve: 0.1, stagger: 0, logi: 0.25, crit: 0, over: 1.7 },
    { name: 'Soldier',     period: 2.5, acts: 1, noise: 0.5,  breath: 0.3, defend: 1, reserve: 0.2, stagger: 0, logi: 0.5,  crit: 0, over: 1.4 },
    { name: 'Toon Leader', period: 1.9, acts: 1, noise: 0.3, breath: 0.7, defend: 1, reserve: 0.3, stagger: 0, logi: 0.8,  crit: 0.3, over: 1.2 },
    { name: 'Commander',   period: 1.4, acts: 2, noise: 0.15, breath: 0.85, defend: 1, reserve: 0.4, stagger: 0, logi: 1,   crit: 0.7, over: 1.1, look: 0 },
    { name: 'Strategos',   period: 0.4, acts: 2, noise: 0.03, breath: 0.95, defend: 1, reserve: 0.9, stagger: 1, logi: 1,  crit: 1, over: 1.05, look: 1 },
  ];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function mkStar(x, y, k) {
    return { x, y, k, gate: k === 3, owner: 0, n: Math.round(KIND[k].hold * (k === 3 ? 1 : T.hold)), adj: [], air: AIR, order: -1, orderT: 0, flash: 0 };
  }
  // Gabriel graph: link two stars when no third star sits inside the circle between them.
  // Always connected and never has crossing links.
  function link(stars) {
    for (let i = 0; i < stars.length; i++) for (let j = i + 1; j < stars.length; j++) {
      const a = stars[i], b = stars[j], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, r = dist(a, b) / 2;
      if (!stars.some((c, k) => k !== i && k !== j && dist(c, m) < r - 1e-6)) { a.adj.push(j); b.adj.push(i); }
    }
  }
  function hops(stars, from) {
    const d = stars.map(() => Infinity); d[from] = 0; const q = [from];
    for (let i = 0; i < q.length; i++) for (const j of stars[q[i]].adj) if (d[j] === Infinity) { d[j] = d[q[i]] + 1; q.push(j); }
    return d;
  }
  // Boards have 180-degree symmetry, so both sides get exactly the same position.
  function makeBoard(size, seed) {
    const R = rng(seed), { n } = SIZES[size];
    let best = null;
    for (let tries = 0; tries < 400; tries++) {
      const gx = 32 + R() * 36, s = [mkStar(gx, H - 11, 3), mkStar(W - gx, 11, 3)];
      while (s.length < n) {
        let top = null, td = -1;
        for (let c = 0; c < 14; c++) {
          const p = { x: 7 + R() * (W - 14), y: 9 + R() * (H - 18) }, q = { x: W - p.x, y: H - p.y };
          let d = dist(p, q); for (const o of s) d = Math.min(d, dist(o, p), dist(o, q));
          if (d > td) { td = d; top = p; }
        }
        const r = R(), k = r < 0.36 ? 0 : r < 0.78 ? 1 : 2;
        s.push(mkStar(top.x, top.y, k), mkStar(W - top.x, H - top.y, k));
      }
      link(s);
      let min = Infinity;
      for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) min = Math.min(min, dist(s[i], s[j]));
      const h = hops(s, 0)[1], bad = s.some(a => a.adj.length < 2 || a.adj.length > 5);
      const g = s[0].adj.length;
      if (min < (n > 28 ? 14 : 16) || bad || g !== 3 || h < (n < 16 ? 3 : 4)) { if (!best) best = s; continue; }
      best = s; break;
    }
    return best;
  }
  function newGame(o) {
    const seed = o.seed ?? (Math.random() * 1e9) | 0;
    const stars = o.stars || makeBoard(o.size || 'battle', seed);
    if (!o.stars) { stars[0].owner = 1; stars[1].owner = 2; }
    return { stars, squads: [], t: 0, limit: o.limit ?? SIZES[o.size || 'battle'].time, over: 0, why: '', ev: [], seed, sudden: false, sid: 0, passive: !!o.passive };
  }

  // ---- Groups and air. A group is a set of linked same-colour stars. It has air while it
  // touches a neutral star or contains its own gate.
  function groups(stars, owner) {
    const g = new Array(stars.length).fill(-1), list = [];
    for (let i = 0; i < stars.length; i++) {
      if (!owner[i] || g[i] >= 0) continue;
      const G = { owner: owner[i], ids: [i], air: false, libs: new Set() }; g[i] = list.length;
      for (let q = 0; q < G.ids.length; q++) {
        const s = stars[G.ids[q]];
        if (s.gate && (G.ids[q] === 0 ? 1 : 2) === G.owner) G.air = true;
        for (const j of s.adj) {
          if (owner[j] === 0) { G.air = true; G.libs.add(j); }
          else if (owner[j] === G.owner && g[j] < 0) { g[j] = list.length; G.ids.push(j); }
        }
      }
      list.push(G);
    }
    return { g, list };
  }
  // Shape: every linked friendly star adds to a star's defence, unless its group is out of air.
  const T = { shape: 0.35, gateGrow: 1.8, hold: 1.4, grow: 0.8 };
  function toughness(G, id) {
    const s = G.stars[id]; if (!s.owner || s.air < AIR - 0.3) return 1;
    let k = 0; for (const j of s.adj) if (G.stars[j].owner === s.owner) k++;
    return 1 + T.shape * Math.min(4, k);
  }
  const owners = G => G.stars.map(s => s.owner);

  // Go-style territory: stars you hold plus empty regions that only you border.
  function score(G) {
    const s = G.stars, out = [0, 0, 0], terr = s.map(a => a.owner), seen = new Set();
    s.forEach(a => { if (a.owner) out[a.owner]++; });
    for (let i = 0; i < s.length; i++) {
      if (s[i].owner || seen.has(i)) continue;
      const reg = [i]; seen.add(i); let b = 0;
      for (let q = 0; q < reg.length; q++) for (const j of s[reg[q]].adj) {
        if (s[j].owner) b |= s[j].owner; else if (!seen.has(j)) { seen.add(j); reg.push(j); }
      }
      if (b === 1 || b === 2) { out[b] += reg.length; reg.forEach(r => terr[r] = b); }
    }
    return { p: out, terr };
  }

  // Shortest route that prefers friendly stars. A squad stops at the first star it does not own.
  function route(G, from, to, me, strict) {
    const s = G.stars, d = s.map(() => Infinity), prev = s.map(() => -1), done = new Set(); d[from] = 0;
    for (;;) {
      let u = -1; for (let i = 0; i < s.length; i++) if (!done.has(i) && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
      if (u < 0 || u === to) break;
      done.add(u);
      if (u !== from && s[u].owner !== me && strict) continue;
      const pen = u !== from && s[u].owner !== me ? 200 : 0;
      for (const v of s[u].adj) { const c = d[u] + dist(s[u], s[v]) + pen; if (c < d[v]) { d[v] = c; prev[v] = u; } }
    }
    if (d[to] === Infinity) return null;
    const p = [to]; while (p[0] !== from) p.unshift(prev[p[0]]);
    return p;
  }
  // Distance from one star to every star reachable through friendly territory.
  function reach(G, from, me) {
    const s = G.stars, d = new Array(s.length).fill(Infinity), done = new Array(s.length).fill(false); d[from] = 0;
    for (;;) {
      let u = -1; for (let i = 0; i < s.length; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i;
      if (u < 0) return d;
      done[u] = true; if (s[u].owner !== me) continue;
      for (const v of s[u].adj) { const c = d[u] + dist(s[u], s[v]); if (c < d[v]) d[v] = c; }
    }
  }
  function pathLen(G, p) { let l = 0; for (let i = 1; i < p.length; i++) l += dist(G.stars[p[i - 1]], G.stars[p[i]]); return l; }

  // Battle Room rule: a gate only opens once the attacker holds every star linked to it.
  function gateOpen(G, id, me, own) {
    return G.stars[id].adj.every(j => (own ? own[j] : G.stars[j].owner) === me);
  }

  function send(G, me, from, to, amt) {
    const s = G.stars[from];
    if (G.over || from === to || s.owner !== me) return false;
    if (G.stars[to].gate && G.stars[to].owner !== me && !gateOpen(G, to, me)) return false;
    amt = Math.min(Math.floor(amt), Math.floor(s.n)); if (amt < 1) return false;
    const p = route(G, from, to, me); if (!p) return false;
    s.n -= amt;
    G.squads.push({ id: G.sid++, owner: me, n: amt, path: p, i: 0, d: 0, len: dist(s, G.stars[p[1]]) });
    G.ev.push({ e: 'send', me, from, n: amt });
    return true;
  }

  function step(G, dt) {
    if (G.over) return;
    const S = G.stars; G.t += dt;
    const gr = groups(S, owners(G));
    // growth (none while out of air) and standing orders
    for (let i = 0; i < S.length; i++) {
      const s = S[i]; if (!s.owner) continue;
      const K = KIND[s.k], ok = gr.list[gr.g[i]].air;
      if (ok && s.n < K.cap && !(G.passive && s.owner === 2)) s.n = Math.min(K.cap, s.n + (s.gate ? T.gateGrow : K.grow * T.grow) * dt);
      if (s.order >= 0 && (s.orderT -= dt) <= 0) {
        s.orderT = 1; if (s.n >= 5) send(G, s.owner, i, s.order, s.n - 1);
      }
    }
    for (const q of G.squads) q.d += SPEED * dt;
    // squads meeting head-on trade one for one
    for (const a of G.squads) for (const b of G.squads) {
      if (a.owner !== 1 || b.owner !== 2 || a.n <= 0 || b.n <= 0) continue;
      if (a.path[a.i] === b.path[b.i + 1] && a.path[a.i + 1] === b.path[b.i] && a.d + b.d >= a.len) {
        const k = Math.min(a.n, b.n); a.n -= k; b.n -= k;
        const u = S[a.path[a.i]], v = S[a.path[a.i + 1]], f = Math.min(1, a.d / a.len);
        G.ev.push({ e: 'clash', x: u.x + (v.x - u.x) * f, y: u.y + (v.y - u.y) * f, n: k });
      }
    }
    for (const q of G.squads) {
      if (q.n <= 0 || q.d < q.len) continue;
      const id = q.path[++q.i], s = S[id];
      if (s.owner === q.owner) {
        if (q.i < q.path.length - 1) { q.d -= q.len; q.len = dist(s, S[q.path[q.i + 1]]); }
        else { s.n += q.n; q.n = 0; }
        continue;
      }
      const tough = toughness(G, id), hit = q.n / tough, k = Math.min(q.n, Math.ceil(s.n));
      if (s.gate && !gateOpen(G, id, q.owner)) { // slammed shut while the squad was in flight
        s.n = Math.max(1, s.n - hit); G.ev.push({ e: 'hit', id, me: q.owner, n: k }); q.n = 0; continue;
      }
      if (hit > s.n) {
        const was = s.owner; s.n = (hit - s.n) * tough; s.owner = q.owner; s.order = -1; s.air = AIR; s.flash = 1;
        G.ev.push({ e: 'take', id, me: q.owner, was, n: k });
        if (s.gate) { q.n = 0; G.squads = G.squads.filter(z => z.n > 0 && z.i < z.path.length - 1); G.over = q.owner; G.why = 'gate'; G.ev.push({ e: 'over' }); return; }
      } else { s.n -= hit; G.ev.push({ e: 'hit', id, me: q.owner, n: k }); }
      q.n = 0;
    }
    G.squads = G.squads.filter(q => q.n > 0);
    // air: groups without it count down together, then the whole group is captured
    const g2 = groups(S, owners(G)); let dead = null;
    for (const g of g2.list) {
      const m = Math.min(...g.ids.map(i => S[i].air));
      if (g.air) { for (const i of g.ids) S[i].air = Math.min(AIR, S[i].air + dt * 5); }
      else {
        if (m >= AIR - 1e-9) G.ev.push({ e: 'choke', me: 3 - g.owner, ids: g.ids });
        for (const i of g.ids) S[i].air = m - dt;
        if (m - dt <= 0 && (!dead || m < dead.m)) dead = { g, m };
      }
    }
    if (dead) {
      const to = 3 - dead.g.owner;
      for (const i of dead.g.ids) { const s = S[i]; s.owner = to; s.n = Math.max(2, Math.floor(s.n / 3)); s.air = AIR; s.order = -1; s.flash = 1; }
      G.ev.push({ e: 'capture', me: to, ids: dead.g.ids });
    }
    if (G.limit && G.t >= G.limit) {
      const p = score(G).p;
      if (p[1] !== p[2]) { G.over = p[1] > p[2] ? 1 : 2; G.why = 'time'; G.ev.push({ e: 'over' }); }
      else if (!G.sudden) { G.sudden = true; G.ev.push({ e: 'sudden' }); }
      else if (G.t > G.limit + 30) { // still level after sudden death: larger army takes it
        const m = [0, 0, 0]; S.forEach(s => m[s.owner] += s.n); G.squads.forEach(q => m[q.owner] += q.n);
        if (Math.abs(m[1] - m[2]) > 0.5) { G.over = m[1] > m[2] ? 1 : 2; G.why = 'army'; G.ev.push({ e: 'over' }); }
      }
    }
  }

  // ---- AI. Plays by the same rules as the player: same growth, same speed, no hidden bonus.
  // Levels differ in reaction time, noise, and how well they read air, cuts and timing.
  function value(G, own, me, L) {
    const S = G.stars, gr = groups(S, own); let v = 0;
    for (const o of [1, 2]) { // corners of a gate matter more the more of them are held
      const c = S[o - 1].gate ? S[o - 1].adj.filter(j => own[j] === 3 - o).length : 0;
      v += (o === me ? -1 : 1) * [0, 4, 11, 32][Math.min(3, c)];
    }
    for (const g of gr.list) {
      const sg = g.owner === me ? 1 : -1; let sum = 0;
      for (const i of g.ids) sum += KIND[S[i].k].val;
      const hasGate = g.ids.includes(g.owner === 1 ? 0 : 1);
      v += sg * sum * (g.air ? 1 : 1 - 2 * L.breath);
      if (!hasGate && g.air && L.breath) v -= sg * sum * L.breath * 0.5 / g.libs.size;
    }
    return v;
  }
  // What a star will look like once squads already in flight have landed.
  function forecast(G, id) {
    const s = G.stars[id]; let o = s.owner, n = s.n, t = 0;
    const inc = [];
    for (const q of G.squads) {
      const e = q.path[q.path.length - 1]; let stop = e;
      for (let i = q.i + 1; i < q.path.length; i++) if (G.stars[q.path[i]].owner !== q.owner) { stop = q.path[i]; break; }
      if (stop !== id) continue;
      let l = q.len - q.d; for (let i = q.i + 1; q.path[i] !== id; i++) l += dist(G.stars[q.path[i]], G.stars[q.path[i + 1]]);
      inc.push({ t: l / SPEED, o: q.owner, n: q.n });
    }
    const tough = toughness(G, id); inc.sort((a, b) => a.t - b.t); let lost = 0, when = 0;
    for (const a of inc) {
      if (o) n = Math.min(Math.max(n, KIND[s.k].cap), n + KIND[s.k].grow * (a.t - t)); t = a.t;
      const m = o === s.owner ? tough : 1, h = a.n / m;
      if (a.o === o) n += a.n; else if (h > n) { if (o === s.owner) { lost = h - n; when = a.t; } n = (h - n) * m; o = a.o; } else n -= h;
    }
    return { o, n, t, lost, when };
  }
  function makeAI(me, level, seed) {
    return { me, L: LEVELS[level], R: rng(seed ^ (me * 7919)), next: 0.6 + me * 0.05, queue: [], last: null };
  }
  function think(G, A) {
    const { me, L, R } = A, S = G.stars, foe = 3 - me, out = A.send || send;
    for (const q of A.queue) if (G.t >= q.t && !q.done) { q.done = 1; if (S[q.from].owner === me && out(G, me, q.from, q.to, q.n)) A.last = q; }
    A.queue = A.queue.filter(q => !q.done);
    if (G.t < A.next || G.over) return;
    A.next = G.t + L.period * (0.75 + R() * 0.5);
    const F = S.map((_, i) => forecast(G, i)), own = F.map(f => f.o), base = value(G, own, me, L);
    const queued = S.map(() => 0); A.queue.forEach(q => queued[q.from] += q.n);
    // how much each of my stars can spare
    const crit = S.map((s, i) => { if (s.owner !== me || !L.crit) return 0; const o = own.slice(); o[i] = foe; return Math.max(0, base - value(G, o, me, L)); });
    const spare = S.map((s, i) => {
      if (s.owner !== me) return 0;
      let th = 0; for (const j of s.adj) if (S[j].owner === foe) th = Math.max(th, S[j].n);
      let r = th * L.reserve * (1 + L.crit * Math.min(1.2, crit[i] / 60)); if (s.gate) r *= 1.3;
      if (F[i].o !== me && L.defend) return 0;
      const gr = s.air < AIR - 0.5; // suffocating: spend everything on breaking out
      return Math.max(0, Math.floor(s.n - (gr ? 0 : r) - queued[i]));
    });
    const D = S.map((s, i) => spare[i] >= 2 ? reach(G, i, me) : null);
    // How badly could the opponent hurt this position with one capture? (one-ply look-ahead)
    const reply = (o, t, left) => {
      const v0 = value(G, o, me, L); let worst = 0;
      for (let i = 0; i < S.length; i++) {
        if (o[i] !== me || S[i].gate) continue;
        let st = 0; for (const j of S[i].adj) if (o[j] === foe) st = Math.max(st, S[j].n);
        if (st < 4 || st < (i === t ? left : S[i].n) * 1.3) continue;
        const p = o.slice(); p[i] = foe; worst = Math.max(worst, v0 - value(G, p, me, L));
      }
      return worst;
    };
    const cur = L.look ? reply(own, -1, 0) : 0;
    for (let act = 0; act < L.acts; act++) {
      let best = null;
      for (let t = 0; t < S.length; t++) {
        const f = F[t], defend = S[t].owner === me && f.o === foe;
        if (f.o === me || (defend && !L.defend)) continue;
        if (!defend && S[t].owner !== me && !S[t].adj.some(j => S[j].owner === me)) continue;
        if (S[t].gate && S[t].owner === foe && !gateOpen(G, t, me)) continue;
        const o = own.slice(); o[t] = me;
        let gain = value(G, o, me, L) - base;
        if (S[t].owner === foe || defend) gain *= 1.15;
        // a group already out of air falls for free: do not waste soldiers on it
        if (S[t].owner === foe && L.breath > 0.6 && S[t].air < AIR - 0.3) gain *= 0.35;
        gain *= 1 + (R() - 0.5) * 2 * L.noise;
        if (L.look && gain > 0) gain -= L.look * (reply(o, t, 5) - cur);
        if (gain <= 0) continue;
        const src = [];
        for (let i = 0; i < S.length; i++) if (i !== t && spare[i] >= 2) {
          if (D[i] && D[i][t] < Infinity) src.push({ i, eta: D[i][t] / SPEED });
        }
        src.sort((a, b) => a.eta - b.eta);
        let have = 0; const use = [];
        for (const c of src) {
          if (c.eta > 7) break;
          use.push(c); have += spare[c.i];
          const lead = Math.max(0, c.eta - f.t);
          let need = defend ? f.lost + 2 : (f.n + (f.o ? KIND[S[t].k].grow * lead : 0)) * (f.o === S[t].owner ? toughness(G, t) : 1) + 1;
          if (S[t].owner === foe && L.breath > 0.5) for (const j of S[t].adj) if (S[j].owner === foe) need += S[j].n * 0.12;
          need = Math.ceil(need * (S[t].owner === foe ? L.over : 1.0));
          if (have >= need) {
            const sc = gain / (need + 3 + c.eta * 3);
            if (!best || sc > best.sc) best = { sc, t, need, use: use.slice(), eta: c.eta, foe: S[t].owner === foe };
            break;
          }
        }
      }
      if (!best || best.sc < 0.12) break;
      let left = best.foe ? Math.ceil(best.need * 1.15) : best.need;
      for (const c of best.use) {
        const n = Math.min(left, spare[c.i]); if (n < 1) continue; left -= n; spare[c.i] -= n;
        const wait = L.stagger ? best.eta - c.eta : 0;
        if (wait > 0.15) A.queue.push({ t: G.t + wait, from: c.i, to: best.t, n });
        else { out(G, me, c.i, best.t, n); A.last = { from: c.i, to: best.t, n }; }
      }
      own[best.t] = me; F[best.t] = { o: me, n: 1, t: 9, lost: 0, when: 0 };
    }
    // logistics: idle stars behind the line feed the busiest front star
    if (R() < L.logi) {
      const press = S.map((s, i) => s.owner !== me ? -1 : s.adj.reduce((a, j) => a + (S[j].owner === foe ? 3 + S[j].n * 0.12 : S[j].owner ? 0 : 0.6), 0) + crit[i] / 40);
      for (let i = 0; i < S.length; i++) {
        if (S[i].owner !== me || spare[i] < 7) continue;
        if (S[i].adj.some(j => S[j].owner === foe) && S[i].n < KIND[S[i].k].cap * 0.95) continue;
        let b = -1, bs = press[i] + 0.8;
        for (let j = 0; j < S.length; j++) if (j !== i && press[j] > 0 && S[j].n < KIND[S[j].k].cap * 1.3) {
          if (!D[i] || D[i][j] === Infinity) continue;
          const sc = press[j] - D[i][j] * 0.025; if (sc > bs) { bs = sc; b = j; }
        }
        if (b >= 0) { out(G, me, i, b, spare[i] * 0.85); if (level3(L)) continue; break; }
      }
    }
  }
  const level3 = L => L.logi >= 1;

  return { T, W, H, SPEED, AIR, KIND, SIZES, LEVELS, rng, dist, mkStar, link, newGame, groups, owners, score, gateOpen, toughness, route, pathLen, send, step, makeAI, think, value };
})();
if (typeof module !== 'undefined') module.exports = GG;
