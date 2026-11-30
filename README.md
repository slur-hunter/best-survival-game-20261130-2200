# Emberfall — Make the best survival game

[![Make the best survival game](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/slur-hunter/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/slur-hunter/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

**Emberfall** is a complete top-down survival game in a desktop browser. You are the
last survivor of a burned-out expedition camp in the pine woods between Mirror Lake
and the Ruined Tower. Gather wood, stone and berries by day, build a campfire, a
shelter and spike fences, cook your food — and when night falls, the **Night Howlers**
come. Survive to the dawn of **Day 5**.

## How to play

Serve it locally and open http://localhost:8080:

```sh
node serve.ts
```

No build step, no network requests, no accounts. All sound is synthesized with
WebAudio.

## Controls

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Move |
| Mouse | Aim (your spear follows the cursor) |
| E (hold) | Gather — chop trees, mine rocks, pick berries |
| Mouse click | Attack with your spear (25 damage) |
| C | Open / close the crafting menu |
| F | Eat food (cooked meals first, then berries) |
| 1–6 | Select a hotbar slot |
| R | Rest at your shelter (+20 HP, once per press) |
| Enter / click | Start the game, restart after game over |

## Systems

- **Day / night cycle** — a full day lasts 150 seconds. Dusk falls at 17:30, night
  runs 20:00–06:00, and the screen darkens with a light radius around you, your
  torch and your campfire.
- **Health + hunger** — hunger drains over time; at zero you starve. Berries give
  +15 hunger, cooked meals +40 hunger and +6 HP. Wolf bites cost 8 HP.
- **Warmth** — nights are freezing. Stay near a lit campfire or your warmth falls
  and your health follows.
- **Inventory hotbar** — wood, stone, berries, cooked meals, torches and your spear,
  with counts, selectable with keys 1–6.
- **Gather + build** — trees give 3 wood, rocks 4 stone, bushes 2 berries (they
  regrow). Craft a campfire, torch, spear, wooden shelter, spike fence, or cook
  berries at a campfire.
- **The Night Howlers** — wolves that stalk at dusk and hunt at night. Each one
  shows its AI state above its head — STALKING, HUNTING or FLEEING — with a health
  bar. Wounded wolves flee; at dawn the whole pack breaks off.
- **Objective** — survive to Day 5. The HUD always shows your day, clock, warmth,
  wolf count, kills, and a minimap of the lake, the tower and your camp.

## Screenshots

The four screenshots in `screenshots/` are real renders of this game's own code,
staged at Day 3: the daytime base camp, a night wolf attack, the crafting menu,
and dusk gathering by the lake.

## Files

- `game/index.html` — the page; `game/src/` — one module per job: `main.js`
  (loop + input), `world.js` (world, rules, crafting), `wolves.js` (wolf AI),
  `render.js` (drawing + HUD + minimap), `input.js`, `audio.js`, `rng.js`,
  `shots.js` (screenshot staging).
- `main.ts` — copies `game/` and `screenshots/` to the output dir and writes
  `dossier.json` with the vendored make.fun library.
- `serve.ts` — a tiny static server for local play.
