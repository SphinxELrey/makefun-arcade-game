# starfall-harvest

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000&ref=71s0vnnx)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/SphinxELrey/makefun-arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000&ref=71s0vnnx)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/SphinxELrey/makefun-arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000&ref=71s0vnnx)

Starfall Harvest — a complete original arcade game that plays offline in a desktop browser. You are a little star-sailor in a skiff, sailing the night sky with a golden net. Star shards rain down: catch them to score, chain them into a combo that multiplies your points, and grab the rare golden comets for a big bonus. Meteors rain down too — one hit costs a life. Every 20 catches the wave climbs, the sky falls faster, and the meteors come thicker. Three lives, one net, and a sky full of stars. All art is drawn in code and all sound is synthesised — no assets, no network.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## How to play

- **← → / A D or mouse** — steer the skiff.
- **Catch star shards** (+10 × combo multiplier) and **golden comets** (+50 × multiplier, rare and fast).
- **Dodge meteors** — a hit costs a life and breaks your combo.
- **Catch hearts** (+1 life, up to 5) when they drift down.
- **Combo**: every 5 consecutive catches raises the multiplier, up to ×5. A shard that hits the ground, or a meteor hit, resets it.
- **Wave up** every 20 catches: faster falls, more meteors.
- **Enter / click** — start. **R** — instant restart. **P** — pause. **M** — mute.

## Files

- `game/index.html` — the page shell and the canvas.
- `game/src/config.js` — every tuning number in one place.
- `game/src/random.js` — a seeded RNG so scenes replay exactly.
- `game/src/input.js` — keyboard and mouse input.
- `game/src/sound.js` — WebAudio effects and the night-sky pad.
- `game/src/world.js` — the state: sailor, falling objects, score, combo, waves, lives.
- `game/src/render.js` — all drawing: sky, sailor, objects, HUD, screens.
- `game/src/shots.js` — deterministic staging for the screenshots.
- `game/src/main.js` — the frame loop and the screen flow.
- `main.ts` — the hand-in program: copies game/ and screenshots/ and writes the dossier.
- `serve.ts` — a tiny static server for local play-testing.
