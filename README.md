[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Mardanyxyz/space-exploration-game-20261204/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Mardanyxyz/space-exploration-game-20261204/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# VOIDLIGHT SURVEY — a space exploration game

Pilot a survey ship across a living star system for the make.fun **best-space-exploration-game-20261204-1200** bounty ("Make the best space exploration game"). It runs offline in a desktop browser from static files — no network, no libraries, no build step.

See the bounty: https://make.fun/bounty/best-space-exploration-game-20261204-1200

**The mission:** survey all 5 planets — Thale, Karg, Vey, Ostra and Mire — and collect 100 resource units (Ferrite, Ice, Xenocrystal, Relic) to complete the survey. Fly close to a planet and press E to scan it, then E again to land the rover and drive over resource nodes. Dock at the derelict station to refuel, steer clear of the asteroid belt and the star, and investigate the anomaly broadcasting prime numbers. Every discovery is written to the mission log.

**The game:** top-down star-system map with inertia thrust and click-to-autopilot, a surface rover view per planet, fuel and hull management, title / pause / game-over / victory screens, and a fully deterministic seeded world (same seed, same system — `?seed=N`, default 1).

## Run it

- Open `game/index.html` in desktop Chrome, or
- run `node serve.ts` and open http://localhost:8080/

## How to play

| Key | Action |
| --- | --- |
| W A S D / arrows | Thrust (ship) / drive (rover) |
| Mouse click | Set a nav target — the autopilot flies there |
| E | Scan a nearby planet / land the rover / launch back to orbit |
| P | Pause |
| R | Restart after game over or victory |
| Space / click | Start from the title screen |

## Screenshots

The four scenes in `screenshots/` are staged by `game/src/shots.js` (`?shot=orbit|surface|mining|log&seed=1`): the title screen over the star map, the rover on Thale's surface, mid-flight resource collection with the HUD, and the mission log with a dozen discoveries.

## Layout

- `game/index.html` — the page, canvas only
- `game/src/config.js` — tuning, planets, palette
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/world.js` — rules and state: ship, planets, belt, station, anomaly, rover
- `game/src/render.js` — all drawing, procedural canvas art
- `game/src/input.js` — keyboard and pointer input
- `game/src/shots.js` — the four screenshot scenes
- `game/src/main.js` — boot, fixed-step loop, screens
- `main.ts` — the make.fun hand-in program (kit starter, unchanged)
- `vendor/makefun-game.ts` — the make.fun dossier library (kit, unchanged)
