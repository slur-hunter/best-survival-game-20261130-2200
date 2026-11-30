// Everything the player sees: the forest, the lake, the ruined tower, the camp, the
// wolves with their state labels, and the HUD — health, hunger, day + clock, warmth,
// wolf count, objective, hotbar, minimap, and the crafting menu.

import { WORLD, darkness, clockText, isNight, RECIPES, canCraft, nearFire } from './world.js';

const VIEW = { w: 1280, h: 800 };

// Offscreen layer the night darkness is painted on, so light holes never erase the world.
let darkLayer = null;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, bg = 'rgba(0,0,0,0.55)') {
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fw > 0) {
    roundRect(ctx, x + 2, y + 2, fw, h - 4, 3);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 4);
  ctx.stroke();
}

function text(ctx, s, x, y, size, color, align = 'left', bold = false) {
  ctx.font = `${bold ? '700 ' : ''}${size}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 0.9 + t.sway) * 2;
  ctx.fillStyle = '#5a3d22';
  ctx.fillRect(t.x - 4, t.y - 6, 8, 16);
  ctx.fillStyle = t.kind === 'pine' ? '#1f6b34' : '#2e7d32';
  ctx.beginPath();
  ctx.arc(t.x + sway, t.y - 22, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.kind === 'pine' ? '#2a8a40' : '#43a047';
  ctx.beginPath();
  ctx.arc(t.x + sway - 8, t.y - 30, 13, 0, Math.PI * 2);
  ctx.arc(t.x + sway + 9, t.y - 28, 12, 0, Math.PI * 2);
  ctx.fill();
  if (t.hits < 3) {
    // Chopped tree: show the stump shrinking with each hit.
    ctx.fillStyle = '#7a5230';
    ctx.beginPath();
    ctx.arc(t.x, t.y - 2, 10 - t.hits * 2, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'x' + t.hits, t.x, t.y - 34, 12, '#ffd34d', 'center', true);
  }
}

function drawRock(ctx, r) {
  ctx.fillStyle = '#6b7280';
  ctx.beginPath();
  ctx.ellipse(r.x, r.y, r.size, r.size * 0.72, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9aa3ad';
  ctx.beginPath();
  ctx.ellipse(r.x - r.size * 0.25, r.y - r.size * 0.25, r.size * 0.45, r.size * 0.3, 0.3, 0, Math.PI * 2);
  ctx.fill();
  if (r.hits < 3) text(ctx, 'x' + r.hits, r.x, r.y - r.size - 10, 12, '#ffd34d', 'center', true);
}

function drawBush(ctx, b, time) {
  ctx.fillStyle = '#2e7d32';
  ctx.beginPath();
  ctx.arc(b.x - 8, b.y, 11, 0, Math.PI * 2);
  ctx.arc(b.x + 8, b.y, 11, 0, Math.PI * 2);
  ctx.arc(b.x, b.y - 8, 12, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < b.berries; i += 1) {
    const a = (i / 3) * Math.PI * 2 + time * 0.2;
    ctx.fillStyle = '#e5484d';
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 8, b.y - 4 + Math.sin(a) * 6, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (b.berries === 0 && b.regrow > 0) text(ctx, 'regrows ' + Math.ceil(b.regrow) + 's', b.x, b.y - 26, 11, '#b9c4b0', 'center');
}

function drawTower(ctx, tower, time) {
  // The ruined stone tower: the landmark that makes this clearing a place, not a field.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(tower.x, tower.y + 46, tower.r + 14, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d8578';
  ctx.beginPath();
  ctx.arc(tower.x, tower.y, tower.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a7264';
  ctx.beginPath();
  ctx.arc(tower.x, tower.y, tower.r - 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d564a';
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillRect(tower.x + Math.cos(a) * (tower.r - 11) - 7, tower.y + Math.sin(a) * (tower.r - 11) - 14, 14, 28);
  }
  ctx.fillStyle = '#3f3a32';
  ctx.beginPath();
  ctx.arc(tower.x, tower.y, tower.r - 34, 0, Math.PI * 2);
  ctx.fill();
  // A faint banner flame still burns in the ruin — visible from across the map.
  const fl = 6 + Math.sin(time * 6) * 2;
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.ellipse(tower.x, tower.y - tower.r - 18, 5, fl + 6, 0, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'RUINED TOWER', tower.x, tower.y - tower.r - 34, 13, '#e8dcc0', 'center', true);
}

function drawStructure(ctx, s, time) {
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 8, 26, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x - 18, s.y + 4); ctx.lineTo(s.x + 18, s.y + 10);
    ctx.moveTo(s.x + 18, s.y + 4); ctx.lineTo(s.x - 18, s.y + 10);
    ctx.stroke();
    const fl = 12 + Math.sin(time * 9) * 3 + Math.sin(time * 23) * 2;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y - 8, 9, fl, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y - 4, 5, fl * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'CAMPFIRE', s.x, s.y + 30, 11, '#ffd34d', 'center', true);
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = '#7a5230';
    ctx.beginPath();
    ctx.moveTo(s.x - 52, s.y + 22);
    ctx.lineTo(s.x, s.y - 42);
    ctx.lineTo(s.x + 52, s.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.moveTo(s.x - 44, s.y + 22);
    ctx.lineTo(s.x, s.y - 30);
    ctx.lineTo(s.x + 44, s.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2a18';
    ctx.fillRect(s.x - 14, s.y - 2, 28, 24);
    text(ctx, 'SHELTER', s.x, s.y + 38, 11, '#e8dcc0', 'center', true);
  } else if (s.kind === 'fence') {
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 5;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(s.x + i * 16 - 6, s.y + 16);
      ctx.lineTo(s.x + i * 16, s.y - 18);
      ctx.lineTo(s.x + i * 16 + 6, s.y + 16);
      ctx.stroke();
    }
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x - 26, s.y + 2);
    ctx.lineTo(s.x + 26, s.y + 2);
    ctx.stroke();
  }
}

function drawWolf(ctx, w, time, px) {
  const bob = Math.sin(time * 8 + w.x * 0.05) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + 12, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = w.flash > 0.3 ? '#e8e8e8' : (w.state === 'FLEEING' ? '#7d828c' : '#6a6f7c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + bob, 24, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + bob, 24, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  const dir = Math.sign(px - w.x) || 1;
  ctx.beginPath();
  ctx.arc(w.x + dir * 22, w.y - 6 + bob, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w.x + dir * 16, w.y - 12 + bob);
  ctx.lineTo(w.x + dir * 20, w.y - 22 + bob);
  ctx.lineTo(w.x + dir * 25, w.y - 12 + bob);
  ctx.closePath();
  ctx.fill();
  // Eyes: red while hunting, amber while stalking.
  ctx.fillStyle = w.state === 'HUNTING' ? '#ff3b30' : '#ffb020';
  ctx.beginPath();
  ctx.arc(w.x + dir * 25, w.y - 8 + bob, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // State label + health bar: the AI state is always readable.
  const label = w.state === 'HUNTING' ? 'HUNTING' : w.state === 'STALKING' ? 'STALKING' : 'FLEEING';
  const lc = w.state === 'HUNTING' ? '#ff6b6b' : w.state === 'STALKING' ? '#ffb020' : '#9aa3ad';
  text(ctx, 'NIGHT HOWLER', w.x, w.y - 40, 11, '#d7dce3', 'center', true);
  text(ctx, label, w.x, w.y - 26, 11, lc, 'center', true);
  bar(ctx, w.x - 22, w.y - 20, 44, 6, w.hp / w.maxHp, w.hp > 25 ? '#7ee787' : '#ff6b6b');
}

function drawPlayer(ctx, game, time) {
  const p = game.player;
  const bob = p.moving ? Math.sin(time * 12) * 2 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 14, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,60,60,${p.hurtFlash * 0.5})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body: green tunic, skin head, brown boots.
  ctx.fillStyle = '#2e7d32';
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b88a';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 12 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a1f';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 16 + bob, 10, Math.PI, Math.PI * 2);
  ctx.fill();
  // Spear in hand when crafted.
  if (game.inv.spear > 0) {
    const a = p.dir + (p.swing > 0 ? Math.sin((1 - p.swing) * Math.PI) * 1.4 : 0);
    const sx = p.x + Math.cos(a) * 18, sy = p.y + Math.sin(a) * 18 + bob;
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(a) * 14, sy - Math.sin(a) * 14);
    ctx.lineTo(sx + Math.cos(a) * 26, sy + Math.sin(a) * 26);
    ctx.stroke();
    ctx.fillStyle = '#c8d0d8';
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * 34, sy + Math.sin(a) * 34);
    ctx.lineTo(sx + Math.cos(a) * 24 - Math.sin(a) * 4, sy + Math.sin(a) * 24 + Math.cos(a) * 4);
    ctx.lineTo(sx + Math.cos(a) * 24 + Math.sin(a) * 4, sy + Math.sin(a) * 24 - Math.cos(a) * 4);
    ctx.closePath();
    ctx.fill();
  }
  // Facing tick.
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.dir) * 20, p.y + Math.sin(p.dir) * 20 + bob, 3, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'YOU', p.x, p.y - 34, 11, '#ffffff', 'center', true);
}

/** Draw the world (camera space), then the night overlay, then the HUD (screen space). */
export function draw(ctx, game, cam) {
  const time = game.elapsed;
  const w = game.world;
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);

  // ---- ground ----
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.h);
  g.addColorStop(0, '#3d7a3a');
  g.addColorStop(0.5, '#35702f');
  g.addColorStop(1, '#2c5f2a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  for (const t of w.tufts) {
    if (t.x < cam.x - 40 || t.x > cam.x + VIEW.w + 40 || t.y < cam.y - 40 || t.y > cam.y + VIEW.h + 40) continue;
    if (t.kind === 'grass') {
      ctx.strokeStyle = 'rgba(120,200,90,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x - 3, t.y - 8);
      ctx.moveTo(t.x + 3, t.y);
      ctx.lineTo(t.x + 5, t.y - 9);
      ctx.stroke();
    } else {
      ctx.fillStyle = t.hue < 0.33 ? '#ff8fb0' : t.hue < 0.66 ? '#ffd34d' : '#c9a7ff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- lake ----
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.ellipse(w.lake.x, w.lake.y, w.lake.rx, w.lake.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b82c4';
  ctx.beginPath();
  ctx.ellipse(w.lake.x - 30, w.lake.y - 20, w.lake.rx - 60, w.lake.ry - 50, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(w.lake.x, w.lake.y, w.lake.rx - 90, w.lake.ry - 70, 0, 0.3, 2.2);
  ctx.stroke();
  text(ctx, 'MIRROR LAKE', w.lake.x, w.lake.y - 8, 15, 'rgba(255,255,255,0.85)', 'center', true);

  drawTower(ctx, w.tower, time);

  // Camp clearing: packed earth circle.
  ctx.fillStyle = '#8a6f4d';
  ctx.beginPath();
  ctx.ellipse(w.camp.x, w.camp.y, 150, 110, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9c7f58';
  ctx.beginPath();
  ctx.ellipse(w.camp.x, w.camp.y, 120, 86, 0, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'EMBERFALL CAMP', w.camp.x, w.camp.y - 128, 13, '#e8dcc0', 'center', true);

  // ---- resources, structures, wolves, player (y-sorted-ish: structures then actors) ----
  const drawables = [];
  for (const t of w.trees) if (t.hits > 0) drawables.push({ y: t.y, f: () => drawTree(ctx, t, time) });
  for (const r of w.rocks) if (r.hits > 0) drawables.push({ y: r.y, f: () => drawRock(ctx, r) });
  for (const b of w.bushes) drawables.push({ y: b.y, f: () => drawBush(ctx, b, time) });
  for (const s of w.structures) drawables.push({ y: s.y, f: () => drawStructure(ctx, s, time) });
  for (const wolf of game.wolves) drawables.push({ y: wolf.y, f: () => drawWolf(ctx, wolf, time, game.player.x) });
  drawables.push({ y: game.player.y, f: () => drawPlayer(ctx, game, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();

  // Gather progress ring over the target.
  if (game.gather) {
    const gr = game.gather;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(gr.x, gr.y - 34, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd34d';
    ctx.beginPath();
    ctx.arc(gr.x, gr.y - 34, 16, -Math.PI / 2, -Math.PI / 2 + gr.progress * Math.PI * 2);
    ctx.stroke();
    text(ctx, gr.label, gr.x, gr.y - 58, 12, '#ffffff', 'center', true);
  }

  // Particles + floaters.
  for (const pt of w.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of w.floaters) {
    ctx.globalAlpha = Math.min(1, f.life);
    text(ctx, f.text, f.x, f.y - (1.1 - f.life) * 30, 14, f.color, 'center', true);
  }
  ctx.globalAlpha = 1;

  // World border.
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 8;
  ctx.strokeRect(0, 0, WORLD.w, WORLD.h);
  ctx.restore();

  // ---- night darkness with light holes around the player, fires and torches ----
  // The darkness lives on its own offscreen layer: the light holes are punched out
  // of that layer only, so the world underneath stays visible. (Punching holes
  // directly on the main canvas erased the world itself and left a dark hole.)
  const dark = darkness(game);
  if (dark > 0.02) {
    if (!darkLayer) {
      darkLayer = document.createElement('canvas');
      darkLayer.width = VIEW.w;
      darkLayer.height = VIEW.h;
    }
    const lctx = darkLayer.getContext('2d');
    lctx.clearRect(0, 0, VIEW.w, VIEW.h);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(6,10,38,${(0.74 * dark).toFixed(3)})`;
    lctx.fillRect(0, 0, VIEW.w, VIEW.h);
    lctx.globalCompositeOperation = 'destination-out';
    const lights = [];
    const p = game.player;
    lights.push({ x: p.x - cam.x, y: p.y - cam.y, r: 150 + (game.inv.torch > 0 ? 110 : 0) + (game.slot === 4 && game.inv.torch > 0 ? 40 : 0) });
    for (const s of w.structures) {
      if (s.kind === 'campfire') lights.push({ x: s.x - cam.x, y: s.y - cam.y, r: 300 });
      if (s.kind === 'shelter') lights.push({ x: s.x - cam.x, y: s.y - cam.y, r: 100 });
    }
    for (const l of lights) {
      const rg = lctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      rg.addColorStop(0, 'rgba(255,220,150,0.95)');
      rg.addColorStop(0.6, 'rgba(255,200,120,0.45)');
      rg.addColorStop(1, 'rgba(255,200,120,0)');
      lctx.fillStyle = rg;
      lctx.beginPath();
      lctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      lctx.fill();
    }
    ctx.drawImage(darkLayer, 0, 0);
    // Warm tint back over the lit areas.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of w.structures) {
      if (s.kind !== 'campfire') continue;
      const rg = ctx.createRadialGradient(s.x - cam.x, s.y - cam.y, 5, s.x - cam.x, s.y - cam.y, 200);
      rg.addColorStop(0, 'rgba(255,160,60,0.20)');
      rg.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(s.x - cam.x, s.y - cam.y, 200, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Day/night transition fade.
  if (game.fade > 0.01) {
    ctx.fillStyle = `rgba(0,0,0,${(game.fade * 0.45).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }

  if (game.screen === 'play') drawHud(ctx, game, cam);
  if (game.craftOpen && game.screen === 'play') drawCraftMenu(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'over') drawEnd(ctx, game, false);
  if (game.screen === 'win') drawEnd(ctx, game, true);
}

const HOTBAR = [
  { key: 'wood', name: 'Wood', icon: '🪵', color: '#8a5a2b' },
  { key: 'stone', name: 'Stone', icon: '🪨', color: '#9aa3ad' },
  { key: 'berry', name: 'Berries', icon: '🫐', color: '#e5484d' },
  { key: 'cooked', name: 'Cooked', icon: '🍖', color: '#d97b2b' },
  { key: 'torch', name: 'Torch', icon: '🔥', color: '#ff9d2e' },
  { key: 'spear', name: 'Spear', icon: '🗡', color: '#c8d0d8' },
];

function drawHud(ctx, game, cam) {
  const p = game.player;
  // Top bar.
  ctx.fillStyle = 'rgba(10,16,12,0.78)';
  roundRect(ctx, 12, 10, 780, 64, 10);
  ctx.fill();
  text(ctx, '❤ HP', 28, 30, 15, '#ff8a8a', 'left', true);
  bar(ctx, 92, 20, 130, 18, p.hp / 100, p.hp > 30 ? '#e5484d' : '#ff3b30');
  text(ctx, `${Math.ceil(p.hp)}/100`, 228, 30, 14, '#ffffff', 'left', true);
  text(ctx, '🍖 Hunger', 28, 58, 15, '#ffb020', 'left', true);
  bar(ctx, 118, 48, 130, 18, p.hunger / 100, p.hunger > 25 ? '#f5a623' : '#ff3b30');
  text(ctx, `${Math.ceil(p.hunger)}/100`, 254, 58, 14, '#ffffff', 'left', true);

  const dayLabel = isNight(game) ? '🌙 NIGHT' : '☀️ DAY';
  text(ctx, `${dayLabel} ${game.day}`, 320, 30, 16, '#ffffff', 'left', true);
  text(ctx, clockText(game), 320, 58, 16, '#ffd34d', 'left', true);
  const warm = Math.round(p.warmth);
  const warmColor = warm > 50 ? '#7ee787' : warm > 20 ? '#ffb020' : '#ff6b6b';
  text(ctx, `🌡 Warmth ${warm}°`, 455, 30, 15, warmColor, 'left', true);
  text(ctx, `🐺 Howlers: ${game.wolves.length}  •  Kills: ${game.stats.kills}`, 455, 58, 15, game.wolves.length > 0 ? '#ff6b6b' : '#d7dce3', 'left', true);
  text(ctx, '🎯 Survive to Day 5', 640, 30, 15, '#ffd34d', 'left', true);
  text(ctx, `Built: ${game.stats.built} structures`, 640, 58, 13, '#d7dce3', 'left', true);

  drawMinimap(ctx, game, cam);

  // Message log, bottom-left above the hotbar.
  let my = VIEW.h - 118;
  for (const m of game.messages) {
    ctx.fillStyle = 'rgba(10,16,12,0.66)';
    const mw = ctx.measureText(m.text).width + 18;
    roundRect(ctx, 12, my - 11, Math.min(mw, 560), 22, 6);
    ctx.fill();
    text(ctx, m.text, 21, my, 13, '#e8e4d8');
    my -= 26;
  }

  // Hotbar.
  const slotW = 86, slotH = 52, gap = 8;
  const totalW = HOTBAR.length * slotW + (HOTBAR.length - 1) * gap;
  const startX = (VIEW.w - totalW) / 2;
  const y = VIEW.h - 70;
  HOTBAR.forEach((slot, i) => {
    const x = startX + i * (slotW + gap);
    ctx.fillStyle = i === game.slot ? 'rgba(255,211,77,0.28)' : 'rgba(10,16,12,0.78)';
    roundRect(ctx, x, y, slotW, slotH, 8);
    ctx.fill();
    ctx.strokeStyle = i === game.slot ? '#ffd34d' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = i === game.slot ? 2.5 : 1;
    roundRect(ctx, x, y, slotW, slotH, 8);
    ctx.stroke();
    text(ctx, slot.icon, x + slotW / 2, y + 15, 18, '#fff', 'center');
    text(ctx, slot.name, x + slotW / 2, y + 33, 11, '#d7dce3', 'center', true);
    text(ctx, 'x' + game.inv[slot.key], x + slotW / 2, y + 46, 12, '#ffffff', 'center', true);
    text(ctx, String(i + 1), x + 8, y + 9, 11, '#9aa3ad', 'left');
  });
  text(ctx, 'WASD move  •  E gather  •  Click attack  •  C craft  •  F eat  •  1-6 select', VIEW.w / 2, VIEW.h - 8, 12, '#b9c4b0', 'center');

  // Low-stat warnings.
  if (p.hp <= 30) text(ctx, '⚠ LOW HEALTH — eat or rest at a shelter!', VIEW.w / 2, 96, 16, '#ff6b6b', 'center', true);
  else if (p.hunger <= 20) text(ctx, '⚠ STARVING — press F to eat!', VIEW.w / 2, 96, 16, '#ffb020', 'center', true);
  if (isNight(game) && !nearFire(game) && p.warmth < 30) text(ctx, '🥶 FREEZING — get to a campfire!', VIEW.w / 2, 120, 16, '#7ec8ff', 'center', true);
}

function drawMinimap(ctx, game, cam) {
  const mw = 210, mh = 154, mx = VIEW.w - mw - 12, my = 10;
  ctx.fillStyle = 'rgba(10,16,12,0.78)';
  roundRect(ctx, mx, my, mw, mh, 10);
  ctx.fill();
  const sx = mw / WORLD.w, sy = mh / WORLD.h;
  const w = game.world;
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, mx + 4, my + 4, mw - 8, mh - 8, 6);
  ctx.clip();
  ctx.fillStyle = '#2c5f2a';
  ctx.fillRect(mx + 4, my + 4, mw - 8, mh - 8);
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.ellipse(mx + 4 + w.lake.x * sx, my + 4 + w.lake.y * sy, w.lake.rx * sx, w.lake.ry * sy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d8578';
  ctx.beginPath();
  ctx.arc(mx + 4 + w.tower.x * sx, my + 4 + w.tower.y * sy, 7, 0, Math.PI * 2);
  ctx.fill();
  for (const s of w.structures) {
    ctx.fillStyle = s.kind === 'campfire' ? '#ff9d2e' : s.kind === 'shelter' ? '#e8b25a' : '#c8a06a';
    ctx.fillRect(mx + 4 + s.x * sx - 3, my + 4 + s.y * sy - 3, 6, 6);
  }
  for (const wolf of game.wolves) {
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(mx + 4 + wolf.x * sx, my + 4 + wolf.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + 4 + game.player.x * sx, my + 4 + game.player.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 4 + cam.x * sx, my + 4 + cam.y * sy, VIEW.w * sx, VIEW.h * sy);
  ctx.restore();
  text(ctx, 'MAP — lake W, tower NE', mx + mw / 2, my + mh - 12, 10, '#b9c4b0', 'center');
}

function drawCraftMenu(ctx, game) {
  ctx.fillStyle = 'rgba(5,8,6,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const bw = 620, bh = 420, bx = (VIEW.w - bw) / 2, by = (VIEW.h - bh) / 2;
  ctx.fillStyle = '#16241a';
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 2;
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.stroke();
  text(ctx, '🔨 CRAFTING  —  press C to close', bx + bw / 2, by + 32, 20, '#ffd34d', 'center', true);
  text(ctx, `Wood ${game.inv.wood}   Stone ${game.inv.stone}   Berries ${game.inv.berry}   Cooked ${game.inv.cooked}`, bx + bw / 2, by + 60, 14, '#ffffff', 'center');
  let ry = by + 96;
  RECIPES.forEach((r) => {
    const ok = canCraft(game, r);
    ctx.fillStyle = ok ? 'rgba(255,211,77,0.14)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, bx + 24, ry, bw - 48, 46, 8);
    ctx.fill();
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    text(ctx, `[${r.key}] ${r.name}`, bx + 40, ry + 14, 15, ok ? '#ffffff' : '#8a94a0', 'left', true);
    text(ctx, r.desc, bx + 40, ry + 33, 12, '#b9c4b0', 'left');
    text(ctx, ok ? cost + '  ✓' : cost + (r.needsFire && !nearFire(game) ? '  (need campfire)' : '  ✗'), bx + bw - 40, ry + 23, 13, ok ? '#7ee787' : '#ff8a8a', 'right', true);
    ry += 54;
  });
  text(ctx, 'Builds appear in front of you. Cook needs a lit campfire nearby.', bx + bw / 2, by + bh - 22, 12, '#b9c4b0', 'center');
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(5,10,7,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, '🔥 EMBERFALL 🔥', VIEW.w / 2, 210, 64, '#ffd34d', 'center', true);
  text(ctx, 'A survival game in the pine woods — Mirror Lake, the Ruined Tower, and the Night Howlers', VIEW.w / 2, 270, 18, '#e8e4d8', 'center');
  text(ctx, 'Survive to Day 5. Gather wood and stone, build a campfire and shelter,', VIEW.w / 2, 310, 17, '#ffffff', 'center');
  text(ctx, 'eat when you are hungry, and drive off the wolves when night falls.', VIEW.w / 2, 336, 17, '#ffffff', 'center');
  const lines = [
    'WASD / Arrows — move        E — gather (hold near trees, rocks, bushes)',
    'Mouse click — attack with your spear        C — crafting menu        F — eat food',
    '1–6 — choose hotbar slot        R — rest at your shelter (heals)',
  ];
  let y = 420;
  for (const l of lines) { text(ctx, l, VIEW.w / 2, y, 16, '#d7dce3', 'center'); y += 30; }
  const pulse = 0.6 + Math.sin(game.elapsed * 3) * 0.4;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER or click to begin — Day 1, 06:00', VIEW.w / 2, 560, 22, '#ffd34d', 'center', true);
  ctx.globalAlpha = 1;
  text(ctx, 'Best played in a desktop browser. Sound on for howls and crackling fire.', VIEW.w / 2, 620, 13, '#b9c4b0', 'center');
}

function drawEnd(ctx, game, won) {
  ctx.fillStyle = won ? 'rgba(10,30,14,0.72)' : 'rgba(30,8,8,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  if (won) {
    text(ctx, '🏆 YOU SURVIVED! 🏆', VIEW.w / 2, 260, 52, '#ffd34d', 'center', true);
    text(ctx, `Dawn of Day ${WIN_DAY} — the Howlers are gone, and Emberfall Camp still stands.`, VIEW.w / 2, 320, 18, '#ffffff', 'center');
  } else {
    text(ctx, '💀 YOU DID NOT SURVIVE 💀', VIEW.w / 2, 260, 48, '#ff6b6b', 'center', true);
    text(ctx, `The woods claimed you on Day ${game.day} at ${clockText(game)}.`, VIEW.w / 2, 320, 18, '#ffffff', 'center');
  }
  text(ctx, `Days survived: ${game.day - 1}   •   Wolves slain: ${game.stats.kills}   •   Wood ${game.stats.wood}   Stone ${game.stats.stone}   Berries ${game.stats.berry}`, VIEW.w / 2, 380, 16, '#d7dce3', 'center');
  text(ctx, `Built: ${game.stats.built} structures   •   Meals eaten: ${game.stats.eaten}`, VIEW.w / 2, 412, 16, '#d7dce3', 'center');
  text(ctx, 'Press R to play again', VIEW.w / 2, 500, 22, '#ffd34d', 'center', true);
}

export { VIEW };
