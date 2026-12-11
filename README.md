# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ArwaniSuhud/mountain-roguelike-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ArwaniSuhud/mountain-roguelike-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser roguelike drawn in ASCII, built for the
[make.fun bounty](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890). One adventurer (`@`)
crosses a seeded mountain pass of nine connected regions, one keyboard turn
at a time. Each seed sets exactly one quest — recover a relic, break a curse,
or drive out a beast. A true clue (carved on a cairn) points the way, the gear
you find gates the danger, and the pass is changed when you turn back through
it. Death ends the run.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No network, no build step, no dependencies.

- Move: arrow keys / WASD / HJKL (diagonals with QEZC)
- `.` wait a turn — `g` pick up — `u` drink a potion
- `t` throw a stone (ranged) — `s` shove an adjacent foe
- `b` drop bait (a ration) — `Enter` begin — `n` new seed — `?` help

## Tactics

Every foe shows its intent for next turn: a wolf about to LUNGE, an eagle
about to DIVE, a troll winding up to SMASH. Strike, shove it back, throw a
stone from range, bait it away with a ration, or step aside — the choice is
yours, and it changes how the fight ends.

## Gear gates danger

- **Crampons** (Scree Field): cross the Icefall without freezing.
- **Rope** (Icefall): rig the Chasm Bridge.
- **Lantern** (Chasm Bridge): see in the Dark Hollow.
- **Warm Cloak** (Sunken Chapel): shrug off the mountain cold.

## The changed pass

Finish the quest and the mountain answers: a rockfall blocks the old trail,
a storm closes in, new wolves prowl the regions you already cleared. You
must walk all the way back to Pine Gate to win.

## Credits

All art is original ASCII drawn for this game — no asset pack was used, so
there is nothing to credit from itch.io. Built with plain JavaScript; no
libraries.

## Layout

- `game/index.html` — page shell
- `game/style.css` — terminal look
- `game/src/rng.js` — seeded random numbers
- `game/src/world.js` — the nine-region pass generator
- `game/src/game.js` — turns, combat, intents, quests, the return journey
- `game/src/render.js` — ASCII rendering to the page
- `game/src/input.js` — keyboard controls
- `game/src/shots.js` — staged states for screenshots
- `game/src/main.js` — boot
- `main.ts` — entrypoint: hands `game/` + `screenshots/` + `dossier.json`
  to `/output` (Node 22, standard library only)
