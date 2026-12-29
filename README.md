# Galgodown

A fast real-time territory game for iPhone, inspired by Go, Galcon and Ender's Game. `index.html` is the whole game, video included: host it anywhere.

## Rules
1. **Win** by controlling more of the field than the enemy when the clock runs out. A crushing lead ends it early.
2. **Camps.** Touch the field to send soldiers there. They march from your nearest camp and take three seconds to dig in.
3. **Territory.** Each camp pushes control outward; the stronger side owns the spot. Ground the enemy can't reach is secure and speeds up reinforcements.
4. **Attack** by deploying onto an enemy camp. Friendly camps nearby give support, to attack and defence.
5. **Pinned.** A camp swamped by enemy control holds nothing, but isn't destroyed. It fights again if the balance turns.
6. **Supply depots** add score and income, and are sealed for ten seconds after changing hands.

The in-game tutorial teaches these one at a time. In the code, camps are `stones`, pinned is `dorm` and depots are `points`.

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
