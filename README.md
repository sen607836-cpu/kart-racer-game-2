# Sundae Sprint GP

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/sen607836-cpu/kart-racer-game-2/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/sen607836-cpu/kart-racer-game-2/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A candy-bright kart racer built for make.fun's "Make the best kart racer
game" bounty. Pure static files: no build step, no dependencies, no
network requests, no image or audio assets — every kart, track and sky
is drawn on canvas and every sound is synthesised with WebAudio.

## The race

You start 8th on the grid against Momo, Pip, Baron, Noodle, Waffle,
Sable and Biscuit — seven rivals with their own pace, racing lines,
banana-dodging, overtaking and item timing, plus gentle rubber-banding
so the pack never fully escapes (or fully swallows) you.

- **3 tracks, 3 laps each** — Neon Harbor GP (dusk docks), Cactus Canyon
  (sun-baked sweepers), Aurora Snowcup (icy night under aurora ribbons),
  each with its own curves, hills, decor and palette.
- **Items by position** — item-box rows roll ⚡ Turbo Soda, 🍌 Banana
  Peel, 🐚 Homing Shell or ★ Super Star, weighted so leaders get
  defence and the back of the pack gets comebacks. Shells home in on
  the kart ahead; stars make you untouchable and spin anyone you touch.
- **Boost pads**, off-road slowdown, centrifugal drift in bends,
  kart-vs-kart bumps and spin-outs.
- **3 difficulties** — Sweet, Sprinkle, Full Sundae (rivals outright
  faster than you; items and nerve win it).
- **Full race furniture** — countdown start, live position/lap/time,
  whole-field progress strip, item slot, speedometer, results board
  with medals, personal bests and cup wins in localStorage, pause /
  restart / mute, touch controls, and an attract mode behind the menu.

## Controls

| Input | Action |
| --- | --- |
| ↑ / W | Gas |
| ↓ / S | Brake |
| ← → or A / D | Steer |
| Space / Shift | Use item |
| P / Esc | Pause |
| R | Restart race |
| M | Mute |

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` from any static server. Add `?selftest=1` to
run the built-in test suite (an autopilot races every track on every
difficulty, plus isolated item-mechanics checks).

## Layout

- `game/index.html` — screens and styling
- `game/src/config.js` — tracks, rivals, difficulties, tuning
- `game/src/engine.js` — race simulation: physics, AI, items, laps
- `game/src/render.js` — pseudo-3D road projection, karts, HUD
- `game/src/audio.js` — synthesised engine, wind and event sounds
- `game/src/main.js` — input, screens, main loop, self-test
- `main.ts` — hands the game in: copies `game/` + `screenshots/` out and
  writes `dossier.json` with the vendored make.fun library

MIT licensed.
