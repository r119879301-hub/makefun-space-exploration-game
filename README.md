# makefun-space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/r119879301-hub/makefun-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/r119879301-hub/makefun-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

STARLIGHT SURVEY — a complete original space exploration game. Pilot the survey ship *Kestrel* across the Veridian Reach (2400×1800 star map): fly to 7 sites — Virelia Prime, Verdant, Theros, Zephyria, Glaciem, Cinder and the Meridian Derelict — scan (Space) to reveal uncharted worlds, hold E to survey each one, collect fuel cells, dodge drifting asteroids, and refuel at Haven Station by trading minerals for fuel. Win by charting all 7 systems; lose if fuel or hull runs out. Includes a title screen, HUD (fuel/hull bars, minerals, data, systems charted, score, mission clock), a discovery log, a minimap, click-a-planet waypoints, pause, mute, and WebAudio synth sounds. All art is drawn in Canvas; no external assets.

## Run it

```sh
npx serve game
```

Then open http://localhost:3000 in desktop Chrome.

## Controls

WASD / arrow keys thrust · Space scan pulse · hold E survey · click a planet = waypoint · P pause · M mute.

## Layout

- `game/index.html` + `game/src/` ES modules, one job each: `config.js` (tuning, palette, 7 sites), `random.js` (seeded RNG), `input.js` (keyboard + pointer + waypoint), `audio.js` (WebAudio synth), `world.js` (physics, survey, scan, refuel, collisions, log, win/lose), `render.js` (camera, parallax starfield, planets, HUD, log, minimap, panels), `shots.js` (deterministic `?shot=` scenes + autopilot), `main.js` (boot, fixed-step loop, screens)
- `main.ts` — builds the submission dossier (`dossier.json`) from `game/` and `screenshots/`
- `screenshots/` — 4 real renders of the game's own code
- `vendor/makefun-game.ts` — the kit's copy, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
