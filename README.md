# House & Hammer — Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/FunLab-Kent/house-and-hammer-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/FunLab-Kent/house-and-hammer-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Built for the [make.fun "Make the best curling game" bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

A complete curling duel in the browser: you (Amber) against an AI skip
(Crimson) that searches real simulated shots — draws, guards, take-outs,
freezes, peels and raises — instead of rolling dice.

![cover](screenshots/1-cover.jpg)

## Play

Open `game/index.html` in a desktop browser. No build step, no libraries,
no network requests: `game/index.html` and its ES modules are the whole game.

- **Aim** with the mouse; amber dots simulate the stone's curl and first contact.
- **Throw**: hold mouse (or Space) to charge power, release to deliver.
  The white tick on the power bar is draw weight.
- **Spin**: `Q` curls left, `E` curls right; the break grows as the stone slows.
- **Sweep**: hold mouse / Space while the stone slides. Sweeping makes it run
  farther and straighter, and drains stamina.
- Arrow keys fine-tune aim and power. `Z` house zoom, `F` fast-forward,
  `P` pause, `H` help, `M` mute, `R` restart.

## Rules implemented

Eight stones per team per end, alternating throws, hammer to the team that
did not score (blank ends keep it), closest-team scoring, five-rock free
guard zone with guard restoration, hog-line and back-line removal, selectable
2/4/6/8 ends and three AI levels (Club / Pro / Champion).

## Structure

- `game/src/config.js` — sheet geometry and tuning
- `game/src/physics.js` — friction, curl, collisions, sweeping (pure, testable)
- `game/src/rules.js` — scoring, hog line, free guard zone, hammer
- `game/src/ai.js` — candidate-shot search over the real physics
- `game/src/render.js` — ice, stones, brush trail, HUD, house camera, menus
- `game/src/input.js`, `game/src/audio.js` — input state; synthesized WebAudio
- `game/src/main.js` — match state machine
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`

Sound is fully synthesized (sliding granite, stone clicks, brush swishes);
art is drawn on canvas. Original name, art and sounds; MIT licensed.
