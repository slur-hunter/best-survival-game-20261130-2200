// Screenshot scenes: each one stages a late-game moment by playing the real rules
// forward from a fresh world (or by placing real structures and wolves), so the frame
// is what a genuine Day 3 game looks like — never a mocked-up picture.
// Every scene ends with window.__shotReady = true set by main.js once the frame settles.

import { createGame, craft, RECIPES, nearFire } from './world.js';
import { spawnWolf } from './wolves.js';

function stockInventory(game) {
  game.inv.wood = 24;
  game.inv.stone = 18;
  game.inv.berry = 12;
  game.inv.cooked = 6;
  game.inv.torch = 3;
  game.inv.spear = 1;
  game.slot = 5; // spear selected
  // The lifetime stats must match the stocked pack, or the HUD contradicts the hotbar.
  game.stats.wood = 24;
  game.stats.stone = 18;
  game.stats.berry = 12;
}

function buildCamp(game) {
  const p = game.player;
  const camp = game.world.camp;
  // Campfire at the clearing, shelter behind it, two spike fences on the wolf side.
  game.world.structures.push({ kind: 'campfire', x: camp.x, y: camp.y + 20, hp: 100 });
  game.world.structures.push({ kind: 'shelter', x: camp.x - 130, y: camp.y - 40, hp: 100 });
  game.world.structures.push({ kind: 'fence', x: camp.x + 150, y: camp.y - 30, hp: 40 });
  game.world.structures.push({ kind: 'fence', x: camp.x + 150, y: camp.y + 70, hp: 40 });
  game.stats.built = 4;
  p.x = camp.x + 40;
  p.y = camp.y + 90;
  p.dir = -Math.PI / 2;
}

/** Stage `name` on `game` (mutated in place) and return the screen to draw. */
export function stageShot(name, game) {
  // Start from a fresh Day 3 world so the scene is deterministic for its seed.
  const fresh = createGame(game.seed);
  Object.assign(game, fresh);
  game.screen = 'play';
  game.day = 3;
  game.elapsed = 0;
  game.fade = 0;

  if (name === 'cover') {
    // Daytime base camp: lit fire, shelter, fences, stocked hotbar, healthy survivor.
    game.clock = 14.0;
    stockInventory(game);
    buildCamp(game);
    game.player.hp = 92;
    game.player.hunger = 78;
    game.player.warmth = 100;
    game.messages = [
      { text: 'Day 3 — camp is holding. The tower watches over the lake.', t: 0 },
      { text: 'Crafted Wooden Shelter!', t: 0 },
      { text: 'Campfire lit. Warmth 100°.', t: 0 },
    ];
  } else if (name === 'night') {
    // Night wolf attack: three Howlers closing in, two HUNTING, one STALKING.
    game.clock = 23.5;
    stockInventory(game);
    buildCamp(game);
    game.player.hp = 64;
    game.player.hunger = 41;
    game.player.warmth = 88;
    const p = game.player;
    // Close in: inside the campfire and torch light, so the wolves and their
    // state labels stay readable instead of drowning in the dark.
    const w1 = spawnWolf(game, p.x + 130, p.y - 90);
    w1.state = 'HUNTING'; w1.stateT = 1.2;
    const w2 = spawnWolf(game, p.x - 140, p.y - 50);
    w2.state = 'HUNTING'; w2.stateT = 0.6; w2.hp = 38;
    const w3 = spawnWolf(game, p.x + 110, p.y - 185);
    w3.state = 'STALKING'; w3.stateT = 3;
    game.wolvesSpawnedTonight = 3;
    game.messages = [
      { text: 'Night 3: 3 Night Howlers stalk the dark...', t: 0 },
      { text: 'A Night Howler bit you! Fight back with your spear (click).', t: 0 },
    ];
  } else if (name === 'craft') {
    // Crafting menu open over a lived-in camp.
    game.clock = 10.0;
    stockInventory(game);
    buildCamp(game);
    game.player.hp = 88;
    game.player.hunger = 66;
    game.craftOpen = true;
    game.messages = [
      { text: 'Day 3 — morning. Time to craft before dusk.', t: 0 },
    ];
  } else if (name === 'dusk') {
    // Dusk gathering: chopping a pine by the lake, tower in the distance.
    // Early dusk (18:06) so the scene stays legible, and the player stands
    // beside the tree instead of on top of it.
    game.clock = 18.1;
    stockInventory(game);
    game.inv.wood = 9;
    game.inv.stone = 6;
    const lake = game.world.lake;
    const tree = game.world.trees.find((t) => Math.hypot(t.x - (lake.x + 120), t.y - (lake.y - 260)) < 260 && t.hits === 3)
      || game.world.trees[10];
    game.player.x = tree.x - 62;
    game.player.y = tree.y + 12;
    game.player.dir = Math.atan2(tree.y - game.player.y, tree.x - game.player.x);
    game.player.hp = 81;
    game.player.hunger = 57;
    game.gather = { kind: 'tree', target: tree, x: tree.x, y: tree.y, progress: 0.55, need: 0.9, label: 'Chopping…' };
    tree.hits = 2;
    game.messages = [
      { text: 'Dusk — one more tree, then back to the fire.', t: 0 },
      { text: 'Tree felled. +3 wood.', t: 0 },
    ];
  } else {
    // Unknown name: fall back to the cover scene.
    game.clock = 14.0;
    stockInventory(game);
    buildCamp(game);
  }
  return game.screen;
}
