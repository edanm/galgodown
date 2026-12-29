(() => {
const $ = id => document.getElementById(id), cv = $('c'), cx = cv.getContext('2d'), app = $('app');
const COL = ['#57513c', '#e08a2e', '#6f9fb4'], LIT = ['#8d866c', '#ffc37a', '#b4dbe9'], DEEP = ['#2a271d', '#5b3310', '#20404f'], BONE = '#e9e0c8', WARN = '#d8b23a', RED = '#ff5a3c';
const RGB = [[87, 81, 60], [214, 118, 30], [84, 146, 170]], NAME = ['', 'Orange', 'Blue'];
const FONT = '"DIN Condensed","Avenir Next Condensed","Oswald","Roboto Condensed","Arial Narrow",Impact,sans-serif';
const LV = GG.LEVELS;
let store = { lv: 0, sz: 'normal', snd: true, won: {}, trained: false };
try { Object.assign(store, JSON.parse(localStorage.galgodown4 || '{}')); } catch {}
const save = () => { try { localStorage.galgodown4 = JSON.stringify(store); } catch {} };

// mode: menu (demo behind it), play, train (tutorial), watch (example game)
let G, AIs = [], mode = 'menu', paused = false, view = {}, now = 0;
let drags = new Map(), picked = [], frac = 0.5, fx = [], stat, acc = 0, ending = 0, told = {};
let step = -1, stepDone = 0, stepData = {}, watch = null;

// ---------- sound: tiny synth, unlocked by the first touch
let ac, hiss;
function wake() { if (!store.snd) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch {} }
function beep(f, d = 0.09, type = 'sine', v = 0.09, to = f, at = 0) {
  if (!ac || !store.snd || ac.state !== 'running') return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
function blast(f = 700, d = 0.25, v = 0.18) { // filtered noise: gunfire, shovels, shells
  if (!ac || !store.snd || ac.state !== 'running') return;
  if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = hiss.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = hiss; fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 3, t); fl.frequency.exponentialRampToValueAtTime(f / 3, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  s.connect(fl).connect(g).connect(ac.destination); s.start(t, Math.random() * 0.5, d);
}
const chord = (fs, gap = 0.08) => fs.forEach((f, i) => beep(f, 0.3, 'sawtooth', 0.045, f * 0.99, i * gap));

// ---------- view
const X = x => view.ox + x * view.k, Y = y => view.oy + y * view.k;
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const layer = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d')]; };
const [ground, gx] = layer(), [paint, px] = layer(), [scars, sx2] = layer();
let hatch = [null, null];
function layout() {
  const w = app.clientWidth, h = app.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;padding-top:var(--st);padding-bottom:var(--sb)'; app.append(probe);
  const ps = getComputedStyle(probe), st = parseFloat(ps.paddingTop) || 0, sb = parseFloat(ps.paddingBottom) || 0; probe.remove();
  const top = st + 60, bot = Math.max(sb, 8) + 96, k = Math.min((w - 8) / GG.W, (h - top - bot) / GG.H);
  view = { w, h, k, dpr, ox: (w - GG.W * k) / 2, oy: top + (h - top - bot - GG.H * k) / 2 };
  for (const c of [ground, paint, scars]) { c.width = Math.max(1, GG.W * k * dpr); c.height = Math.max(1, GG.H * k * dpr); }
  for (const c of [gx, px, sx2]) c.setTransform(dpr, 0, 0, dpr, 0, 0);
  terrain();
}
// The battlefield itself: churned mud, grit, cracks and a map grid. Painted once per layout.
function terrain() {
  const k = view.k, w = GG.W * k, h = GG.H * k, R = GG.rng((G ? G.seed : 7) || 7);
  gx.fillStyle = '#453e2a'; gx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const x = R() * w, y = R() * h, r = (4 + R() * 18) * k, dark = R() < 0.6, gr = gx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, dark ? 'rgba(10,8,4,.28)' : 'rgba(134,120,80,.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); gx.fillStyle = gr; gx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 4200; i++) { const s = R() < 0.93 ? 1 : 2.4; gx.fillStyle = R() < 0.55 ? 'rgba(5,4,2,.45)' : 'rgba(196,182,135,.2)'; gx.fillRect(R() * w, R() * h, s, s); }
  gx.strokeStyle = 'rgba(8,6,3,.45)'; gx.lineWidth = 0.8;
  for (let i = 0; i < 26; i++) { let x = R() * w, y = R() * h, a = R() * 6.3; gx.beginPath(); gx.moveTo(x, y); for (let j = 0; j < 9; j++) { a += (R() - 0.5) * 1.3; x += Math.cos(a) * 2.4 * k; y += Math.sin(a) * 2.4 * k; gx.lineTo(x, y); } gx.stroke(); }
  gx.strokeStyle = 'rgba(214,200,150,.11)'; gx.lineWidth = 1; gx.fillStyle = 'rgba(214,200,150,.3)'; gx.font = `${Math.max(9, 3 * k)}px ${FONT}`;
  for (let i = 1; i < 4; i++) { gx.beginPath(); gx.moveTo(i * w / 4, 0); gx.lineTo(i * w / 4, h); gx.stroke(); }
  for (let j = 1; j < 6; j++) { gx.beginPath(); gx.moveTo(0, j * h / 6); gx.lineTo(w, j * h / 6); gx.stroke(); }
  for (let i = 0; i < 4; i++) gx.fillText('ABCD'[i], i * w / 4 + 4, 11);
  for (let j = 1; j < 6; j++) gx.fillText(j + 1, 4, j * h / 6 + 11);
  // diagonal hatching for each side's ground, leaning opposite ways
  hatch = [1, -1].map(dir => {
    const [c, g] = layer(), s = 9 * view.dpr; c.width = c.height = s; g.strokeStyle = 'rgba(8,6,2,.32)'; g.lineWidth = 2 * view.dpr;
    for (const o of [-s, 0, s]) { g.beginPath(); g.moveTo(o, dir > 0 ? s : 0); g.lineTo(o + s, dir > 0 ? 0 : s); g.stroke(); }
    return c;
  });
}
function crater(x, y, r) { // fighting leaves marks that stay
  const k = view.k, px_ = x * k, py = y * k, gr = sx2.createRadialGradient(px_, py, 0, px_, py, r * k);
  gr.addColorStop(0, 'rgba(6,4,2,.6)'); gr.addColorStop(0.55, 'rgba(12,9,5,.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx2.fillStyle = gr; sx2.beginPath(); sx2.arc(px_, py, r * k, 0, 6.3); sx2.fill();
  for (let i = 0; i < 14; i++) { const a = Math.random() * 6.3, d = (0.4 + Math.random()) * r * k; sx2.fillStyle = 'rgba(8,6,3,.5)'; sx2.fillRect(px_ + Math.cos(a) * d, py + Math.sin(a) * d, 2, 2); }
}

// ---------- ground: whose is it, and which camp grows from it
const FC = 1.25, FW = GG.W / FC, FH = GG.H / FC, [land, lx] = layer(), [half, hx2] = layer(), [fill, fx2] = layer();
for (const c of [land, half, fill]) { c.width = FW; c.height = FH; }
let pix = lx.createImageData(FW, FH), pix2 = hx2.createImageData(FW, FH), shown = new Float32Array(FW * FH * 4), goal = new Float32Array(FW * FH * 4);
let edges = [[], [], []], inner = [], front = [], seen = -1;
function repaint() {
  const g = GG.ground(G.camps, FC), own = new Uint8Array(FW * FH);
  for (let k = 0; k < own.length; k++) {
    const i = g.own[k], o = i < 0 ? 0 : G.camps[i].owner; own[k] = o;
    const c = RGB[o]; if (o) { goal[k * 4] = c[0]; goal[k * 4 + 1] = c[1]; goal[k * 4 + 2] = c[2]; } goal[k * 4 + 3] = o ? 150 : 0;
    pix.data[k * 4 + 3] = o === 1 ? 255 : 0; pix2.data[k * 4 + 3] = o === 2 ? 255 : 0;
  }
  lx.putImageData(pix, 0, 0); hx2.putImageData(pix2, 0, 0);
  edges = [[], [], []]; inner = []; front = [];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const k = y * FW + x;
    for (const [nx, ny, seg] of [[x + 1, y, [x + 1, y, x + 1, y + 1]], [x, y + 1, [x, y + 1, x + 1, y + 1]]]) {
      if (nx >= FW || ny >= FH) continue; const j = ny * FW + nx, a = own[k], b = own[j];
      if (a !== b) { if (a) edges[a].push(seg); if (b) edges[b].push(seg); if (a && b) front.push([nx * FC, ny * FC]); }
      else if (a && g.own[k] !== g.own[j]) inner.push(seg);
    }
  }
  seen = G.version;
}
function drawLand(dt) {
  const t = Math.min(1, dt * 7), img = fx2.createImageData(FW, FH), d = img.data;
  for (let i = 0; i < shown.length; i += 4) {
    if (shown[i + 3] < 1) { shown[i] = goal[i]; shown[i + 1] = goal[i + 1]; shown[i + 2] = goal[i + 2]; }
    for (let j = 0; j < 4; j++) { shown[i + j] += (goal[i + j] - shown[i + j]) * t; d[i + j] = shown[i + j]; }
  }
  fx2.putImageData(img, 0, 0);
  const k = view.k, w = GG.W * k, h = GG.H * k, ox = view.ox, oy = view.oy;
  cx.drawImage(ground, ox, oy, w, h); cx.drawImage(fill, ox, oy, w, h);
  [land, half].forEach((mask, i) => { // hatching, cut to each side's ground
    px.save(); px.setTransform(1, 0, 0, 1, 0, 0); px.clearRect(0, 0, paint.width, paint.height);
    px.drawImage(mask, 0, 0, paint.width, paint.height); px.globalCompositeOperation = 'source-in';
    px.fillStyle = px.createPattern(hatch[i], 'repeat'); px.fillRect(0, 0, paint.width, paint.height); px.restore();
    cx.drawImage(paint, ox, oy, w, h);
  });
  cx.drawImage(scars, ox, oy, w, h);
  cx.lineCap = 'round';
  const trace = list => { cx.beginPath(); for (const [a, b, c, e] of list) { cx.moveTo(X(a * FC), Y(b * FC)); cx.lineTo(X(c * FC), Y(e * FC)); } cx.stroke(); };
  cx.strokeStyle = 'rgba(12,9,4,.5)'; cx.lineWidth = 1.2; trace(inner); // where one camp's ground meets its neighbour's
  for (const o of [1, 2]) { cx.strokeStyle = 'rgba(8,6,3,.85)'; cx.lineWidth = 4.5; trace(edges[o]); cx.strokeStyle = COL[o]; cx.lineWidth = 1.8; trace(edges[o]); }
  const v = cx.createRadialGradient(ox + w / 2, oy + h / 2, w * 0.35, ox + w / 2, oy + h / 2, h * 0.68);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.34)'); cx.fillStyle = v; cx.fillRect(ox, oy, w, h);
  cx.strokeStyle = '#57513c'; cx.lineWidth = 2; cx.strokeRect(ox, oy, w, h);
}

// ---------- matches
function start(opt) {
  G = GG.newGame(opt); AIs = opt.ai || []; drags.clear(); picked = []; fx = []; acc = 0; ending = 0; paused = false; shown.fill(0); told = {};
  stat = { taken: [0, 0, 0], sent: [0, 0, 0] }; layout(); repaint(); hud();
}
function leave() { step = -1; watch = null; unmark(); $('card').hidden = true; }
let last = {};
function match(o = {}) {
  leave(); mode = 'play'; last = { size: store.sz, seed: o.seed ?? (Math.random() * 1e9) | 0 };
  start({ ...last, ai: [GG.makeAI(2, store.lv, last.seed + 5)] });
  show(); say('Drag from your camp. More ground grows more soldiers.', 4);
}
function attract() {
  leave(); mode = 'menu'; const seed = (Math.random() * 1e9) | 0;
  start({ size: 'normal', seed, ai: [GG.makeAI(1, 2, seed), GG.makeAI(2, 2, seed + 5)] }); show('menu');
}

// ---------- tutorial: every step is something you do
const at = (x, y, o = 1) => G.camps.find(c => c.owner === o && Math.hypot(c.x - x, c.y - y) < 6);
const quiet = () => !G.squads.length;
const SCENES = {
  grow: [[1, 50, 118, 20], [2, 50, 26, 20]],
  attack: [[1, 32, 112, 34], [2, 68, 74, 9], [2, 62, 22, 20]],
  defend: [[1, 30, 118, 6], [1, 72, 100, 40], [2, 40, 40, 34]],
  gang: [[1, 22, 104, 24], [1, 78, 104, 24], [2, 50, 66, 22], [2, 50, 20, 20]],
  starve: [[1, 50, 122, 42], [2, 50, 56, 14], [2, 50, 20, 20]],
};
// from/to: where the player must drag. goal: how we know it worked. run: time passes while reading.
const STEPS = [
  { scene: 'grow', run: true, title: 'Camps make soldiers', text: 'You are <b style="color:var(--me)">orange</b>. The number is the soldiers in your camp. Watch it grow.' },
  { title: 'Build a camp', text: 'Drag from your camp to the circle. Half your soldiers march out; 5 are used up digging in.', from: [50, 118], to: [76, 98], goal: () => at(76, 98) },
  { run: true, title: 'Ground is growth', text: 'Each camp grows from <b>its own ground</b> (the +/s under it). Two spread-out camps grow twice as fast. Crowded camps share and grow slowly.' },
  { scene: 'attack', title: 'Attack', text: 'Defenders are dug in: you need <b>half again</b> as many to take a camp. The label says how many. Tap <b>All</b> below, then drag onto the blue camp.', from: [32, 112], to: [68, 74], needAll: true, goal: () => at(68, 74) },
  { scene: 'defend', title: 'You are exposed!', text: 'Sending soldiers leaves a camp weak. Blue is marching on your small camp. Send help from the big one before they arrive.', from: [72, 100], to: [30, 118], enemy: [[40, 40], [30, 118], 0.8], goal: () => quiet() && at(30, 118) },
  { scene: 'gang', title: 'Strike together', text: 'Neither camp can win alone. Start on one, <b>sweep across the other</b>, and release on blue. (Or tap both, then tap blue.)', from: [22, 104], also: [78, 104], to: [50, 66], needAll: true, goal: () => at(50, 66) },
  { scene: 'starve', title: 'Starve them', text: 'Ground is shared halfway between camps. Build right beside the blue camp and it grows far slower. Watch its +/s.', from: [50, 122], to: [50, 78], goal: () => at(50, 78) },
  { title: 'Winning', text: '<b>Hold the most ground when time runs out</b>, or wipe out every enemy camp. Spread to grow, but don’t leave camps empty.', next: 'Play', alt: 'Watch a game' },
];
function tutorial(i) {
  const S = STEPS[i];
  if (mode !== 'train' || S.scene) {
    let j = i; while (!STEPS[j].scene) j--;
    leave(); mode = 'train'; start({ camps: SCENES[STEPS[j].scene], limit: 0, passive: true });
  }
  step = i; stepDone = 0; stepData = { sent: false }; drags.clear(); picked = []; unmark(); setFrac(0.5);
  if (S.enemy) { const [a, b, f] = S.enemy, from = at(a[0], a[1], 2); GG.send(G, 2, from.id, b[0], b[1], 1, Math.floor(from.n * f)); }
  show(); card(S.title, S.text, `${i + 1} / ${STEPS.length}`, S.goal ? null : S.next || 'Next', S.alt);
  if (S.needAll) $('pct').children[1].classList.add('hl');
  const ys = [S.from, S.to].filter(Boolean).map(p => p[1]), top = Math.min(75, ...ys), bottom = Math.max(75, ...ys);
  $('card').className = !S.from ? (i === 2 ? 'top' : 'mid') : GG.H - bottom > top ? 'bottom' : 'top';
  if (i === 0) $('card').className = 'mid';
}
function card(title, text, count, next, alt, note = '') {
  $('card').hidden = false; $('ct').textContent = title; $('cp').innerHTML = text; $('cn').textContent = count; $('cdo').textContent = note;
  $('cnext').hidden = !next; $('cnext').textContent = next || ''; $('calt').hidden = !alt; $('calt').textContent = alt || '';
}
function unmark() { document.querySelectorAll('.hl').forEach(e => e.classList.remove('hl')); }
function retry(why) { const i = step; setTimeout(() => { if (step !== i) return; mode = 'menu'; tutorial(i); $('cdo').textContent = why; }, 900); stepData.sent = true; }
function frozen() {
  if (mode === 'watch') return watch.waiting;
  if (mode !== 'train') return false;
  const S = STEPS[step];
  if (S.run) return false;
  if (!S.goal) return true;
  return !stepDone && !stepData.sent; // nothing moves until you act
}

// ---------- the example game: one move at a time, with the reason
const GUIDED = 8;
function watchGame() {
  leave(); mode = 'watch'; const seed = 4207, ai = [GG.makeAI(1, 2, seed), GG.makeAI(2, 2, seed + 5)];
  watch = { queue: [], n: 0, waiting: true, move: null, free: false };
  ai.forEach(a => { a.send = (g, o, id, x, y, f, count) => { watch.queue.push({ o, id, x, y, count }); return ''; }; });
  start({ size: 'short', seed, ai }); show();
  card('An example game', 'Two computer players. The first moves stop one at a time, with the reason for each.', '', 'Next', 'Stop'); $('card').className = 'mid';
}
function narrate(m) {
  const from = G.camps.find(c => c.id === m.id), p = GG.forecast(G, m.o, [m.id], m.x, m.y, 1), who = NAME[m.o], them = NAME[3 - m.o], keep = Math.floor(from.n - m.count);
  const cost = keep < 4 ? ' That leaves the camp it came from nearly empty and exposed.' : ` It keeps ${keep} at home.`;
  if (p.kind === 'build') return [`${who} builds a camp`, `${m.count} march out for new ground (+${Math.round(p.gain * 100)}%), so they will grow faster.${cost}`];
  if (p.kind === 'join') return [`${who} reinforces`, `${m.count} move across to hold that camp or strike from it.${cost}`];
  return [`${who} attacks`, `${m.count} march on a ${them.toLowerCase()} camp of ${Math.floor(p.to.camp.n)}.${cost}`];
}
const valid = m => G.camps.some(c => c.id === m.id && c.owner === m.o && c.n >= 1);
const fire = m => GG.send(G, m.o, m.id, m.x, m.y, 1, m.count);
function watchTick() {
  if (watch.free) { if (!watch.waiting) watch.queue.splice(0).forEach(fire); return; }
  if (watch.waiting) return;
  while (watch.queue.length && !valid(watch.queue[0])) watch.queue.shift();
  if (watch.queue.length && !G.squads.length) {
    const m = watch.queue.shift(); m.count = Math.min(m.count ?? 99, Math.floor(G.camps.find(c => c.id === m.id).n));
    watch.move = m; watch.waiting = true; const [t, d] = narrate(m);
    card(t, d, `move ${watch.n + 1} of ${GUIDED}`, 'Next', 'Stop'); $('card').className = m.y < 80 ? 'bottom' : 'top';
  }
}
function watchNext() {
  const m = watch.move; $('card').hidden = true; watch.waiting = false;
  if (!m) return;
  fire(m); watch.move = null;
  if (++watch.n === GUIDED) { watch.waiting = true; watch.free = true; card('Now watch it play', 'The rest runs without stopping.', '', 'Next', 'Stop'); $('card').className = 'mid'; }
}

$('cnext').onclick = () => {
  wake(); blast(1400, 0.08, 0.08);
  if (mode === 'watch') return watch.over ? match() : watchNext();
  if (step < STEPS.length - 1) return tutorial(step + 1);
  store.trained = true; save(); store.lv = 0; store.sz = 'short'; match();
};
$('calt').onclick = () => {
  wake();
  if (mode === 'train') { store.trained = true; save(); return watchGame(); }
  menuUI(); attract();
};

// ---------- screens
let back = 'menu';
function show(id) {
  for (const s of ['menu', 'rules', 'stop', 'end']) $(s).hidden = s !== id;
  const play = mode !== 'menu' && !id; $('hud').hidden = !play; $('ctl').hidden = !play; $('card').hidden = !play || mode === 'play'; if (id) hush();
  cv.style.filter = mode === 'menu' ? 'brightness(.6)' : '';
}
function press(box, on) { [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', on(i))); }
function menuUI() {
  const L = $('lv'); L.innerHTML = LV.map((l, i) => `<button><span class="pips">${LV.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</span>${l.name}<em>${store.won[i] ? 'Beaten' : ''}</em></button>`).join('');
  [...L.children].forEach((b, i) => b.onclick = () => { store.lv = i; save(); press(L, j => j === i); });
  press(L, i => i === store.lv);
  const Z = $('sz'), k = ['short', 'normal', 'long'], t = ['90 sec', '3 min', '5 min'];
  Z.innerHTML = k.map((n, i) => `<button>${n}<small>${t[i]}</small></button>`).join('');
  [...Z.children].forEach((b, i) => b.onclick = () => { store.sz = k[i]; save(); press(Z, j => j === i); });
  press(Z, i => k[i] === store.sz);
  $('snd').textContent = store.snd ? 'Sound: on' : 'Sound: off';
  const known = store.trained || Object.keys(store.won).length; // newcomers are steered to the tutorial
  $('train').className = known ? 'alt' : 'go'; $('play').className = known ? 'go' : 'alt';
}
function setFrac(f) { frac = f; press($('pct'), i => (i ? 1 : 0.5) === f); }
['Send half', 'Send all'].forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { wake(); b.classList.remove('hl'); setFrac(i ? 1 : 0.5); }; $('pct').append(b); });
setFrac(0.5);
$('play').onclick = () => { wake(); match(); };
$('train').onclick = () => { wake(); tutorial(0); };
$('example').onclick = () => { wake(); watchGame(); };
$('how').onclick = () => { back = 'menu'; show('rules'); };
$('help').onclick = () => { back = 'stop'; show('rules'); };
$('rback').onclick = () => show(back);
$('pause').onclick = () => { paused = true; drags.clear(); picked = []; show('stop'); };
$('resume').onclick = () => { paused = false; show(); if (mode === 'watch') $('card').hidden = !watch.waiting; };
$('restart').onclick = () => { if (mode === 'train') { mode = 'menu'; tutorial(0); } else if (mode === 'watch') watchGame(); else match({ seed: last.seed }); };
$('quit').onclick = $('e3').onclick = () => { menuUI(); attract(); };
$('snd').onclick = () => { store.snd = !store.snd; save(); menuUI(); wake(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && mode !== 'menu' && !ending && $('stop').hidden && $('end').hidden && $('rules').hidden) $('pause').onclick(); });

let capT = 0;
function say(t, d = 2.4) { const b = $('cap').firstElementChild; b.textContent = t; $('cap').classList.add('on'); capT = now + d; }
function hush() { $('cap').classList.remove('on'); capT = 0; }

function finish() {
  if (mode === 'menu') return attract();
  const w = G.over === 1, pc = v => Math.round(v * 100) + '%';
  if (mode === 'watch') { watch.over = true; watch.waiting = true; card(`${NAME[G.over]} wins`, `Orange held ${pc(G.share[1])} of the field, blue ${pc(G.share[2])}. Your turn.`, '', 'Play', 'Menu'); $('card').className = 'mid'; return; }
  if (w) { store.won[store.lv] = 1; save(); }
  $('et').textContent = w ? 'Victory' : 'Defeat';
  $('ew').textContent = G.why === 'wipe' ? (w ? 'Every enemy camp is yours.' : 'You lost every camp.') : w ? 'You held more ground when time ran out.' : `The ${LV[store.lv].name} held more ground when time ran out.`;
  const camps = o => G.camps.filter(c => c.owner === o).length;
  $('stats').innerHTML = `<span></span><b>You</b><b>${LV[store.lv].name}</b><span>Ground</span><b>${pc(G.share[1])}</b><b>${pc(G.share[2])}</b><span>Camps</span><b>${camps(1)}</b><b>${camps(2)}</b><span>Camps captured</span><b>${stat.taken[1]}</b><b>${stat.taken[2]}</b><span>Soldiers sent</span><b>${stat.sent[1]}</b><b>${stat.sent[2]}</b>`;
  const up = w && store.lv < 4;
  $('e1').textContent = up ? `Face the ${LV[store.lv + 1].name}` : 'Fight again'; $('e1').onclick = () => { if (up) { store.lv++; save(); } match(); };
  $('e2').textContent = 'Same field'; $('e2').onclick = () => match({ seed: last.seed }); show('end');
}
function hud() {
  const [, a, b] = G.share, pc = v => Math.round(v * 100) + '%';
  $('tm').style.width = a * 100 + '%'; $('tf').style.width = b * 100 + '%';
  $('nm').textContent = `${mode === 'watch' || mode === 'menu' ? 'Orange' : 'You'} ${pc(a)}`; $('nf').textContent = `${pc(b)} ${mode === 'play' ? LV[store.lv].name : 'Blue'}`;
  const left = G.limit ? Math.max(0, Math.ceil(G.limit - G.t)) : null;
  $('clock').hidden = left === null; if (left !== null) { $('clock').textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', left <= 15); }
  $('rate').innerHTML = `Your ground grows <b>+${GG.income(G, 1).toFixed(1)}</b> soldiers a second · blue +${GG.income(G, 2).toFixed(1)}`;
}

// ---------- effects and events
const pop = (x, y, text, col) => fx.push({ k: 'text', x, y, t: now, d: 1.4, text, col });
const ring = (x, y, col, d = 0.55) => fx.push({ k: 'ring', x, y, t: now, d, col });
function debris(x, y, n, col) {
  for (let i = 0; i < Math.min(n, 30) && fx.length < 420; i++) { const a = Math.random() * 6.28, v = 4 + Math.random() * 11; fx.push({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: now, d: 0.6 + Math.random() * 0.9, col: i % 3 ? '#14100a' : LIT[col], s: 1.5 + Math.random() * 2.5 }); }
}
function smoke(x, y, n = 5) { for (let i = 0; i < n && fx.length < 420; i++) fx.push({ k: 'smoke', x: x + (Math.random() - 0.5) * 5, y: y + (Math.random() - 0.5) * 5, t: now + i * 0.05, d: 1.2 + Math.random(), r: 2 + Math.random() * 2.5 }); }
const flash = (x, y, s = 1) => fx.push({ k: 'flash', x, y, t: now, d: 0.16, s });
function gunfire(dt) { // skirmishing along the front, so the line never looks asleep
  if (!front.length || frozen() || fx.length > 300) return;
  for (let n = Math.random() < dt * Math.min(9, front.length / 14) ? 1 : 0; n; n--) {
    const [x, y] = front[Math.random() * front.length | 0], a = Math.random() * 6.3;
    fx.push({ k: 'tracer', x, y, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, t: now, d: 0.22 }); if (Math.random() < 0.3) smoke(x, y, 1);
  }
}
function events() {
  const real = mode !== 'menu', talk = mode === 'play';
  for (const e of G.ev) {
    if (e.e === 'send') { stat.sent[e.me] += e.n; if (real) e.me === 1 ? blast(1100, 0.14, 0.08) : beep(150, 0.12, 'square', 0.035, 90); }
    if (e.e === 'built') { smoke(e.x, e.y, 4); ring(e.x, e.y, e.me, 0.6); if (real) blast(400, 0.2, 0.12); }
    if (e.e === 'join') { pop(e.x, e.y, '+' + Math.round(e.n), LIT[e.me]); if (real) blast(700, 0.1, 0.06); }
    if (e.e === 'clash') { debris(e.x, e.y, e.n, 0); flash(e.x, e.y, 0.6); if (real) blast(900, 0.12, 0.1); }
    if (e.e === 'hit') {
      debris(e.x, e.y, e.n, e.me); smoke(e.x, e.y); flash(e.x, e.y); crater(e.x, e.y, 6); if (real) blast(600, 0.35, 0.2);
      if (talk && e.me === 1 && !told.hit) { told.hit = 1; say('Not enough. Defenders need half again as many to beat.', 3); }
    }
    if (e.e === 'taken') {
      stat.taken[e.me]++; debris(e.x, e.y, e.n + 10, e.was); smoke(e.x, e.y, 9); flash(e.x, e.y); crater(e.x, e.y, 9); ring(e.x, e.y, e.me, 0.8); pop(e.x, e.y, 'Captured', LIT[e.me]);
      if (real) { blast(380, 0.6, 0.3); e.me === 1 ? chord([262, 392], 0.09) : chord([220, 165], 0.09); }
    }
    if (e.e === 'fizzle' && real) pop(e.x, e.y, 'Too few to dig in', BONE);
  }
  G.ev.length = 0;
}

// ---------- input: drag from your camps to a target, or tap camps then tap a target
const world = (x, y) => [(x - view.ox) / view.k, (y - view.oy) / view.k];
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function live() {
  if (paused || G.over || ending) return false;
  if (mode === 'play') return true;
  return mode === 'train' && !!STEPS[step].goal && !stepDone && !stepData.sent;
}
const inBoard = (x, y) => x > -4 && y > -4 && x < GG.W + 4 && y < GG.H + 4;
const mineAt = (x, y, r = 8) => { const c = GG.campAt(G.camps, x, y, r); return c && c.owner === 1 ? c : null; };
cv.addEventListener('pointerdown', e => {
  wake(); if (!live() || drags.size) return; e.preventDefault(); const [x, y] = world(...pos(e)); if (!inBoard(x, y)) return;
  try { cv.setPointerCapture(e.pointerId); } catch {}
  const c = mineAt(x, y);
  drags.set(e.pointerId, { x, y, x0: x, y0: y, from: c, had: c ? picked.includes(c.id) : false, moved: false });
  if (c && !picked.includes(c.id)) picked.push(c.id);
});
cv.addEventListener('pointermove', e => {
  const d = drags.get(e.pointerId); if (!d) return; [d.x, d.y] = world(...pos(e));
  if (Math.hypot(d.x - d.x0, d.y - d.y0) > 3) d.moved = true;
  const c = d.from && mineAt(d.x, d.y, 6); if (c && !picked.includes(c.id)) { picked.push(c.id); beep(600, 0.04, 'square', 0.03); }
});
function sources(d) { // the camp under the finger is the target, not a sender
  const c = d && GG.campAt(G.camps, d.x, d.y, GG.SPACE);
  return picked.filter(id => !c || c.id !== id);
}
function release(x, y) {
  const S = mode === 'train' ? STEPS[step] : null, ids = sources({ x, y });
  if (!ids.length) return;
  if (S) { // the lesson only accepts the move it is teaching
    if (Math.hypot(x - S.to[0], y - S.to[1]) > 12) { $('cdo').textContent = 'Release inside the yellow circle'; picked = []; return beep(120, 0.12, 'square', 0.05); }
    if (S.needAll && frac < 1) { $('cdo').textContent = 'First tap SEND ALL below'; picked = []; return beep(120, 0.12, 'square', 0.05); }
    if (S.also && ids.length < 2) { $('cdo').textContent = 'Now add the other camp too'; return; }
    [x, y] = S.to;
  }
  let sent = 0, why = '';
  for (const id of ids) { const r = GG.send(G, 1, id, x, y, frac); if (r) why = r; else sent++; }
  picked = [];
  if (!sent) { beep(120, 0.15, 'square', 0.05); return say(why === 'small' ? 'A new camp needs more than 5 soldiers. Try Send all.' : 'No soldiers to send from there.', 2.2); }
  if (S) { stepData.sent = true; $('cdo').textContent = ''; unmark(); }
}
cv.addEventListener('pointerup', e => {
  const d = drags.get(e.pointerId); if (!d) return; drags.delete(e.pointerId); if (!live()) return;
  [d.x, d.y] = world(...pos(e));
  const on = mineAt(d.x, d.y);
  if (d.from && !d.moved) { // a tap on your camp: select, deselect, or make it the target of the others
    if (d.had) picked = picked.filter(id => id !== d.from.id);
    else if (picked.length > 1) release(d.from.x, d.from.y);
    return;
  }
  if (!picked.length) { if (inBoard(d.x, d.y)) say('Start on one of your camps.', 1.6); return; }
  if (!inBoard(d.x, d.y)) { picked = []; return; }
  if (d.from && on === d.from) { picked = []; return; }
  release(d.x, d.y);
});
cv.addEventListener('pointercancel', e => { drags.delete(e.pointerId); picked = []; });
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.target === cv) e.preventDefault(); }, { passive: false });
addEventListener('resize', () => { layout(); repaint(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && mode !== 'menu' && !paused) $('pause').onclick(); });

// ---------- drawing
const TAU = Math.PI * 2;
function disc(x, y, r) { cx.beginPath(); cx.arc(x, y, r, 0, TAU); }
function label(t, x, y, size, col, back) {
  cx.font = `700 ${size}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (back) { const w = cx.measureText(t).width + 14; x = Math.max(w / 2 + 4, Math.min(view.w - w / 2 - 4, x)); cx.fillStyle = 'rgba(16,14,9,.93)'; cx.fillRect(x - w / 2, y - size * 0.7, w, size * 1.4); cx.fillStyle = WARN; cx.fillRect(x - w / 2, y - size * 0.7, 3, size * 1.4); }
  else { cx.lineJoin = 'round'; cx.lineWidth = 3.5; cx.strokeStyle = 'rgba(8,6,3,.85)'; cx.strokeText(t, x, y + size * 0.08); }
  cx.fillStyle = col; cx.fillText(t, x, y + size * 0.08);
}
const campR = n => (3 + 0.42 * Math.sqrt(Math.min(n, 60))) * view.k;
function rough(x, y, r, seed, j = 0.14) {
  cx.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, q = r * (1 - j / 2 + j * hash(seed * 31 + i)); cx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } cx.closePath();
}
function sandbags(x, y, r, seed, col) {
  const n = Math.max(7, Math.round(r * TAU / 9));
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU - TAU / 4 + (hash(seed + i) - 0.5) * 0.12, q = r + (hash(seed * 7 + i) - 0.5) * 1.6;
    cx.save(); cx.translate(x + Math.cos(a) * q, y + Math.sin(a) * q); cx.rotate(a + TAU / 4);
    const w = r * TAU / n * 0.92, h = Math.max(4, r * 0.28);
    cx.fillStyle = 'rgba(8,6,3,.85)'; cx.beginPath(); cx.ellipse(0, 0.8, w / 2 + 1, h / 2 + 1, 0, 0, TAU); cx.fill();
    cx.fillStyle = col; cx.beginPath(); cx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); cx.fill(); cx.restore();
  }
}
function drawCamp(c) {
  const x = X(c.x), y = Y(c.y), r = campR(c.n) * (1 + c.flash * 0.22), sel = picked.includes(c.id);
  cx.fillStyle = 'rgba(6,4,2,.5)'; rough(x + 2, y + 4, r + 3, c.id, 0.2); cx.fill();
  rough(x, y, r, c.id); cx.fillStyle = DEEP[c.owner]; cx.fill();
  sandbags(x, y, r, c.id, COL[c.owner]);
  // soldiers milling about: more of them in a fuller camp
  const men = Math.min(16, Math.ceil(c.n / 3.5));
  cx.fillStyle = LIT[c.owner];
  for (let i = 0; i < men; i++) { const a = now * (0.35 + hash(c.id * 13 + i) * 0.5) * (i % 2 ? 1 : -1) + i * 2.4, q = r + 6 + hash(c.id + i * 7) * 5 + Math.sin(now * 3 + i) * 1.2; disc(x + Math.cos(a) * q, y + Math.sin(a) * q, 1.7); cx.fill(); }
  if (sel) { cx.lineWidth = 3; cx.strokeStyle = '#fff'; cx.setLineDash([7, 5]); cx.lineDashOffset = -now * 24; disc(x, y, r + 12); cx.stroke(); cx.setLineDash([]); }
  label(String(Math.floor(c.n)), x, y, Math.max(16, Math.min(27, r * 1.15)), '#fff6e0');
  const full = c.n >= GG.T.cap, stopped = G.passive && c.owner === 2;
  label(full ? 'FULL' : stopped && step !== 6 ? '' : `+${GG.rate(c).toFixed(1)}/s`, x, y + r + 16, 13, full ? WARN : LIT[c.owner]);
}
function draw(dt) {
  const k = view.k; cx.clearRect(0, 0, view.w, view.h); drawLand(dt); gunfire(dt);
  for (const c of G.camps) { c.flash = Math.max(0, c.flash - dt * 2.5); drawCamp(c); }
  for (const q of G.squads) { // a column on the march, kicking up dust
    const x = X(q.x), y = Y(q.y), L = Math.hypot(q.tx - q.x0, q.ty - q.y0) || 1, hx = (q.tx - q.x0) / L, hy = (q.ty - q.y0) / L;
    const tx = X(q.tx), ty = Y(q.ty);
    cx.strokeStyle = COL[q.owner]; cx.globalAlpha = 0.5; cx.lineWidth = 1.5; cx.setLineDash([3, 7]); cx.lineDashOffset = -now * 22; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(tx, ty); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
    const n = Math.min(30, Math.ceil(q.n)), sp = Math.max(4.6, k * 1.3), cols = Math.max(2, Math.ceil(Math.sqrt(n * 0.6)));
    cx.fillStyle = 'rgba(190,170,120,.13)'; for (let i = 0; i < 5; i++) { disc(x - hx * (10 + i * 8) + (hash(q.id + i) - 0.5) * 7, y - hy * (10 + i * 8) + (hash(q.id * 3 + i) - 0.5) * 7, 3 + i * 1.3); cx.fill(); }
    for (let i = 0; i < n; i++) {
      const row = i / cols | 0, inRow = Math.min(cols, n - row * cols), c = i % cols - (inRow - 1) / 2, back_ = row * sp * 1.1 + (hash(q.id + i * 5) - 0.5) * sp, w = Math.sin(now * 11 + i * 2.1 + q.id) * 1.1 + (hash(q.id * 7 + i) - 0.5) * 3;
      const sx = x - hx * back_ - hy * (c * sp + w), sy = y - hy * back_ + hx * (c * sp + w);
      cx.fillStyle = 'rgba(8,6,3,.85)'; disc(sx + 1, sy + 1.5, sp * 0.45); cx.fill(); cx.fillStyle = LIT[q.owner]; disc(sx, sy, sp * 0.4); cx.fill();
    }
    label(String(Math.ceil(q.n)), x - hy * (cols * sp / 2 + 12), y + hx * (cols * sp / 2 + 12), 15, '#fff6e0');
  }
  fx = fx.filter(e => now - e.t < e.d);
  for (const e of fx) {
    if (now < e.t) continue;
    const f = (now - e.t) / e.d, x = X(e.x), y = Y(e.y);
    if (e.k === 'bit') { const z = 1 - (1 - f) ** 2; cx.globalAlpha = 1 - f * f; cx.fillStyle = e.col; cx.fillRect(x + e.vx * z * k, y + e.vy * z * k, e.s, e.s); }
    if (e.k === 'tracer') { cx.globalAlpha = 1 - f; cx.strokeStyle = '#ffe9a8'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(x + e.vx * f * k, y + e.vy * f * k); cx.lineTo(x + e.vx * (f + 0.3) * k, y + e.vy * (f + 0.3) * k); cx.stroke(); }
    if (e.k === 'smoke') { cx.globalAlpha = 0.34 * (1 - f); cx.fillStyle = '#8d8673'; disc(x, y - f * 5 * k, e.r * k * (0.6 + f * 1.4)); cx.fill(); }
    if (e.k === 'flash') { cx.globalAlpha = 1 - f; cx.fillStyle = '#ffe9a8'; rough(x, y, (5 + f * 8) * k * e.s, e.t * 97 | 0, 0.9); cx.fill(); }
    if (e.k === 'ring') { cx.globalAlpha = 1 - f; cx.lineWidth = 2.5; cx.strokeStyle = LIT[e.col]; disc(x, y, (4 + f * 11) * k); cx.stroke(); }
    if (e.k === 'text') { cx.globalAlpha = Math.min(1, (1 - f) * 3); label(e.text, x, y - 34 - f * 14, 17, e.col, true); }
    cx.globalAlpha = 1;
  }
  if (!paused) { guide(); for (const d of drags.values()) if (d.from && d.moved) preview(d); }
}
function arrow(x1, y1, x2, y2, col, width = 3) {
  const a = Math.atan2(y2 - y1, x2 - x1); cx.strokeStyle = cx.fillStyle = col; cx.lineWidth = width; cx.setLineDash([10, 6]); cx.lineDashOffset = -now * 30;
  cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2 - Math.cos(a) * 8, y2 - Math.sin(a) * 8); cx.stroke(); cx.setLineDash([]);
  cx.beginPath(); cx.moveTo(x2, y2); cx.lineTo(x2 - Math.cos(a - 0.45) * 14, y2 - Math.sin(a - 0.45) * 14); cx.lineTo(x2 - Math.cos(a + 0.45) * 14, y2 - Math.sin(a + 0.45) * 14); cx.fill();
}
function guide() { // show the gesture the tutorial is asking for, or the move being explained
  if (mode === 'watch' && watch.move) { const m = watch.move, c = G.camps.find(c => c.id === m.id); if (c) arrow(X(c.x), Y(c.y), X(m.x), Y(m.y), LIT[m.o]); return; }
  if (step < 0 || stepDone || stepData.sent || drags.size) return;
  const S = STEPS[step]; if (!S.to) return;
  cx.strokeStyle = WARN; cx.lineWidth = 3; cx.setLineDash([9, 7]); cx.lineDashOffset = -now * 18; disc(X(S.to[0]), Y(S.to[1]), 10 * view.k); cx.stroke(); cx.setLineDash([]);
  // a ghost finger running the route
  const way = S.also ? [S.from, S.also, S.to] : [S.from, S.to], t = (now * 0.55) % 1.3, seg = way.length - 1, u = Math.min(1, t) * seg, i = Math.min(seg - 1, u | 0), f = u - i;
  for (let j = 0; j < seg; j++) arrow(X(way[j][0]), Y(way[j][1]), X(way[j + 1][0]), Y(way[j + 1][1]), 'rgba(216,178,58,.55)', 2);
  const gx_ = X(way[i][0] + (way[i + 1][0] - way[i][0]) * f), gy = Y(way[i][1] + (way[i + 1][1] - way[i][1]) * f);
  disc(gx_, gy, 17); cx.fillStyle = 'rgba(255,255,255,.3)'; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke();
}
// What letting go here would do, in numbers.
function preview(d) {
  if (!inBoard(d.x, d.y)) return;
  const ids = sources(d); if (!ids.length) return;
  const p = GG.forecast(G, 1, ids, d.x, d.y, frac), x = X(p.to.x), y = Y(p.to.y);
  for (const c of p.src) arrow(X(c.x), Y(c.y), x, y, p.ok ? '#fff' : 'rgba(180,170,140,.7)');
  let txt;
  if (p.kind === 'build') {
    if (p.ok) { cx.setLineDash([3, 7]); cx.lineWidth = 2.5; cx.strokeStyle = 'rgba(255,244,214,.9)'; disc(x, y, GG.R * view.k); cx.stroke(); cx.setLineDash([]); }
    txt = p.ok ? `New camp of ${p.stay} · +${Math.round(p.gain * 100)}% ground` : 'Too few: a camp costs 5';
  } else if (p.kind === 'join') txt = `Reinforce: ${p.after}`;
  else txt = p.wins ? `${p.n} takes it · ${p.left} left` : `${p.n} is not enough · need ${p.need}`;
  label(txt, x, Math.max(view.oy + 12, y - 66), 18, p.kind === 'attack' && !p.wins ? '#ff8a70' : BONE, true);
}

// ---------- loop
const DT = 1 / 30;
function tick(dt) {
  now += dt;
  if (!paused && !ending) {
    const slow = mode === 'watch' ? 0.75 : 1;
    for (acc += dt * slow; acc >= DT && !G.over; acc -= DT) {
      if (frozen()) continue;
      for (const a of AIs) GG.think(G, a);
      if (mode === 'watch') { watchTick(); if (watch.waiting) continue; }
      GG.step(G, DT);
    }
    events();
    picked = picked.filter(id => G.camps.some(c => c.id === id && c.owner === 1));
    if (seen !== G.version) repaint();
    if (mode === 'train' && STEPS[step].goal) {
      const S = STEPS[step];
      if (!stepDone && stepData.sent && quiet()) { if (S.goal()) { stepDone = now; chord([330, 392, 494]); $('cdo').textContent = 'Good!'; } else if (!stepData.failed) { stepData.failed = true; retry('Not quite. Try again.'); } }
      else if (stepDone && now - stepDone > 2) tutorial(step + 1);
    }
    if (G.over && !ending) { ending = now; hush(); if (mode !== 'menu') chord(G.over === 1 ? [262, 330, 392, 523] : [262, 220, 175, 131], 0.14); }
  } else if (ending && now - ending > 1.6 && !paused) { ending = 1e12; finish(); }
  if (capT && now > capT) hush();
  hud(); draw(dt);
}
let prev = 0;
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(0.1, (t - prev) / 1000 || 0); prev = t; if (!document.hidden && $('rules').hidden) tick(dt); }

window.GGView = { X, Y, get G() { return G; }, get step() { return step; }, get watch() { return watch; } };
menuUI(); attract(); requestAnimationFrame(loop);
})();
