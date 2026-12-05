# LANTERN DRIFT — a survey expedition

[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![make.fun rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/mamad665/makefun-space-exploration-20261204/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![make.fun reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/mamad665/makefun-space-exploration-20261204/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

You are the survey ship **ISV Lantern**, alone in the Kestrel Reach with a
40-sol charter: map all **seven planets** (scan + survey) and recover
**three relics** — the Vesper black box, the Umbral obelisk shard and the
Auric heart-crystal. Fuel and hull are finite, far worlds pay more per
sample, and every route is a wager against the gauges.

## How to play

- **W / ↑** thrust · **A D / ← →** turn · **S / ↓** retro brake. The Lantern
  drifts: a burn keeps paying out, so plan your braking.
- **Click** a planet or station to plot a course. The COURSE panel shows the
  distance, the estimated fuel to reach it, and the margin left to dock
  afterwards — red means the route strands you.
- Slow down inside a body's orbit ring and press **E**:
  - **Scan** reveals richness, hazard and the world's character.
  - **Survey** (0.4 sol) fills the hold with samples; far worlds pay more.
  - **Harvest volatiles** for free fuel, with a hazard roll.
  - At stations: refuel, repair, sell samples, and take **contracts**
    (chart a world, deliver samples, recover a relic, answer the distress
    beacon, photograph the Halcyon ring).
- Watch for solar flares (dock to ride them out), asteroid belts, drifting
  caches and mystery signals. Stranded with 25 scrip? Press **T** for a
  rescue tow.
- Score = scrip + cargo value + 25 per mapped world + 60 per relic − 2 per sol.

## Run it

Static files, no build step, no network:

```sh
node serve.ts          # then open http://localhost:8080
```

Hand-in (copies `game/` + `screenshots/` to the output dir and writes the
judge's `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged deterministically with `?shot=cover|dock|deep|end&seed=N`:
an autopilot flies the real thrust/drift rules and works the real panels, so
every frame is a moment a genuine expedition could produce.

## Structure

- `game/src/config.js` — tuning, palette, planet kinds
- `game/src/galaxy.js` — the Kestrel Reach: planets, stations, belts
- `game/src/ship.js` — thrust, drift, gravity, collisions
- `game/src/actions.js` — scan, survey, harvest, dock trades, rescue
- `game/src/contracts.js` — contracts, discoveries, log, scoring
- `game/src/render.js` — canvas world: planets, stations, the Lantern
- `game/src/hud.js` — gauges, course plotter, log, minimap, panels
- `game/src/input.js` / `audio.js` / `main.js` / `shots.js` — controls, synth
  sound, state machine, screenshot staging

MIT licensed. Built for the make.fun bounty "Make the best space exploration game".
