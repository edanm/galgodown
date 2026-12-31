# Galgodown

A fast real-time territory game for iPhone, inspired by Galcon and Go. `index.html` is the whole game: host it anywhere.

## Rules
1. **Win** by holding more ground when time runs out, or by taking every enemy camp.
2. **Arrows show growth.** Every camp has one ▲, plus one for being alone (no linked neighbour) and one for being in the enemy's half.
3. **Drag from your camps.** To empty ground builds a camp (costs 5), to your own reinforces, to any other attacks. Fights are one for one.
4. **Extras**, switched per map: supply links (default on), factories (on), rocks (on), bunkers (off).

## Map codes
Six characters: which extras are on, then the seed. Enter one in the menu, or open `?map=CODE`.

## Adding an extra
Add its name to `EXTRAS` and `DEFAULTS` in `src/sim.js`, build it in `makeMap`, and filter it out in `newGame` when it is off. Up to four fit in the current code format.

## Design notes
- The trade-off: far and forward camps grow faster but have no help and are near the enemy.
- AI levels hold off attacking camps in your half for an opening period (`calm` in `LEVELS`), longer on easier levels.
- Every number lives at the top of `src/sim.js` (`T` and `LEVELS`).
- Tag `v0.1` is the version before links, rocks and prizes.

## Deploy
Put `index.html` in a GitHub repository, then Settings > Pages > Deploy from a branch.

## Develop
- `src/sim.js` rules and AI (no DOM), `src/ui.js` drawing, input and lessons, `src/index.html` markup and styles
- `node tools/build.mjs` rebuilds `index.html`
- `tools/tune.sh [games]` plays AI-vs-AI matches on every board size and prints balance figures
