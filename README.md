# best-flight-game

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/muse-soap/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/muse-soap/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

# Skyline Courier

An original pseudo-3D flight game in vanilla JavaScript and Canvas 2D — no
libraries, no build step, no network. You fly the valley mail run: take off
from the home strip, thread eight glowing rings over the river, the town,
the fields and the foothills, and mind your fuel, your clock and your stall
speed doing it.

## Play it

```
node serve.ts          # serves game/ at http://localhost:8123
```

Open the page in a desktop browser. Arrows or mouse steer, W/S or the
mouse wheel works the throttle, C swaps cockpit and chase views, P pauses,
R restarts.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `game/index.html` — the page; everything it loads lives under `game/`.
- `game/src/` — the game itself, one job per file:
  - `main.js` boot, the fixed-step loop, screens
  - `world.js` the seeded valley: terrain, river, town, runway, ring course
  - `physics.js` the flight model: thrust, stall, turns, rings, endings
  - `render.js` voxel-space terrain, rings, buildings, the chase-view plane
  - `cockpit.js` the instrument panel and its lit gauges
  - `hud.js` the data strip, ring marker, title and results screens
  - `input.js` keyboard and mouse
  - `audio.js` synthesised engine, wind and chimes (WebAudio, no files)
  - `random.js` the seeded PRNG and value noise the valley is built from
  - `shots.js` the staged scenes behind `?shot=` used for the screenshots
  - `config.js` every shared constant
- `screenshots/` — four real renders of the game, staged via `shots.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

MIT licensed (see `LICENSE`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=2vc4mqy2&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
