# Galgodown

A fast real-time territory game for iPhone, inspired by Galcon and Go. `index.html` is the whole game: host it anywhere.

## Rules
1. **Capture the enemy HQ** to win. If time runs out, the bigger army wins.
2. **Bigger circles grow faster.** The farther a camp is from your HQ, the bigger it is.
3. **Drag from your camps.** To empty ground builds a camp (costs 5), to your own reinforces, to any other attacks. Fights are one for one; an HQ has walls worth 50.
4. **Extras**, switched per map: rocks (on), factories (on), bunkers (off).

## Map codes
Six characters: which extras are on, then the seed. Enter one in the menu, or open `?map=CODE`.

## Adding an extra
Add its name to `EXTRAS` and `DEFAULTS` in `src/sim.js`, build it in `makeMap`, and filter it out in `newGame` when it is off. Up to four fit in the current code format.

## Design notes
- The trade-off: far camps grow faster but are far from help, and every soldier sent leaves a camp weaker.
- Every number lives at the top of `src/sim.js` (`T` and `LEVELS`).
- Tags: `v0.1` before links and extras; `v0.2` with arrows and supply links, before this simplification.

## Deploy
Put `index.html` in a GitHub repository, then Settings > Pages > Deploy from a branch.

## Develop
- `src/sim.js` rules and AI (no DOM), `src/ui.js` drawing, input and lessons, `src/index.html` markup and styles
- `node tools/build.mjs` rebuilds `index.html`
- `tools/tune.sh [games]` plays AI-vs-AI matches on every board size and prints balance figures
