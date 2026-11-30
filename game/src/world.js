// The world: a forest clearing with a lake, a ruined stone tower, and a camp site.
// One module owns the world shape and the survival rules that act on it (gather, craft,
// eat, warmth); the wolves live in wolves.js and the drawing in render.js.

import { mulberry32, intBetween } from './rng.js';

export const WORLD = { w: 2600, h: 1900 };
export const DAY_LENGTH_S = 150; // one full day/night cycle, in real seconds
export const WIN_DAY = 5; // survive until the dawn of Day 5
export const GATHER_RANGE = 78;
export const FIRE_WARMTH_RANGE = 240;

export const RECIPES = [
  { id: 'campfire', name: 'Campfire', desc: 'Light + warmth. Cook food here. Wolves keep their distance.', cost: { wood: 5, stone: 3 }, key: '1' },
  { id: 'torch', name: 'Torch', desc: 'Carry light at night. +1 torch in your pack.', cost: { wood: 2, berry: 1 }, key: '2' },
  { id: 'spear', name: 'Spear', desc: 'Fight the Night Howlers. Click to thrust, 25 damage.', cost: { wood: 3, stone: 2 }, key: '3' },
  { id: 'shelter', name: 'Wooden Shelter', desc: 'Rest here: +2 HP/s. Wolves will not cross its yard.', cost: { wood: 12, stone: 4 }, key: '4' },
  { id: 'fence', name: 'Spike Fence', desc: 'A spiked barricade. Blocks wolves.', cost: { wood: 4 }, key: '5' },
  { id: 'cook', name: 'Cook Berries', desc: 'Needs a lit campfire nearby. Berry -> cooked meal.', cost: { berry: 1 }, key: '6', needsFire: true },
];

export function makeRng(seed) {
  return mulberry32(seed);
}

function clearOf(x, y, spots) {
  for (const s of spots) {
    const dx = x - s.x, dy = y - s.y;
    if (dx * dx + dy * dy < s.r * s.r) return false;
  }
  return true;
}

/** Build a fresh world from a seed. Lake west, ruined tower north-east, camp in the middle. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const lake = { x: 430, y: 1330, rx: 390, ry: 265 };
  const tower = { x: 2160, y: 360, r: 95 };
  const camp = { x: 1300, y: 950 };
  const keepOut = [
    { x: lake.x, y: lake.y, r: 430 },
    { x: tower.x, y: tower.y, r: 170 },
    { x: camp.x, y: camp.y, r: 210 },
  ];
  const trees = [];
  for (let i = 0; i < 150; i += 1) {
    const x = 60 + rng() * (WORLD.w - 120);
    const y = 60 + rng() * (WORLD.h - 120);
    if (!clearOf(x, y, keepOut)) continue;
    trees.push({ x, y, hits: 3, kind: rng() < 0.75 ? 'pine' : 'oak', sway: rng() * Math.PI * 2 });
  }
  const rocks = [];
  for (let i = 0; i < 52; i += 1) {
    const x = 60 + rng() * (WORLD.w - 120);
    const y = 60 + rng() * (WORLD.h - 120);
    if (!clearOf(x, y, keepOut)) continue;
    rocks.push({ x, y, hits: 3, size: 14 + rng() * 16 });
  }
  const bushes = [];
  for (let i = 0; i < 44; i += 1) {
    const x = 60 + rng() * (WORLD.w - 120);
    const y = 60 + rng() * (WORLD.h - 120);
    if (!clearOf(x, y, keepOut)) continue;
    bushes.push({ x, y, berries: 3, regrow: 0 });
  }
  // Decorative grass tufts and flowers, placed once so the ground never looks flat.
  const tufts = [];
  for (let i = 0; i < 420; i += 1) {
    tufts.push({ x: rng() * WORLD.w, y: rng() * WORLD.h, kind: rng() < 0.7 ? 'grass' : 'flower', hue: rng() });
  }
  return {
    seed, lake, tower, camp, trees, rocks, bushes, tufts,
    structures: [], // {kind, x, y, hp}
    particles: [],
    floaters: [], // {x, y, text, color, life}
  };
}

/** The whole game state, fresh for a new run. */
export function createGame(seed) {
  const world = createWorld(seed);
  return {
    seed,
    world,
    screen: 'title', // title | play | over | win
    day: 1,
    clock: 6.0, // hours, 0-24; day starts at 06:00
    elapsed: 0,
    player: {
      x: world.camp.x, y: world.camp.y + 60, dir: -Math.PI / 2,
      hp: 100, hunger: 100, warmth: 100,
      speed: 225, attackCd: 0, swing: 0, hurtFlash: 0, moving: false,
    },
    inv: { wood: 0, stone: 0, berry: 0, cooked: 0, torch: 0, spear: 0 },
    slot: 0, // hotbar selection 0..5
    wolves: [],
    wolvesSpawnedTonight: 0,
    gather: null, // {kind, target, progress, need, label}
    craftOpen: false,
    messages: [],
    stats: { wood: 0, stone: 0, berry: 0, kills: 0, built: 0, eaten: 0 },
    shake: 0,
    hitStop: 0,
    nightAnnounced: false,
    dawnAnnounced: false,
    fade: 0, // day/night transition fade 0..1
    timeScale: 1,
  };
}

export function isNight(game) {
  return game.clock >= 20 || game.clock < 6;
}
export function isDusk(game) {
  return game.clock >= 17.5 && game.clock < 20;
}
export function isDay(game) {
  return game.clock >= 6 && game.clock < 17.5;
}

/** 0 = full daylight, 1 = deep night; ramps through dusk and dawn. */
export function darkness(game) {
  const c = game.clock;
  if (c >= 6 && c < 17.5) return 0;
  if (c >= 17.5 && c < 20) return (c - 17.5) / 2.5;
  if (c >= 20 || c < 5) return 1;
  return 1 - (c - 5) / 1; // 05:00-06:00 dawn ramp
}

export function clockText(game) {
  const h = Math.floor(game.clock);
  const m = Math.floor((game.clock - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMessage(game, text) {
  game.messages.unshift({ text, t: 0 });
  if (game.messages.length > 5) game.messages.pop();
}

export function addParticles(world, x, y, color, n, speed = 90) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    world.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, max: 0.9, color, size: 2 + Math.random() * 3 });
  }
}

export function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, life: 1.1 });
}

export function nearestFire(game, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of game.world.structures) {
    if (s.kind !== 'campfire') continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { s: best, d: bestD } : null;
}

export function nearFire(game) {
  const f = nearestFire(game, game.player.x, game.player.y);
  return f && f.d < FIRE_WARMTH_RANGE;
}

export function canCraft(game, recipe) {
  for (const [k, v] of Object.entries(recipe.cost)) {
    if ((game.inv[k] ?? 0) < v) return false;
  }
  if (recipe.needsFire && !nearFire(game)) return false;
  if (recipe.id === 'spear' && game.inv.spear >= 1) return false;
  return true;
}

/** Spend the cost and apply the recipe. Returns a message line, or null if it cannot be made. */
export function craft(game, recipe) {
  if (!canCraft(game, recipe)) return null;
  for (const [k, v] of Object.entries(recipe.cost)) game.inv[k] -= v;
  const p = game.player;
  const px = p.x + Math.cos(p.dir) * 56;
  const py = p.y + Math.sin(p.dir) * 56;
  if (recipe.id === 'torch') { game.inv.torch += 1; }
  else if (recipe.id === 'spear') { game.inv.spear = 1; }
  else if (recipe.id === 'cook') { game.inv.cooked += 1; game.stats.eaten += 0; }
  else {
    game.world.structures.push({ kind: recipe.id, x: px, y: py, hp: recipe.id === 'fence' ? 40 : 100 });
    game.stats.built += 1;
  }
  addParticles(game.world, px, py, '#ffd34d', 14, 70);
  return `Crafted ${recipe.name}!`;
}

/** Eat the best food on hand. Cooked meals first, then berries. */
export function eatFood(game) {
  const p = game.player;
  if (game.inv.cooked > 0) {
    game.inv.cooked -= 1;
    p.hunger = Math.min(100, p.hunger + 40);
    p.hp = Math.min(100, p.hp + 6);
    game.stats.eaten += 1;
    addFloater(game.world, p.x, p.y - 26, '+40 hunger', '#7ee787');
    return 'Ate a cooked meal. +40 hunger, +6 HP.';
  }
  if (game.inv.berry > 0) {
    game.inv.berry -= 1;
    p.hunger = Math.min(100, p.hunger + 15);
    game.stats.eaten += 1;
    addFloater(game.world, p.x, p.y - 26, '+15 hunger', '#7ee787');
    return 'Ate berries. +15 hunger.';
  }
  return 'No food! Pick berries from bushes (E) and cook them at a campfire.';
}

/** Find the nearest gatherable resource within range of the player. */
export function nearestResource(game) {
  const p = game.player;
  let best = null;
  let bestD = GATHER_RANGE;
  const consider = (kind, x, y, target) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bestD) { bestD = d; best = { kind, target, x, y, d }; }
  };
  for (const t of game.world.trees) if (t.hits > 0) consider('tree', t.x, t.y, t);
  for (const r of game.world.rocks) if (r.hits > 0) consider('rock', r.x, r.y, r);
  for (const b of game.world.bushes) if (b.berries > 0) consider('bush', b.x, b.y, b);
  return best;
}

/** One completed gather tick: yield resources, wear the node down, juice it. */
export function finishGather(game, res) {
  const w = game.world;
  const p = game.player;
  if (res.kind === 'tree') {
    res.target.hits -= 1;
    game.inv.wood += 3;
    game.stats.wood += 3;
    addParticles(w, res.x, res.y - 10, '#8a5a2b', 10, 110);
    addFloater(w, res.x, res.y - 34, '+3 Wood', '#e8b25a');
    if (res.target.hits <= 0) addMessage(game, 'Tree felled. +3 wood.');
    return 'chop';
  }
  if (res.kind === 'rock') {
    res.target.hits -= 1;
    game.inv.stone += 4;
    game.stats.stone += 4;
    addParticles(w, res.x, res.y - 6, '#9aa3ad', 10, 110);
    addFloater(w, res.x, res.y - 30, '+4 Stone', '#c8d0d8');
    if (res.target.hits <= 0) addMessage(game, 'Rock mined out. +4 stone.');
    return 'chop';
  }
  res.target.berries -= 1;
  res.target.regrow = 60;
  game.inv.berry += 2;
  game.stats.berry += 2;
  addParticles(w, res.x, res.y - 8, '#e5484d', 8, 80);
  addFloater(w, res.x, res.y - 28, '+2 Berries', '#ff7b7b');
  return 'pickup';
}
