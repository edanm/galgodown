(() => {
const $ = id => document.getElementById(id), cv = $('c'), cx = cv.getContext('2d'), app = $('app');
const COL = ['#3f4960', '#ffb02e', '#7c8cff'], LIT = ['#5d6985', '#ffd284', '#b3bcff'], ICE = '#dff4ff', BG = [18, 22, 31];
const RGB = [[63, 73, 96], [255, 176, 46], [124, 140, 255]];
const FONT = 'ui-rounded,"SF Pro Rounded",system-ui,-apple-system,sans-serif';
const LV = GG.LEVELS;
let store = { lv: 0, sz: 'battle', snd: true, flip: false, won: {}, trained: false };
try { Object.assign(store, JSON.parse(localStorage.galgodown || '{}')); } catch {}
const save = () => { try { localStorage.galgodown = JSON.stringify(store); } catch {} };

let G, AIs = [], mode = 'menu', paused = false, view = {}, cells = [], tint = [], now = 0, pct = 0.5;
let sel = new Set(), drags = new Map(), fx = [], stat, lesson = -1, terr, acc = 0, ending = 0, lastSc = 0, finger = null, demo = null;

// ---------- sound: tiny synth, unlocked by the first touch
let ac;
function wake() { if (!store.snd || demo) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch {} }
function beep(f, d = 0.09, type = 'sine', v = 0.09, to = f, at = 0) {
  if (!ac || !store.snd || ac.state !== 'running') return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
const chord = (fs, gap = 0.08) => fs.forEach((f, i) => beep(f, 0.3, 'triangle', 0.1, f, i * gap));

// ---------- view
const X = x => view.ox + (store.flip ? GG.W - x : x) * view.k, Y = y => view.oy + (store.flip ? GG.H - y : y) * view.k;
const R = s => GG.KIND[s.k].r * view.k;
function layout() {
  const w = app.clientWidth, h = app.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cs = getComputedStyle(document.documentElement), probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;padding-top:var(--st);padding-bottom:var(--sb)'; app.append(probe);
  const ps = getComputedStyle(probe), st = parseFloat(ps.paddingTop) || 0, sb = parseFloat(ps.paddingBottom) || 0; probe.remove();
  const top = st + 58, bot = Math.max(sb, 8) + 62, k = Math.min(w / GG.W, (h - top - bot) / GG.H);
  view = { w, h, k, ox: (w - GG.W * k) / 2, oy: top + Math.max(0, h - top - bot - GG.H * k) * (h > 1.7 * w ? 1 : 0.5) };
  if (G) voronoi();
}
// Territory cells: everything closer to this star than to any other.
function voronoi() {
  const P = G.stars.map(s => ({ x: X(s.x), y: Y(s.y) }));
  cells = P.map((p, i) => {
    let poly = [[0, 0], [view.w, 0], [view.w, view.h], [0, view.h]];
    P.forEach((q, j) => {
      if (i === j) return;
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, nx = q.x - p.x, ny = q.y - p.y, f = a => (a[0] - mx) * nx + (a[1] - my) * ny, out = [];
      poly.forEach((a, n) => {
        const b = poly[(n + 1) % poly.length], fa = f(a), fb = f(b);
        if (fa <= 0) out.push(a);
        if (fa * fb < 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      });
      poly = out;
    });
    return poly;
  });
}

// ---------- matches
function start(opt) {
  G = GG.newGame(opt); AIs = opt.ai || []; sel.clear(); drags.clear(); fx = []; acc = 0; ending = 0; lastSc = 0; paused = false;
  tint = G.stars.map(() => [0, 0, 0, 0]); stat = { cap: [0, 0, 0], sent: [0, 0, 0] };
  terr = GG.score(G); layout(); hud(true);
}
let last = {};
function match(o = {}) {
  lesson = -1; mode = 'play'; last = { size: store.sz, seed: o.seed ?? (Math.random() * 1e9) | 0 };
  start({ ...last, ai: [GG.makeAI(2, store.lv, last.seed + 5)] });
  $('nm').textContent = 'You'; $('nf').textContent = LV[store.lv].name; $('clock').hidden = false;
  show(); $('tip').textContent = 'Drag from your star to send soldiers';
}
function attract() {
  mode = 'menu'; lesson = -1; const seed = (Math.random() * 1e9) | 0;
  start({ size: 'battle', seed, ai: [GG.makeAI(1, 2, seed), GG.makeAI(2, 2, seed + 5)] }); show('menu');
}
// Three hand-made lessons. Star 0 is always your gate and star 1 the enemy's.
function mk(list, edges) {
  const s = list.map(([x, y, k, owner, n]) => Object.assign(GG.mkStar(x, y, k), { owner, n }));
  edges.forEach(([a, b]) => { s[a].adj.push(b); s[b].adj.push(a); }); return s;
}
const LESSONS = [
  { say: 'Drag from your gate to an empty star. Take four stars.', name: 'Take ground',
    b: () => mk([[50, 135, 3, 1, 26], [50, 22, 3, 2, 20], [24, 108, 1, 0, 5], [76, 108, 1, 0, 5], [50, 90, 2, 0, 12], [22, 62, 0, 0, 4], [78, 62, 0, 0, 4], [50, 45, 1, 0, 9]],
      [[0, 2], [0, 3], [0, 4], [2, 4], [3, 4], [2, 5], [3, 6], [4, 5], [4, 6], [5, 7], [6, 7], [7, 1]]),
    win: () => G.stars.filter(s => s.owner === 1).length >= 5 },
  { say: 'The big stars are too strong to attack. Take the small one to cut off their air.', name: 'Cut them off',
    b: () => mk([[50, 140, 3, 1, 30], [50, 24, 3, 2, 30], [50, 54, 0, 2, 2], [40, 82, 2, 2, 36], [62, 84, 2, 2, 36], [16, 70, 1, 1, 16], [84, 70, 1, 1, 16], [34, 112, 1, 1, 14], [68, 114, 1, 1, 14]],
      [[1, 2], [2, 3], [2, 4], [3, 4], [5, 3], [6, 4], [5, 2], [6, 2], [7, 3], [8, 4], [7, 5], [8, 6], [0, 7], [0, 8]]),
    win: () => G.stars[3].owner === 1 && G.stars[4].owner === 1 },
  { say: 'Hold all three stars linked to the enemy gate. Then send a squad through it.', name: 'Take the gate',
    b: () => mk([[50, 140, 3, 1, 30], [50, 22, 3, 2, 14], [20, 46, 1, 1, 18], [50, 62, 1, 1, 22], [80, 46, 1, 2, 8], [30, 88, 1, 1, 14], [72, 88, 1, 1, 18], [50, 112, 1, 1, 14]],
      [[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [2, 5], [3, 5], [3, 6], [4, 6], [5, 7], [6, 7], [0, 7]]),
    win: () => G.over === 1 },
];
function teach(i) {
  lesson = i; mode = 'train'; start({ stars: LESSONS[i].b(), limit: 0, passive: true });
  $('nm').textContent = `Lesson ${i + 1} of 3`; $('nf').textContent = LESSONS[i].name; $('clock').hidden = true; show(); $('tip').textContent = '';
  say(LESSONS[i].say, 1e9);
}

// ---------- screens
function show(id) {
  for (const s of ['menu', 'rules', 'stop', 'end']) $(s).hidden = s !== id;
  const play = mode !== 'menu' && !id; $('hud').hidden = !play; $('ctl').hidden = !play; if (id) hush();
  cv.style.filter = mode === 'menu' && !demo ? 'opacity(.55)' : '';
  if (id === 'rules') loadVideo(); else $('vid').pause();
}
let vurl;
function loadVideo() { // iPhone Safari will not stream data: URLs, so the embedded file becomes a blob first
  const raw = $('v64').textContent.trim(), v = $('vid');
  if (raw.length < 1000) { v.hidden = $('vh').hidden = true; return; }
  if (!vurl) { const b = atob(raw), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); vurl = URL.createObjectURL(new Blob([u], { type: 'video/mp4' })); v.src = vurl; }
}
function press(box, on) { [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', on(i))); }
function menuUI() {
  const L = $('lv'); L.innerHTML = LV.map((l, i) => `<button><span class="pips">${LV.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</span>${l.name}<em>${store.won[i] ? 'Beaten' : ''}</em></button>`).join('');
  [...L.children].forEach((b, i) => b.onclick = () => { store.lv = i; save(); press(L, j => j === i); });
  press(L, i => i === store.lv);
  const Z = $('sz'), k = ['skirmish', 'battle', 'war'], t = ['1–3 min', '1–4 min', '2–6 min'];
  Z.innerHTML = k.map((n, i) => `<button>${n[0].toUpperCase() + n.slice(1)}<small>${t[i]}</small></button>`).join('');
  [...Z.children].forEach((b, i) => b.onclick = () => { store.sz = k[i]; save(); press(Z, j => j === i); });
  press(Z, i => k[i] === store.sz);
  $('snd').textContent = store.snd ? 'Sound: on' : 'Sound: off';
  $('flip').textContent = store.flip ? 'Enemy gate: down' : 'Enemy gate: up';
}
const P = $('pct'); [25, 50, 100].forEach((v, i) => { const b = document.createElement('button'); b.textContent = v + '%'; b.onclick = () => { pct = v / 100; press(P, j => j === i); }; P.append(b); }); press(P, i => i === 1);
$('play').onclick = () => { wake(); match(); };
$('train').onclick = () => { wake(); teach(0); };
$('how').onclick = () => show('rules');
$('rback').onclick = () => show('menu');
$('pause').onclick = () => { paused = true; show('stop'); };
$('resume').onclick = () => { paused = false; show(); if (lesson >= 0) say(LESSONS[lesson].say, 1e9); };
$('restart').onclick = () => lesson >= 0 ? teach(lesson) : match({ seed: last.seed });
$('quit').onclick = $('e3').onclick = () => { menuUI(); attract(); };
$('snd').onclick = () => { store.snd = !store.snd; save(); menuUI(); wake(); };
$('flip').onclick = () => { store.flip = !store.flip; save(); menuUI(); layout(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && mode !== 'menu' && !ending && $('stop').hidden && $('end').hidden) $('pause').onclick(); });

let capT = 0;
function say(t, d = 2.4) { const b = $('cap').firstElementChild; b.textContent = t; $('cap').classList.add('on'); capT = now + d; }
function hush() { $('cap').classList.remove('on'); capT = 0; }

function finish() {
  if (demo) return;
  if (mode === 'menu') return attract();
  if (mode === 'train') {
    const more = lesson < 2; if (!more) { store.trained = true; save(); }
    $('et').textContent = more ? 'Lesson complete' : 'Training complete';
    $('ew').textContent = ['Numbers win skirmishes. Position wins matches.', 'They ran out of air, so you captured both without fighting them. This works on groups of any size, and it works on you too.', 'You know the whole game. Try a Skirmish against the Cadet.'][lesson];
    $('stats').innerHTML = ''; $('e1').textContent = more ? 'Next lesson' : 'Play'; $('e2').textContent = 'Repeat';
    $('e1').onclick = () => more ? teach(lesson + 1) : match(); $('e2').onclick = () => teach(lesson); return show('end');
  }
  const w = G.over === 1, p = GG.score(G).p; if (w) { store.won[store.lv] = 1; save(); }
  $('et').textContent = w ? 'You win' : `${LV[store.lv].name} wins`;
  $('ew').textContent = G.why === 'gate' ? (w ? 'Your squad went through the enemy gate.' : 'They got through your gate. All three stars linked to it had fallen.')
    : G.why === 'time' ? 'Time ran out. The larger territory takes it.' : 'Territory stayed level, so the larger army takes it.';
  const T = `${G.t / 60 | 0}:${String(G.t % 60 | 0).padStart(2, '0')}`;
  $('stats').innerHTML = `<span>Match time ${T}</span><b>You</b><b>${LV[store.lv].name}</b><span>Territory</span><b>${p[1]}</b><b>${p[2]}</b><span>Stars captured by air</span><b>${stat.cap[1]}</b><b>${stat.cap[2]}</b><span>Soldiers launched</span><b>${stat.sent[1]}</b><b>${stat.sent[2]}</b>`;
  const up = w && store.lv < 4;
  $('e1').textContent = up ? `Face the ${LV[store.lv + 1].name}` : 'Play again'; $('e1').onclick = () => { if (up) { store.lv++; save(); } match(); };
  $('e2').textContent = 'Same board'; $('e2').onclick = () => match({ seed: last.seed }); show('end');
}
function hud(force) {
  const n = G.stars.length, [, a, b] = terr.p;
  $('tm').style.width = a / n * 100 + '%'; $('tf').style.width = b / n * 100 + '%';
  if (G.limit) { const r = Math.max(0, Math.ceil(G.limit - G.t)); $('clock').textContent = G.sudden ? 'Tied' : `${r / 60 | 0}:${String(r % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', r <= 30); }
}

// ---------- effects
const pop = (id, text, col) => fx.push({ k: 'text', x: G.stars[id].x, y: G.stars[id].y, t: now, d: 1.1, text, col });
function shards(x, y, n, col, r = 0) { // fallen soldiers freeze and drift off
  for (let i = 0; i < Math.min(n, 22) && fx.length < 420; i++) { const a = Math.random() * 6.28, v = 3 + Math.random() * 9; fx.push({ k: 'shard', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: now, d: 0.9 + Math.random() * 1.3, col }); }
}
function events() {
  const real = mode !== 'menu';
  for (const e of G.ev) {
    const s = G.stars[e.id];
    if (e.e === 'send') { stat.sent[e.me] += e.n; if (real && e.me === 1) beep(420, 0.07, 'sine', 0.06, 620); }
    if (e.e === 'clash') { shards(e.x, e.y, e.n * 2, 0); if (real) beep(1500, 0.05, 'square', 0.02, 700); }
    if (e.e === 'hit') { shards(s.x, s.y, e.n, e.me, GG.KIND[s.k].r); if (real) beep(190, 0.06, 'square', 0.025, 110); }
    if (e.e === 'take') {
      shards(s.x, s.y, e.n, e.was, GG.KIND[s.k].r); fx.push({ k: 'ring', x: s.x, y: s.y, t: now, d: 0.5, col: e.me });
      if (real) e.me === 1 ? beep(520, 0.12, 'triangle', 0.09, 780) : e.was === 1 && beep(300, 0.18, 'triangle', 0.09, 170);
    }
    if (e.e === 'choke' && real) {
      const big = e.ids.reduce((a, b) => G.stars[b].n > G.stars[a].n ? b : a);
      pop(big, 'No air', ICE); e.me === 1 ? chord([660, 880]) : chord([330, 262]);
      if (!demo && mode === 'play') say(e.me === 1 ? `Cut off! Hold for 5 seconds to capture ${e.ids.length > 1 ? 'all ' + e.ids.length : 'it'}` : 'You’re cut off! Break out to an empty star or link back up', 2.2);
    }
    if (e.e === 'capture') {
      stat.cap[e.me] += e.ids.length; e.ids.forEach(i => { fx.push({ k: 'ring', x: G.stars[i].x, y: G.stars[i].y, t: now, d: 0.8, col: e.me }); shards(G.stars[i].x, G.stars[i].y, 8, 0, 4); });
      if (real) { e.me === 1 ? chord([523, 659, 784, 1046], 0.06) : chord([392, 330, 262]); if (!demo && mode === 'play') say(`${e.me === 1 ? 'Captured' : 'Lost'} ${e.ids.length} ${e.ids.length > 1 ? 'stars' : 'star'} without air`, 2); }
    }
    if (e.e === 'sudden' && real) say('Tied! Next lead in territory wins', 4);
    if (demo) demo.on(e);
  }
  if (G.ev.length) { terr = GG.score(G); G.ev.length = 0; gates(); }
}
let open = [0, 0];
function gates() {
  if (mode !== 'play') return;
  [1, 0].forEach(g => { if (!G.stars[g].gate) return; const o = G.stars[g].owner === g + 1 && GG.gateOpen(G, g, 2 - g); if (o && !open[g] && !G.over) { chord(g ? [784, 988] : [262, 247]); if (!demo) say(g ? 'Enemy gate is open. Go!' : 'Your gate is open! Retake a star next to it', 2.4); } open[g] = o; });
}

// ---------- input
const starAt = (x, y, max = 42) => { let b = -1, bd = max; G.stars.forEach((s, i) => { const d = Math.hypot(X(s.x) - x, Y(s.y) - y) - R(s) * 0.4; if (d < bd) { bd = d; b = i; } }); return b; };
const HOLD = 0.8;
function order(from, to, standing) {
  let any = false;
  for (const i of from) {
    const s = G.stars[i]; if (i === to || s.owner !== 1) continue;
    s.order = -1;
    if (standing && GG.route(G, i, to, 1)) { s.order = to; s.orderT = 0; any = true; }
    else any = GG.send(G, 1, i, to, Math.max(1, s.n * pct)) || any;
  }
  const t = G.stars[to];
  if (!any && t.gate && t.owner !== 1) { say('The gate opens once you hold all three stars linked to it', 2.6); beep(160, 0.15, 'square', 0.04); }
  if (any) $('tip').textContent = '';
  sel.clear(); return any;
}
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const live = () => (mode === 'play' || mode === 'train') && !paused && !G.over && !ending && !demo;
let tapT = 0, tapS = -1;
cv.addEventListener('pointerdown', e => {
  wake(); if (!live()) return; e.preventDefault(); const [x, y] = pos(e), s = starAt(x, y);
  try { cv.setPointerCapture(e.pointerId); } catch {}
  drags.set(e.pointerId, { x, y, x0: x, y0: y, s, mine: s >= 0 && G.stars[s].owner === 1, to: -1, toT: now, moved: false });
});
cv.addEventListener('pointermove', e => {
  const d = drags.get(e.pointerId); if (!d) return; [d.x, d.y] = pos(e);
  if (Math.hypot(d.x - d.x0, d.y - d.y0) > 12) d.moved = true;
  const t = starAt(d.x, d.y);
  if (d.mine) { const n = d.moved && t !== d.s ? t : -1; if (n !== d.to) { d.to = n; d.toT = now; if (n >= 0) beep(900, 0.02, 'sine', 0.025); } }
  else if (d.moved && t >= 0 && G.stars[t].owner === 1) sel.add(t);
});
const up = e => {
  const d = drags.get(e.pointerId); if (!d) return; drags.delete(e.pointerId); if (!live() || e.type === 'pointercancel') return;
  if (d.mine && d.moved) { if (d.to >= 0) order(sel.has(d.s) ? [...sel] : [d.s], d.to, now - d.toT > HOLD); return; }
  if (d.moved) return;
  if (d.s < 0) return sel.clear();
  if (G.stars[d.s].owner === 1) {
    if (tapS === d.s && now - tapT < 0.35) { const g = GG.groups(G.stars, GG.owners(G)); g.list[g.g[d.s]].ids.forEach(i => sel.add(i)); tapS = -1; }
    else { sel.has(d.s) ? sel.delete(d.s) : sel.add(d.s); tapS = d.s; tapT = now; }
    beep(700, 0.03, 'sine', 0.04);
  } else if (sel.size) order([...sel], d.s, false);
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.target === cv) e.preventDefault(); }, { passive: false });
addEventListener('resize', layout);
addEventListener('keydown', e => { if (e.key === 'Escape' && live()) $('pause').onclick(); });

// ---------- drawing
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = c => `rgb(${c.map(v => v | 0)})`;
const TAU = Math.PI * 2;
function disc(x, y, r) { cx.beginPath(); cx.arc(x, y, r, 0, TAU); }
function hex(x, y, r) { cx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + TAU / 12; cx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } cx.closePath(); }
function arrow(path, col, dash) {
  const p = path.map(i => [X(G.stars[i].x), Y(G.stars[i].y)]), n = p.length - 1, a = Math.atan2(p[n][1] - p[n - 1][1], p[n][0] - p[n - 1][0]), r = R(G.stars[path[n]]) + 5;
  const ex = p[n][0] - Math.cos(a) * r, ey = p[n][1] - Math.sin(a) * r;
  cx.strokeStyle = cx.fillStyle = col; cx.lineJoin = cx.lineCap = 'round'; cx.setLineDash(dash || []); cx.lineDashOffset = -now * 26;
  cx.beginPath(); p.slice(0, n).forEach(q => cx.lineTo(q[0], q[1])); cx.lineTo(ex - Math.cos(a) * 5, ey - Math.sin(a) * 5); cx.stroke(); cx.setLineDash([]);
  cx.beginPath(); cx.moveTo(ex, ey); cx.lineTo(ex - Math.cos(a - 0.5) * 12, ey - Math.sin(a - 0.5) * 12); cx.lineTo(ex - Math.cos(a + 0.5) * 12, ey - Math.sin(a + 0.5) * 12); cx.fill();
}
function label(t, x, y, size, col, back) {
  cx.font = `800 ${size}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (back) { const w = cx.measureText(t).width + 14; x = Math.max(w / 2 + 4, Math.min(view.w - w / 2 - 4, x)); cx.fillStyle = 'rgba(18,22,31,.92)'; cx.beginPath(); cx.roundRect ? cx.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, 7) : cx.rect(x - w / 2, y - size * 0.8, w, size * 1.6); cx.fill(); }
  cx.fillStyle = col; cx.fillText(t, x, y + size * 0.05);
}
function draw(dt) {
  const S = G.stars, k = view.k, own = GG.owners(G); cx.clearRect(0, 0, view.w, view.h);
  // territory
  S.forEach((s, i) => {
    const o = terr.terr[i], a = !o ? 0 : s.owner ? 0.3 + s.flash * 0.35 : 0.15, c = tint[i], goal = o ? [...RGB[o], a] : [...c.slice(0, 3), 0];
    if (c[3] < 0.01 && o) { c[0] = goal[0]; c[1] = goal[1]; c[2] = goal[2]; }
    for (let j = 0; j < 4; j++) c[j] += (goal[j] - c[j]) * Math.min(1, dt * 7);
    s.flash = Math.max(0, s.flash - dt * 2.2);
    const p = cells[i]; cx.beginPath(); p.forEach(q => cx.lineTo(q[0], q[1])); cx.closePath();
    cx.fillStyle = cx.strokeStyle = css(mix(BG, c.slice(0, 3), c[3])); cx.fill(); cx.lineWidth = 1; cx.stroke();
  });
  // links
  cx.lineCap = 'round';
  S.forEach((s, i) => s.adj.forEach(j => {
    if (j < i) return; const o = S[j], same = s.owner && s.owner === o.owner;
    cx.beginPath(); cx.moveTo(X(s.x), Y(s.y)); cx.lineTo(X(o.x), Y(o.y));
    cx.lineWidth = same ? 1.5 * k : 0.55 * k; cx.strokeStyle = same ? COL[s.owner] : 'rgba(190,202,230,.34)'; cx.globalAlpha = same ? 0.75 : 1; cx.stroke(); cx.globalAlpha = 1;
  }));
  // standing orders
  S.forEach((s, i) => { if (s.order >= 0 && s.owner === 1) { const p = GG.route(G, i, s.order, 1); if (p) { cx.lineWidth = 2; arrow(p, 'rgba(255,255,255,.75)', [2, 8]); } } });
  // what the current drag would do
  let cut = new Set();
  for (const d of drags.values()) if (d.mine && d.to >= 0) preview(d, own, cut);
  if (finger && finger.to >= 0) preview({ s: finger.s, to: finger.to, toT: now, auto: finger.n }, own, cut);
  // stars
  S.forEach((s, i) => {
    const x = X(s.x), y = Y(s.y), r = R(s) * (1 + s.flash * 0.18), choke = s.owner ? 1 - s.air / GG.AIR : 0, fill = choke > 0.02 ? css(mix(RGB[s.owner], [205, 230, 242], 0.35 + choke * 0.5)) : COL[s.owner];
    if (sel.has(i)) { cx.lineWidth = 3; cx.strokeStyle = '#fff'; disc(x, y, r + 5); cx.stroke(); }
    cx.fillStyle = 'rgba(8,10,16,.45)'; (s.gate ? hex : disc)(x, y + 2, r + 2.5); cx.fill();
    (s.gate ? hex : disc)(x, y, r); cx.fillStyle = fill; cx.fill();
    if (s.gate) {
      const f = 3 - s.owner, op = s.owner && GG.gateOpen(G, i, f);
      cx.lineWidth = 2.5; cx.strokeStyle = op ? (now * 3 % 1 < 0.5 ? '#fff' : COL[f]) : '#fff'; hex(x, y, r + 1 + (op ? 3 : 0)); cx.stroke();
      s.adj.forEach(j => { const a = Math.atan2(Y(S[j].y) - y, X(S[j].x) - x); disc(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7), 3.4); cx.fillStyle = S[j].owner ? COL[S[j].owner] : '#8b96b0'; cx.fill(); cx.lineWidth = 1.2; cx.strokeStyle = '#12161f'; cx.stroke(); });
    } else if (s.owner) { cx.lineWidth = 1.5; cx.strokeStyle = LIT[s.owner]; disc(x, y, r - 0.7); cx.stroke(); }
    if (cut.has(i)) { cx.lineWidth = 3; cx.strokeStyle = ICE; cx.setLineDash([4, 4]); cx.lineDashOffset = now * 20; disc(x, y, r + 5); cx.stroke(); cx.setLineDash([]); }
    if (choke > 0.02) { cx.lineWidth = 4; cx.strokeStyle = 'rgba(8,10,16,.6)'; disc(x, y, r + 5); cx.stroke(); cx.strokeStyle = ICE; cx.beginPath(); cx.arc(x, y, r + 5, -TAU / 4, -TAU / 4 + TAU * (1 - choke)); cx.stroke(); }
    label(Math.floor(s.n), x, y, Math.max(12, Math.min(18, R(s) * 0.92)), s.owner === 1 || choke > 0.3 ? '#231802' : s.owner === 2 ? '#0c1030' : '#e3e8f4');
  });
  // soldiers in flight, in formation
  for (const q of G.squads) {
    const a = S[q.path[q.i]], b = S[q.path[q.i + 1]], f = Math.min(1, q.d / q.len), ax = X(a.x), ay = Y(a.y), bx = X(b.x), by = Y(b.y), L = Math.hypot(bx - ax, by - ay) || 1;
    const hx = (bx - ax) / L, hy = (by - ay) / L, px = ax + (bx - ax) * f, py = ay + (by - ay) * f, n = Math.min(45, Math.floor(q.n)), sp = Math.max(4.2, k * 1.25), cols = Math.max(1, Math.ceil(Math.sqrt(n * 0.8)));
    cx.fillStyle = LIT[q.owner]; cx.strokeStyle = 'rgba(10,12,20,.75)'; cx.lineWidth = 1; cx.beginPath();
    for (let i = 0; i < n; i++) {
      const row = i / cols | 0, inRow = Math.min(cols, n - row * cols), c = i % cols - (inRow - 1) / 2, back = row * sp + Math.abs(c) * sp * 0.45, w = Math.sin(now * 7 + i * 2.1 + q.id) * 0.7;
      const sx = px - hx * back - hy * (c * sp + w), sy = py - hy * back + hx * (c * sp + w); cx.moveTo(sx + sp * 0.4, sy); cx.arc(sx, sy, sp * 0.4, 0, TAU);
    }
    cx.stroke(); cx.fill();
    if (q.n >= 5) { const side = Math.abs(hy) > 0.5 ? [cols * sp / 2 + 13, 0] : [0, -cols * sp / 2 - 12]; label(Math.floor(q.n), px - hx * 6 + side[0], py - hy * 6 + side[1], 13, '#fff', true); }
  }
  // effects
  fx = fx.filter(e => now - e.t < e.d);
  for (const e of fx) {
    const f = (now - e.t) / e.d, x = X(e.x), y = Y(e.y);
    if (e.k === 'shard') { const s = store.flip ? -1 : 1, z = 1 - (1 - f) ** 2; cx.globalAlpha = 1 - f; cx.fillStyle = f < 0.15 && e.col ? LIT[e.col] : ICE; cx.fillRect(x + e.vx * z * k * s - 1.6, y + e.vy * z * k * s - 1.6, 3.2, 3.2); }
    if (e.k === 'ring') { cx.globalAlpha = 1 - f; cx.lineWidth = 3; cx.strokeStyle = LIT[e.col]; disc(x, y, (5 + f * 9) * k); cx.stroke(); }
    if (e.k === 'text') { cx.globalAlpha = Math.min(1, (1 - f) * 3); label(e.text, x, y - 32 - f * 12, 14, e.col, true); }
    cx.globalAlpha = 1;
  }
  // painting a selection
  if (finger) { cx.globalAlpha = finger.a; disc(finger.x, finger.y, 21); cx.fillStyle = 'rgba(255,255,255,.3)'; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke(); cx.globalAlpha = 1; }
}
function preview(d, own, cut) {
  const from = (sel.has(d.s) ? [...sel] : [d.s]).filter(i => i !== d.to && G.stars[i].owner === 1); if (!from.length) return;
  const t = G.stars[d.to]; let hit = d.to, tot = 0; cx.lineWidth = 4;
  const locked = t.gate && t.owner !== 1 && !GG.gateOpen(G, d.to, 1);
  for (const i of from) { const p = GG.route(G, i, d.to, 1); if (!p) continue; arrow(p, locked ? 'rgba(160,170,195,.7)' : '#fff'); hit = p.slice(1).find(j => G.stars[j].owner !== 1) ?? d.to; tot += Math.floor(d.auto || Math.max(1, G.stars[i].n * pct)); }
  const h = G.stars[hit], x = X(t.x), y = Y(t.y) - R(t) - 26; let txt = `+${tot}`;
  if (locked) txt = `Locked: ${t.adj.filter(j => own[j] === 1).length} of ${t.adj.length} held`;
  else if (h.owner !== 1) {
    const need = Math.floor(h.n * GG.toughness(G, hit)) + 1; txt = `${tot} vs ${need}`;
    const o = own.slice(), was = new Set(); GG.groups(G.stars, own).list.forEach(g => { if (g.owner === 2 && !g.air) g.ids.forEach(i => was.add(i)); });
    o[hit] = 1; GG.groups(G.stars, o).list.forEach(g => { if (g.owner === 2 && !g.air) g.ids.forEach(i => { if (!was.has(i)) cut.add(i); }); });
    if (cut.size) txt += `, cuts off ${cut.size}`;
  }
  const hold = d.auto ? 0 : Math.min(1, (now - d.toT) / HOLD);
  if (hold > 0.3 && !locked) { cx.lineWidth = 4; cx.strokeStyle = '#fff'; cx.beginPath(); cx.arc(X(t.x), Y(t.y), R(t) + 11, -TAU / 4, -TAU / 4 + TAU * (hold - 0.3) / 0.7); cx.stroke(); if (hold >= 1) txt = 'Standing order'; }
  label(txt, x, y, 15, '#fff', true);
}

// ---------- loop
const DT = 1 / 60;
function tick(dt) {
  now += dt;
  if (!paused && !ending) {
    for (acc += dt; acc >= DT && !G.over; acc -= DT) { for (const a of AIs) GG.think(G, a); GG.step(G, DT); }
    events();
    if (lesson >= 0 && LESSONS[lesson].win() && !ending) { ending = now; hush(); chord([523, 659, 784]); }
    if (G.over && !ending) { ending = now; hush(); if (mode === 'play') chord(G.over === 1 ? [523, 659, 784, 1046] : [392, 330, 262, 196], 0.12); const g = G.stars[2 - G.over]; if (G.why === 'gate') for (let i = 0; i < 4; i++) fx.push({ k: 'ring', x: g.x, y: g.y, t: now + i * 0.15, d: 1.2, col: G.over }); }
  } else if (ending && now - ending > 1.4 && !paused) { const e = ending; ending = 1e12; finish(); if (ending === 1e12 && !demo) ending = 1e12; }
  if (capT && now > capT) hush();
  hud(); draw(dt);
}
let prev = 0;
function loop(t) { if (demo) return; requestAnimationFrame(loop); const dt = Math.min(0.1, (t - prev) / 1000 || 0); prev = t; if (!document.hidden && $('rules').hidden) tick(dt); }

// ---------- recording hook used by tools/record.mjs: the clock is driven from outside
window.GGRecord = o => {
  demo = { on: o.on || (() => {}) }; mode = 'play'; store.lv = o.foe; store.flip = false; store.snd = false;
  const me = GG.makeAI(1, o.me, o.seed), q = []; let cur = null;
  me.L = { ...me.L, period: 0.95, acts: 1 }; me.send = (g, w, from, to, n) => { if (q.length < 2) q.push({ s: from, to, n }); return true; };
  start({ size: o.size, seed: o.seed, ai: [me, GG.makeAI(2, o.foe, o.seed + 5)] });
  $('nm').textContent = 'You'; $('nf').textContent = LV[o.foe].name; show(); $('tip').textContent = '';
  const at = i => [X(G.stars[i].x), Y(G.stars[i].y)], D = 0.42; let fp = null;
  return {
    say, G: () => G, stat: () => stat,
    frame(dt) {
      if (!cur && q.length) { cur = q.shift(); cur.t = now; if (G.stars[cur.s].owner !== 1) cur = null; }
      if (cur) {
        const f = (now - cur.t) / D, e = Math.min(1, Math.max(0, f * 1.35 - 0.2)), z = e * e * (3 - 2 * e), a = at(cur.s), b = at(cur.to);
        finger = { x: a[0] + (b[0] - a[0]) * z, y: a[1] + (b[1] - a[1]) * z, a: 1, s: cur.s, to: z > 0.5 ? cur.to : -1, n: cur.n };
        if (f >= 1) { GG.send(G, 1, cur.s, cur.to, cur.n); fp = finger; cur = null; }
      } else if (finger) { finger.to = -1; finger.a = Math.max(0, finger.a - dt * 5); if (!finger.a) finger = null; }
      tick(dt); return G.over;
    },
  };
};
window.GGView = { X, Y, get G() { return G; } };
menuUI(); attract(); requestAnimationFrame(loop);
if (!store.trained && !Object.keys(store.won).length) $('train').style.boxShadow = 'inset 0 0 0 2px var(--me)';
})();
