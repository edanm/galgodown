(() => {
const $ = id => document.getElementById(id), cv = $('c'), cx = cv.getContext('2d'), app = $('app');
const COL = ['#57513c', '#e08a2e', '#6f9fb4'], LIT = ['#8d866c', '#ffc37a', '#b4dbe9'], DEEP = ['#2a271d', '#5b3310', '#20404f'], BONE = '#e9e0c8', WARN = '#d8b23a', RED = '#ff5a3c';
const RGB = [[87, 81, 60], [214, 118, 30], [84, 146, 170]], NAME = ['', 'Orange', 'Blue'];
const FONT = '"DIN Condensed","Avenir Next Condensed","Oswald","Roboto Condensed","Arial Narrow",Impact,sans-serif';
const LV = GG.LEVELS;
let store = { lv: 0, sz: 'normal', snd: true, won: {}, trained: false, extras: { ...GG.DEFAULTS }, code: '' };
try { Object.assign(store, JSON.parse(localStorage.galgodown5 || '{}')); } catch {}
const save = () => { try { localStorage.galgodown5 = JSON.stringify(store); } catch {} };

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
// The battlefield: plain dark earth with a little grit, and the rocks of this map. Painted once per layout.
function terrain() {
  const k = view.k, w = GG.W * k, h = GG.H * k, R = GG.rng((G ? G.seed : 7) || 7);
  gx.fillStyle = '#39342a'; gx.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = R() * w, y = R() * h, r = (8 + R() * 22) * k, gr = gx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, R() < 0.6 ? 'rgba(10,8,4,.2)' : 'rgba(134,120,80,.1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); gx.fillStyle = gr; gx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 1200; i++) { gx.fillStyle = R() < 0.6 ? 'rgba(5,4,2,.35)' : 'rgba(196,182,135,.14)'; gx.fillRect(R() * w, R() * h, 1.5, 1.5); }
}
function drawRocks() {
  const k = view.k;
  (G.rocks || []).forEach((o, n) => {
    const x = X(o.x), y = Y(o.y), r = o.r * k;
    const shape = (dx, dy, q) => { cx.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, m = q * (0.86 + 0.26 * hash(n * 40 + i)); cx.lineTo(x + dx + Math.cos(a) * m, y + dy + Math.sin(a) * m); } cx.closePath(); };
    shape(3, 6, r); cx.fillStyle = 'rgba(0,0,0,.5)'; cx.fill();
    shape(0, 0, r); cx.fillStyle = '#6d675a'; cx.fill(); cx.lineWidth = 2; cx.strokeStyle = '#15130e'; cx.stroke();
    shape(-r * 0.12, -r * 0.16, r * 0.62); cx.fillStyle = '#8a8373'; cx.fill();
  });
}
function crater(x, y, r) { // fighting leaves marks that stay
  const k = view.k, px_ = x * k, py = y * k, gr = sx2.createRadialGradient(px_, py, 0, px_, py, r * k);
  gr.addColorStop(0, 'rgba(6,4,2,.6)'); gr.addColorStop(0.55, 'rgba(12,9,5,.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx2.fillStyle = gr; sx2.beginPath(); sx2.arc(px_, py, r * k, 0, 6.3); sx2.fill();
  for (let i = 0; i < 14; i++) { const a = Math.random() * 6.3, d = (0.4 + Math.random()) * r * k; sx2.fillStyle = 'rgba(8,6,3,.5)'; sx2.fillRect(px_ + Math.cos(a) * d, py + Math.sin(a) * d, 2, 2); }
}

// ---------- ground: the colour says whose it is, the brightness how fast that camp grows
const FC = 1.25, FW = GG.W / FC, FH = GG.H / FC, [fill, fx2] = layer();
fill.width = FW; fill.height = FH;
const TONE = [null, [178, 106, 34], [62, 118, 146]];
let shown = new Float32Array(FW * FH * 4), goal = new Float32Array(FW * FH * 4), edges = [[], [], []], inner = [], seen = -1;
function repaint() {
  const g = GG.ground(G.camps, FC, G.rocks), own = new Uint8Array(FW * FH), tone = G.camps.map(c => TONE[c.owner]);
  for (let k = 0; k < own.length; k++) {
    const i = g.own[k], o = i < 0 ? 0 : G.camps[i].owner; own[k] = o;
    if (o) { goal[k * 4] = tone[i][0]; goal[k * 4 + 1] = tone[i][1]; goal[k * 4 + 2] = tone[i][2]; } goal[k * 4 + 3] = o ? 150 : 0;
  }
  edges = [[], [], []]; inner = [];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const k = y * FW + x;
    for (const [nx, ny, seg] of [[x + 1, y, [x + 1, y, x + 1, y + 1]], [x, y + 1, [x, y + 1, x + 1, y + 1]]]) {
      if (nx >= FW || ny >= FH) continue; const j = ny * FW + nx, a = own[k], b = own[j];
      if (a !== b) { if (a) edges[a].push(seg); if (b) edges[b].push(seg); }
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
  cx.drawImage(ground, ox, oy, w, h); cx.drawImage(fill, ox, oy, w, h); cx.drawImage(scars, ox, oy, w, h);
  cx.lineCap = 'round';
  const trace = list => { cx.beginPath(); for (const [a, b, c, e] of list) { cx.moveTo(X(a * FC), Y(b * FC)); cx.lineTo(X(c * FC), Y(e * FC)); } cx.stroke(); };
  cx.strokeStyle = 'rgba(12,9,4,.28)'; cx.lineWidth = 1; trace(inner);
  for (const o of [1, 2]) { cx.strokeStyle = COL[o]; cx.lineWidth = 2; trace(edges[o]); }
  cx.strokeStyle = '#57513c'; cx.lineWidth = 2; cx.strokeRect(ox, oy, w, h);
  // the middle line: a camp on the far side of it grows faster
  const my = Y(GG.H / 2), two = mode === 'watch' || mode === 'menu';
  cx.strokeStyle = 'rgba(233,224,200,.45)'; cx.lineWidth = 2; cx.setLineDash([10, 8]); cx.beginPath(); cx.moveTo(ox, my); cx.lineTo(ox + w, my); cx.stroke(); cx.setLineDash([]);
  drawRocks();
  if (!two) { cx.font = `700 15px ${FONT}`; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillStyle = 'rgba(243,234,210,.85)'; cx.fillText('THEIR HALF: +1 ▲', ox + 6, my - 10); cx.fillText('YOUR HALF', ox + 6, my + 11); }

}
// supply lines: these camps will rush to help each other
function drawLinks() {
  for (const l of G.links) {
    const x1 = X(l.a.x), y1 = Y(l.a.y), x2 = X(l.b.x), y2 = Y(l.b.y);
    cx.lineCap = 'round';
    if (l.cut) { // broken: two stubs and a cross where the enemy sits on it
      cx.strokeStyle = 'rgba(255,90,60,.8)'; cx.lineWidth = 2.5; cx.setLineDash([3, 8]); cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke(); cx.setLineDash([]);
      const t = Math.max(0.25, Math.min(0.75, ((l.cut.x - l.a.x) * (l.b.x - l.a.x) + (l.cut.y - l.a.y) * (l.b.y - l.a.y)) / ((l.b.x - l.a.x) ** 2 + (l.b.y - l.a.y) ** 2)));
      label('✕', x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 20, '#ff6a4c');
      continue;
    }
    cx.strokeStyle = 'rgba(10,8,4,.8)'; cx.lineWidth = 9; cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke();
    cx.strokeStyle = LIT[l.owner]; cx.lineWidth = 4; cx.stroke();
    cx.strokeStyle = '#fff6e0'; cx.lineWidth = 2; cx.setLineDash([1, 17]); cx.lineDashOffset = -now * 16; cx.stroke(); cx.setLineDash([]);
  }
}

// ---------- matches
function start(opt) {
  G = GG.newGame(opt); AIs = opt.ai || []; drags.clear(); picked = []; fx = []; acc = 0; ending = 0; paused = false; shown.fill(0); sx2.clearRect(0, 0, 9999, 9999); told = {};
  stat = { taken: [0, 0, 0], sent: [0, 0, 0] }; layout(); repaint(); hud();
}
function leave() { step = -1; watch = null; unmark(); $('card').hidden = true; }
let last = {};
function match(o = {}) {
  leave(); mode = 'play'; const code = o.code || store.code;
  const seed = GG.decode(code)?.seed ?? 1;
  store.code = code; save(); last = { size: store.sz, code };
  start({ ...last, ai: [GG.makeAI(2, store.lv, seed + 5)] });
  show(); say(`${G.extras.rocks ? G.map : 'Open field'} · map ${G.code}. Hold the most ground.`, 4);
}
function attract() {
  leave(); mode = 'menu'; const seed = (Math.random() * 1e9) | 0;
  start({ size: 'normal', seed, ai: [GG.makeAI(1, 2, seed), GG.makeAI(2, 2, seed + 5)] }); show('menu');
}

// ---------- tutorial: every step is something you do
const at = (x, y, o = 1) => G.camps.find(c => c.owner === o && Math.hypot(c.x - x, c.y - y) < 6);
const quiet = () => !G.squads.length;
const SCENES = {
  grow: { camps: [[1, 50, 118, 22], [2, 50, 26, 22]] },
  link: { camps: [[1, 50, 108, 8], [1, 50, 132, 24], [2, 50, 62, 15]] },
  attack: { camps: [[1, 32, 112, 34], [2, 68, 74, 16], [2, 62, 22, 20]] },
  prize: { camps: [[1, 30, 118, 36], [0, 56, 80, 10, 'factory'], [2, 70, 26, 22]] },
  defend: { camps: [[1, 30, 118, 6], [1, 72, 100, 40], [2, 40, 40, 34]] },
  gang: { camps: [[1, 22, 104, 24], [1, 78, 104, 24], [2, 50, 66, 34], [2, 50, 20, 20]] },
};
// from/to: where the player must drag. goal: how we know it worked. run: time passes while reading.
const STEPS = [
  { scene: 'grow', run: true, title: 'Camps make soldiers', text: 'You are <b style="color:var(--me)">orange</b>. The number is the soldiers in your camp. The <b>▲ arrows</b> show how fast it grows. A camp that is alone shows two.' },
  { title: 'Build near home', text: 'Drag from your camp to the circle. Close camps <b>link</b> and help each other, so each grows at only <b>▲</b>. 5 soldiers are used up digging in.', from: [50, 118], to: [72, 104], goal: () => at(72, 104) },
  { title: 'Build far out', text: 'Now build away from your friends. Alone means <b>▲▲</b>: faster growth, but nobody will come to help it.', top: 32, from: [50, 118], to: [18, 92], goal: () => at(18, 92) },
  { title: 'Cross the line', text: 'A camp in <b>their half</b> gets one more arrow. <b>▲▲▲</b> is the fastest there is, and the closest to blue’s soldiers.', top: 32, from: [50, 118], to: [62, 56], goal: () => at(62, 56) },
  { scene: 'link', run: true, title: 'Linked camps help', text: 'The line is a <b>supply link</b>. Blue is attacking your small camp. Watch the other one rush soldiers in.', enemy: [[50, 62], [50, 108], 1] },
  { scene: 'attack', title: 'Attack', text: 'Fights are one for one. Tap <b>Send all</b>, then drag to the blue camp and <b>hold</b>: a green tick means you take it, a red cross means you fall short.', from: [32, 112], to: [68, 74], needAll: true, goal: () => at(68, 74) },
  { scene: 'prize', title: 'Prizes', text: 'A <b>factory</b> (chimney) adds a lot of growth. It starts grey, held by no one. Send all and take it.', from: [30, 118], to: [56, 80], needAll: true, goal: () => at(56, 80) },
  { scene: 'defend', title: 'You are exposed!', text: 'Sending soldiers leaves a camp weak. The red <b>!</b> means your camp will fall. Send help from the big camp.', from: [72, 100], to: [30, 118], enemy: [[40, 40], [30, 118], 0.8], goal: () => quiet() && at(30, 118) },
  { scene: 'gang', title: 'Strike together', text: 'Neither camp can win alone. Tap <b>Send all</b>, start on one camp, <b>sweep across the other</b>, and release on blue.', from: [22, 104], also: [78, 104], to: [50, 66], needAll: true, goal: () => at(50, 66) },
  { title: 'How to win', text: '<b>Hold the most ground when time runs out</b>, or wipe blue out. Far and forward camps grow your army faster. Close camps keep it safe.', next: 'Play', alt: 'Watch a game' },
];
function tutorial(i) {
  const S = STEPS[i];
  if (mode !== 'train' || S.scene) {
    let j = i; while (!STEPS[j].scene) j--;
    leave(); mode = 'train'; start({ ...SCENES[STEPS[j].scene], limit: 0, passive: true });
  }
  step = i; stepDone = 0; stepData = { sent: false }; drags.clear(); picked = []; unmark(); setFrac(0.5);
  if (S.top) at(50, 118).n = S.top;
  if (S.enemy) { const [a, b, f] = S.enemy, from = at(a[0], a[1], 2); GG.send(G, 2, from.id, b[0], b[1], 1, Math.floor(from.n * f)); }
  show(); card(S.title, S.text, `${i + 1} / ${STEPS.length}`, S.goal ? null : S.next || 'Next', S.alt);
  if (S.needAll) $('pct').children[1].classList.add('hl');
  const ys = [S.from, S.to].filter(Boolean).map(p => p[1]), top = Math.min(75, ...ys), bottom = Math.max(75, ...ys);
  $('card').className = !S.from ? 'top' : GG.H - bottom > top ? 'bottom' : 'top';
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
  const cost = keep < 4 ? ' The camp it left is nearly empty.' : ` It keeps ${keep} at home.`;
  if (p.kind === 'build') return p.cuts.length ? [`${who} cuts a supply line`, `The ${them.toLowerCase()} camps on that line can no longer help each other.`]
    : [`${who} builds a camp`, `${p.alone ? 'Alone: it grows faster but nobody can help it.' : 'Linked: slower, but it has help.'}${p.away ? ' Across the middle line it grows faster still.' : ''} ${'▲'.repeat(p.tier)}${cost}`];
  if (p.kind === 'join') return [`${who} reinforces`, `${m.count} move across to hold that camp or strike from it.${cost}`];
  const k = p.to.camp.kind, what = !p.to.camp.owner ? `a grey ${k}` : `a ${them.toLowerCase()} camp`;
  return [`${who} attacks`, `${m.count} march on ${what}.${k === 'factory' ? ' A factory grows soldiers much faster.' : ''}${cost}`];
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
  store.trained = true; store.lv = 0; store.sz = 'short'; store.code = newCode(); save(); match();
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
  const L = $('lv'); L.innerHTML = LV.map((l, i) => `<button aria-label="${l.name}">${i + 1}${store.won[i] ? '<small>✓</small>' : ''}</button>`).join('');
  [...L.children].forEach((b, i) => b.onclick = () => { store.lv = i; save(); press(L, j => j === i); $('lvname').textContent = LV[i].name; });
  press(L, i => i === store.lv); $('lvname').textContent = LV[store.lv].name; mapUI();
  const Z = $('sz'), k = ['short', 'normal', 'long'], t = ['90 sec', '3 min', '5 min'];
  Z.innerHTML = k.map((n, i) => `<button>${n}<small>${t[i]}</small></button>`).join('');
  [...Z.children].forEach((b, i) => b.onclick = () => { store.sz = k[i]; save(); press(Z, j => j === i); });
  press(Z, i => k[i] === store.sz);
  $('snd').textContent = store.snd ? 'Sound: on' : 'Sound: off';
  const known = store.trained || Object.keys(store.won).length; // newcomers are steered to the tutorial
  $('train').className = known ? 'alt' : 'go'; $('play').className = known ? 'go' : 'alt';
}
function newCode() { return GG.newGame({ extras: store.extras }).code; }
function drawMap() { // a thumbnail of the chosen map
  const M = GG.newGame({ code: store.code }), c = $('mapview'), g = c.getContext('2d'), k = c.width / GG.W;
  g.fillStyle = '#39342a'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(233,224,200,.4)'; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(0, c.height / 2); g.lineTo(c.width, c.height / 2); g.stroke(); g.setLineDash([]);
  for (const o of M.rocks) { g.fillStyle = '#8a8373'; g.beginPath(); g.arc(o.x * k, o.y * k, o.r * k, 0, 6.3); g.fill(); }
  for (const o of M.camps) {
    const x = o.x * k, y = o.y * k; g.fillStyle = o.owner ? COL[o.owner] : o.kind === 'factory' ? WARN : '#d9d2bd';
    g.beginPath(); if (o.kind === 'factory') g.rect(x - 5 * k, y - 5 * k, 10 * k, 10 * k); else g.arc(x, y, (o.owner ? 7 : 5) * k, 0, 6.3); g.fill();
    if (o.kind === 'bunker') { g.strokeStyle = '#d9d2bd'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8 * k, 0, 6.3); g.stroke(); }
  }
}
function setCode(code) { const m = GG.decode(code); if (!m) return false; store.extras = m.extras; store.code = GG.encode(m.seed, m.extras); save(); mapUI(); return true; }
function mapUI() {
  if (!GG.decode(store.code)) { store.code = newCode(); save(); }
  $('code').textContent = store.code;
  press($('extras'), i => !!store.extras[GG.EXTRAS[i]]); drawMap();
}
GG.EXTRAS.forEach(name => { const b = document.createElement('button'); b.textContent = name === 'links' ? 'Supply links' : name[0].toUpperCase() + name.slice(1); b.onclick = () => { // same layout, extra switched on or off
  wake(); store.extras = { ...store.extras, [name]: !store.extras[name] }; store.code = GG.encode(GG.decode(store.code).seed, store.extras); save(); mapUI(); }; $('extras').append(b); });
$('newmap').onclick = () => { wake(); store.code = newCode(); save(); mapUI(); };
$('entercode').onclick = () => { $('codebox').hidden = !$('codebox').hidden; if (!$('codebox').hidden) { $('codein').value = ''; $('codemsg').textContent = ''; $('codein').focus(); } };
$('codego').onclick = () => { if (setCode($('codein').value)) { $('codebox').hidden = true; } else $('codemsg').textContent = 'Not a map code. They are six letters and numbers.'; };
$('codein').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $('codego').click(); });
function copyLink() {
  const url = location.origin + location.pathname + '?map=' + (mode === 'menu' ? store.code : G.code), b = this;
  const done = t => { const old = b.textContent; b.textContent = t; setTimeout(() => b.textContent = old, 1400); };
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => done('Copied'), () => done(url.split('?')[1]));
}
$('copy').onclick = copyLink; $('copy2').onclick = copyLink;
function setFrac(f) { frac = f; press($('pct'), i => (i ? 1 : 0.5) === f); }
['Send half', 'Send all'].forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { wake(); b.classList.remove('hl'); setFrac(i ? 1 : 0.5); }; $('pct').append(b); });
setFrac(0.5);
$('play').onclick = () => { wake(); match(); };
$('train').onclick = () => { wake(); tutorial(0); };
$('example').onclick = () => { wake(); watchGame(); };
$('how').onclick = () => { back = 'menu'; show('rules'); };
$('help').onclick = () => { back = 'stop'; show('rules'); };
$('rback').onclick = () => show(back);
$('pause').onclick = () => { paused = true; drags.clear(); picked = []; $('pcode').textContent = mode === 'play' ? 'Map ' + G.code : ''; $('copy2').hidden = mode !== 'play'; show('stop'); };
$('resume').onclick = () => { paused = false; show(); if (mode === 'watch') $('card').hidden = !watch.waiting; };
$('restart').onclick = () => { if (mode === 'train') { mode = 'menu'; tutorial(0); } else if (mode === 'watch') watchGame(); else match({ code: last.code }); };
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
  $('e1').textContent = up ? `Face the ${LV[store.lv + 1].name}` : 'Fight again'; $('e1').onclick = () => { if (up) { store.lv++; store.code = newCode(); save(); } else { store.code = newCode(); save(); } match(); };
  $('e2').textContent = 'Same map'; $('e2').onclick = () => match({ code: last.code }); $('ecode').textContent = 'Map ' + G.code; show('end');
}
function hud() {
  const [, a, b] = G.share, pc = v => Math.round(v * 100) + '%';
  $('tm').style.width = a * 100 + '%'; $('tf').style.width = b * 100 + '%';
  $('nm').textContent = `${mode === 'watch' || mode === 'menu' ? 'Orange' : 'You'} ${pc(a)}`; $('nf').textContent = `${pc(b)} ${mode === 'play' ? LV[store.lv].name : 'Blue'}`;
  const left = G.limit ? Math.max(0, Math.ceil(G.limit - G.t)) : null;
  $('clock').hidden = left === null; if (left !== null) { $('clock').textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', left <= 15); }
  const lead = Math.round((a - b) * 100), up = `+${GG.income(G, 1).toFixed(1)}/s · `;
  $('rate').innerHTML = mode === 'watch' ? `More ▲ means faster growth` : up + (lead > 0 ? `<b>You are winning</b> by ${lead}% of the field` : lead < 0 ? `<i>Blue is winning</i> by ${-lead}% of the field` : 'level on ground');
}

// ---------- effects and events
const pop = (x, y, text, col) => fx.push({ k: 'text', x, y, t: now, d: 1.4, text, col });
const ring = (x, y, col, d = 0.55) => fx.push({ k: 'ring', x, y, t: now, d, col });
function debris(x, y, n, col) {
  for (let i = 0; i < Math.min(n, 30) && fx.length < 420; i++) { const a = Math.random() * 6.28, v = 4 + Math.random() * 11; fx.push({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: now, d: 0.6 + Math.random() * 0.9, col: i % 3 ? '#14100a' : LIT[col], s: 1.5 + Math.random() * 2.5 }); }
}
function smoke(x, y, n = 5) { for (let i = 0; i < n && fx.length < 420; i++) fx.push({ k: 'smoke', x: x + (Math.random() - 0.5) * 5, y: y + (Math.random() - 0.5) * 5, t: now + i * 0.05, d: 1.2 + Math.random(), r: 2 + Math.random() * 2.5 }); }
const flash = (x, y, s = 1) => fx.push({ k: 'flash', x, y, t: now, d: 0.16, s });
function events() {
  const real = mode !== 'menu', talk = mode === 'play';
  for (const e of G.ev) {
    if (e.e === 'send') { stat.sent[e.me] += e.n; if (real) e.me === 1 ? blast(1100, 0.14, 0.08) : beep(150, 0.12, 'square', 0.035, 90); }
    if (e.e === 'built') { smoke(e.x, e.y, 4); ring(e.x, e.y, e.me, 0.6); if (real) blast(400, 0.2, 0.12); }
    if (e.e === 'help' && real) { fx.push({ k: 'help', x: e.x, y: e.y, tx: e.tx, ty: e.ty, col: e.me, t: now, d: 0.8 }); if (talk && !told.help) { told.help = 1; say('Linked camps rush to help each other.', 3.5); } }
    if (e.e === 'join') { pop(e.x, e.y, '+' + Math.round(e.n), LIT[e.me]); if (real) blast(700, 0.1, 0.06); }
    if (e.e === 'clash') { debris(e.x, e.y, e.n, 0); flash(e.x, e.y, 0.6); if (real) blast(900, 0.12, 0.1); }
    if (e.e === 'hit') {
      debris(e.x, e.y, e.n, e.me); smoke(e.x, e.y); flash(e.x, e.y); crater(e.x, e.y, 6); if (real) blast(600, 0.35, 0.2);
      if (talk && e.me === 1 && !told.hit) { told.hit = 1; say('Held off. Walls and linked camps add to the defence: wait for a green tick.', 4); }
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
function rough(x, y, r, seed, j = 0.14) { // a ragged burst
  cx.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, q = r * (1 - j / 2 + j * hash(seed * 31 + i)); cx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } cx.closePath();
}
const campR = n => (3.4 + 0.36 * Math.sqrt(Math.min(n, 60))) * view.k;
function poly(x, y, r, n, turn = 0) { cx.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * TAU + turn; cx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } cx.closePath(); }
function factory(x, y, s) { // chimneys and a saw-tooth roof
  cx.fillStyle = WARN; cx.strokeStyle = '#15130e'; cx.lineWidth = 2; cx.beginPath();
  [[-1, 0.6], [-1, -0.2], [-0.4, 0.15], [-0.4, -0.2], [0.2, 0.15], [0.2, -0.9], [0.55, -0.9], [0.55, -0.2], [1, -0.2], [1, 0.6]].forEach(([a, b]) => cx.lineTo(x + a * s, y + b * s));
  cx.closePath(); cx.stroke(); cx.fill();
}
// how fast a camp grows, as one to three arrows
const PACE = [null, '#e9e0c8', '#ffd23c', '#ff8438'];
function arrows(x, y, n, s = 7.5) {
  const w = n * s * 1.7 + 5;
  cx.fillStyle = 'rgba(14,12,8,.9)'; cx.fillRect(x - w / 2, y - s * 0.95, w, s * 1.9);
  for (let i = 0; i < n; i++) { const ax = x + (i - (n - 1) / 2) * s * 1.7; cx.fillStyle = PACE[n]; cx.beginPath(); cx.moveTo(ax, y - s * 0.6); cx.lineTo(ax + s * 0.75, y + s * 0.55); cx.lineTo(ax - s * 0.75, y + s * 0.55); cx.closePath(); cx.fill(); }
}
function drawCamp(c) {
  const x = X(c.x), y = Y(c.y), r = campR(c.n) * (1 + c.flash * 0.22), sel = picked.includes(c.id), neutral = !c.owner;
  cx.fillStyle = 'rgba(6,4,2,.5)'; disc(x + 2, y + 4, r + 2); cx.fill();
  disc(x, y, r); cx.fillStyle = neutral ? '#4b4638' : DEEP[c.owner]; cx.fill();
  cx.lineWidth = 3.5; cx.strokeStyle = neutral ? '#c4b98f' : LIT[c.owner]; cx.stroke();
  if (c.kind === 'bunker') { // walls: a thick ring of blocks that wears down and is rebuilt
    const blocks = 8, up = c.wall / GG.T.bunker * blocks;
    for (let i = 0; i < blocks; i++) {
      cx.beginPath(); cx.arc(x, y, r + 7, i / blocks * TAU + 0.08, (i + 1) / blocks * TAU - 0.08);
      cx.lineWidth = 7; cx.strokeStyle = '#15130e'; cx.stroke(); cx.lineWidth = 4.5; cx.strokeStyle = i < up - 0.3 ? '#d9d2bd' : '#4b4638'; cx.stroke();
    }
  }
  if (c.kind === 'factory') { cx.lineWidth = 2; cx.strokeStyle = WARN; poly(x, y, r + 8, 6, now * 0.5); cx.stroke(); factory(x, y - r - 9, 9); }
  if (sel) { cx.lineWidth = 3; cx.strokeStyle = '#fff'; cx.setLineDash([7, 5]); cx.lineDashOffset = -now * 24; disc(x, y, r + 13); cx.stroke(); cx.setLineDash([]); }
  label(String(Math.floor(c.n)), x, y, Math.max(19, Math.min(30, r * 1.3)), neutral ? '#e9e0c8' : '#fff');
  if (c.owner) { if (c.n >= GG.T.cap) label('FULL', x, y + r + 11, 13, WARN); else arrows(x, y + r + 10, c.tier); }
}
// A big green tick or red cross on anything under attack: will it fall?
function verdict(x, y, r, good, mine) {
  const col = good ? '#7ddc6a' : '#ff5a3c', q = r + 12 + Math.sin(now * 8) * 1.5;
  cx.lineWidth = 6; cx.strokeStyle = 'rgba(10,8,4,.8)'; disc(x, y, q); cx.stroke(); cx.lineWidth = 3.5; cx.strokeStyle = col; cx.stroke();
  const bx = x + q * 0.75, by = y - q * 0.75;
  disc(bx, by, 10); cx.fillStyle = col; cx.fill(); cx.strokeStyle = '#10200c'; cx.lineWidth = 2.8; cx.beginPath();
  if (mine) { cx.moveTo(bx, by - 5); cx.lineTo(bx, by + 1); cx.moveTo(bx, by + 4); cx.lineTo(bx, by + 5); }
  else if (good) { cx.moveTo(bx - 5, by); cx.lineTo(bx - 1, by + 4); cx.lineTo(bx + 5, by - 4); }
  else { cx.moveTo(bx - 4, by - 4); cx.lineTo(bx + 4, by + 4); cx.moveTo(bx + 4, by - 4); cx.lineTo(bx - 4, by + 4); }
  cx.stroke();
}
function draw(dt) {
  const k = view.k; cx.clearRect(0, 0, view.w, view.h); drawLand(dt); drawLinks();
  for (const c of G.camps) { c.flash = Math.max(0, c.flash - dt * 2.5); drawCamp(c); }
  const mineSide = mode === 'watch' ? 0 : 1;
  for (const t of GG.threats(G)) {
    const x = X(t.camp.x), y = Y(t.camp.y), rr = campR(t.camp.n);
    if (t.camp.owner === mineSide) { if (t.wins) verdict(x, y, rr, false, true); }
    else verdict(x, y, rr, t.wins);
  }
  for (const q of G.squads) { // one tight column with its strength on it
    const x = X(q.x), y = Y(q.y), [nx, ny] = q.path[q.i], L = Math.hypot(nx - q.x, ny - q.y) || 1, hx = (nx - q.x) / L, hy = (ny - q.y) / L;
    cx.strokeStyle = COL[q.owner]; cx.globalAlpha = 0.6; cx.lineWidth = 2; cx.setLineDash([3, 7]); cx.lineDashOffset = -now * 22; cx.beginPath(); cx.moveTo(x, y); q.path.slice(q.i).forEach(([a, b]) => cx.lineTo(X(a), Y(b))); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
    for (let i = 1; i < 4; i++) { disc(x - hx * (9 + i * 7), y - hy * (9 + i * 7), 6 - i); cx.fillStyle = LIT[q.owner]; cx.globalAlpha = 0.6 - i * 0.14; cx.fill(); } cx.globalAlpha = 1;
    const rr = 9 + Math.sqrt(q.n) * 1.1;
    disc(x, y, rr); cx.fillStyle = LIT[q.owner]; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#15130e'; cx.stroke();
    label(String(Math.ceil(q.n)), x, y, 16, '#fff');
  }
  fx = fx.filter(e => now - e.t < e.d);
  for (const e of fx) {
    if (now < e.t) continue;
    const f = (now - e.t) / e.d, x = X(e.x), y = Y(e.y);
    if (e.k === 'bit') { const z = 1 - (1 - f) ** 2; cx.globalAlpha = 1 - f * f; cx.fillStyle = e.col; cx.fillRect(x + e.vx * z * k, y + e.vy * z * k, e.s, e.s); }
    if (e.k === 'help') { // reinforcements running down a supply line
      for (let i = 0; i < 5; i++) { const u = f * 1.5 - i * 0.1; if (u < 0 || u > 1) continue; disc(x + (X(e.tx) - x) * u, y + (Y(e.ty) - y) * u, 4.5); cx.fillStyle = '#fff'; cx.fill(); cx.lineWidth = 2; cx.strokeStyle = COL[e.col]; cx.stroke(); }
    }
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
// What letting go here would do.
function preview(d) {
  if (!inBoard(d.x, d.y)) return;
  const ids = sources(d); if (!ids.length) return;
  const p = GG.forecast(G, 1, ids, d.x, d.y, frac), x = X(p.to.x), y = Y(p.to.y);
  if (p.kind === 'build') { // inside a circle a new camp would link; outside it is on its own
    cx.lineWidth = 1.5; cx.setLineDash([5, 6]); cx.strokeStyle = 'rgba(255,195,122,.55)';
    for (const c of G.camps) if (c.owner === 1) { disc(X(c.x), Y(c.y), GG.LINK * view.k); cx.stroke(); }
    cx.setLineDash([]);
  }
  for (const c of p.src) arrow(X(c.x), Y(c.y), x, y, p.ok ? '#fff' : 'rgba(180,170,140,.7)');
  let txt, col = BONE;
  if (p.kind === 'build') {
    if (p.ok) {
      cx.setLineDash([3, 7]); cx.lineWidth = 2.5; cx.strokeStyle = 'rgba(255,244,214,.9)'; disc(x, y, GG.R * view.k); cx.stroke(); cx.setLineDash([]);
      for (const l of p.links) { const o = l.a.x === p.to.x && l.a.y === p.to.y ? l.b : l.a; cx.strokeStyle = '#7ddc6a'; cx.lineWidth = 4; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(X(o.x), Y(o.y)); cx.stroke(); }
      for (const l of p.cuts) { cx.strokeStyle = '#ff6a4c'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(X(l.a.x), Y(l.a.y)); cx.lineTo(X(l.b.x), Y(l.b.y)); cx.stroke(); }
    }
    txt = !p.ok ? 'Too few: a camp costs 5' : p.cuts.length ? 'Cuts their supply line!' : `Camp of ${p.stay} · ${p.alone ? 'alone' : 'linked'}${p.away ? ', in their half' : ''}`;
    if (p.ok) arrows(x, y + 20, p.tier, 9);
  } else if (p.kind === 'join') txt = `Reinforce to ${p.after}`;
  else {
    verdict(x, y, campR(p.to.camp.n), p.wins);
    // two bars: your attackers against everything that will defend
    const w = 120, bx = Math.max(6, Math.min(view.w - w - 6, x - w / 2)), by = Math.max(view.oy + 30, y - 96), top = Math.max(p.n, p.def, 1);
    cx.fillStyle = 'rgba(16,14,9,.94)'; cx.fillRect(bx - 6, by - 8, w + 12, 40);
    cx.fillStyle = LIT[1]; cx.fillRect(bx, by, w * p.n / top, 9); cx.fillStyle = LIT[p.to.camp.owner] || '#c4b98f'; cx.fillRect(bx, by + 15, w * p.def / top, 9);
    txt = p.wins ? 'TAKES IT' : `SHORT BY ${p.need - p.n}`; col = p.wins ? '#9cf08a' : '#ff8a70';
    label(txt, bx + w / 2, by + 46, 19, col, true); return;
  }
  label(txt, x, Math.max(view.oy + 12, y - 66), 18, col, true);
}

// ---------- loop
const DT = 1 / 30;
function tick(dt) {
  now += dt;
  if (!paused && !ending) {
    // the battle slows right down while you are choosing
    const aiming = mode === 'play' && (picked.length > 0 || [...drags.values()].some(d => d.from));
    cv.classList.toggle('aim', aiming);
    const slow = mode === 'watch' ? 0.75 : aiming ? 0.25 : 1;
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
const linked = new URLSearchParams(location.search).get('map'); // a shared link opens on that map
menuUI(); if (linked) setCode(linked); attract(); requestAnimationFrame(loop);
})();
