# Aurora Sheet — Curling under the Northern Lights

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/azna110/curling-617/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/azna110/curling-617/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

An original curling game on an outdoor night sheet under the aurora.
Ember (you) vs Frost (a planning AI skip): 6 ends, 8 stones each, hammer
to the team that did not score, blank ends keep the hammer, and a tied
match goes to an extra end.

## How to play

- **Aim** the skip's broom with the mouse (arrow keys nudge it).
- **Hold** mouse or Space to charge the weight — guard, draw, hit and
  peel markers sit on the meter — and **release** to deliver.
- **Q / E** sets the in-turn or out-turn; the stone curls late in the
  slide, as it slows, exactly where a draw bends around a guard.
- **Hold while it slides to sweep**: the brush trail holds the line
  straighter and stretches the slide. Sweepers work either side of the
  stone, and the swept ice shines behind it.
- **1 / 2 / 3** call guard, draw or take-out weight. **F** fast-forwards,
  **M** mutes, **P** pauses.

Real curling rules are in: stones short of the far hog line are hogged
out, guards in the free-guard zone are protected for the first five
stones, only stones in the house count, and the counting stones wear a
gold ring. The Frost skip plans every delivery by simulating draws,
guards, freezes, hit-and-rolls and peels, then scoring the house each
one leaves — pick Club, Pro or Aurora ice-reading at the start.

The scoreboard always shows the end, the hammer, both scores, stones
left to throw, and a whole-sheet minimap with the camera's view marked.

## Run it

Static files, no build step, no network: serve `game/` with any static
server, or from this repository:

```sh
node serve.ts   # http://localhost:8080
```

Hand-in (copies `game/` and `screenshots/` to the output and writes the
dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html`, `game/style.css` — page shell
- `game/src/config.js` — sheet geometry, teams, weights, tuning
- `game/src/physics.js` — friction, curl, sweeping, collisions, scoring
- `game/src/ai.js` — the Frost skip's shot planner
- `game/src/render.js` — aurora rink, house, brush trails, scoreboard
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — procedural rumble, clacks, brush and pad
- `game/src/main.js` — match flow: ends, hammer, free-guard rule
- `main.ts` — hand-in; `vendor/makefun-game.ts` is the kit library
- `screenshots/` — renders of the game itself

MIT licensed. All art, names and sounds are original and procedural.
