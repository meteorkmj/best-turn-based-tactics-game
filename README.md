# Emberfall — Banner of the Ashen Vale

An original turn-based tactics campaign that runs offline in a desktop browser
from static files. No build step, no network requests, no external assets:
all art is drawn on canvas and all sound is synthesised with WebAudio.

## Play

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` directly in Chrome.

Lead six named heroes (knight, lancer, archer, pyromancer, cleric, rogue)
through five hand-drawn 12×9 battlefields against the warlord Varg.
Units act one at a time in speed order — the turn-order bar shows who is next.
Blue tiles are movement, red tiles attack range, green healing range; every
attack shows a full forecast (damage, hit %, crit %, splash, counterattack)
before you commit. Terrain matters: emberwood gives cover, highlands extend
bow and spell range, forts heal, rivers and peaks block movement. Objectives
vary per map: rout, seize the fort, survive, and slay the boss. Heroes earn
XP, level up, and keep their levels across the campaign (localStorage).
Three difficulties, star ratings, a danger-zone overlay, full keyboard play
(arrows/WASD + Enter/Space) and mouse play.

## Layout

- `game/index.html` — page, HUD, overlays (title / campaign / help / results)
- `game/src/data.js` — terrain, unit classes, heroes, the five maps
- `game/src/engine.js` — turn order, Dijkstra movement, combat maths, enemy AI
- `game/src/art.js` — canvas terrain, unit figures, highlights, effects
- `game/src/audio.js` — WebAudio music pad and sound effects
- `game/src/main.js` — input, turn flow, animation, campaign progress
- `screenshots/` — four real renders (`?shot=battle|mage|campaign|boss`)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to
  `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed (see `LICENSE`).

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/meteorkmj/best-turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/meteorkmj/best-turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
