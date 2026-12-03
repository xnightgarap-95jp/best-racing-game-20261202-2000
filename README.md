# Emberline GP — Cinder Loop Circuit

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/xnightgarap-95jp/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/xnightgarap-95jp/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original top-down racing game for the [best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000): race Ember around the Cinder Loop — a long start straight, a fast sweeper, a tight hairpin and an S through the top of the circuit — for 3 laps against 7 rivals who each drive their own line.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **W / ↑** throttle, **S / ↓** brake and reverse, **A / D** or **← / →** steer (hold the mouse down to steer toward the pointer), **Space** brake, **P** pause, **R** restart, **M** mute.
- The lights go 3-2-1-GO. Brake early for the hairpin: a hard steer at speed breaks the rear loose into a drift — faster through the corner, slower everywhere else. Off the asphalt the car bogs down; the tyre stacks at the edge scrape speed off.
- HUD: lap counter, position out of 8, race time, best and last lap, a speed readout in km/h, and a live minimap of the Cinder Loop.

## How it is built

Stdlib-only, no libraries and no network request at run time. The game is plain static files under `game/`; `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the kit's vendored library.

| File | Job |
| --- | --- |
| `game/index.html` | The page and the canvas |
| `game/src/config.js` | Tuning, colours, the circuit's control points, the eight cars |
| `game/src/track.js` | The Cinder Loop spline: samples, curvature, lap distance |
| `game/src/physics.js` | One car's motion: throttle, steering, drift, edges |
| `game/src/ai.js` | The rival drivers and the screenshot autopilot |
| `game/src/race.js` | The grid, laps, positions, times, countdown, particles |
| `game/src/render.js` | Canvas drawing: track, cars, HUD, minimap, screens |
| `game/src/input.js` | Keyboard and mouse |
| `game/src/audio.js` | Synthesised engine and skid sound (WebAudio, no files) |
| `game/src/shots.js` | The deterministic screenshot scenes (`?shot=`) |
| `game/src/main.js` | Boot and the fixed-step loop |
| `main.ts` | The entrypoint: hands the game in |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |

## Screenshots

Four real renders of the game's own code, staged deterministically with `?shot=` and `seed=1` (see `shots.json`): a mid-race fight, the title over the grid, a drift through the hairpin, and the finish.

## License

MIT — see `LICENSE`.
