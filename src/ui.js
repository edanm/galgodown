(() => {
const $ = id => document.getElementById(id), cv = $('c'), cx = cv.getContext('2d'), app = $('app');
const COL = ['#3f4960', '#ffb02e', '#7c8cff'], LIT = ['#5d6985', '#ffd284', '#b3bcff'], ICE = '#dff4ff', BG = [18, 22, 31];
const RGB = [[63, 73, 96], [255, 176, 46], [124, 140, 255]];
const FONT = 'ui-rounded,"SF Pro Rounded",system-ui,-apple-system,sans-serif';
const LV = GG.LEVELS;
let store = { lv: 0, sz: 'battle', snd: true, won: {}, trained: false };
try { Object.assign(store, JSON.parse(localStorage.galgodown2 || '{}')); } catch {}
const save = () => { try { localStorage.galgodown2 = JSON.stringify(store); } catch {} };

let G, AIs = [], mode = 'menu', paused = false, view = {}, now = 0, pick = 1;
let drags = new Map(), fx = [], stat, lesson = -1, acc = 0, ending = 0, finger = null, demo = null;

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
const X = x => view.ox + x * view.k, Y = y => view.oy + y * view.k;
function layout() {
  const w = app.clientWidth, h = app.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;padding-top:var(--st);padding-bottom:var(--sb)'; app.append(probe);
  const ps = getComputedStyle(probe), st = parseFloat(ps.paddingTop) || 0, sb = parseFloat(ps.paddingBottom) || 0; probe.remove();
  const top = st + 58, bot = Math.max(sb, 8) + 94, k = Math.min((w - 8) / GG.W, (h - top - bot) / GG.H);
  view = { w, h, k, ox: (w - GG.W * k) / 2, oy: top + (h - top - bot - GG.H * k) / 2 };
}

// ---------- territory picture: one pixel per field cell, scaled up smoothly
const FC = 1.25, FW = GG.W / FC, FH = GG.H / FC, land = document.createElement('canvas'), lx = land.getContext('2d');
land.width = FW; land.height = FH;
let pix = lx.createImageData(FW, FH), goal = new Float32Array(FW * FH * 4), shown = new Float32Array(FW * FH * 4), edges = [[], [], []], paintAt = 0;
function repaint() {
  const [, a, b] = GG.fields(G.stones, FC), F = [null, new Float32Array(FW * FH), new Float32Array(FW * FH)];
  for (let k = 0; k < a.length; k++) {
    const x = a[k], y = b[k];
    // how far this cell is inside each side's ground (positive means owned)
    F[1][k] = Math.min(x - GG.TH, x - y * 1.15); F[2][k] = Math.min(y - GG.TH, y - x * 1.15);
    const who = x >= y ? 1 : 2, f = F[who][k], in_ = Math.max(0, Math.min(1, 0.5 + f * 4));
    const secure = Math.max(0, Math.min(1, (0.4 - (who === 1 ? y : x)) * 4)), faint = Math.min(0.13, Math.abs(x - y) * 0.16);
    const al = faint + (0.25 + 0.19 * secure - faint) * in_, c = RGB[who];
    goal[k * 4] = c[0]; goal[k * 4 + 1] = c[1]; goal[k * 4 + 2] = c[2]; goal[k * 4 + 3] = al * 255;
  }
  for (const o of [1, 2]) edges[o] = contour(F[o]);
}
// marching squares, so borders are smooth curves and not staircases
function contour(f) {
  const out = [];
  for (let j = 0; j < FH - 1; j++) for (let i = 0; i < FW - 1; i++) {
    const k = j * FW + i, v = [f[k], f[k + 1], f[k + FW + 1], f[k + FW]], c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], pts = [];
    for (let e = 0; e < 4; e++) {
      const p = v[e], q = v[(e + 1) % 4];
      if ((p > 0) !== (q > 0)) { const t = p / (p - q), A = c[e], B = c[(e + 1) % 4]; pts.push((A[0] + (B[0] - A[0]) * t + 0.5) * FC, (A[1] + (B[1] - A[1]) * t + 0.5) * FC); }
    }
    for (let n = 0; n < pts.length; n += 4) out.push([pts[n], pts[n + 1], pts[n + 2], pts[n + 3]]);
  }
  return out;
}
function drawLand(dt) {
  const t = Math.min(1, dt * 8), d = pix.data;
  for (let i = 0; i < shown.length; i += 4) {
    if (shown[i + 3] < 1) { shown[i] = goal[i]; shown[i + 1] = goal[i + 1]; shown[i + 2] = goal[i + 2]; }
    for (let j = 0; j < 4; j++) { shown[i + j] += (goal[i + j] - shown[i + j]) * t; d[i + j] = shown[i + j]; }
  }
  lx.putImageData(pix, 0, 0);
  const k = view.k, w = GG.W * k, h = GG.H * k;
  cx.fillStyle = '#171c28'; cx.fillRect(view.ox, view.oy, w, h);
  cx.imageSmoothingEnabled = true; cx.drawImage(land, view.ox, view.oy, w, h);
  cx.lineWidth = 2; cx.lineCap = 'round';
  for (const o of [1, 2]) {
    cx.strokeStyle = COL[o]; cx.globalAlpha = 0.6; cx.beginPath();
    for (const [a, b, c, e] of edges[o]) { cx.moveTo(X(a), Y(b)); cx.lineTo(X(c), Y(e)); }
    cx.stroke();
  }
  cx.globalAlpha = 1;
  // faint guide dots, so distances can be judged
  cx.fillStyle = 'rgba(210,220,245,.16)';
  for (let y = 15; y < GG.H; y += 15) for (let x = 10; x < GG.W; x += 16) cx.fillRect(X(x) - 1, Y(y) - 1, 2, 2);
  cx.strokeStyle = 'rgba(210,220,245,.22)'; cx.lineWidth = 1; cx.strokeRect(view.ox, view.oy, w, h);
}

// ---------- matches
const SIZES = [['Scout', 5], ['Squad', 12], ['Army', 25]];
function start(opt) {
  G = GG.newGame(opt); AIs = opt.ai || []; drags.clear(); fx = []; acc = 0; ending = 0; paused = false; shown.fill(0);
  stat = { take: [0, 0, 0], spent: [0, 0, 0] }; repaint(); layout(); hud();
}
let last = {};
function match(o = {}) {
  lesson = -1; mode = 'play'; last = { size: store.sz, seed: o.seed ?? (Math.random() * 1e9) | 0 };
  start({ ...last, ai: [GG.makeAI(2, store.lv, last.seed + 5)] });
  $('nm').textContent = 'You'; $('nf').textContent = LV[store.lv].name; $('clock').hidden = false;
  show(); say('Touch the board to place a stone', 3);
}
function attract() {
  mode = 'menu'; lesson = -1; const seed = (Math.random() * 1e9) | 0;
  start({ size: 'battle', seed, ai: [GG.makeAI(1, 2, seed), GG.makeAI(2, 2, seed + 5)] }); show('menu');
}
// Three hand-made lessons: [owner, x, y, soldiers]
const LESSONS = [
  { say: 'Place stones to claim 18% of the board. Corners and edges are cheapest.', name: 'Take ground', res: 50,
    stones: [[1, 30, 128, 20], [2, 70, 22, 20]],
    win: () => G.sc.p[1] >= 0.18 },
  { say: 'Your two big stones make this area thick. Capture the blue stone between them.', name: 'Use thickness', res: 26,
    stones: [[1, 31, 76, 30], [1, 58, 90, 30], [2, 46, 76, 16], [2, 70, 22, 20]],
    win: () => !G.stones.some(s => s.owner === 2 && Math.hypot(s.x - 46, s.y - 76) < 7 && !s.root) },
  { say: 'Your stone in the middle is asleep, not dead. Wake it up.', name: 'Sleeping stones', res: 40,
    stones: [[1, 50, 72, 8], [2, 39, 67, 14], [2, 61, 68, 14], [2, 50, 86, 9], [1, 50, 132, 24], [2, 50, 18, 20]],
    win: () => G.stones.some(s => s.owner === 1 && !s.dorm && !s.root && Math.hypot(s.x - 50, s.y - 72) < 7) },
];
function teach(i) {
  lesson = i; mode = 'train'; const L = LESSONS[i];
  start({ stones: L.stones, points: [], limit: 0, passive: true }); G.res[1] = L.res;
  $('nm').textContent = `Lesson ${i + 1} of 3`; $('nf').textContent = L.name; $('clock').hidden = true; show(); say(L.say, 1e9);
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
  const Z = $('sz'), k = ['skirmish', 'battle', 'war'], t = ['1½ min', 'up to 3 min', 'up to 5 min'];
  Z.innerHTML = k.map((n, i) => `<button>${n[0].toUpperCase() + n.slice(1)}<small>${t[i]}</small></button>`).join('');
  [...Z.children].forEach((b, i) => b.onclick = () => { store.sz = k[i]; save(); press(Z, j => j === i); });
  press(Z, i => k[i] === store.sz);
  $('snd').textContent = store.snd ? 'Sound: on' : 'Sound: off';
}
const P = $('pct');
SIZES.forEach(([name, n], i) => { const b = document.createElement('button'); b.innerHTML = `${name}<small>${n}</small>`; b.onclick = () => { pick = i; press(P, j => j === i); }; P.append(b); });
press(P, i => i === pick);
$('play').onclick = () => { wake(); match(); };
$('train').onclick = () => { wake(); teach(0); };
$('how').onclick = () => show('rules');
$('rback').onclick = () => show('menu');
$('pause').onclick = () => { paused = true; drags.clear(); show('stop'); };
$('resume').onclick = () => { paused = false; show(); if (lesson >= 0) say(LESSONS[lesson].say, 1e9); };
$('restart').onclick = () => lesson >= 0 ? teach(lesson) : match({ seed: last.seed });
$('quit').onclick = $('e3').onclick = () => { menuUI(); attract(); };
$('snd').onclick = () => { store.snd = !store.snd; save(); menuUI(); wake(); };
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
    $('ew').textContent = ['That ground now trains soldiers for you. Secure land is your economy.', 'The same soldiers hit harder next to your own stones. A wall that claims nothing can still win a fight.', 'A sleeping stone is a threat you can use whenever you like. Try a Skirmish against the Cadet.'][lesson];
    $('stats').innerHTML = ''; $('e1').textContent = more ? 'Next lesson' : 'Play'; $('e2').textContent = 'Repeat';
    $('e1').onclick = () => more ? teach(lesson + 1) : match(); $('e2').onclick = () => teach(lesson); return show('end');
  }
  const w = G.over === 1, sc = G.sc, pc = v => Math.round(v * 100) + '%'; if (w) { store.won[store.lv] = 1; save(); }
  $('et').textContent = w ? 'You win' : `${LV[store.lv].name} wins`;
  $('ew').textContent = G.why === 'mercy' ? (w ? 'Your lead was too big to come back from.' : 'Their lead was too big to come back from.')
    : G.why === 'time' ? 'Time. The bigger share of the board takes it.' : 'The board was split evenly, so the larger army takes it.';
  const T = `${G.t / 60 | 0}:${String(G.t % 60 | 0).padStart(2, '0')}`, held = o => G.points.filter(p => p.owner === o).length;
  $('stats').innerHTML = `<span>Match time ${T}</span><b>You</b><b>${LV[store.lv].name}</b><span>Score</span><b>${pc(sc.p[1])}</b><b>${pc(sc.p[2])}</b><span>Secure ground</span><b>${pc(sc.secure[1])}</b><b>${pc(sc.secure[2])}</b><span>Vital points</span><b>${held(1)}</b><b>${held(2)}</b><span>Stones captured</span><b>${stat.take[1]}</b><b>${stat.take[2]}</b><span>Soldiers spent</span><b>${stat.spent[1]}</b><b>${stat.spent[2]}</b>`;
  const up = w && store.lv < 4;
  $('e1').textContent = up ? `Face the ${LV[store.lv + 1].name}` : 'Play again'; $('e1').onclick = () => { if (up) { store.lv++; save(); } match(); };
  $('e2').textContent = 'Same board'; $('e2').onclick = () => match({ seed: last.seed }); show('end');
}
function hud() {
  const [, a, b] = G.sc.p, pc = v => Math.round(v * 100) + '%';
  $('tm').style.width = a * 100 + '%'; $('tf').style.width = b * 100 + '%';
  if (mode === 'play') { $('nm').textContent = 'You ' + pc(a); $('nf').textContent = `${pc(b)} ${LV[demo ? demo.foe : store.lv].name}`; }
  if (G.limit) { const r = Math.max(0, Math.ceil(G.limit - G.t)); $('clock').textContent = `${r / 60 | 0}:${String(r % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', r <= 20); }
  const res = G.res[1];
  $('res').textContent = Math.floor(res); $('fill').style.width = res / GG.T.cap * 100 + '%'; $('inc').textContent = `+${GG.income(G, 1).toFixed(1)}/s`;
  SIZES.forEach(([, n], i) => P.children[i].classList.toggle('poor', res < n));
}

// ---------- effects and events
const pop = (x, y, text, col) => fx.push({ k: 'text', x, y, t: now, d: 1.3, text, col });
const ring = (x, y, col, d = 0.55) => fx.push({ k: 'ring', x, y, t: now, d, col });
function shards(x, y, n, col) { // fallen soldiers freeze and drift off
  for (let i = 0; i < Math.min(n, 24) && fx.length < 420; i++) { const a = Math.random() * 6.28, v = 3 + Math.random() * 9; fx.push({ k: 'shard', x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: now, d: 0.9 + Math.random() * 1.2, col }); }
}
function events() {
  const real = mode !== 'menu', talk = mode === 'play' && !demo;
  for (const e of G.ev) {
    if (e.e === 'send') { stat.spent[e.me] += e.n; if (real && e.me === 1) beep(420, 0.07, 'sine', 0.06, 620); else if (real) beep(240, 0.09, 'sine', 0.045, 200); }
    if (e.e === 'land') { ring(e.x, e.y, e.me); if (real) beep(e.me === 1 ? 500 : 330, 0.08, 'triangle', 0.06); }
    if (e.e === 'feed') { ring(e.x, e.y, e.me, 0.35); pop(e.x, e.y, '+' + e.n, LIT[e.me]); }
    if (e.e === 'hit') { shards(e.x, e.y, e.n, 3 - e.me); shards(e.x, e.y, e.n, e.me); if (real) beep(190, 0.08, 'square', 0.03, 110); }
    if (e.e === 'bounce' && real) pop(e.x, e.y, 'Sealed', ICE);
    if (e.e === 'take') {
      stat.take[e.me]++; shards(e.x, e.y, e.n + 6, e.was); ring(e.x, e.y, e.me, 0.8); pop(e.x, e.y, 'Captured', LIT[e.me]);
      if (real) e.me === 1 ? chord([523, 784], 0.07) : chord([330, 220], 0.07);
    }
    if (e.e === 'sleep' && real) { pop(e.x, e.y, 'Asleep', ICE); beep(600, 0.25, 'sine', 0.05, 250); if (talk && !told.sleep) { told.sleep = 1; say('Swamped stones fall asleep. They can wake again.', 3); } }
    if (e.e === 'wake' && real) { pop(e.x, e.y, 'Awake!', LIT[e.me]); ring(e.x, e.y, e.me, 0.8); chord([392, 523, 659], 0.05); }
    if (e.e === 'point' && e.me && real) { ring(e.x, e.y, e.me, 1); e.me === 1 ? chord([659, 880], 0.1) : chord([294, 247], 0.1); if (talk && !told.point) { told.point = 1; say('A vital point is sealed for 10 seconds. Make a threat elsewhere.', 3.2); } }
    if (demo) demo.on(e);
  }
  G.ev.length = 0;
}
let told = {};

// ---------- input: touch the board, adjust, let go
const world = (x, y) => [(x - view.ox) / view.k, (y - view.oy) / view.k];
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const live = () => (mode === 'play' || mode === 'train') && !paused && !G.over && !ending && !demo;
const inBoard = (x, y) => x > -4 && y > -4 && x < GG.W + 4 && y < GG.H + 4;
cv.addEventListener('pointerdown', e => {
  wake(); if (!live()) return; e.preventDefault(); const [x, y] = world(...pos(e)); if (!inBoard(x, y)) return;
  try { cv.setPointerCapture(e.pointerId); } catch {}
  drags.set(e.pointerId, { x, y });
});
cv.addEventListener('pointermove', e => { const d = drags.get(e.pointerId); if (d) [d.x, d.y] = world(...pos(e)); });
function release(x, y) {
  const n = SIZES[pick][1];
  if (G.res[1] < n) { say(`You need ${n} soldiers. You have ${Math.floor(G.res[1])}.`, 1.6); beep(160, 0.15, 'square', 0.04); return false; }
  const ok = GG.place(G, 1, x, y, n); if (!ok) beep(160, 0.15, 'square', 0.04);
  return ok;
}
cv.addEventListener('pointerup', e => {
  const d = drags.get(e.pointerId); if (!d) return; drags.delete(e.pointerId);
  [d.x, d.y] = world(...pos(e)); if (live() && inBoard(d.x, d.y)) release(d.x, d.y);
});
cv.addEventListener('pointercancel', e => drags.delete(e.pointerId));
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.target === cv) e.preventDefault(); }, { passive: false });
addEventListener('resize', layout);
addEventListener('keydown', e => { if (e.key === 'Escape' && live()) $('pause').onclick(); });

// ---------- drawing
const TAU = Math.PI * 2;
function disc(x, y, r) { cx.beginPath(); cx.arc(x, y, r, 0, TAU); }
function arc(x, y, r, f) { cx.beginPath(); cx.arc(x, y, r, -TAU / 4, -TAU / 4 + TAU * f); cx.stroke(); }
function label(t, x, y, size, col, back) {
  cx.font = `800 ${size}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (back) { const w = cx.measureText(t).width + 14; x = Math.max(w / 2 + 4, Math.min(view.w - w / 2 - 4, x)); cx.fillStyle = 'rgba(18,22,31,.93)'; cx.beginPath(); cx.roundRect ? cx.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, 7) : cx.rect(x - w / 2, y - size * 0.8, w, size * 1.6); cx.fill(); }
  cx.fillStyle = col; cx.fillText(t, x, y + size * 0.05);
}
const stoneR = n => (2 + 0.55 * Math.sqrt(n)) * view.k;
function diamond(x, y, r) { cx.beginPath(); cx.moveTo(x, y - r); cx.lineTo(x + r, y); cx.lineTo(x, y + r); cx.lineTo(x - r, y); cx.closePath(); }
function draw(dt) {
  const k = view.k; cx.clearRect(0, 0, view.w, view.h); drawLand(dt);
  for (const p of G.points) {
    const x = X(p.x), y = Y(p.y), r = 7.2 * k;
    diamond(x, y, r); cx.fillStyle = p.owner ? COL[p.owner] : 'rgba(223,244,255,.08)'; cx.globalAlpha = p.owner ? 0.45 : 1; cx.fill(); cx.globalAlpha = 1;
    cx.lineWidth = 2; cx.strokeStyle = p.owner ? LIT[p.owner] : ICE; cx.stroke();
    if (p.seal > 0) { cx.lineWidth = 3; cx.strokeStyle = ICE; arc(x, y, r + 3, p.seal / GG.T.seal); }
  }
  // where swarms are heading: visible to both sides, so they can be answered
  for (const q of G.swarms) {
    const x = X(q.tx), y = Y(q.ty), f = Math.min(1, q.t / q.dur);
    cx.strokeStyle = COL[q.owner]; cx.lineWidth = 1.5; cx.setLineDash([3, 5]); cx.lineDashOffset = -now * 20;
    cx.beginPath(); cx.moveTo(X(q.x0), Y(q.y0)); cx.lineTo(x, y); cx.stroke(); cx.setLineDash([]);
    cx.lineWidth = 2.5; disc(x, y, stoneR(q.n) + 5); cx.globalAlpha = 0.35; cx.stroke(); cx.globalAlpha = 1; arc(x, y, stoneR(q.n) + 5, f);
  }
  for (const s of G.stones) {
    const x = X(s.x), y = Y(s.y), r = stoneR(s.n) * (1 + s.flash * 0.25);
    s.flash = Math.max(0, s.flash - dt * 2.5);
    if (s.dorm) {
      disc(x, y, r); cx.fillStyle = 'rgba(14,18,28,.82)'; cx.fill();
      cx.setLineDash([4, 4]); cx.lineDashOffset = now * 6; cx.lineWidth = 2.2; cx.strokeStyle = COL[s.owner]; cx.stroke(); cx.setLineDash([]);
      label(Math.ceil(s.n), x, y, Math.max(11, Math.min(17, r * 0.95)), LIT[s.owner]);
      label('z', x + r * 0.9, y - r * 0.9 - Math.sin(now * 2 + s.id) * 2, 12, ICE);
      continue;
    }
    cx.fillStyle = 'rgba(8,10,16,.45)'; disc(x, y + 2, r + 2); cx.fill();
    disc(x, y, r);
    if (s.root) { cx.fillStyle = 'rgba(14,18,28,.85)'; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = COL[s.owner]; arc(x, y, r, 1 - s.root / GG.ROOT); }
    else { cx.fillStyle = COL[s.owner]; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = LIT[s.owner]; disc(x, y, r - 0.7); cx.stroke(); }
    label(Math.ceil(s.n), x, y, Math.max(11, Math.min(18, r * 0.95)), s.root ? LIT[s.owner] : s.owner === 1 ? '#231802' : '#0c1030');
  }
  // soldiers in flight, in formation
  for (const q of G.swarms) {
    const f = Math.min(1, q.t / q.dur), ax = X(q.x0), ay = Y(q.y0), bx = X(q.tx), by = Y(q.ty), L = Math.hypot(bx - ax, by - ay) || 1;
    const hx = (bx - ax) / L, hy = (by - ay) / L, px = ax + (bx - ax) * f, py = ay + (by - ay) * f, n = Math.min(40, q.n), sp = Math.max(4.2, k * 1.25), cols = Math.max(1, Math.ceil(Math.sqrt(n * 0.8)));
    cx.fillStyle = LIT[q.owner]; cx.strokeStyle = 'rgba(10,12,20,.75)'; cx.lineWidth = 1; cx.beginPath();
    for (let i = 0; i < n; i++) {
      const row = i / cols | 0, inRow = Math.min(cols, n - row * cols), c = i % cols - (inRow - 1) / 2, back = row * sp + Math.abs(c) * sp * 0.45, w = Math.sin(now * 7 + i * 2.1 + q.id) * 0.7;
      const sx = px - hx * back - hy * (c * sp + w), sy = py - hy * back + hx * (c * sp + w); cx.moveTo(sx + sp * 0.4, sy); cx.arc(sx, sy, sp * 0.4, 0, TAU);
    }
    cx.stroke(); cx.fill();
  }
  for (const d of drags.values()) preview(d.x, d.y, SIZES[pick][1], Math.min(G.res[1], SIZES[pick][1]) >= SIZES[pick][1]);
  if (finger) { if (finger.aim) preview(finger.wx, finger.wy, finger.n, true); }
  fx = fx.filter(e => now - e.t < e.d);
  for (const e of fx) {
    const f = Math.max(0, (now - e.t) / e.d), x = X(e.x), y = Y(e.y);
    if (e.k === 'shard') { const z = 1 - (1 - f) ** 2; cx.globalAlpha = 1 - f; cx.fillStyle = f < 0.15 ? LIT[e.col] : ICE; cx.fillRect(x + e.vx * z * k - 1.6, y + e.vy * z * k - 1.6, 3.2, 3.2); }
    if (e.k === 'ring') { cx.globalAlpha = 1 - f; cx.lineWidth = 3; cx.strokeStyle = LIT[e.col]; disc(x, y, (4 + f * 11) * k); cx.stroke(); }
    if (e.k === 'text') { cx.globalAlpha = Math.min(1, (1 - f) * 3); label(e.text, x, y - 26 - f * 14, 13, e.col, true); }
    cx.globalAlpha = 1;
  }
  if (finger) { const x = X(finger.wx), y = Y(finger.wy); cx.globalAlpha = finger.a; disc(x, y, 21); cx.fillStyle = 'rgba(255,255,255,.3)'; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke(); cx.globalAlpha = 1; }
}
// What letting go here would do.
function preview(wx, wy, n, afford) {
  if (!inBoard(wx, wy)) return;
  wx = Math.max(3, Math.min(GG.W - 3, wx)); wy = Math.max(3, Math.min(GG.H - 3, wy));
  const o = GG.outcome(G, G.stones, 1, wx, wy, n), tx = o.s ? o.s.x : wx, ty = o.s ? o.s.y : wy, x = X(tx), y = Y(ty);
  const size = o.kind === 'feed' ? Math.min(GG.MAXN, o.s.n + n) : n;
  cx.setLineDash([5, 6]); cx.lineWidth = 2; cx.strokeStyle = 'rgba(255,255,255,.85)'; disc(x, y, GG.radius(size) * view.k); cx.stroke(); cx.setLineDash([]);
  if (o.kind !== 'attack') { disc(x, y, stoneR(size)); cx.fillStyle = 'rgba(255,208,120,.55)'; cx.fill(); }
  let txt, sealed = o.kind === 'attack' && GG.sealedPoint(G, tx, ty);
  const own = GG.thickness(G.stones, 1, tx, ty, o.s) + GG.force(size), foe = GG.thickness(G.stones, 2, tx, ty);
  if (!afford) txt = `Need ${n} soldiers`;
  else if (sealed) txt = 'Sealed';
  else if (o.kind === 'attack') {
    txt = o.wins ? `Captures the ${Math.ceil(o.s.n)}` : `${n} vs ${Math.ceil(o.s.n)}: need ${o.need}`;
    const b = Math.round((o.att / o.def - 1) * 100); if (b) txt += b > 0 ? ` (+${b}%)` : ` (${b}%)`;
  } else if (foe > own * 1.08) txt = 'Would fall asleep here';
  else txt = o.kind === 'feed' ? `Reinforce to ${Math.floor(size)}` : 'New stone';
  const src = GG.source(G, 1, tx, ty), eta = Math.hypot(src.x - tx, src.y - ty) / GG.SPEED;
  if (afford && !sealed) txt += ` · ${Math.max(0.4, eta).toFixed(1)}s`;
  label(txt, x, Math.max(view.oy + 12, y - 58), 15, '#fff', true);
}

// ---------- loop
const DT = 1 / 30;
function tick(dt) {
  now += dt;
  if (!paused && !ending) {
    for (acc += dt; acc >= DT && !G.over; acc -= DT) { for (const a of AIs) GG.think(G, a); GG.step(G, DT); }
    events();
    if (now > paintAt && !window.GGNoDraw) { paintAt = now + 0.12; repaint(); }
    if (lesson >= 0 && LESSONS[lesson].win() && !ending) { ending = now; hush(); chord([523, 659, 784]); }
    if (G.over && !ending) { ending = now; hush(); repaint(); if (mode === 'play') chord(G.over === 1 ? [523, 659, 784, 1046] : [392, 330, 262, 196], 0.12); }
  } else if (ending && now - ending > 1.6 && !paused) { ending = 1e12; finish(); }
  if (capT && now > capT) hush();
  if (!window.GGNoDraw) { hud(); draw(dt); }
}
let prev = 0;
function loop(t) { if (demo) return; requestAnimationFrame(loop); const dt = Math.min(0.1, (t - prev) / 1000 || 0); prev = t; if (!document.hidden && $('rules').hidden) tick(dt); }

// ---------- recording hook used by tools/record.mjs: the clock is driven from outside
window.GGRecord = o => {
  demo = { on: o.on || (() => {}), foe: o.foe }; mode = 'play'; store.snd = false;
  const me = GG.makeAI(1, o.me, o.seed), q = []; let cur = null;
  me.L.sizes = [5, 12, 25]; // the three sizes a player has
  me.send = (g, w, x, y, n) => { if (q.length < 1) q.push({ x, y, n }); return true; };
  start({ size: o.size, seed: o.seed, ai: [me, GG.makeAI(2, o.foe, o.seed + 5)] });
  $('nm').textContent = 'You'; show(); const D = 0.55; let hx = 50, hy = 146;
  return {
    say, G: () => G, stat: () => stat,
    frame(dt) {
      if (!cur && q.length) { cur = q.shift(); cur.t = now; pick = cur.n > 18 ? 2 : cur.n > 8 ? 1 : 0; press(P, j => j === pick); }
      if (cur) {
        const f = (now - cur.t) / D, e = Math.min(1, f * 1.7), z = e * e * (3 - 2 * e);
        finger = { wx: hx + (cur.x - hx) * z, wy: hy + (cur.y - hy) * z, a: 1, n: cur.n, aim: z > 0.9 };
        if (f >= 1) { GG.place(G, 1, cur.x, cur.y, cur.n); hx = cur.x; hy = cur.y; cur = null; }
      } else if (finger) { finger.aim = false; finger.a = Math.max(0, finger.a - dt * 4); if (!finger.a) finger = null; }
      tick(dt); return G.over;
    },
  };
};
window.GGView = { X, Y, get G() { return G; } };
menuUI(); attract(); requestAnimationFrame(loop);
if (!store.trained && !Object.keys(store.won).length) $('train').style.boxShadow = 'inset 0 0 0 2px var(--me)';
})();
