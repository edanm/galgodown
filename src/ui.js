(() => {
const $ = id => document.getElementById(id), cv = $('c'), cx = cv.getContext('2d'), app = $('app');
const COL = ['#57513c', '#e08a2e', '#6f9fb4'], LIT = ['#8d866c', '#ffc37a', '#b4dbe9'], DEEP = ['#2a271d', '#5b3310', '#20404f'], BONE = '#e9e0c8', WARN = '#d8b23a';
const RGB = [[87, 81, 60], [214, 118, 30], [84, 146, 170]];
const FONT = '"DIN Condensed","Avenir Next Condensed","Oswald","Roboto Condensed","Arial Narrow",Impact,sans-serif';
const LV = GG.LEVELS;
let store = { lv: 0, sz: 'battle', snd: true, won: {}, trained: false };
try { Object.assign(store, JSON.parse(localStorage.galgodown2 || '{}')); } catch {}
const save = () => { try { localStorage.galgodown2 = JSON.stringify(store); } catch {} };

let G, AIs = [], mode = 'menu', paused = false, view = {}, now = 0, pick = 1;
let drags = new Map(), fx = [], stat, acc = 0, ending = 0, finger = null, demo = null, told = {};
let step = -1, stepDone = 0, placed = false;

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
  const [, a, b] = GG.fields(G.stones, FC), F = [null, new Float32Array(FW * FH), new Float32Array(FW * FH)];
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
const SIZES = [['Scout', 5], ['Squad', 12], ['Army', 25]];
function start(opt) {
  G = GG.newGame(opt); AIs = opt.ai || []; drags.clear(); fx = []; acc = 0; ending = 0; paused = false; shown.fill(0); told = {};
  stat = { take: [0, 0, 0], spent: [0, 0, 0] }; layout(); repaint(); hud();
}
let last = {};
function match(o = {}) {
  leaveTutorial(); mode = 'play'; last = { size: store.sz, seed: o.seed ?? (Math.random() * 1e9) | 0 };
  start({ ...last, ai: [GG.makeAI(2, store.lv, last.seed + 5)] });
  $('nm').textContent = 'You'; $('nf').textContent = LV[store.lv].name; $('clock').hidden = false;
  show(); say('Hold more ground than the enemy. Touch the field to deploy.', 4);
}
function attract() {
  leaveTutorial(); mode = 'menu'; const seed = (Math.random() * 1e9) | 0;
  start({ size: 'battle', seed, ai: [GG.makeAI(1, 2, seed), GG.makeAI(2, 2, seed + 5)] }); show('menu');
}

// ---------- the tutorial: explain one thing, then have the player do it
const stoneNear = (x, y) => G.stones.find(s => Math.hypot(s.x - x, s.y - y) < 7);
const mine = (x, y) => { const s = stoneNear(x, y); return s && s.owner === 1 && !s.root && !s.dorm; };
const SCENES = {
  open: { res: 45, stones: [[1, 35, 122, 20], [2, 65, 28, 20]] },
  attack: { res: 30, stones: [[1, 31, 76, 30], [1, 58, 90, 30], [2, 46, 76, 16], [2, 70, 22, 20]] },
  pinned: { res: 30, stones: [[1, 50, 72, 8], [2, 39, 67, 14], [2, 61, 68, 14], [2, 50, 86, 9], [1, 50, 132, 24], [2, 50, 18, 20]] },
  depot: { res: 30, stones: [[1, 50, 122, 20], [2, 50, 28, 20]], points: [[50, 75]] },
};
const STEPS = [
  { scene: 'open', title: 'The battlefield', text: 'Two armies, one field. You are <b style="color:var(--me)">orange</b>, starting at the bottom. The enemy is <b style="color:var(--foe)">blue</b>.<br><b>You win by controlling more of the ground than they do.</b>' },
  { title: 'The score', text: 'This bar shows how much of the field each side controls. A battle runs against the clock. Whoever holds more when it hits zero wins.', el: 'bar' },
  { title: 'This is a camp', text: 'The circle is a camp and the number is the soldiers dug in there. The shaded ground around it is yours. Camps never move.', spot: [35, 122, 8] },
  { title: 'Your reserves', text: 'These are soldiers waiting to deploy. More arrive every second. You spend them to build new camps, reinforce and attack.', el: 'pool' },
  { title: 'Build a camp', text: 'A Squad is 12 soldiers. They will march from your nearest camp, then dig in.', spot: [72, 122, 9], act: 12, todo: 'Tap the circle', done: () => mine(72, 122) },
  { title: 'Dug in', text: 'New ground, and your score went up. Digging in takes 3 seconds, and until then a camp holds nothing.', spot: [72, 122, 9] },
  { title: 'How territory works', text: 'Every camp pushes control outward: strong close in, fading to nothing at its edge. Where two sides push, the stronger owns the spot. If neither clearly does, it is <b>no man’s land</b>.', spot: [53, 122, 30] },
  { title: 'Bigger camps reach farther', text: 'Now send an Army of 25 toward the middle and compare its reach.', spot: [30, 75, 9], act: 25, todo: 'Tap ARMY, then the circle', done: () => mine(30, 75) },
  { title: 'Secure ground', text: 'Strongly coloured ground, out of the enemy’s reach, is <b>secure</b>. The more you hold, the faster reserves arrive (see the +/s below). Edges and corners are cheapest to secure; the middle is where fights are won.', el: 'pool' },
  { scene: 'attack', title: 'Attacking', text: 'Deploy onto an enemy camp to attack it. Soldiers cancel each other out, and if yours are left over you capture the camp.', spot: [46, 76, 9] },
  { title: 'Covering fire', text: 'Position matters. Your two big camps are close enough to support an attack here, so 12 soldiers can beat 16. The same support protects your camps.', spot: [46, 78, 22] },
  { title: 'Take it', text: 'Hold your finger down to see the forecast, then let go.', spot: [46, 76, 9], act: 12, todo: 'Attack the blue camp', done: () => mine(46, 76) },
  { scene: 'pinned', title: 'Pinned down', text: 'Your middle camp is surrounded by enemy control, so it is <b>pinned</b>: it holds no ground. It is not dead. The enemy cannot count the ground right beside it either.', spot: [50, 72, 9] },
  { title: 'Relieve it', text: 'Send help, and the camp fights again. Weakening the enemy camps around it works too.', spot: [50, 72, 9], act: 12, todo: 'Reinforce your pinned camp', done: () => mine(50, 72) },
  { scene: 'depot', title: 'Supply depots', text: 'A crate is a supply depot. Holding it adds 3% to your score and brings reserves faster. To hold it, put a camp on it.', spot: [50, 75, 10] },
  { title: 'Seize it', text: 'Depots are what both sides fight over.', spot: [50, 75, 9], act: 12, todo: 'Deploy onto the depot', done: () => G.points[0].owner === 1 },
  { title: 'Sealed', text: 'A depot that just changed hands cannot be attacked for 10 seconds (the white ring). Use that time to strike somewhere else.', spot: [50, 75, 10] },
  { title: 'Winning', text: 'When the clock runs out, more ground wins. In the second half, a lead of 38 points held for 10 seconds ends it at once. You see enemy soldiers marching, so answer them, or ignore them and grab something bigger.', el: 'bar', next: 'First battle' },
];
function tutorial(i) {
  const S = STEPS[i];
  if (mode !== 'train' || S.scene) {
    let j = i; while (!STEPS[j].scene) j--; const c = SCENES[STEPS[j].scene];
    mode = 'train'; start({ stones: c.stones, points: c.points || [], limit: 0, passive: true }); G.res[1] = c.res;
  }
  step = i; stepDone = 0; placed = false; drags.clear(); unmark();
  $('nm').textContent = 'You'; $('nf').textContent = 'Enemy'; $('clock').hidden = false; $('clock').textContent = '3:00';
  show(); $('card').hidden = false;
  $('ct').textContent = S.title; $('cp').innerHTML = S.text; $('cn').textContent = `${i + 1} / ${STEPS.length}`;
  $('cdo').textContent = S.todo || ''; $('cnext').hidden = !!S.act; $('cnext').textContent = S.next || 'Next';
  if (S.el) $(S.el).classList.add('hl');
  if (S.act) { if (S.act === 25) { pick = 1; $('pct').children[2].classList.add('hl'); } else pick = S.act === 5 ? 0 : 1; press(P, j => j === pick); }
  $('card').className = S.el ? 'mid' : S.spot && S.spot[1] < 80 ? 'bottom' : S.spot ? 'top' : 'mid';
}
function unmark() { document.querySelectorAll('.hl').forEach(e => e.classList.remove('hl')); }
function leaveTutorial() { step = -1; unmark(); $('card').hidden = true; }
$('cnext').onclick = () => {
  wake(); blast(1400, 0.08, 0.08);
  if (step < STEPS.length - 1) return tutorial(step + 1);
  store.trained = true; save(); store.lv = 0; store.sz = 'skirmish'; match();
};
// while a step is only explaining, the battle is frozen
const frozen = () => mode === 'train' && (!STEPS[step].act || stepDone);

// ---------- screens
let back = 'menu';
function show(id) {
  for (const s of ['menu', 'rules', 'stop', 'end']) $(s).hidden = s !== id;
  const play = mode !== 'menu' && !id; $('hud').hidden = !play; $('ctl').hidden = !play; $('card').hidden = !play || step < 0; if (id) hush();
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
  const Z = $('sz'), k = ['skirmish', 'battle', 'war'], t = ['1½ min', 'up to 3 min', 'up to 5 min'];
  Z.innerHTML = k.map((n, i) => `<button>${n}<small>${t[i]}</small></button>`).join('');
  [...Z.children].forEach((b, i) => b.onclick = () => { store.sz = k[i]; save(); press(Z, j => j === i); });
  press(Z, i => k[i] === store.sz);
  $('snd').textContent = store.snd ? 'Sound: on' : 'Sound: off';
  const known = store.trained || Object.keys(store.won).length; // newcomers are steered to the tutorial
  $('train').className = known ? 'alt' : 'go'; $('play').className = known ? 'go' : 'alt';
}
const P = $('pct');
SIZES.forEach(([name, n], i) => { const b = document.createElement('button'); b.innerHTML = `${name}<small>${n}</small>`; b.onclick = () => { wake(); pick = i; press(P, j => j === i); if (step >= 0 && STEPS[step].act === n) b.classList.remove('hl'); }; P.append(b); });
press(P, i => i === pick);
$('play').onclick = () => { wake(); match(); };
$('train').onclick = () => { wake(); tutorial(0); };
$('how').onclick = () => { back = 'menu'; show('rules'); };
$('help').onclick = () => { back = 'stop'; show('rules'); };
$('rback').onclick = () => show(back);
$('pause').onclick = () => { paused = true; drags.clear(); show('stop'); };
$('resume').onclick = () => { paused = false; show(); };
$('restart').onclick = () => { if (mode === 'train') { paused = false; mode = 'menu'; tutorial(0); } else match({ seed: last.seed }); };
$('quit').onclick = $('e3').onclick = () => { menuUI(); attract(); };
$('snd').onclick = () => { store.snd = !store.snd; save(); menuUI(); wake(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && mode !== 'menu' && !ending && $('stop').hidden && $('end').hidden && $('rules').hidden) $('pause').onclick(); });

let capT = 0;
function say(t, d = 2.4) { const b = $('cap').firstElementChild; b.textContent = t; $('cap').classList.add('on'); capT = now + d; }
function hush() { $('cap').classList.remove('on'); capT = 0; }

function finish() {
  if (demo) return;
  if (mode === 'menu') return attract();
  const w = G.over === 1, sc = G.sc, pc = v => Math.round(v * 100) + '%'; if (w) { store.won[store.lv] = 1; save(); }
  $('et').textContent = w ? 'Victory' : 'Defeat';
  $('ew').textContent = G.why === 'mercy' ? (w ? 'Your lead was too big to come back from.' : 'Their lead was too big to come back from.')
    : G.why === 'time' ? `Time. ${w ? 'You' : 'The ' + LV[store.lv].name} held more of the field.` : 'The ground was split evenly, so the larger army takes it.';
  const T = `${G.t / 60 | 0}:${String(G.t % 60 | 0).padStart(2, '0')}`, held = o => G.points.filter(p => p.owner === o).length;
  $('stats').innerHTML = `<span>Battle time ${T}</span><b>You</b><b>${LV[store.lv].name}</b><span>Score</span><b>${pc(sc.p[1])}</b><b>${pc(sc.p[2])}</b><span>Secure ground</span><b>${pc(sc.secure[1])}</b><b>${pc(sc.secure[2])}</b><span>Depots held</span><b>${held(1)}</b><b>${held(2)}</b><span>Camps captured</span><b>${stat.take[1]}</b><b>${stat.take[2]}</b><span>Soldiers deployed</span><b>${stat.spent[1]}</b><b>${stat.spent[2]}</b>`;
  const up = w && store.lv < 4;
  $('e1').textContent = up ? `Face the ${LV[store.lv + 1].name}` : 'Fight again'; $('e1').onclick = () => { if (up) { store.lv++; save(); } match(); };
  $('e2').textContent = 'Same field'; $('e2').onclick = () => match({ seed: last.seed }); show('end');
}
function hud() {
  const [, a, b] = G.sc.p, pc = v => Math.round(v * 100) + '%';
  $('tm').style.width = a * 100 + '%'; $('tf').style.width = b * 100 + '%';
  if (mode !== 'menu') { $('nm').textContent = 'You ' + pc(a); $('nf').textContent = `${pc(b)} ${mode === 'train' ? 'Enemy' : LV[demo ? demo.foe : store.lv].name}`; }
  if (G.limit) { const r = Math.max(0, Math.ceil(G.limit - G.t)); $('clock').textContent = `${r / 60 | 0}:${String(r % 60).padStart(2, '0')}`; $('clock').classList.toggle('low', r <= 20); }
  const res = G.res[1];
  $('res').textContent = Math.floor(res); $('fill').style.width = res / GG.T.cap * 100 + '%'; $('inc').textContent = `reserves +${GG.income(G, 1).toFixed(1)}/s`;
  SIZES.forEach(([, n], i) => P.children[i].classList.toggle('poor', res < n));
}

// ---------- effects and events
const pop = (x, y, text, col) => fx.push({ k: 'text', x, y, t: now, d: 1.3, text, col });
const ring = (x, y, col, d = 0.55) => fx.push({ k: 'ring', x, y, t: now, d, col });
function debris(x, y, n, col) {
  for (let i = 0; i < Math.min(n * 1.5, 30) && fx.length < 420; i++) { const a = Math.random() * 6.28, v = 4 + Math.random() * 11; fx.push({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: now, d: 0.6 + Math.random() * 0.9, col: i % 3 ? '#14100a' : LIT[col], s: 1.5 + Math.random() * 2.5 }); }
}
function smoke(x, y, n = 5) { for (let i = 0; i < n && fx.length < 420; i++) fx.push({ k: 'smoke', x: x + (Math.random() - 0.5) * 5, y: y + (Math.random() - 0.5) * 5, t: now + i * 0.05, d: 1.2 + Math.random(), r: 2 + Math.random() * 2.5 }); }
const flash = (x, y) => fx.push({ k: 'flash', x, y, t: now, d: 0.16 });
function events() {
  const real = mode !== 'menu', talk = mode === 'play' && !demo;
  for (const e of G.ev) {
    if (e.e === 'send') { stat.spent[e.me] += e.n; if (real) e.me === 1 ? blast(1100, 0.14, 0.08) : beep(150, 0.12, 'square', 0.035, 90); }
    if (e.e === 'land') { smoke(e.x, e.y, 3); ring(e.x, e.y, e.me, 0.4); if (real) blast(400, 0.2, 0.12); }
    if (e.e === 'feed') { smoke(e.x, e.y, 2); pop(e.x, e.y, '+' + e.n, LIT[e.me]); if (real) blast(700, 0.1, 0.07); }
    if (e.e === 'hit') { debris(e.x, e.y, e.n, 3 - e.me); debris(e.x, e.y, e.n, e.me); smoke(e.x, e.y); flash(e.x, e.y); crater(e.x, e.y, 6); if (real) blast(600, 0.35, 0.22); }
    if (e.e === 'bounce' && real) pop(e.x, e.y, 'Sealed', BONE);
    if (e.e === 'take') {
      stat.take[e.me]++; debris(e.x, e.y, e.n + 6, e.was); smoke(e.x, e.y, 8); flash(e.x, e.y); crater(e.x, e.y, 9); ring(e.x, e.y, e.me, 0.6); pop(e.x, e.y, 'Captured', LIT[e.me]);
      if (real) { blast(380, 0.6, 0.3); e.me === 1 ? chord([262, 392], 0.09) : chord([220, 165], 0.09); }
    }
    if (e.e === 'sleep' && real) { pop(e.x, e.y, 'Pinned!', WARN); beep(200, 0.3, 'sawtooth', 0.04, 90); if (talk && !told.sleep) { told.sleep = 1; say('A camp swamped by enemy control is pinned. Reinforce it to free it.', 3.5); } }
    if (e.e === 'wake' && real) { pop(e.x, e.y, 'Back in the fight', LIT[e.me]); ring(e.x, e.y, e.me, 0.8); chord([196, 247, 294], 0.06); }
    if (e.e === 'point' && e.me && real) { ring(e.x, e.y, e.me, 1); e.me === 1 ? chord([330, 440], 0.12) : chord([147, 123], 0.12); if (talk && !told.point) { told.point = 1; say('Depot sealed for 10 seconds. Strike somewhere else.', 3.2); } }
    if (demo) demo.on(e);
  }
  G.ev.length = 0;
}

// ---------- input: touch the field, adjust, let go
const world = (x, y) => [(x - view.ox) / view.k, (y - view.oy) / view.k];
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const live = () => (mode === 'play' || mode === 'train' && !!STEPS[step].act && !stepDone && !placed) && !paused && !G.over && !ending && !demo;
const inBoard = (x, y) => x > -4 && y > -4 && x < GG.W + 4 && y < GG.H + 4;
cv.addEventListener('pointerdown', e => {
  wake(); if (!live()) return; e.preventDefault(); const [x, y] = world(...pos(e)); if (!inBoard(x, y)) return;
  try { cv.setPointerCapture(e.pointerId); } catch {}
  drags.set(e.pointerId, { x, y });
});
cv.addEventListener('pointermove', e => { const d = drags.get(e.pointerId); if (d) [d.x, d.y] = world(...pos(e)); });
function release(x, y) {
  let n = SIZES[pick][1];
  if (mode === 'train') { // the lesson only accepts the move it is teaching
    const S = STEPS[step];
    if (n !== S.act) { cardNote(`First tap ${SIZES.find(z => z[1] === S.act)[0].toUpperCase()} below`); return false; }
    if (Math.hypot(x - S.spot[0], y - S.spot[1]) > S.spot[2] + 4) { cardNote('Tap inside the yellow circle'); return false; }
    if (G.res[1] < n) G.res[1] = n;
    [x, y] = S.spot;
  }
  if (G.res[1] < n) { say(`You need ${n} soldiers in reserve. You have ${Math.floor(G.res[1])}.`, 1.8); beep(120, 0.15, 'square', 0.05); return false; }
  const ok = GG.place(G, 1, x, y, n); if (!ok) beep(120, 0.15, 'square', 0.05);
  if (ok && mode === 'train') { placed = true; $('cdo').textContent = 'Watch…'; unmark(); }
  return ok;
}
function cardNote(t) { $('cdo').textContent = t; beep(120, 0.12, 'square', 0.05); }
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
  else { cx.lineJoin = 'round'; cx.lineWidth = 3; cx.strokeStyle = 'rgba(8,6,3,.8)'; cx.strokeText(t, x, y + size * 0.08); }
  cx.fillStyle = col; cx.fillText(t, x, y + size * 0.08);
}
const stoneR = n => (2.3 + 0.55 * Math.sqrt(n)) * view.k;
function rough(x, y, r, seed, j = 0.14) { // an unsteady, hand-dug outline
  cx.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, q = r * (1 - j / 2 + j * hash(seed * 31 + i)); cx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } cx.closePath();
}
function sandbags(x, y, r, seed, col, frac) {
  const n = Math.max(7, Math.round(r * TAU / 9)), show = Math.round(n * frac);
  for (let i = 0; i < show; i++) {
    const a = i / n * TAU - TAU / 4 + (hash(seed + i) - 0.5) * 0.12, q = r + (hash(seed * 7 + i) - 0.5) * 1.6;
    cx.save(); cx.translate(x + Math.cos(a) * q, y + Math.sin(a) * q); cx.rotate(a + TAU / 4);
    const w = r * TAU / n * 0.92, h = Math.max(4, r * 0.3);
    cx.fillStyle = 'rgba(8,6,3,.85)'; cx.beginPath(); cx.ellipse(0, 0.8, w / 2 + 1, h / 2 + 1, 0, 0, TAU); cx.fill();
    cx.fillStyle = col; cx.beginPath(); cx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); cx.fill();
    cx.fillStyle = 'rgba(255,240,200,.2)'; cx.fillRect(-w * 0.25, -h * 0.3, w * 0.45, 1); cx.restore();
  }
}
function camp(s) {
  const x = X(s.x), y = Y(s.y);
  let r = stoneR(s.n) * (1 + s.flash * 0.2), size = Math.max(14, Math.min(24, r * 1.25));
  if (!s.dorm) s.since = 0;
  if (s.dorm) { // pinned camps are drawn small and quiet so the live ones stand out
    s.since = s.since || now; const fresh = mode === 'train' || now - s.since < 4; r *= 0.8; size *= 0.85;
    rough(x, y, r, s.id); cx.fillStyle = 'rgba(14,12,8,.9)'; cx.fill();
    sandbags(x, y, r, s.id, '#55503f', 0.6);
    cx.setLineDash([4, 4]); cx.lineDashOffset = now * 6; cx.lineWidth = 2; cx.strokeStyle = COL[s.owner]; disc(x, y, r + 4); cx.stroke(); cx.setLineDash([]);
    label(Math.ceil(s.n), x, y, size, LIT[s.owner]);
    if (fresh) label('PINNED', x, y + r + 10, 12, WARN);
    return;
  }
  cx.fillStyle = 'rgba(6,4,2,.5)'; rough(x + 2, y + 4, r + 3, s.id, 0.2); cx.fill();
  rough(x, y, r, s.id); cx.fillStyle = s.root ? 'rgba(20,16,10,.85)' : DEEP[s.owner]; cx.fill();
  if (!s.root) { rough(x, y, r * 0.68, s.id + 3, 0.25); cx.fillStyle = COL[s.owner]; cx.globalAlpha = 0.6; cx.fill(); cx.globalAlpha = 1; }
  sandbags(x, y, r, s.id, COL[s.owner], s.root ? 1 - s.root / GG.ROOT : 1);
  label(Math.ceil(s.n), x, y, size, s.root ? LIT[s.owner] : '#fff6e0');
}
function crate(p) {
  const x = X(p.x), y = Y(p.y), r = 6.4 * view.k;
  cx.fillStyle = 'rgba(6,4,2,.55)'; cx.fillRect(x - r + 2, y - r + 4, r * 2, r * 2);
  cx.fillStyle = p.owner ? DEEP[p.owner] : '#4a4128'; cx.fillRect(x - r, y - r, r * 2, r * 2);
  cx.strokeStyle = p.owner ? COL[p.owner] : '#a8976a'; cx.lineWidth = 2.5; cx.strokeRect(x - r, y - r, r * 2, r * 2);
  cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x - r, y - r); cx.lineTo(x + r, y + r); cx.moveTo(x + r, y - r); cx.lineTo(x - r, y + r); cx.stroke();
  if (p.seal > 0) { cx.lineWidth = 3.5; cx.strokeStyle = BONE; arc(x, y, r * 1.6, p.seal / GG.T.seal); }
}
function draw(dt) {
  const k = view.k; cx.clearRect(0, 0, view.w, view.h); drawLand(dt);
  for (const p of G.points) crate(p);
  // where soldiers are heading: visible to both sides, so they can be answered
  for (const q of G.swarms) {
    const x = X(q.tx), y = Y(q.ty), f = Math.min(1, q.t / q.dur), r = stoneR(q.n) + 6;
    cx.strokeStyle = COL[q.owner]; cx.lineWidth = 2; cx.setLineDash([6, 6]); cx.lineDashOffset = -now * 24;
    cx.beginPath(); cx.moveTo(X(q.x0), Y(q.y0)); cx.lineTo(x, y); cx.stroke(); cx.setLineDash([]);
    cx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; cx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); cx.lineTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3); } cx.stroke();
    cx.lineWidth = 3; arc(x, y, r, f);
  }
  for (const s of G.stones) { s.flash = Math.max(0, s.flash - dt * 2.5); if (!(mode === 'train' && s.dorm)) camp(s); }
  if (mode === 'train') for (const s of G.stones) if (s.dorm) camp(s);
  for (const p of G.points) label('DEPOT', X(p.x), Y(p.y) - 6.4 * k - 9, 12, BONE);
  // soldiers on the march, in a loose column, kicking up dust
  for (const q of G.swarms) {
    const f = Math.min(1, q.t / q.dur), ax = X(q.x0), ay = Y(q.y0), bx = X(q.tx), by = Y(q.ty), L = Math.hypot(bx - ax, by - ay) || 1;
    const hx = (bx - ax) / L, hy = (by - ay) / L, x = ax + (bx - ax) * f, y = ay + (by - ay) * f, n = Math.min(40, q.n), sp = Math.max(4.6, k * 1.35), cols = Math.max(1, Math.ceil(Math.sqrt(n * 0.5)));
    cx.fillStyle = 'rgba(190,170,120,.13)'; for (let i = 0; i < 6; i++) { disc(x - hx * (10 + i * 9) + (hash(q.id + i) - 0.5) * 8, y - hy * (10 + i * 9) + (hash(q.id * 3 + i) - 0.5) * 8, 3 + i * 1.4); cx.fill(); }
    for (let i = 0; i < n; i++) {
      const row = i / cols | 0, inRow = Math.min(cols, n - row * cols), c = i % cols - (inRow - 1) / 2, back = row * sp * 1.1 + (hash(q.id + i * 5) - 0.5) * sp;
      const w = Math.sin(now * 11 + i * 2.1 + q.id) * 1.1 + (hash(q.id * 7 + i) - 0.5) * 3, sx = x - hx * back - hy * (c * sp + w), sy = y - hy * back + hx * (c * sp + w);
      cx.fillStyle = 'rgba(8,6,3,.85)'; disc(sx + 1, sy + 1.5, sp * 0.45); cx.fill(); cx.fillStyle = LIT[q.owner]; disc(sx, sy, sp * 0.4); cx.fill();
    }
  }
  for (const d of drags.values()) preview(d.x, d.y, SIZES[pick][1], G.res[1] >= SIZES[pick][1]);
  if (finger && finger.aim) preview(finger.wx, finger.wy, finger.n, true);
  fx = fx.filter(e => now - e.t < e.d);
  for (const e of fx) {
    if (now < e.t) continue;
    const f = (now - e.t) / e.d, x = X(e.x), y = Y(e.y);
    if (e.k === 'bit') { const z = 1 - (1 - f) ** 2; cx.globalAlpha = 1 - f * f; cx.fillStyle = e.col; cx.fillRect(x + e.vx * z * k, y + e.vy * z * k, e.s, e.s); }
    if (e.k === 'smoke') { cx.globalAlpha = 0.34 * (1 - f); cx.fillStyle = '#8d8673'; disc(x, y - f * 5 * k, e.r * k * (0.6 + f * 1.4)); cx.fill(); }
    if (e.k === 'flash') { cx.globalAlpha = 1 - f; cx.fillStyle = '#ffe9a8'; rough(x, y, (5 + f * 8) * k, e.t * 97 | 0, 0.9); cx.fill(); }
    if (e.k === 'ring') { cx.globalAlpha = 1 - f; cx.lineWidth = 2.5; cx.strokeStyle = LIT[e.col]; disc(x, y, (4 + f * 11) * k); cx.stroke(); }
    if (e.k === 'text') { cx.globalAlpha = Math.min(1, (1 - f) * 3); label(e.text, x, y - 30 - f * 14, 16, e.col, true); }
    cx.globalAlpha = 1;
  }
  if (step >= 0 && !paused) spotlight();
  if (finger) { const x = X(finger.wx), y = Y(finger.wy); cx.globalAlpha = finger.a; disc(x, y, 21); cx.fillStyle = 'rgba(255,255,255,.28)'; cx.fill(); cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; cx.stroke(); cx.globalAlpha = 1; }
}
function spotlight() { // dim everything except what the tutorial is talking about
  const S = STEPS[step]; if (!S.spot || stepDone || placed) return;
  const x = X(S.spot[0]), y = Y(S.spot[1]), r = S.spot[2] * view.k;
  cx.beginPath(); cx.rect(view.ox, view.oy, GG.W * view.k, GG.H * view.k); cx.arc(x, y, r, 0, TAU, true); cx.fillStyle = 'rgba(0,0,0,.3)'; cx.fill();
  cx.strokeStyle = WARN; cx.lineWidth = 3; cx.setLineDash([9, 7]); cx.lineDashOffset = -now * 18; disc(x, y, r); cx.stroke(); cx.setLineDash([]);
  if (S.act && !drags.size) { const a = y - r - 8 - Math.abs(Math.sin(now * 3.5)) * 10; cx.fillStyle = WARN; cx.beginPath(); cx.moveTo(x, a); cx.lineTo(x - 9, a - 13); cx.lineTo(x + 9, a - 13); cx.closePath(); cx.fill(); }
}
// What letting go here would do.
function preview(wx, wy, n, afford) {
  if (!inBoard(wx, wy)) return;
  wx = Math.max(3, Math.min(GG.W - 3, wx)); wy = Math.max(3, Math.min(GG.H - 3, wy));
  const o = GG.outcome(G, G.stones, 1, wx, wy, n), tx = o.s ? o.s.x : wx, ty = o.s ? o.s.y : wy, x = X(tx), y = Y(ty);
  const size = o.kind === 'feed' ? Math.min(GG.MAXN, o.s.n + n) : n;
  cx.setLineDash([3, 7]); cx.lineWidth = 2.5; cx.strokeStyle = 'rgba(255,244,214,.9)'; disc(x, y, GG.radius(size) * view.k); cx.stroke(); cx.setLineDash([]);
  if (o.kind !== 'attack') { rough(x, y, stoneR(size), 5); cx.fillStyle = 'rgba(255,195,122,.45)'; cx.fill(); }
  let txt, sealed = o.kind === 'attack' && GG.sealedPoint(G, tx, ty);
  const own = GG.thickness(G.stones, 1, tx, ty, o.s) + GG.force(size), foe = GG.thickness(G.stones, 2, tx, ty);
  if (!afford) txt = `Need ${n} in reserve`;
  else if (sealed) txt = 'Sealed';
  else if (o.kind === 'attack') {
    txt = o.wins ? `Captures the ${Math.ceil(o.s.n)}` : `${n} vs ${Math.ceil(o.s.n)}: need ${o.need}`;
    const b = Math.round((o.att / o.def - 1) * 100); if (b) txt += b > 0 ? ` (+${b}% support)` : ` (${b}% enemy support)`;
  } else if (foe > own * 1.08) txt = 'Would be pinned here';
  else txt = o.kind === 'feed' ? `Reinforce to ${Math.floor(size)}` : 'New camp';
  label(txt, x, Math.max(view.oy + 12, y - 62), 17, BONE, true);
}

// ---------- loop
const DT = 1 / 30;
function tick(dt) {
  now += dt;
  if (!paused && !ending) {
    const still = mode === 'train' && frozen();
    for (acc += dt; acc >= DT && !G.over; acc -= DT) if (!still) { for (const a of AIs) GG.think(G, a); GG.step(G, DT); }
    events();
    if (now > paintAt && !window.GGNoDraw) { paintAt = now + 0.12; repaint(); }
    if (mode === 'train' && STEPS[step].act && placed) {
      if (!stepDone && STEPS[step].done()) { stepDone = now; chord([330, 392, 494]); }
      else if (stepDone && now - stepDone > 0.9) tutorial(step + 1);
    }
    if (G.over && !ending) { ending = now; hush(); repaint(); if (mode === 'play') chord(G.over === 1 ? [262, 330, 392, 523] : [262, 220, 175, 131], 0.14); }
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
  show(); const D = 0.55; let hx = 50, hy = 146;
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
window.GGView = { X, Y, get G() { return G; }, get step() { return step; } };
menuUI(); attract(); requestAnimationFrame(loop);
})();
