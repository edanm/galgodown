# Galgodown

A fast real-time territory game for iPhone. `index.html` is the whole game, video included: host it anywhere.

## Rules
1. **Send** (Galcon): stars train soldiers. Drag to send a share along the lines. Launches can't be recalled. Linked friendly stars defend each other.
2. **Air** (Go): a linked group breathes if it touches an empty star or its own gate. A group with no air for 5 seconds is captured whole.
3. **Gate** (Battle Room): hold all three stars linked to the enemy gate to open it, then capture it to win. On time-out the larger territory wins.

## Deploy
Put `index.html` in a GitHub repository, then Settings > Pages > Deploy from a branch.

## Develop
- `src/sim.js` rules and AI (no DOM), `src/ui.js` drawing, input and lessons, `src/index.html` markup and styles
- `node tools/build.mjs` rebuilds `index.html`
- `tools/tune.sh [games]` plays AI-vs-AI matches on every board size and prints balance figures
- `node tools/record.mjs scan 1 30` finds a good match, `node tools/record.mjs <seed> <workdir>` films it (macOS with Chrome and clang)
