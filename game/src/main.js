// Emberfall: the game loop, the survival rules that tick every frame, and the input
// wiring. Shot scenes are staged in shots.js; this file only runs the live game.

import { createGame, createWorld, WORLD, DAY_LENGTH_S, WIN_DAY, isNight, isDusk, darkness, clockText, addMessage, addParticles, addFloater, nearestFire, nearFire, canCraft, craft, eatFood, nearestResource, finishGather, RECIPES } from './world.js';
import { updateWolves, damageWolf } from './wolves.js';
import { draw, VIEW } from './render.js';
import { createInput, keyDown, keyPressed } from './input.js';
import { ensureAudio, sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedText = params.get('seed') || 'emberfall-3';
let seed = 3;
for (let i = 0; i < seedText.length; i += 1) seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;

let game = createGame(seed);
let cam = { x: 0, y: 0 };
let lastT = performance.now();
let shotDone = false;

/** Keep the camera on the player, clamped inside the world. */
function updateCamera(dt) {
  const p = game.player;
  const tx = Math.max(0, Math.min(WORLD.w - VIEW.w, p.x - VIEW.w / 2));
  const ty = Math.max(0, Math.min(WORLD.h - VIEW.h, p.y - VIEW.h / 2));
  const k = 1 - Math.pow(0.001, dt);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
}

function shakeOffset() {
  const s = game.shake * game.shake * 11;
  const t = game.elapsed * 31;
  return {
    x: Math.sin(t * 1.13) * s + Math.sin(t * 2.71) * s * 0.5,
    y: Math.cos(t * 1.71) * s + Math.sin(t * 3.33) * s * 0.5,
  };
}

function playerAttack() {
  const p = game.player;
  if (p.attackCd > 0) return;
  p.attackCd = 0.45;
  p.swing = 1;
  const dmg = game.inv.spear > 0 ? 25 : 10;
  const reach = 82;
  let hitAny = false;
  for (const w of game.wolves) {
    const dx = w.x - p.x, dy = w.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > reach) continue;
    const ang = Math.atan2(dy, dx);
    let diff = Math.abs(ang - p.dir);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.1) continue;
    hitAny = true;
    damageWolf(game, w, dmg);
    addFloater(game.world, w.x, w.y - 44, `-${dmg}`, '#ffd34d');
  }
  if (hitAny) {
    game.shake = Math.min(1, game.shake + 0.25);
    game.hitStop = 0.05;
    sfx.hit();
  } else {
    sfx.chop();
  }
}

function tryGather(dt, holding) {
  const res = nearestResource(game);
  if (!res) { game.gather = null; return; }
  if (!game.gather || game.gather.target !== res.target) {
    game.gather = { kind: res.kind, target: res.target, x: res.x, y: res.y, progress: 0, need: res.kind === 'bush' ? 0.45 : 0.9, label: res.kind === 'tree' ? 'Chopping…' : res.kind === 'rock' ? 'Mining…' : 'Picking berries…' };
  }
  if (!holding) return;
  game.gather.progress += dt / game.gather.need;
  if (game.gather.progress >= 1) {
    const kind = finishGather(game, res);
    if (kind === 'chop') sfx.chop(); else sfx.pickup();
    game.gather = null;
  }
}

function step(dt) {
  game.elapsed += dt;
  const p = game.player;

  // ---- clock ----
  const prevClock = game.clock;
  game.clock += (dt / DAY_LENGTH_S) * 24;
  if (game.clock >= 24) {
    game.clock -= 24;
    game.day += 1;
    game.wolvesSpawnedTonight = 0;
    game.fade = 1;
    addMessage(game, `Day ${game.day} begins. ${WIN_DAY - game.day} day(s) left to survive.`);
  }
  if (isDusk(game) && !game.nightAnnounced) {
    game.nightAnnounced = true;
    game.dawnAnnounced = false;
    addMessage(game, 'Dusk falls — the Howlers will come. Light a fire!');
  }
  if (game.clock >= 6 && game.clock < 7 && !game.dawnAnnounced) {
    game.dawnAnnounced = true;
    game.nightAnnounced = false;
  }
  if (prevClock < 20 && game.clock >= 20) game.fade = 1;
  game.fade = Math.max(0, game.fade - dt * 0.7);

  // ---- movement ----
  let mx = 0, my = 0;
  if (keyDown(input, 'w', 'arrowup')) my -= 1;
  if (keyDown(input, 's', 'arrowdown')) my += 1;
  if (keyDown(input, 'a', 'arrowleft')) mx -= 1;
  if (keyDown(input, 'd', 'arrowright')) mx += 1;
  const mag = Math.hypot(mx, my);
  p.moving = mag > 0;
  if (mag > 0) {
    mx /= mag; my /= mag;
    p.dir = Math.atan2(my, mx);
    const nx = p.x + mx * p.speed * dt;
    const ny = p.y + my * p.speed * dt;
    const lake = game.world.lake;
    const inLake = (x, y) => {
      const dx = (x - lake.x) / lake.rx, dy = (y - lake.y) / lake.ry;
      return dx * dx + dy * dy < 1;
    };
    if (nx > 30 && nx < WORLD.w - 30 && !inLake(nx, p.y)) p.x = nx;
    if (ny > 30 && ny < WORLD.h - 30 && !inLake(p.x, ny)) p.y = ny;
  }
  // Aim follows the cursor even while standing still, so a click always swings
  // toward what the player is pointing at — previously the facing only updated
  // while moving, and a standing player attacked in their last walk direction.
  const wx = input.mouse.x + cam.x, wy = input.mouse.y + cam.y;
  if (Math.hypot(wx - p.x, wy - p.y) > 40) p.dir = Math.atan2(wy - p.y, wx - p.x);

  // ---- gather / attack ----
  const holdingE = keyDown(input, 'e');
  tryGather(dt, holdingE);
  p.attackCd = Math.max(0, p.attackCd - dt);
  p.swing = Math.max(0, p.swing - dt * 3.2);
  if (input.clicks.length > 0 && !game.craftOpen) playerAttack();

  // ---- hunger, warmth, health ----
  p.hunger = Math.max(0, p.hunger - dt * (100 / 300));
  const fire = nearFire(game);
  const night = isNight(game);
  if (fire) p.warmth = Math.min(100, p.warmth + dt * 30);
  else if (night) p.warmth = Math.max(0, p.warmth - dt * 4);
  else p.warmth = Math.min(100, p.warmth + dt * 8);
  if (p.hunger <= 0) p.hp -= dt * 2;
  if (night && !fire && p.warmth < 20) p.hp -= dt * 1;
  // Shelter rest: standing in its yard slowly heals.
  for (const s of game.world.structures) {
    if (s.kind === 'shelter' && Math.hypot(s.x - p.x, s.y - p.y) < 110) {
      p.hp = Math.min(100, p.hp + dt * 2);
    }
  }
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3);

  // ---- bush regrowth ----
  for (const b of game.world.bushes) {
    if (b.berries === 0 && b.regrow > 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = 3;
    }
  }

  // ---- wolves ----
  updateWolves(game, dt);

  // ---- particles / floaters / messages ----
  for (const pt of game.world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
    pt.life -= dt;
  }
  game.world.particles = game.world.particles.filter((pt) => pt.life > 0);
  for (const f of game.world.floaters) f.life -= dt;
  game.world.floaters = game.world.floaters.filter((f) => f.life > 0);
  for (const m of game.messages) m.t += dt;
  game.messages = game.messages.filter((m) => m.t < 9);

  // ---- campfire crackle ----
  if (fire && Math.random() < dt * 2) {
    const f = nearestFire(game, p.x, p.y);
    if (f) addParticles(game.world, f.s.x, f.s.y - 10, '#ffb020', 1, 30);
  }

  game.shake = Math.max(0, game.shake - dt * 1.8);

  // ---- win / lose ----
  if (p.hp <= 0) {
    p.hp = 0;
    game.screen = 'over';
    sfx.gameover();
    addMessage(game, 'You did not survive.');
  } else if (game.day >= WIN_DAY && game.clock >= 6 && game.clock < 7) {
    game.screen = 'win';
    sfx.win();
  }

  updateCamera(dt);
}

function handleKeys() {
  if (keyPressed(input, 'enter', ' ')) {
    ensureAudio();
    if (game.screen === 'title') {
      game.screen = 'play';
      addMessage(game, 'Day 1 — gather wood and stone, build a campfire before dark.');
      sfx.dawn();
    }
  }
  if (game.screen === 'play') {
    if (keyPressed(input, 'c')) {
      game.craftOpen = !game.craftOpen;
      ensureAudio();
    }
    if (keyPressed(input, 'f')) {
      const msg = eatFood(game);
      addMessage(game, msg);
      if (msg.startsWith('Ate')) sfx.eat();
    }
    if (game.craftOpen) {
      for (const r of RECIPES) {
        if (keyPressed(input, r.key)) {
          const msg = craft(game, r);
          if (msg) { addMessage(game, msg); sfx.craft(); }
          else addMessage(game, `Cannot craft ${r.name} — check resources (and campfire for cooking).`);
        }
      }
    }
    for (let i = 0; i < 6; i += 1) {
      if (keyPressed(input, String(i + 1))) game.slot = i;
    }
    if (keyPressed(input, 'r')) {
      // Rest: only next to a shelter, heals a chunk at once.
      const near = game.world.structures.some((s) => s.kind === 'shelter' && Math.hypot(s.x - game.player.x, s.y - game.player.y) < 120);
      if (near) {
        game.player.hp = Math.min(100, game.player.hp + 20);
        addMessage(game, 'You rest in your shelter. +20 HP.');
        sfx.eat();
      }
    }
  }
  if ((game.screen === 'over' || game.screen === 'win') && keyPressed(input, 'r')) {
    game = createGame(seed);
    game.screen = 'play';
    cam = { x: 0, y: 0 };
    addMessage(game, 'A new run begins. Day 1 — gather before dark.');
  }
  // Clicking the title screen also starts the game.
  if (game.screen === 'title' && input.clicks.length > 0) {
    ensureAudio();
    game.screen = 'play';
    addMessage(game, 'Day 1 — gather wood and stone, build a campfire before dark.');
    sfx.dawn();
  }
  // Clicking a craft row while the menu is open crafts it.
  if (game.craftOpen && game.screen === 'play' && input.clicks.length > 0) {
    const click = input.clicks[0];
    const bw = 620, bx = (VIEW.w - bw) / 2, by = (VIEW.h - 420) / 2;
    let ry = by + 96;
    for (const r of RECIPES) {
      if (click.x >= bx + 24 && click.x <= bx + bw - 24 && click.y >= ry && click.y <= ry + 46) {
        const msg = craft(game, r);
        if (msg) { addMessage(game, msg); sfx.craft(); }
        else addMessage(game, `Cannot craft ${r.name} — check resources (and campfire for cooking).`);
        break;
      }
      ry += 54;
    }
  }
}

function frame(now) {
  const rawDt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  // Hit stop decays in real time, never in scaled time: a timer that follows scaled
  // time would never fire while time is stopped and the game would freeze.
  game.hitStop = Math.max(0, game.hitStop - rawDt);
  const dt = game.hitStop > 0 ? 0 : rawDt;

  if (shotName && !shotDone) {
    // Shot mode: stage the scene once, settle it, then freeze on the frame.
    stageShot(shotName, game);
    for (let i = 0; i < 30; i += 1) {
      // A few tiny steps so particles and the fade settle without moving the scene.
      game.elapsed += 1 / 60;
      game.fade = Math.max(0, game.fade - 0.02);
    }
    updateCamera(1);
    shotDone = true;
    window.__shotReady = true;
  } else if (!shotName) {
    handleKeys();
    if (game.screen === 'play' && !game.craftOpen) step(dt);
    else if (game.screen === 'play' && game.craftOpen) {
      // Crafting pauses the world but the fire still crackles and the clock still turns.
      game.elapsed += dt;
      updateCamera(dt);
    } else {
      game.elapsed += dt;
      updateCamera(dt);
    }
  }

  const off = shakeOffset();
  const drawCam = { x: cam.x + off.x, y: cam.y + off.y };
  draw(ctx, game, drawCam);

  statusEl.textContent = game.screen === 'play'
    ? `Day ${game.day} ${clockText(game)} — HP ${Math.ceil(game.player.hp)}, hunger ${Math.ceil(game.player.hunger)}, wolves ${game.wolves.length}`
    : game.screen;

  input.endFrame();
  requestAnimationFrame(frame);
}

// Debug surface for headless tests and shot capture.
window.__game = {
  get state() {
    return {
      screen: game.screen,
      day: game.day,
      clock: +game.clock.toFixed(2),
      hp: Math.round(game.player.hp),
      hunger: Math.round(game.player.hunger),
      warmth: Math.round(game.player.warmth),
      x: Math.round(game.player.x),
      y: Math.round(game.player.y),
      inv: { ...game.inv },
      wolves: game.wolves.map((w) => ({ state: w.state, hp: Math.round(w.hp), x: Math.round(w.x), y: Math.round(w.y) })),
      structures: game.world.structures.map((s) => s.kind),
      kills: game.stats.kills,
      craftOpen: game.craftOpen,
    };
  },
  start() { game.screen = 'play'; },
  setClock(h) { game.clock = h; },
  setDay(d) { game.day = d; },
  teleport(x, y) { game.player.x = x; game.player.y = y; },
  give(item, n) { game.inv[item] = (game.inv[item] ?? 0) + n; },
  setHp(n) { game.player.hp = n; },
  setHunger(n) { game.player.hunger = n; },
  get game() { return game; },
};

requestAnimationFrame(frame);
