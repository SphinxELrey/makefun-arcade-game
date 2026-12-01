// Starfall Harvest — everything the player sees, drawn on one canvas.
// The HUD is drawn here too, so the screenshots carry the score, the lives
// and the wave number with no DOM at all. All art is code: gradients,
// polygons and glow, never an image file.

import { VIEW, PLAYER, SCORE, COLORS } from './config.js';
import { multiplier } from './world.js';

// A four-point star (a diamond with concave sides), centred at (x, y).
function starPath(ctx, x, y, r, pinch = 0.28) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * pinch, y - r * pinch, x + r, y);
  ctx.quadraticCurveTo(x + r * pinch, y + r * pinch, x, y + r);
  ctx.quadraticCurveTo(x - r * pinch, y + r * pinch, x - r, y);
  ctx.quadraticCurveTo(x - r * pinch, y - r * pinch, x, y - r);
  ctx.closePath();
}

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.25, y - s * 0.1, x - s * 0.7, y - s, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.7, y - s, x + s * 1.25, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Gradients that never move are built once and reused every frame.
let skyGradient = null;
let bloomGradients = null;
let moonGlowGradient = null;

function drawSky(ctx, world) {
  if (!skyGradient) {
    skyGradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    skyGradient.addColorStop(0, COLORS.skyTop);
    skyGradient.addColorStop(0.55, COLORS.skyMid);
    skyGradient.addColorStop(1, COLORS.skyBottom);
  }
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Two soft nebula blooms, fixed in place.
  if (!bloomGradients) {
    const blooms = [
      { x: 240, y: 170, r: 220, c: 'rgba(122, 92, 255, 0.16)' },
      { x: 1020, y: 300, r: 260, c: 'rgba(255, 111, 165, 0.10)' },
      { x: 640, y: 90, r: 180, c: 'rgba(89, 230, 255, 0.08)' },
    ];
    bloomGradients = blooms.map((b) => {
      const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      rg.addColorStop(0, b.c);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      return { x: b.x, y: b.y, r: b.r, g: rg };
    });
  }
  for (const b of bloomGradients) {
    ctx.fillStyle = b.g;
    ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }

  // Twinkling stars.
  for (const s of world.stars) {
    const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(world.time * s.speed + s.phase));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#dfe6ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The moon, low and bright in the upper right.
  const mx = 1090;
  const my = 110;
  if (!moonGlowGradient) {
    moonGlowGradient = ctx.createRadialGradient(mx, my, 10, mx, my, 130);
    moonGlowGradient.addColorStop(0, COLORS.moonGlow);
    moonGlowGradient.addColorStop(1, 'rgba(0,0,0,0)');
  }
  ctx.fillStyle = moonGlowGradient;
  ctx.fillRect(mx - 130, my - 130, 260, 260);
  ctx.fillStyle = COLORS.moon;
  ctx.beginPath();
  ctx.arc(mx, my, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(190, 175, 140, 0.5)';
  ctx.beginPath();
  ctx.arc(mx - 14, my - 8, 9, 0, Math.PI * 2);
  ctx.arc(mx + 12, my + 14, 6, 0, Math.PI * 2);
  ctx.arc(mx + 18, my - 16, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawGround(ctx) {
  ctx.fillStyle = COLORS.ground;
  ctx.beginPath();
  ctx.moveTo(0, VIEW.groundY);
  ctx.quadraticCurveTo(320, VIEW.groundY - 26, 640, VIEW.groundY);
  ctx.quadraticCurveTo(960, VIEW.groundY + 18, 1280, VIEW.groundY - 8);
  ctx.lineTo(1280, VIEW.height);
  ctx.lineTo(0, VIEW.height);
  ctx.closePath();
  ctx.fill();
  // A glowing horizon line.
  ctx.strokeStyle = COLORS.groundLine;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = COLORS.groundLine;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, VIEW.groundY);
  ctx.quadraticCurveTo(320, VIEW.groundY - 26, 640, VIEW.groundY);
  ctx.quadraticCurveTo(960, VIEW.groundY + 18, 1280, VIEW.groundY - 8);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const x = p.x;
  const y = PLAYER.y + p.bob;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.tilt);
  if (p.hurt > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(world.time * 40);

  // The net: a golden half-ellipse rim with mesh lines, held above the skiff.
  const netY = PLAYER.netTop - y;
  ctx.strokeStyle = COLORS.net;
  ctx.lineWidth = 3;
  ctx.shadowColor = COLORS.net;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.ellipse(0, netY, PLAYER.netHalfWidth, 16, 0, Math.PI, 0);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(i * 20, netY);
    ctx.lineTo(i * 12, netY + 15);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, netY + 7, PLAYER.netHalfWidth - 8, 9, 0, 0, Math.PI);
  ctx.stroke();

  // The sailor: a small head with a pointed teal hat, peeking over the hull.
  ctx.fillStyle = COLORS.playerSkin;
  ctx.beginPath();
  ctx.arc(0, -18, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.playerHat;
  ctx.beginPath();
  ctx.moveTo(-14, -24);
  ctx.quadraticCurveTo(0, -52, 16, -26);
  ctx.quadraticCurveTo(0, -18, -14, -24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1b1b2e';
  ctx.beginPath();
  ctx.arc(-5, -18, 1.8, 0, Math.PI * 2);
  ctx.arc(5, -18, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // The hull: a warm little skiff with a trim stripe and a star badge.
  ctx.fillStyle = COLORS.playerHull;
  ctx.beginPath();
  ctx.moveTo(-42, -8);
  ctx.lineTo(42, -8);
  ctx.lineTo(30, 16);
  ctx.quadraticCurveTo(0, 22, -30, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.playerTrim;
  ctx.fillRect(-40, -8, 80, 4);
  ctx.fillStyle = COLORS.comet;
  starPath(ctx, 0, 5, 7, 0.3);
  ctx.fill();
  ctx.restore();
}

function drawFall(ctx, f) {
  const sway = Math.sin(f.wobble) * (f.kind === 'comet' ? 26 : 8);
  const x = f.x + sway;
  const y = f.y;
  ctx.save();
  if (f.kind === 'shard') {
    ctx.shadowColor = COLORS.shard;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.shard;
    ctx.translate(x, y);
    ctx.rotate(f.angle * 0.4);
    starPath(ctx, 0, 0, f.size, 0.3);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.shardCore;
    starPath(ctx, 0, 0, f.size * 0.45, 0.3);
    ctx.fill();
  } else if (f.kind === 'comet') {
    // A long sparkling tail behind the head.
    for (let i = 0; i < f.trail.length; i++) {
      const t = f.trail[i];
      const k = i / f.trail.length;
      ctx.globalAlpha = k * 0.7;
      ctx.fillStyle = COLORS.comet;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 2 + k * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = COLORS.comet;
    ctx.shadowBlur = 18;
    ctx.fillStyle = COLORS.comet;
    ctx.translate(x, y);
    ctx.rotate(f.angle * 0.3);
    starPath(ctx, 0, 0, f.size, 0.26);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.cometCore;
    starPath(ctx, 0, 0, f.size * 0.5, 0.26);
    ctx.fill();
  } else if (f.kind === 'meteor') {
    ctx.translate(x, y);
    ctx.rotate(f.angle);
    ctx.fillStyle = COLORS.meteorRock;
    ctx.strokeStyle = COLORS.meteor;
    ctx.lineWidth = 2;
    ctx.shadowColor = COLORS.meteor;
    ctx.shadowBlur = 10;
    const r = f.size;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = r * (0.82 + 0.18 * Math.sin(i * 2.7 + f.wobble));
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = COLORS.meteorCrack;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.2);
    ctx.lineTo(0, r * 0.1);
    ctx.lineTo(r * 0.35, -r * 0.35);
    ctx.moveTo(-r * 0.1, r * 0.45);
    ctx.lineTo(r * 0.2, r * 0.15);
    ctx.stroke();
  } else {
    // heart
    ctx.shadowColor = COLORS.heart;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.heart;
    heartPath(ctx, x, y, f.size);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.heartCore;
    heartPath(ctx, x - 2, y - 2, f.size * 0.5);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, world) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawPopups(ctx, world) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
  for (const p of world.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, (p.life / p.maxLife) * 1.6));
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world) {
  // Score, big and centred at the top.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.textDim;
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('S C O R E', VIEW.width / 2, 34);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = COLORS.shard;
  ctx.shadowBlur = 10;
  ctx.fillText(String(world.score), VIEW.width / 2, 76);
  ctx.shadowBlur = 0;

  // Combo badge under the score once it matters.
  const mult = multiplier(world);
  if (world.combo >= SCORE.comboStep) {
    const label = `COMBO x${mult}`;
    ctx.font = 'bold 19px "Trebuchet MS", Verdana, sans-serif';
    const w = ctx.measureText(label).width + 28;
    roundRect(ctx, VIEW.width / 2 - w / 2, 88, w, 30, 15);
    ctx.fillStyle = 'rgba(255, 201, 60, 0.2)';
    ctx.fill();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(label, VIEW.width / 2, 109);
  }

  // Lives as hearts, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.textDim;
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('L I V E S', 28, 34);
  for (let i = 0; i < PLAYER.maxLives; i++) {
    const hx = 44 + i * 34;
    const hy = 56;
    if (i < world.lives) {
      ctx.shadowColor = COLORS.heart;
      ctx.shadowBlur = 8;
      ctx.fillStyle = COLORS.heart;
    } else {
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 111, 165, 0.18)';
    }
    heartPath(ctx, hx, hy, 11);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Wave, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.textDim;
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('W A V E', VIEW.width - 28, 34);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = COLORS.gold;
  ctx.shadowBlur = 10;
  ctx.fillText(String(world.wave), VIEW.width - 28, 76);
  ctx.shadowBlur = 0;
  ctx.restore();

  // The wave-up banner, centre screen, fading.
  if (world.banner) {
    const a = Math.max(0, Math.min(1, world.banner.life / world.banner.maxLife));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 54px "Trebuchet MS", Verdana, sans-serif';
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 22;
    ctx.fillText(world.banner.text, VIEW.width / 2, 300);
    ctx.restore();
  }
}

function drawTitle(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 30, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('★ ★ ★', VIEW.width / 2, 168);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 84px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = COLORS.shard;
  ctx.shadowBlur = 26;
  ctx.fillText('STARFALL', VIEW.width / 2, 258);
  ctx.fillText('HARVEST', VIEW.width / 2, 342);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.textDim;
  ctx.font = '22px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Catch the falling stars. Dodge the meteors. Keep the combo alive.', VIEW.width / 2, 392);
  ctx.fillStyle = COLORS.shard;
  ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
  const blink = 0.65 + 0.35 * Math.sin(world.time * 3);
  ctx.globalAlpha = blink;
  ctx.fillText('PRESS ENTER OR CLICK TO START', VIEW.width / 2, 470);
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.textDim;
  ctx.font = '18px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('← → or mouse to move  ·  P pause  ·  M mute  ·  R restart', VIEW.width / 2, 516);
  if (world.best > 0) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`BEST SCORE  ${world.best}`, VIEW.width / 2, 536);
  }
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 30, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 350);
  ctx.fillStyle = COLORS.textDim;
  ctx.font = '22px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Press P to keep playing', VIEW.width / 2, 400);
  ctx.restore();
}

function drawGameOver(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 30, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.danger;
  ctx.font = 'bold 76px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = COLORS.danger;
  ctx.shadowBlur = 24;
  ctx.fillText('GAME OVER', VIEW.width / 2, 250);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.textDim;
  ctx.font = 'bold 18px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('F I N A L   S C O R E', VIEW.width / 2, 312);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 72px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = COLORS.gold;
  ctx.shadowBlur = 16;
  ctx.fillText(String(world.score), VIEW.width / 2, 392);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.text;
  ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`Wave ${world.wave}  ·  ${world.catches} stars caught`, VIEW.width / 2, 446);
  if (world.best > 0) {
    ctx.fillStyle = world.score >= world.best && world.score > 0 ? COLORS.gold : COLORS.textDim;
    ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
    const bestLine = world.score >= world.best && world.score > 0 ? `★ NEW BEST  ${world.best} ★` : `Best  ${world.best}`;
    ctx.fillText(bestLine, VIEW.width / 2, 488);
  }
  const blink = 0.65 + 0.35 * Math.sin(world.time * 3);
  ctx.globalAlpha = blink;
  ctx.fillStyle = COLORS.shard;
  ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', VIEW.width / 2, 556);
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function render(ctx, world) {
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawSky(ctx, world);
  drawGround(ctx);
  for (const f of world.falls) drawFall(ctx, f);
  drawPlayer(ctx, world);
  drawParticles(ctx, world);
  drawPopups(ctx, world);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255, 60, 50, ${world.flash * 0.28})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  drawHud(ctx, world);
  if (world.mode === 'title') drawTitle(ctx, world);
  else if (world.mode === 'paused') drawPaused(ctx);
  else if (world.mode === 'gameover') drawGameOver(ctx, world);
  ctx.restore();
}
