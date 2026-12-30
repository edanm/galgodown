# Galgodown

A fast real-time territory game for iPhone, inspired by Galcon and Go. `index.html` is the whole game: host it anywhere.

## Rules
1. **Win** by holding more ground when time runs out, or by taking every enemy camp.
2. **Ground grows soldiers.** Each camp owns the ground nearest to it; brighter ground grows faster.
3. **Drag from your camps.** To empty ground builds a camp (costs 5), to your own reinforces, to any other attacks. Fights are one for one.
4. **Supply links.** Nearby camps send half their soldiers to help each other. An enemy camp on the line cuts it.
5. **Each map is new:** rocks to march around, factories that grow soldiers faster, bunkers with walls.

## Design notes
- The trade-offs: spreading grows more but leaves camps unsupported; sending soldiers leaves a camp weak.
- AI-vs-AI checks: spreading too fast, ignoring prizes and never attacking all lose.
- Every number lives at the top of `src/sim.js` (`T` and `LEVELS`).
- Tag `v0.1` is the version before links, rocks and prizes.

## Deploy
Put `index.html` in a GitHub repository, then Settings > Pages > Deploy from a branch.

## Develop
- `src/sim.js` rules and AI (no DOM), `src/ui.js` drawing, input and lessons, `src/index.html` markup and styles
- `node tools/build.mjs` rebuilds `index.html`
- `tools/tune.sh [games]` plays AI-vs-AI matches on every board size and prints balance figures
