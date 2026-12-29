# Galgodown

A fast real-time territory game for iPhone, inspired by Go, Galcon and Ender's Game. `index.html` is the whole game, video included: host it anywhere.

## Rules
1. **Send squads.** Tap the field. A squad marches there, builds a camp, and the ground around it turns your colour. You hold up to four squads; they come back over time.
2. **Make camps bigger.** Tap your own camp (up to three stripes).
3. **Surround to destroy.** When the other side presses harder on a camp than its own side does, a 5 second count starts. At zero the camp is destroyed, unless it gets help.
4. **Win on ground.** Whoever covers more of the field when time runs out wins.

## Design notes
- From Go: claiming ground versus fighting for it, capture by surrounding, and threats that must be answered (the countdown).
- Earlier versions had sleeping stones, supply depots and three squad sizes. They were cut because the rules were too hard to follow.
- Every number lives at the top of `src/sim.js` (`T`, `POWER` and `LEVELS`).

## Deploy
Put `index.html` in a GitHub repository, then Settings > Pages > Deploy from a branch.

## Develop
- `src/sim.js` rules and AI (no DOM), `src/ui.js` drawing, input and lessons, `src/index.html` markup and styles
- `node tools/build.mjs` rebuilds `index.html`
- `tools/tune.sh [games]` plays AI-vs-AI matches on every board size and prints balance figures
- `node tools/record.mjs scan 1 30` finds a good match, `node tools/record.mjs <seed> <workdir>` films it (macOS with Chrome and clang)
