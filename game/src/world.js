// Starfall Harvest — the game's state and its update step.
// This file owns everything that changes over time: the sailor, the falling
// objects, the particles, the score, the combo, the waves and the lives.
// It knows nothing about drawing (render.js) or sound (sound.js); it only
// reports events through the `events` list the main loop drains each frame.

import { VIEW, PLAYER, FALL, SPAWN, SCORE, COLORS } from './config.js';
import { makeRng, range, int, chance } from './random.js';

export function createWorld(seed = 20261201) {
  const rng = makeRng(seed);
  const world = {
    mode: 'title', // title | playing | paused | gameover
    time: 0,
    score: 0,
    best: 0,
    lives: PLAYER.startLives,
    combo: 0,
    catches: 0,
    wave: 1,
    spawnTimer: 0.4,
    shake: 0,
    flash: 0,
    banner: null, // { text, life }
    player: { x: VIEW.width / 2, tilt: 0, hurt: 0, bob: 0 },
    falls: [],
    particles: [],
    popups: [],
    events: [], // { type: 'catch'|'comet'|'hit'|'heart'|'wave'|'over'|'miss', ... }
    stars: [],
    rng,
  };

  // A fixed night sky: 150 stars with their own twinkle phase and drift.
  for (let i = 0; i < 150; i++) {
    world.stars.push({
      x: rng() * VIEW.width,
      y: rng() * (VIEW.groundY - 120),
      r: range(rng, 0.6, 2.1),
      phase: rng() * Math.PI * 2,
      speed: range(rng, 0.4, 1.6),
    });
  }
  return world;
}

export function multiplier(world) {
  return 1 + Math.min(Math.floor(world.combo / SCORE.comboStep), SCORE.comboMax - 1);
}

export function startRun(world) {
  world.mode = 'playing';
  world.score = 0;
  world.lives = PLAYER.startLives;
  world.combo = 0;
  world.catches = 0;
  world.wave = 1;
  world.spawnTimer = 0.5;
  world.falls = [];
  world.particles = [];
  world.popups = [];
  world.banner = null;
  world.shake = 0;
  world.flash = 0;
  world.player.x = VIEW.width / 2;
  world.player.tilt = 0;
  world.player.hurt = 0;
}

function spawnFall(world) {
  const rng = world.rng;
  const wave = world.wave;
  const roll = rng();
  const meteorP = Math.min(SPAWN.meteorChance + SPAWN.meteorPerWave * (wave - 1), SPAWN.meteorChanceMax);
  let kind = 'shard';
  if (roll < meteorP) kind = 'meteor';
  else if (roll < meteorP + SPAWN.cometChance) kind = 'comet';
  else if (roll < meteorP + SPAWN.cometChance + SPAWN.heartChance && world.lives < PLAYER.maxLives) kind = 'heart';

  const speed = Math.pow(FALL.waveSpeed, wave - 1);
  const fall = {
    kind,
    x: range(rng, 50, VIEW.width - 50),
    y: -30,
    vy: 0,
    spin: range(rng, -1.2, 1.2),
    angle: rng() * Math.PI * 2,
    size: kind === 'comet' ? 17 : kind === 'meteor' ? int(rng, 15, 21) : kind === 'heart' ? 15 : int(rng, 11, 14),
    wobble: rng() * Math.PI * 2,
    wobbleSpeed: range(rng, 0.6, 1.8),
    trail: [],
  };
  if (kind === 'shard') fall.vy = range(rng, FALL.shardMin, FALL.shardMax) * speed;
  else if (kind === 'comet') fall.vy = FALL.comet * speed;
  else if (kind === 'meteor') fall.vy = range(rng, FALL.meteorMin, FALL.meteorMax) * speed;
  else fall.vy = FALL.heart * speed;
  world.falls.push(fall);
}

function burst(world, x, y, color, count, speed, life = 0.6) {
  for (let i = 0; i < count; i++) {
    const a = world.rng() * Math.PI * 2;
    const v = range(world.rng, speed * 0.3, speed);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 40,
      life: range(world.rng, life * 0.6, life),
      maxLife: life,
      color,
      size: range(world.rng, 1.5, 3.5),
    });
  }
}

function popup(world, x, y, text, color) {
  world.popups.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

function catchFall(world, fall, index) {
  world.falls.splice(index, 1);
  world.combo += 1;
  world.catches += 1;
  const mult = multiplier(world);
  if (fall.kind === 'shard') {
    const pts = SCORE.shard * mult;
    world.score += pts;
    burst(world, fall.x, fall.y, COLORS.shard, 12, 190);
    popup(world, fall.x, fall.y - 14, `+${pts}`, COLORS.shardCore);
    world.events.push({ type: 'catch', combo: world.combo });
  } else if (fall.kind === 'comet') {
    const pts = SCORE.comet * mult;
    world.score += pts;
    burst(world, fall.x, fall.y, COLORS.comet, 22, 280, 0.9);
    popup(world, fall.x, fall.y - 18, `+${pts}`, COLORS.cometCore);
    world.events.push({ type: 'comet', combo: world.combo });
  } else {
    world.lives = Math.min(world.lives + 1, PLAYER.maxLives);
    burst(world, fall.x, fall.y, COLORS.heart, 16, 200, 0.8);
    popup(world, fall.x, fall.y - 14, '+1 LIFE', COLORS.heartCore);
    world.events.push({ type: 'heart' });
  }
  const nextWave = 1 + Math.floor(world.catches / SCORE.catchesPerWave);
  if (nextWave > world.wave) {
    world.wave = nextWave;
    world.banner = { text: `WAVE ${world.wave}`, life: 1.6, maxLife: 1.6 };
    world.events.push({ type: 'wave', wave: world.wave });
  }
}

function hitByMeteor(world, fall, index) {
  world.falls.splice(index, 1);
  world.lives -= 1;
  world.combo = 0;
  world.shake = 14;
  world.flash = 0.5;
  world.player.hurt = 0.9;
  burst(world, fall.x, fall.y, COLORS.meteor, 24, 320, 0.9);
  burst(world, fall.x, fall.y, COLORS.meteorCrack, 10, 200, 0.7);
  popup(world, world.player.x, PLAYER.netTop - 30, 'OUCH!', COLORS.danger);
  world.events.push({ type: 'hit' });
  if (world.lives <= 0) {
    world.lives = 0;
    world.mode = 'gameover';
    if (world.score > world.best) world.best = world.score;
    world.events.push({ type: 'over', score: world.score, wave: world.wave, catches: world.catches });
  }
}

export function updateWorld(world, input, dt) {
  world.time += dt;
  world.events.length = 0;

  // Screen shake and the red hurt flash decay every frame.
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 34);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 1.4);
  if (world.banner) {
    world.banner.life -= dt;
    if (world.banner.life <= 0) world.banner = null;
  }
  if (world.player.hurt > 0) world.player.hurt -= dt;

  // Particles and popups always animate, even on the title screen.
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.popups.length - 1; i >= 0; i--) {
    const p = world.popups[i];
    p.y -= 46 * dt;
    p.life -= dt;
    if (p.life <= 0) world.popups.splice(i, 1);
  }

  if (world.mode !== 'playing') return;

  // --- steering: keys give velocity, the mouse pulls the sailor toward it ---
  const dir = input.steer();
  const target = input.mouseX;
  if (dir !== 0) {
    world.player.x += dir * PLAYER.speed * dt;
    world.player.tilt += ((dir * 0.22) - world.player.tilt) * Math.min(1, dt * 12);
  } else if (target !== null && target !== undefined) {
    const dx = target - world.player.x;
    world.player.x += dx * Math.min(1, dt * 14);
    world.player.tilt += ((Math.max(-1, Math.min(1, dx / 160)) * 0.22) - world.player.tilt) * Math.min(1, dt * 12);
  } else {
    world.player.tilt += (0 - world.player.tilt) * Math.min(1, dt * 10);
  }
  world.player.x = Math.max(56, Math.min(VIEW.width - 56, world.player.x));
  world.player.bob = Math.sin(world.time * 3.2) * 2;

  // --- spawning ---
  const interval = Math.max(
    SPAWN.minInterval,
    SPAWN.baseInterval - SPAWN.intervalPerWave * (world.wave - 1),
  );
  world.spawnTimer -= dt;
  if (world.spawnTimer <= 0) {
    spawnFall(world);
    world.spawnTimer = interval * range(world.rng, 0.75, 1.25);
  }

  // --- falling objects ---
  for (let i = world.falls.length - 1; i >= 0; i--) {
    const f = world.falls[i];
    f.y += f.vy * dt;
    f.angle += f.spin * dt;
    f.wobble += f.wobbleSpeed * dt;
    const sway = Math.sin(f.wobble) * (f.kind === 'comet' ? 26 : 8);
    const fx = f.x + sway;
    if (f.kind === 'comet') {
      f.trail.push({ x: fx, y: f.y });
      if (f.trail.length > 14) f.trail.shift();
    }

    // The net catches shards, comets and hearts.
    if (f.kind !== 'meteor' && f.y >= PLAYER.netTop && f.y <= PLAYER.netTop + 26) {
      if (Math.abs(fx - world.player.x) < PLAYER.netHalfWidth) {
        catchFall(world, f, i);
        continue;
      }
    }
    // A meteor only hurts when it reaches the sailor's body.
    if (f.kind === 'meteor' && f.y >= PLAYER.y - 46 && f.y <= PLAYER.y + 16) {
      if (Math.abs(fx - world.player.x) < 52) {
        hitByMeteor(world, f, i);
        continue;
      }
    }
    // Anything that reaches the ground is gone.
    if (f.y > VIEW.groundY + 24) {
      if (f.kind === 'shard' || f.kind === 'comet') {
        if (world.combo >= 5) popup(world, fx, VIEW.groundY - 30, 'COMBO LOST', COLORS.textDim);
        if (world.combo > 0) {
          world.combo = 0;
          world.events.push({ type: 'miss' });
        }
      } else if (f.kind === 'meteor') {
        burst(world, fx, VIEW.groundY, COLORS.meteorCrack, 8, 120, 0.5);
      }
      world.falls.splice(i, 1);
    }
  }
}
