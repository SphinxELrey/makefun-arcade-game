// Starfall Harvest — screenshot staging.
// When the page opens with ?shot=start|play|comet|gameover, this module
// arranges the world into a fixed, photogenic scene for that shot and freezes
// the clock, so the same URL always renders the same picture. The screenshot
// tool waits for window.__shotReady, which main.js sets after the first draw.
// Normal play (no ?shot) is untouched by this file.

import { VIEW, PLAYER } from './config.js';
import { makeRng, range, int } from './random.js';

function makeFall(rng, kind, x, y, extra = {}) {
  const fall = {
    kind,
    x,
    y,
    vy: kind === 'comet' ? 330 : kind === 'meteor' ? 220 : kind === 'heart' ? 125 : 190,
    spin: range(rng, -1, 1),
    angle: rng() * Math.PI * 2,
    size: kind === 'comet' ? 17 : kind === 'meteor' ? 18 : kind === 'heart' ? 15 : int(rng, 11, 14),
    wobble: rng() * Math.PI * 2,
    wobbleSpeed: range(rng, 0.6, 1.8),
    trail: [],
    ...extra,
  };
  if (kind === 'comet') {
    for (let i = 0; i < 12; i++) {
      fall.trail.push({ x: x - (12 - i) * 3, y: y - (12 - i) * 16 });
    }
  }
  return fall;
}

function sprinkle(rng, world, kinds, count, yMin, yMax) {
  for (let i = 0; i < count; i++) {
    const kind = kinds[i % kinds.length];
    world.falls.push(makeFall(rng, kind, range(rng, 70, VIEW.width - 70), range(rng, yMin, yMax)));
  }
}

function scatterBurst(world, x, y, color, count, speed, sizeMul = 1) {
  // The shot clock is frozen, so a burst staged at one point would read as a
  // single dot. Spread each spark along its flight path, as if it had already
  // been flying for a fraction of a second, and age its life to match.
  for (let i = 0; i < count; i++) {
    const a = world.rng() * Math.PI * 2;
    const v = range(world.rng, speed * 0.3, speed);
    const vx = Math.cos(a) * v;
    const vy = Math.sin(a) * v - 40;
    const flown = range(world.rng, 0.15, 0.45);
    const life = range(world.rng, 0.4, 0.8);
    world.particles.push({
      x: x + vx * flown,
      y: y + vy * flown + 130 * flown * flown,
      vx, vy,
      life: Math.max(0.15, life - flown),
      maxLife: 0.8,
      color,
      size: range(world.rng, 1.5, 3.5) * sizeMul,
    });
  }
}

// Arrange one of the four cover scenes. Returns true when a scene was set.
export function stageShot(world, name, seed) {
  const rng = makeRng(seed);
  world.rng = rng;
  world.time = 2.0; // frozen: twinkle, bobbing and blinking never move
  world.falls = [];
  world.particles = [];
  world.popups = [];
  world.banner = null;
  world.shake = 0;
  world.flash = 0;
  world.player.hurt = 0;
  world.player.tilt = 0.1;

  if (name === 'start') {
    world.mode = 'title';
    world.score = 0;
    world.best = 2480;
    world.lives = 3;
    world.combo = 0;
    world.catches = 0;
    world.wave = 1;
    world.player.x = VIEW.width / 2;
    sprinkle(rng, world, ['shard', 'shard', 'comet'], 5, 120, 420);
    return true;
  }

  if (name === 'play') {
    world.mode = 'playing';
    world.score = 1250;
    world.best = 2480;
    world.lives = 3;
    world.combo = 12;
    world.catches = 47;
    world.wave = 3;
    world.player.x = 620;
    world.player.tilt = 0.16;
    sprinkle(rng, world, ['shard', 'shard', 'shard', 'meteor'], 8, 90, 480);
    world.falls.push(makeFall(rng, 'comet', 880, 210));
    world.falls.push(makeFall(rng, 'heart', 350, 300));
    world.falls.push(makeFall(rng, 'shard', 612, 540));
    scatterBurst(world, 612, 540, '#59e6ff', 12, 190);
    world.popups.push({ x: 612, y: 500, text: '+30', color: '#e8fbff', life: 0.9, maxLife: 1.1 });
    return true;
  }

  if (name === 'comet') {
    world.mode = 'playing';
    world.score = 1890;
    world.best = 2480;
    world.lives = 4;
    world.combo = 22;
    world.catches = 68;
    world.wave = 4;
    world.player.x = 640;
    world.player.tilt = -0.08;
    sprinkle(rng, world, ['shard', 'shard', 'meteor'], 6, 80, 400);
    const comet = makeFall(rng, 'comet', 648, 520);
    world.falls.push(comet);
    scatterBurst(world, 648, 520, '#ffc93c', 34, 300, 2.4);
    scatterBurst(world, 648, 520, '#fff6d8', 14, 180, 2.0);
    scatterBurst(world, 648, 520, '#ff9f43', 12, 220, 1.8);
    world.popups.push({ x: 648, y: 470, text: '+250', color: '#fff6d8', life: 1.0, maxLife: 1.1 });
    return true;
  }

  if (name === 'gameover') {
    world.mode = 'gameover';
    world.score = 2480;
    world.best = 2480;
    world.lives = 0;
    world.combo = 0;
    world.catches = 86;
    world.wave = 5;
    world.player.x = 560;
    world.player.hurt = 0.9;
    world.player.tilt = -0.2;
    sprinkle(rng, world, ['shard', 'shard'], 4, 100, 380);
    scatterBurst(world, 700, VIEW.groundY - 10, '#ff5a4e', 20, 300);
    scatterBurst(world, 700, VIEW.groundY - 10, '#ffb03c', 10, 200);
    return true;
  }

  return false;
}

// Read the shot parameters out of the page URL.
export function readShotParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = parseInt(params.get('seed') || '7', 10) || 7;
  return { shot, seed };
}
