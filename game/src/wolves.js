// Night Howlers: the named threat. Each wolf carries a visible AI state — STALKING,
// HUNTING, or FLEEING — drawn above it with a health bar. They circle at dusk, charge
// at night, and break off at low health or at dawn.

import { WORLD, addParticles, addFloater, addMessage } from './world.js';
import { sfx } from './audio.js';

export const WOLF_STATES = ['STALKING', 'HUNTING', 'FLEEING'];

const WOLF_HP = 50;
const WOLF_FLEE_HP = 15;
const BITE_DAMAGE = 8;
const BITE_RANGE = 34;
const BITE_COOLDOWN = 1.2;

/** How many wolves tonight: grows with the day, capped at five. */
export function wolvesTonight(day) {
  return Math.min(2 + day, 5);
}

export function spawnWolf(game, x, y) {
  const w = {
    x, y, hp: WOLF_HP, maxHp: WOLF_HP,
    state: 'STALKING', stateT: 0,
    angle: Math.random() * Math.PI * 2,
    biteCd: 0, flash: 0, speed: 150 + Math.random() * 30,
  };
  game.wolves.push(w);
  return w;
}

/** Spawn the night's pack at the forest edge, around the player. */
export function spawnPack(game) {
  const n = wolvesTonight(game.day);
  const p = game.player;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.8;
    const r = 520 + Math.random() * 160;
    let x = p.x + Math.cos(a) * r;
    let y = p.y + Math.sin(a) * r;
    x = Math.max(60, Math.min(WORLD.w - 60, x));
    y = Math.max(60, Math.min(WORLD.h - 60, y));
    spawnWolf(game, x, y);
  }
  game.wolvesSpawnedTonight = n;
  addMessage(game, `Night ${game.day}: ${n} Night Howlers stalk the dark...`);
  sfx.howl();
}

/** A fence or shelter yard blocks a wolf: true when (x, y) is inside a blocking structure. */
function blockedByStructure(game, x, y) {
  for (const s of game.world.structures) {
    if (s.kind === 'fence') {
      if (Math.hypot(x - s.x, y - s.y) < 34) return true;
    } else if (s.kind === 'shelter') {
      if (Math.hypot(x - s.x, y - s.y) < 110) return true;
    }
  }
  return false;
}

function inLake(game, x, y) {
  const l = game.world.lake;
  const dx = (x - l.x) / l.rx, dy = (y - l.y) / l.ry;
  return dx * dx + dy * dy < 1;
}

/** One wolf, one frame. Returns nothing; mutates the wolf and the player on a bite. */
export function updateWolf(game, wolf, dt) {
  const p = game.player;
  wolf.stateT += dt;
  wolf.biteCd = Math.max(0, wolf.biteCd - dt);
  wolf.flash = Math.max(0, wolf.flash - dt * 4);
  const dx = p.x - wolf.x;
  const dy = p.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist, ny = dy / dist;

  if (wolf.state === 'STALKING') {
    // Circle the player at ~260px, closing slowly. After a while, or up close, hunt.
    wolf.angle += dt * 0.7;
    const tx = p.x + Math.cos(wolf.angle) * 250;
    const ty = p.y + Math.sin(wolf.angle) * 250;
    const mx = tx - wolf.x, my = ty - wolf.y;
    const md = Math.hypot(mx, my) || 1;
    moveWolf(game, wolf, (mx / md) * 95 * dt, (my / md) * 95 * dt);
    if (wolf.stateT > 7 || dist < 190) {
      wolf.state = 'HUNTING';
      wolf.stateT = 0;
    }
  } else if (wolf.state === 'HUNTING') {
    const speed = wolf.speed * (isNightNow(game) ? 1 : 0.85);
    moveWolf(game, wolf, nx * speed * dt, ny * speed * dt);
    if (dist < BITE_RANGE && wolf.biteCd <= 0) {
      wolf.biteCd = BITE_COOLDOWN;
      p.hp -= BITE_DAMAGE;
      p.hurtFlash = 1;
      game.shake = Math.min(1, game.shake + 0.55);
      addParticles(game.world, p.x, p.y, '#ff4d4d', 12, 140);
      addFloater(game.world, p.x, p.y - 30, `-${BITE_DAMAGE} HP`, '#ff6b6b');
      addMessage(game, 'A Night Howler bit you! Fight back with your spear (click).');
      sfx.hurt();
    }
    if (wolf.hp <= WOLF_FLEE_HP) {
      wolf.state = 'FLEEING';
      wolf.stateT = 0;
    }
  } else {
    // FLEEING: run from the player, despawn far away.
    moveWolf(game, wolf, -nx * 260 * dt, -ny * 260 * dt);
    if (dist > 640) wolf.dead = true;
  }
}

function isNightNow(game) {
  return game.clock >= 20 || game.clock < 6;
}

function moveWolf(game, wolf, mx, my) {
  const nx = wolf.x + mx;
  const ny = wolf.y + my;
  if (nx < 40 || nx > WORLD.w - 40 || ny < 40 || ny > WORLD.h - 40) return;
  if (inLake(game, nx, ny)) return;
  if (blockedByStructure(game, nx, ny)) return;
  wolf.x = nx;
  wolf.y = ny;
}

/** Hurt a wolf with the player's attack. Returns true when the wolf died. */
export function damageWolf(game, wolf, dmg) {
  wolf.hp -= dmg;
  wolf.flash = 1;
  addParticles(game.world, wolf.x, wolf.y, '#ff8a5c', 10, 130);
  if (wolf.hp <= 0) {
    wolf.dead = true;
    game.stats.kills += 1;
    game.inv.berry += 1; // scavenge a little from the den
    addFloater(game.world, wolf.x, wolf.y - 30, 'Howler down! +1 Berry', '#ffd34d');
    addMessage(game, 'Night Howler driven off — slain! +1 berry scavenged.');
    return true;
  }
  if (wolf.hp <= WOLF_FLEE_HP && wolf.state !== 'FLEEING') {
    wolf.state = 'FLEEING';
    wolf.stateT = 0;
    addMessage(game, 'The wounded Howler flees into the dark!');
  }
  return false;
}

/** Update the whole pack: spawn at dusk, flee/despawn at dawn. */
export function updateWolves(game, dt) {
  const night = isNightNow(game);
  const dusk = game.clock >= 17.5 && game.clock < 20;
  if ((dusk || night) && game.wolvesSpawnedTonight === 0 && game.screen === 'play') {
    spawnPack(game);
  }
  // Dawn breaks the hunt: every wolf flees.
  if (!night && !dusk && game.wolves.length > 0) {
    for (const w of game.wolves) {
      if (w.state !== 'FLEEING') { w.state = 'FLEEING'; w.stateT = 0; }
    }
    if (game.wolvesSpawnedTonight > 0) {
      game.wolvesSpawnedTonight = 0;
      addMessage(game, `Dawn breaks — Day ${game.day}. The Howlers are gone.`);
      sfx.dawn();
    }
  }
  for (const w of game.wolves) updateWolf(game, w, dt);
  game.wolves = game.wolves.filter((w) => !w.dead);
}
