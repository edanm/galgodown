# Galgodown

A fast real-time territory game for iPhone, inspired by Go, Galcon and Ender's Game. `index.html` is the whole game, video included: host it anywhere.

## Rules
1. **Place** stones anywhere. Soldiers fly from your nearest stone and take three seconds to root. Each stone casts influence; whoever has more of it owns the ground.
2. **Territory pays now.** Ground the enemy can't reach is secure, and trains more soldiers. Edges are cheapest to secure.
3. **Influence pays later.** Attacking or defending near your other stones hits harder.
4. **Nothing dies, it sleeps.** A stone swamped by enemy influence gives nothing but keeps the ground around it unsettled. It wakes if the balance turns.
5. **Vital points** add score and income. A point is sealed for ten seconds after it changes hands, which is the time to make threats elsewhere (the ko).
6. Bigger share of the board at time wins. A crushing lead ends early.

## Design notes
- From Go: territory versus influence and joseki-style trades, *aji* (potential left unused), and ko threats.
- Every number lives at the top of `src/sim.js` (`T` and `LEVELS`).
- Checked with AI-vs-AI matches: removing all attacks loses, and doubling the appetite for attacking loses too.

## Deploy
Put `index.html` in a GitHub repository, then Settings > Pages > Deploy from a branch.

## Develop
- `src/sim.js` rules and AI (no DOM), `src/ui.js` drawing, input and lessons, `src/index.html` markup and styles
- `node tools/build.mjs` rebuilds `index.html`
- `tools/tune.sh [games]` plays AI-vs-AI matches on every board size and prints balance figures
- `node tools/record.mjs scan 1 30` finds a good match, `node tools/record.mjs <seed> <workdir>` films it (macOS with Chrome and clang)
