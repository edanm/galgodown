(() => {
const $ = id => document.getElementById(id), cv = $('c'), cx = cv.getContext('2d'), app = $('app');
const COL = ['#57513c', '#e08a2e', '#6f9fb4'], LIT = ['#8d866c', '#ffc37a', '#b4dbe9'], DEEP = ['#2a271d', '#5b3310', '#20404f'], BONE = '#e9e0c8', WARN = '#d8b23a', RED = '#ff5a3c';
const RGB = [[87, 81, 60], [214, 118, 30], [84, 146, 170]], NAME = ['', 'Orange', 'Blue'];
const FONT = '"DIN Condensed","Avenir Next Condensed","Oswald","Roboto Condensed","Arial Narrow",Impact,sans-serif';
const LV = GG.LEVELS;
let store = { lv: 0, sz: 'normal', snd: true, won: {}, trained: false };
try { Object.assign(store, JSON.parse(localStorage.galgodown3 || '{}')); } catch {}
const save = () => { try { localStorage.galgodown3 = JSON.stringify(store); } catch {} };

// mode: menu (demo behind it), play, train (tutorial), watch (example game)
let G, AIs = [], mode = 'menu', paused = false, view = {}, now = 0;
let drags = new Map(), fx = [], stat, acc = 0, ending = 0, finger = null, demo = null, told = {};
let step = -1, stepDone = 0, stepData = {}, watch = null;

// ---------- sound: tiny synth, unlocked by the first touch
let ac, hiss;
function wake() { if (!store.snd || demo) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch {} }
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

// ---------- territory: one pixel per field cell, scaled up, then roughed up
const FC = 1.25, FW = GG.W / FC, FH = GG.H / FC, [land, lx] = layer();
land.width = FW; land.height = FH;
const [half, hx2] = layer(); half.width = FW; half.height = FH;
let pix = lx.createImageData(FW, FH), pix2 = hx2.createImageData(FW, FH), goal = new Float32Array(FW * FH * 4), shown = new Float32Array(FW * FH * 4), edges = [[], [], []], paintAt = 0;
function repaint() {
  const [, a, b] = GG.fields(G.camps, FC), F = [null, new Float32Array(FW * FH), new Float32Array(FW * FH)];
  for (let k = 0; k < a.length; k++) {
    const x = a[k], y = b[k];
    F[1][k] = Math.min(x - GG.TH, x - y * 1.15); F[2][k] = Math.min(y - GG.TH, y - x * 1.15);
    const who = x >= y ? 1 : 2, f = F[who][k], in_ = Math.max(0, Math.min(1, 0.5 + f * 4));
    const secure = Math.max(0, Math.min(1, (0.4 - (who === 1 ? y : x)) * 4)), faint = Math.min(0.1, Math.abs(x - y) * 0.12);
    const al = faint + (0.36 + 0.3 * secure - faint) * in_, c = RGB[who];
    goal[k * 4] = c[0]; goal[k * 4 + 1] = c[1]; goal[k * 4 + 2] = c[2]; goal[k * 4 + 3] = al * 255;
    // hatch masks: which side's pattern applies to this cell
    pix.data[k * 4 + 3] = who === 1 ? in_ * 255 : 0; pix2.data[k * 4 + 3] = who === 2 ? in_ * 255 : 0;
  }
  lx.putImageData(pix, 0, 0); hx2.putImageData(pix2, 0, 0);
  for (const o of [1, 2]) edges[o] = contour(F[o]);
}
function contour(f) { // marching squares
  const out = [];
  for (let j = 0; j < FH - 1; j++) for (let i = 0; i < FW - 1; i++) {
    const k = j * FW + i, v = [f[k], f[k + 1], f[k + FW + 1], f[k + FW]], c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], pts = [];
    for (let e = 0; e < 4; e++) {
      const p = v[e], q = v[(e + 1) % 4];
      if ((p > 0) !== (q > 0)) {
        const t = p / (p - q), A = c[e], B = c[(e + 1) % 4], x = (A[0] + (B[0] - A[0]) * t + 0.5) * FC, y = (A[1] + (B[1] - A[1]) * t + 0.5) * FC;
        const h = Math.round(x * 4) * 57 + Math.round(y * 4); // a ragged front line, stable from frame to frame
        pts.push(x + (hash(h) - 0.5) * 1.1, y + (hash(h + 9) - 0.5) * 1.1);
      }
    }
    for (let n = 0; n < pts.length; n += 4) out.push([pts[n], pts[n + 1], pts[n + 2], pts[n + 3]]);
  }
  return out;
}
const [soft, so] = layer(); soft.width = FW; soft.height = FH;
function drawLand(dt) {
  const t = Math.min(1, dt * 8), img = so.createImageData(FW, FH), d = img.data;
  for (let i = 0; i < shown.length; i += 4) {
    if (shown[i + 3] < 1) { shown[i] = goal[i]; shown[i + 1] = goal[i + 1]; shown[i + 2] = goal[i + 2]; }
    for (let j = 0; j < 4; j++) { shown[i + j] += (goal[i + j] - shown[i + j]) * t; d[i + j] = shown[i + j]; }
  }
  so.putImageData(img, 0, 0);
  const k = view.k, w = GG.W * k, h = GG.H * k, ox = view.ox, oy = view.oy;
  cx.drawImage(ground, ox, oy, w, h); cx.drawImage(soft, ox, oy, w, h);
  [land, half].forEach((mask, i) => { // hatching, cut to each side's ground
    px.save(); px.setTransform(1, 0, 0, 1, 0, 0); px.clearRect(0, 0, paint.width, paint.height);
    px.drawImage(mask, 0, 0, paint.width, paint.height); px.globalCompositeOperation = 'source-in';
    px.fillStyle = px.createPattern(hatch[i], 'repeat'); px.fillRect(0, 0, paint.width, paint.height); px.restore();
    cx.drawImage(paint, ox, oy, w, h);
  });
  cx.drawImage(scars, ox, oy, w, h);
  cx.lineCap = 'round';
  for (const o of [1, 2]) {
    cx.beginPath();
    for (const [a, b, c, e] of edges[o]) { cx.moveTo(X(a), Y(b)); cx.lineTo(X(c), Y(e)); }
    cx.strokeStyle = 'rgba(8,6,3,.85)'; cx.lineWidth = 5; cx.stroke(); cx.strokeStyle = COL[o]; cx.lineWidth = 2; cx.stroke();
    cx.beginPath(); // wire stakes along the front
    edges[o].forEach(([a, b, c, e], n) => { if (n % 5) return; const x = X(a), y = Y(b); cx.moveTo(x - 3, y - 3); cx.lineTo(x + 3, y + 3); cx.moveTo(x + 3, y - 3); cx.lineTo(x - 3, y + 3); });
    cx.strokeStyle = LIT[o]; cx.lineWidth = 1; cx.stroke();
  }
  const v = cx.createRadialGradient(ox + w / 2, oy + h / 2, w * 0.35, ox + w / 2, oy + h / 2, h * 0.68);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.34)'); cx.fillStyle = v; cx.fillRect(ox, oy, w, h);
  cx.strokeStyle = '#57513c'; cx.lineWidth = 2; cx.strokeRect(ox, oy, w, h);
}

// ---------- matches
function start(opt) {
  G = GG.newGame(opt); AIs = opt.ai || []; drags.clear(); fx = []; acc = 0; ending = 0; paused = false; shown.fill(0); told = {};
  stat = { lost: [0, 0, 0] }; layout(); repaint(); hud();
}
function leave() { step = -1; watch = null; unmark(); $('card').hidden = true; }
let last = {};
function match(o = {}) {
  leave(); mode = 'play'; last = { size: store.sz, seed: o.seed ?? (Math.random() * 1e9) | 0 };
  start({ ...last, ai: [GG.makeAI(2, store.lv, last.seed + 5)] });
  show(); say('Tap the field. Hold more ground than blue when time runs out.', 4);
}
function attract() {
  leave(); mode = 'menu'; const seed = (Math.random() * 1e9) | 0;
  start({ size: 'normal', seed, ai: [GG.makeAI(1, 2, seed), GG.makeAI(2, 2, seed + 5)] }); show('menu');
}

// ---------- tutorial: every step is something you do
const at = (x, y, o = 1) => G.camps.find(c => c.owner === o && Math.hypot(c.x - x, c.y - y) < 6);
const SCENES = {
  build: { camps: [[1, 50, 128, 2], [2, 50, 22, 2]] },
  attack: { camps: [[1, 30, 122, 2], [2, 56, 62, 1], [2, 72, 20, 2]] },
  defend: { camps: [[1, 50, 90, 1], [1, 30, 126, 2], [2, 41, 88, 1], [2, 66, 26, 2]] },
};
// spot: where the player must tap. free: may tap anywhere. refill: squads come back during the step.
const STEPS = [
  { scene: 'build', title: 'Take the ground', text: 'You are <b style="color:var(--me)">orange</b>. Win by covering more of the field than <b style="color:var(--foe)">blue</b>.', next: 'Start' },
  { title: 'Send a squad', text: 'Tap inside the circle.', spot: [30, 108, 9], done: () => at(30, 108) && !at(30, 108).build },
  { title: 'That is your ground', text: 'The orange area counts as yours. Claim more: tap <b>two</b> open places.', free: true, done: () => stepData.sent >= 2 && !G.marches.length && !G.camps.some(c => c.build) },
  { title: 'Squads', text: 'The blocks below are squads ready to send. You have one. Use it anywhere.', el: 'pool', free: true, squads: 1, done: () => stepData.sent >= 1 && !G.marches.length },
  { title: 'All sent. Now wait', text: 'No squads left. They come back by themselves. When a block fills, tap again.', el: 'pool', free: true, refill: true, done: () => stepData.sent >= 1 && !G.marches.length },
  { title: 'Bigger camps', text: 'Tap your own camp to make it bigger. It covers more and is harder to kill.', spot: [30, 108, 9], squads: 1, done: () => at(30, 108)?.level >= 2 },
  { scene: 'attack', title: 'Kill a camp', text: 'You destroy enemy camps by <b>surrounding</b> them. Tap the circle beside the blue camp.', spot: [47, 64, 6], done: () => at(47, 64) && !at(47, 64).build },
  { title: 'Now the other side', text: 'One neighbour is not enough. Two are. Watch the red countdown.', spot: [65, 64, 6], done: () => !at(56, 62, 2) },
  { scene: 'defend', title: 'Your camp is in danger!', text: 'Blue is surrounding you. Tap your camp to make it bigger and save it.', spot: [50, 90, 7], enemy: [59, 92], done: () => at(50, 90)?.level >= 2 && !at(50, 90).danger },
  { title: 'That is the whole game', text: 'Send squads. Surround their camps, save yours. <b>Most ground when the clock hits zero wins.</b>', next: 'Watch a game', alt: 'Play now' },
];
function tutorial(i) {
  const S = STEPS[i];
  if (mode !== 'train' || S.scene) {
    let j = i; while (!STEPS[j].scene) j--;
    leave(); mode = 'train'; start({ camps: SCENES[STEPS[j].scene].camps, limit: 0 });
  }
  step = i; stepDone = 0; stepData = { sent: 0 }; drags.clear(); unmark();
  if (S.squads !== undefined) G.squads[1] = S.squads; else if (!S.refill) G.squads[1] = 3;
  G.squads[2] = 0;
  if (S.enemy) { G.squads[2] = 1; GG.place(G, 2, ...S.enemy); }
  show(); card(S.title, S.text, `${i + 1} / ${STEPS.length}`, S.done ? null : S.next, S.alt);
  if (S.el) $(S.el).classList.add('hl');
  $('card').className = S.el ? 'mid' : S.spot && S.spot[1] < 85 || S.enemy ? 'bottom' : 'top';
}
function card(title, text, count_, next, alt, note = '') {
  $('card').hidden = false; $('ct').textContent = title; $('cp').innerHTML = text; $('cn').textContent = count_; $('cdo').textContent = note;
  $('cnext').hidden = !next; $('cnext').textContent = next || ''; $('calt').hidden = !alt; $('calt').textContent = alt || '';
}
function unmark() { document.querySelectorAll('.hl').forEach(e => e.classList.remove('hl')); }
// Does the battle stand still right now?
function frozen() {
  if (mode === 'watch') return watch.waiting;
  if (mode !== 'train') return false;
  const S = STEPS[step];
  if (stepDone || !S.done) return true;
  // a camp being rescued: hold the countdown until the player acts
  return S.enemy && !stepData.sent && G.camps.some(c => c.owner === 1 && c.danger > 0.3);
}

// ---------- the example game: one move at a time, with the reason
const EXAMPLE_SEED = 4207, GUIDED = 12;
function watchGame() {
  leave(); mode = 'watch'; const ai = [GG.makeAI(1, 2, EXAMPLE_SEED), GG.makeAI(2, 2, EXAMPLE_SEED + 5)];
  watch = { queue: [], n: 0, waiting: true, move: null };
  ai.forEach(a => { a.L = { ...a.L, wait: 1.5, noise: 0.1 }; a.send = (g, o, x, y) => { if (!watch.queue.length) watch.queue.push({ o, x, y }); return ''; }; });
  start({ size: 'short', seed: EXAMPLE_SEED, ai }); show();
  card('An example game', 'Two computer players, move by move. Read each move, then press Next.', '', 'Next', 'Stop'); $('card').className = 'mid';
}
function narrate(m) {
  const p = GG.preview(G, m.o, m.x, m.y), who = NAME[m.o], them = NAME[3 - m.o], gain = p.after ? Math.round((GG.share(p.after)[m.o] - G.share[m.o]) * 100) : 0;
  const near = G.camps.some(c => c.owner !== m.o && Math.hypot(c.x - m.x, c.y - m.y) < 24), edge = m.x < 18 || m.x > 82 || m.y < 20 || m.y > 130;
  if (p.takes?.length) return [`${who} attacks`, `This surrounds a ${them.toLowerCase()} camp. Unless ${them} helps it in time, it will be destroyed.`];
  if (p.saves?.length) return [`${who} rescues a camp`, 'That camp was being surrounded. This takes the pressure off.'];
  if (p.kind === 'grow') return [`${who} makes a camp bigger`, 'It now covers more ground and is harder to surround.'];
  if (p.risky) return [`${who} takes a risk`, `A camp deep in ${them.toLowerCase()} ground. It needs help soon or it dies.`];
  if (near) return [`${who} pushes back`, `Building next to ${them.toLowerCase()} stops it spreading and fights for the ground between.`];
  return [`${who} claims open ground`, `+${Math.max(1, gain)}% of the field.${edge ? ' Ground by the edge is easy to hold: fewer sides to attack from.' : ''}`];
}
function watchTick() {
  if (watch.waiting || watch.n >= GUIDED) return;
  if (watch.queue.length && !G.marches.length && !G.camps.some(c => c.build)) {
    const m = watch.queue[0]; G.squads[m.o] = Math.max(1, G.squads[m.o]);
    watch.waiting = true; watch.move = m; const [t, d] = narrate(m);
    card(t, d, `move ${watch.n + 1} of ${GUIDED}`, 'Next', 'Stop'); $('card').className = m.y < 85 ? 'bottom' : 'top';
  }
}
function watchNext() {
  const m = watch.move;
  if (!m) { watch.waiting = false; $('card').hidden = true; return; }
  watch.queue.shift(); GG.place(G, m.o, m.x, m.y); watch.move = null; watch.waiting = false; watch.n++; $('card').hidden = true;
  if (watch.n === GUIDED) { watch.waiting = true; card('Now watch it play', 'The rest runs without stopping, slowly. The clock is at the top.', '', 'Next', 'Stop'); $('card').className = 'mid'; watch.free = true; }
}
// in free running, moves go straight through
function watchFlush() { if (watch.free && !watch.waiting) for (const m of watch.queue.splice(0)) GG.place(G, m.o, m.x, m.y); }

$('cnext').onclick = () => {
  wake(); blast(1400, 0.08, 0.08);
  if (mode === 'watch') return watch.over ? match() : watchNext();
  if (step < STEPS.length - 1) return tutorial(step + 1);
  store.trained = true; save(); watchGame();
};
$('calt').onclick = () => {
  wake();
  if (mode === 'train') { store.trained = true; save(); store.lv = 0; store.sz = 'short'; return match(); }
  menuUI(); attract();
};

// ---------- screens
let back = 'menu';
function show(id) {
  for (const s of ['menu', 'rules', 'stop', 'end']) $(s).hidden = s !== id;
  const play = mode !== 'menu' && !id; $('hud').hidden = !play; $('ctl').hidden = !play; $('card').hidden = !play || (mode === 'play'); if (id) hush();
  cv.style.filter = mode === 'menu' && !demo ? 'brightness(.6)' : '';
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
  const Z = $('sz'), k = ['short', 'normal', 'long'], t = ['75 sec', '2½ min', '4 min'];
  Z.innerHTML = k.map((n, i) => `<button>${n}<small>${t[i]}</small></button>`).join('');
  [...Z.children].forEach((b, i) => b.onclick = () => { store.sz = k[i]; save(); press(Z, j => j === i); });
  press(Z, i => k[i] === store.sz);
  $('snd').textContent = store.snd ? 'Sound: on' : 'Sound: off';
  const known = store.trained || Object.keys(store.won).length; // newcomers are steered to the tutorial
  $('train').className = known ? 'alt' : 'go'; $('play').className = known ? 'go' : 'alt';
}
$('play').onclick = () => { wake(); match(); };
$('train').onclick = () => { wake(); tutorial(0); };
$('example').onclick = () => { wake(); watchGame(); };
$('how').onclick = () => { back = 'menu'; show('rules'); };
$('help').onclick = () => { back = 'stop'; show('rules'); };
$('rback').onclick = () => show(back);
$('pause').onclick = () => { paused = true; drags.clear(); show('stop'); };
$('resume').onclick = () => { paused = false; show(); if (mode !== 'play') $('card').hidden = mode === 'watch' && !watch.waiting; };
$('restart').onclick = () => { if (mode === 'train') { mode = 'menu'; tutorial(0); } else if (mode === 'watch') watchGame(); else match({ seed: last.seed }); };
$('quit').onclick = $('e3').onclick = () => { menuUI(); attract(); };
$('snd').onclick = () => { store.snd = !store.snd; save(); menuUI(); wake(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && mode !== 'menu' && !ending && $('stop').hidden && $('end').hidden && $('rules').hidden) $('pause').onclick(); });

let capT = 0;
function say(t, d = 2.4) { const b = $('cap').firstElementChild; b.textContent = t; $('cap').classList.add('on'); capT = now + d; }
function hush() { $('cap').classList.remove('on'); capT = 0; }

function finish() {
  if (demo) return;
  if (mode === 'menu') return attract();
  const w = G.over === 1, pc = v => Math.round(v * 100) + '%';
  if (mode === 'watch') { watch.over = true; watch.waiting = true; card(`${NAME[G.over]} wins`, `Orange held ${pc(G.share[1])} of the field, blue ${pc(G.share[2])}. Your turn.`, '', 'Play', 'Menu'); $('card').className = 'mid'; return; }
  if (w) { store.won[store.lv] = 1; save(); }
  $('et').textContent = w ? 'Victory' : 'Defeat';
  $('ew').textContent = w ? 'You held more of the field when time ran out.' : `The ${LV[store.lv].name} held more of the field when time ran out.`;
  const camps = o => G.camps.filter(c => c.owner === o).length;
  $('stats').innerHTML = `<span></span><b>You</b><b>${LV[store.lv].name}</b><span>Ground</span><b>${pc(G.share[1])}</b><b>${pc(G.share[2])}</b><span>Camps standing</span><b>${camps(1)}</b><b>${camps(2)}</b><span>Camps destroyed</span><b>${stat.lost[2]}</b><b>${stat.lost[1]}</b>`;
  const up = w && store.lv < 4;
  $('e1').textContent = up ? `Face the ${LV[store.lv + 1].name}` : 'Fight again'; $('e1').onclick = () => { if (up) { store.lv++; save(); } match(); };
  $('e2').textContent = 'Same field'; $('e2').onclick = () => match({ seed: last.seed }); show('end');
}
const PIPS = [...document.querySelectorAll('#pips i')];
function hud() {
  const [, a, b] = G.share, pc = v => Math.round(v * 100) + '%';
  $('tm').style.width = a * 100 + '%'; $('tf').style.width = b * 100 + '%';
  const two = mode === 'watch' || mode === 'menu';
  $('nm').textContent = `${two ? 'Orange' : 'You'} ${pc(a)}`; $('nf').textContent = `${pc(b)} ${mode === 'play' ? LV[demo ? demo.foe : store.lv].name : 'Blue'}`;
  const left = G.limit ? Math.max(0, Math.ceil(G.limit - G.t)) : null;
  $('clock').hidden = left === null; if (left !== null) { $('clock').textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', left <= 15); }
  const s = G.squads[1], n = Math.floor(s);
  PIPS.forEach((p, i) => { p.style.setProperty('--f', Math.max(0, Math.min(1, s - i))); p.classList.toggle('full', i < n); });
  const refilling = mode !== 'train' || STEPS[step]?.refill;
  $('pmsg').textContent = mode === 'watch' ? "Orange's squads" : n ? `${n} squad${n > 1 ? 's' : ''} ready. Tap the field.` : refilling ? `No squads. Next in ${Math.max(1, Math.ceil((1 - s) * GG.T.refill))}s` : 'No squads';
}

// ---------- effects and events
const pop = (x, y, text, col) => fx.push({ k: 'text', x, y, t: now, d: 1.4, text, col });
const ring = (x, y, col, d = 0.55) => fx.push({ k: 'ring', x, y, t: now, d, col });
function debris(x, y, n, col) {
  for (let i = 0; i < n && fx.length < 420; i++) { const a = Math.random() * 6.28, v = 4 + Math.random() * 11; fx.push({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: now, d: 0.6 + Math.random() * 0.9, col: i % 3 ? '#14100a' : LIT[col], s: 1.5 + Math.random() * 2.5 }); }
}
function smoke(x, y, n = 5) { for (let i = 0; i < n && fx.length < 420; i++) fx.push({ k: 'smoke', x: x + (Math.random() - 0.5) * 5, y: y + (Math.random() - 0.5) * 5, t: now + i * 0.05, d: 1.2 + Math.random(), r: 2 + Math.random() * 2.5 }); }
function events() {
  const real = mode !== 'menu', talk = mode === 'play' && !demo;
  for (const e of G.ev) {
    if (e.e === 'send' && real) e.me === 1 ? blast(1100, 0.14, 0.08) : beep(150, 0.12, 'square', 0.035, 90);
    if (e.e === 'arrive') { smoke(e.x, e.y, 3); if (real) blast(400, 0.2, 0.12); }
    if (e.e === 'built') ring(e.x, e.y, e.me, 0.5);
    if (e.e === 'grow') { smoke(e.x, e.y, 3); ring(e.x, e.y, e.me, 0.6); pop(e.x, e.y, 'Bigger', LIT[e.me]); if (real) chord([220, 330], 0.06); }
    if (e.e === 'bounce' && real) pop(e.x, e.y, 'Squad turned back', BONE);
    if (e.e === 'danger' && real) {
      beep(440, 0.18, 'square', 0.05, 330);
      if (talk && !told[e.me]) { told[e.me] = 1; say(e.me === 1 ? 'Your camp is being surrounded! Make it bigger or build beside it.' : 'You are surrounding a blue camp. Hold on until zero.', 3.5); }
    }
    if (e.e === 'safe' && real) { pop(e.x, e.y, 'Saved', LIT[e.me]); chord([262, 392], 0.07); }
    if (e.e === 'lost') {
      stat.lost[e.me]++; debris(e.x, e.y, 26, e.me); smoke(e.x, e.y, 9); fx.push({ k: 'flash', x: e.x, y: e.y, t: now, d: 0.16 }); crater(e.x, e.y, 9); pop(e.x, e.y, 'Destroyed', LIT[e.me]);
      if (real) blast(380, 0.6, 0.3);
    }
    if (demo) demo.on(e);
  }
  G.ev.length = 0;
}

// ---------- input: tap the field (slide to adjust, let go to send)
const world = (x, y) => [(x - view.ox) / view.k, (y - view.oy) / view.k];
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function live() {
  if (paused || G.over || ending || demo) return false;
  if (mode === 'play') return true;
  return mode === 'train' && !!STEPS[step].done && !stepDone && (STEPS[step].free || STEPS[step].refill || !stepData.sent);
}
const inBoard = (x, y) => x > -4 && y > -4 && x < GG.W + 4 && y < GG.H + 4;
cv.addEventListener('pointerdown', e => {
  wake(); if (!live()) return; e.preventDefault(); const [x, y] = world(...pos(e)); if (!inBoard(x, y)) return;
  try { cv.setPointerCapture(e.pointerId); } catch {}
  drags.set(e.pointerId, { x, y });
});
cv.addEventListener('pointermove', e => { const d = drags.get(e.pointerId); if (d) [d.x, d.y] = world(...pos(e)); });
const WHY = { empty: 'No squads ready. Wait for a block to fill.', enemy: 'You cannot build on a blue camp. Build beside it to surround it.', max: 'That camp is already as big as it gets.' };
function release(x, y) {
  const S = mode === 'train' ? STEPS[step] : null;
  if (S?.spot) { // the lesson only accepts the move it is teaching
    if (Math.hypot(x - S.spot[0], y - S.spot[1]) > S.spot[2] + 4) { $('cdo').textContent = 'Tap inside the yellow circle'; return beep(120, 0.12, 'square', 0.05); }
    [x, y] = S.spot;
  }
  const why = GG.place(G, 1, x, y);
  if (why) { beep(120, 0.15, 'square', 0.05); PIPS[0].parentNode.classList.remove('no'); void PIPS[0].offsetWidth; if (why === 'empty') PIPS[0].parentNode.classList.add('no'); return S ? ($('cdo').textContent = why === 'empty' ? 'Wait for the block to fill' : WHY[why]) : say(WHY[why], 1.8); }
  if (S) { stepData.sent++; $('cdo').textContent = ''; if (!S.free && !S.refill) unmark(); }
}
cv.addEventListener('pointerup', e => {
  const d = drags.get(e.pointerId); if (!d) return; drags.delete(e.pointerId);
  [d.x, d.y] = world(...pos(e)); if (live() && inBoard(d.x, d.y)) release(d.x, d.y);
});
cv.addEventListener('pointercancel', e => drags.delete(e.pointerId));
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.target === cv) e.preventDefault(); }, { passive: false });
addEventListener('resize', () => { layout(); repaint(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && mode !== 'menu' && !paused) $('pause').onclick(); });

// ---------- drawing
const TAU = Math.PI * 2;
function disc(x, y, r) { cx.beginPath(); cx.arc(x, y, r, 0, TAU); }
function arc(x, y, r, f) { cx.beginPath(); cx.arc(x, y, r, -TAU / 4, -TAU / 4 + TAU * f); cx.stroke(); }
function label(t, x, y, size, col, back) {
  cx.font = `700 ${size}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if (back) { const w = cx.measureText(t).width + 14; x = Math.max(w / 2 + 4, Math.min(view.w - w / 2 - 4, x)); cx.fillStyle = 'rgba(16,14,9,.93)'; cx.fillRect(x - w / 2, y - size * 0.7, w, size * 1.4); cx.fillStyle = WARN; cx.fillRect(x - w / 2, y - size * 0.7, 3, size * 1.4); }
  else { cx.lineJoin = 'round'; cx.lineWidth = 3.5; cx.strokeStyle = 'rgba(8,6,3,.85)'; cx.strokeText(t, x, y + size * 0.08); }
  cx.fillStyle = col; cx.fillText(t, x, y + size * 0.08);
}
const campR = level => (2.8 + 1.1 * level) * view.k;
function rough(x, y, r, seed, j = 0.14) { // an unsteady, hand-dug outline
  cx.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, q = r * (1 - j / 2 + j * hash(seed * 31 + i)); cx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } cx.closePath();
}
function sandbags(x, y, r, seed, col, frac) {
  const n = Math.max(7, Math.round(r * TAU / 9)), show_ = Math.round(n * frac);
  for (let i = 0; i < show_; i++) {
    const a = i / n * TAU - TAU / 4 + (hash(seed + i) - 0.5) * 0.12, q = r + (hash(seed * 7 + i) - 0.5) * 1.6;
    cx.save(); cx.translate(x + Math.cos(a) * q, y + Math.sin(a) * q); cx.rotate(a + TAU / 4);
    const w = r * TAU / n * 0.92, h = Math.max(4, r * 0.3);
    cx.fillStyle = 'rgba(8,6,3,.85)'; cx.beginPath(); cx.ellipse(0, 0.8, w / 2 + 1, h / 2 + 1, 0, 0, TAU); cx.fill();
    cx.fillStyle = col; cx.beginPath(); cx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); cx.fill();
    cx.fillStyle = 'rgba(255,240,200,.2)'; cx.fillRect(-w * 0.25, -h * 0.3, w * 0.45, 1); cx.restore();
  }
}
function drawCamp(c) {
  const x = X(c.x), y = Y(c.y), r = campR(c.level) * (1 + c.flash * 0.25);
  cx.fillStyle = 'rgba(6,4,2,.5)'; rough(x + 2, y + 4, r + 3, c.id, 0.2); cx.fill();
  rough(x, y, r, c.id); cx.fillStyle = c.build ? 'rgba(20,16,10,.85)' : DEEP[c.owner]; cx.fill();
  sandbags(x, y, r, c.id, COL[c.owner], c.build ? 1 - c.build / GG.BUILD : 1);
  if (c.build) return;
  // size is shown as stripes: one, two or three
  const w = r * 0.9, gap = Math.max(4, r * 0.3);
  for (let i = 0; i < c.level; i++) {
    const yy = y + (i - (c.level - 1) / 2) * gap;
    cx.lineWidth = Math.max(2.4, r * 0.15); cx.lineCap = 'butt'; cx.lineJoin = 'miter';
    for (const [col, o] of [['rgba(8,6,3,.8)', 1.5], ['#fff1cf', 0]]) { cx.strokeStyle = col; cx.beginPath(); cx.moveTo(x - w / 2, yy + 2 + o); cx.lineTo(x, yy - 2 + o); cx.lineTo(x + w / 2, yy + 2 + o); cx.stroke(); }
  }
}
function drawDanger(c) { // the countdown everyone needs to see
  const x = X(c.x), y = Y(c.y), r = campR(c.level) + 6 + Math.sin(now * 9) * 2, left = Math.max(1, Math.ceil(GG.T.fall - c.danger));
  cx.lineWidth = 2; cx.strokeStyle = 'rgba(255,90,60,.45)'; disc(x, y, r); cx.stroke();
  cx.lineWidth = 4.5; cx.strokeStyle = RED; arc(x, y, r, 1 - c.danger / GG.T.fall);
  label(String(left), x, y - r - 12, 26, RED);
}
function draw(dt) {
  const k = view.k; cx.clearRect(0, 0, view.w, view.h); drawLand(dt);
  for (const q of G.marches) {
    const x = X(q.tx), y = Y(q.ty), f = Math.min(1, q.t / q.dur), r = campR(1) + 6;
    cx.strokeStyle = COL[q.owner]; cx.lineWidth = 2; cx.setLineDash([6, 6]); cx.lineDashOffset = -now * 24;
    cx.beginPath(); cx.moveTo(X(q.x0), Y(q.y0)); cx.lineTo(x, y); cx.stroke(); cx.setLineDash([]);
    cx.lineWidth = 3; arc(x, y, r, f);
  }
  for (const c of G.camps) { c.flash = Math.max(0, c.flash - dt * 2.5); drawCamp(c); }
  for (const c of G.camps) if (c.danger) drawDanger(c);
  for (const q of G.marches) { // a squad on the march, kicking up dust
    const f = Math.min(1, q.t / q.dur), ax = X(q.x0), ay = Y(q.y0), bx = X(q.tx), by = Y(q.ty), L = Math.hypot(bx - ax, by - ay) || 1;
    const hx = (bx - ax) / L, hy = (by - ay) / L, x = ax + (bx - ax) * f, y = ay + (by - ay) * f, sp = Math.max(4.6, k * 1.35);
    cx.fillStyle = 'rgba(190,170,120,.13)'; for (let i = 0; i < 5; i++) { disc(x - hx * (8 + i * 8) + (hash(q.id + i) - 0.5) * 7, y - hy * (8 + i * 8) + (hash(q.id * 3 + i) - 0.5) * 7, 3 + i * 1.3); cx.fill(); }
    for (let i = 0; i < 9; i++) {
      const row = i / 3 | 0, c = i % 3 - 1, back_ = row * sp * 1.1 + (hash(q.id + i * 5) - 0.5) * sp, w = Math.sin(now * 11 + i * 2.1 + q.id) * 1.1 + (hash(q.id * 7 + i) - 0.5) * 3;
      const sx = x - hx * back_ - hy * (c * sp + w), sy = y - hy * back_ + hx * (c * sp + w);
      cx.fillStyle = 'rgba(8,6,3,.85)'; disc(sx + 1, sy + 1.5, sp * 0.45); cx.fill(); cx.fillStyle = LIT[q.owner]; disc(sx, sy, sp * 0.4); cx.fill();
    }
  }
  for (const d of drags.values()) preview(d.x, d.y);
  if (finger && finger.aim) preview(finger.wx, finger.wy);
  fx = fx.filter(e => now - e.t < e.d);
  for (const e of fx) {
    if (now < e.t) continue;
    const f = (now - e.t) / e.d, x = X(e.x), y = Y(e.y);
    if (e.k === 'bit') { const z = 1 - (1 - f) ** 2; cx.globalAlpha = 1 - f * f; cx.fillStyle = e.col; cx.fillRect(x + e.vx * z * k, y + e.vy * z * k, e.s, e.s); }
    if (e.k === 'smoke') { cx.globalAlpha = 0.34 * (1 - f); cx.fillStyle = '#8d8673'; disc(x, y - f * 5 * k, e.r * k * (0.6 + f * 1.4)); cx.fill(); }
    if (e.k === 'flash') { cx.globalAlpha = 1 - f; cx.fillStyle = '#ffe9a8'; rough(x, y, (5 + f * 8) * k, e.t * 97 | 0, 0.9); cx.fill(); }
    if (e.k === 'ring') { cx.globalAlpha = 1 - f; cx.lineWidth = 2.5; cx.strokeStyle = LIT[e.col]; disc(x, y, (4 + f * 11) * k); cx.stroke(); }
    if (e.k === 'text') { cx.globalAlpha = Math.min(1, (1 - f) * 3); label(e.text, x, y - 30 - f * 14, 17, e.col, true); }
    cx.globalAlpha = 1;
  }
  if (step >= 0 && !paused) marker(STEPS[step].spot, !stepDone && !stepData.sent, true);
  if (mode === 'watch' && watch.move && !paused) marker([watch.move.x, watch.move.y, 7], true, false, watch.move.o);
  if (finger) { const x = X(finger.wx), y = Y(finger.wy); cx.globalAlpha = finger.a; disc(x, y, 21); cx.fillStyle = 'rgba(255,255,255,.28)'; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke(); cx.globalAlpha = 1; }
}
function marker(spot, on, arrow, owner) {
  if (!spot || !on) return;
  const x = X(spot[0]), y = Y(spot[1]), r = spot[2] * view.k;
  cx.strokeStyle = owner ? LIT[owner] : WARN; cx.lineWidth = 3; cx.setLineDash([9, 7]); cx.lineDashOffset = -now * 18; disc(x, y, r); cx.stroke(); cx.setLineDash([]);
  if (arrow && !drags.size) { const a = y - r - 8 - Math.abs(Math.sin(now * 3.5)) * 10; cx.fillStyle = WARN; cx.beginPath(); cx.moveTo(x, a); cx.lineTo(x - 10, a - 14); cx.lineTo(x + 10, a - 14); cx.closePath(); cx.fill(); }
}
// What letting go here would do, in words.
function preview(wx, wy) {
  if (!inBoard(wx, wy)) return;
  const p = GG.preview(G, 1, wx, wy), x = X(p.x), y = Y(p.y), ready = G.squads[1] >= 1;
  let txt;
  if (p.kind === 'enemy') txt = 'Blue camp: build beside it';
  else if (p.kind === 'max') txt = 'Already full size';
  else {
    cx.setLineDash([3, 7]); cx.lineWidth = 2.5; cx.strokeStyle = 'rgba(255,244,214,.9)'; disc(x, y, GG.radius(p.camp.level) * view.k * 0.9); cx.stroke(); cx.setLineDash([]);
    rough(x, y, campR(p.camp.level), 5); cx.fillStyle = 'rgba(255,195,122,.45)'; cx.fill();
    for (const c of p.takes) { cx.lineWidth = 3; cx.strokeStyle = RED; disc(X(c.x), Y(c.y), campR(c.level) + 7); cx.stroke(); }
    const gain = Math.round((GG.share(p.after)[1] - G.share[1]) * 100);
    txt = !ready ? 'No squads ready' : p.takes.length ? `Surrounds ${p.takes.length > 1 ? p.takes.length + ' blue camps' : 'a blue camp'}!` : p.saves.length ? 'Saves your camp!'
      : p.risky ? 'Danger: blue ground here' : p.kind === 'grow' ? 'Make this camp bigger' : `New camp${gain > 0 ? `  +${gain}%` : ''}`;
  }
  label(txt, x, Math.max(view.oy + 12, y - 62), 18, BONE, true);
}

// ---------- loop
const DT = 1 / 30;
function tick(dt) {
  now += dt;
  if (!paused && !ending) {
    const still = frozen(), slow = mode === 'watch' ? 0.6 : 1;
    if (!still) for (acc += dt * slow; acc >= DT && !G.over; acc -= DT) {
      for (const a of AIs) GG.think(G, a);
      if (mode === 'watch') watchFlush();
      // in lessons, squads only come back when that is the thing being taught
      const hold = mode === 'train' && !STEPS[step].refill ? G.squads.slice() : null;
      GG.step(G, DT); if (hold) G.squads = hold;
    }
    events();
    if (mode === 'watch') watchTick();
    if (now > paintAt && !window.GGNoDraw) { paintAt = now + 0.12; repaint(); }
    if (mode === 'train' && STEPS[step].done) {
      if (!stepDone && STEPS[step].done()) { stepDone = now; chord([330, 392, 494]); $('cdo').textContent = 'Good!'; unmark(); drags.clear(); }
      else if (stepDone && now - stepDone > 1.4) tutorial(step + 1);
    }
    if (G.over && !ending) { ending = now; hush(); repaint(); if (mode !== 'menu') chord(G.over === 1 ? [262, 330, 392, 523] : [262, 220, 175, 131], 0.14); }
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
  me.send = (g, w, x, y) => { if (q.length < 1) q.push({ x, y }); return ''; };
  start({ size: o.size, seed: o.seed, ai: [me, GG.makeAI(2, o.foe, o.seed + 5)] });
  show(); const D = 0.55; let hx = 50, hy = 146;
  return {
    say, G: () => G,
    frame(dt) {
      if (!cur && q.length) { cur = q.shift(); cur.t = now; }
      if (cur) {
        const f = (now - cur.t) / D, e = Math.min(1, f * 1.7), z = e * e * (3 - 2 * e);
        finger = { wx: hx + (cur.x - hx) * z, wy: hy + (cur.y - hy) * z, a: 1, aim: z > 0.9 };
        if (f >= 1) { GG.place(G, 1, cur.x, cur.y); hx = cur.x; hy = cur.y; cur = null; }
      } else if (finger) { finger.aim = false; finger.a = Math.max(0, finger.a - dt * 4); if (!finger.a) finger = null; }
      tick(dt); return G.over;
    },
  };
};
window.GGView = { X, Y, get G() { return G; }, get step() { return step; }, get watch() { return watch; } };
menuUI(); attract(); requestAnimationFrame(loop);
})();
