# Galgodown

A fast real-time territory game for iPhone, inspired by Galcon and Go. `index.html` is the whole game: host it anywhere.

## Rules
1. **Ground grows soldiers.** Each camp owns the ground nearest to it and grows as fast as that ground is big.
2. **Drag from your camps.** To empty ground builds a camp (costs 5), to your own reinforces, to the enemy attacks.
3. **Capture by numbers.** Defenders are dug in: attackers need half again as many.
4. **Win** by holding more ground when time runs out, or by taking every enemy camp.

## Design notes
- The trade-off: spreading grows your army faster, and every soldier sent leaves a camp weaker.
- AI-vs-AI checks: never expanding, never attacking, emptying camps and hoarding all lose.
- Every number lives at the top of `src/sim.js` (`T` and `LEVELS`).

## Deploy
Put `index.html` in a GitHub repository, then Settings > Pages > Deploy from a branch.

## Develop
- `src/sim.js` rules and AI (no DOM), `src/ui.js` drawing, input and lessons, `src/index.html` markup and styles
- `node tools/build.mjs` rebuilds `index.html`
- `tools/tune.sh [games]` plays AI-vs-AI matches on every board size and prints balance figures
