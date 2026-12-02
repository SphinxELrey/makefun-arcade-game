// Starfall Harvest — the game's state and update step: everything that changes over time.
import { VIEW, PLAYER, FALL, SPAWN, SCORE, SHOWER, CONSTELLATION, VOID, SHIELD, GOLDEN, COLORS, SKY, FEEL } from './config.js';
import { makeRng, range, int } from './random.js';

export function createWorld(seed = 20261201) {
  const rng = makeRng(seed);
  const world = {
    mode: 'title', // title | playing | paused | gameover
    time: 0,
    score: 0,
    best: 0,
    lives: PLAYER.startLives,
    combo: 0,
    bestCombo: 0, // the best combo of this run, shown on the game-over screen
    catches: 0,
    novas: 0, // nova shards caught this run
    grazes: 0, // meteors that threaded past the sailor without touching
    perfects: 0, // perfect edge catches this run
    perfectStreak: 0, // perfect catches in a row, for the FLAWLESS bonus
    flawless: 0, // FLAWLESS bonuses earned this run
    hits: 0, // meteors that landed on the sailor this run
    voidHits: 0, // void shards that landed on the sailor this run
    spawned: 0, // shard, comet and nova drops generated this run
    shardCatches: 0, // shard, comet and nova drops caught this run
    shield: false, // a shield halo is up: it blocks the next hit, then shatters
    golden: 0, // seconds left of golden hour; 0 means normal scoring
    constellations: 0, // constellations completed this run
    constellation: { index: 0, got: 0, points: [] }, // the constellation being stitched now
    constellationLines: null, // { points, life, maxLife } of the last completed constellation
    shower: 0, // seconds left of a meteor shower; 0 means the sky is calm
    wave: 1,
    deathReason: null, // why the run ended, in plain words, for the game-over screen
    hitStop: 0, // seconds left of the freeze-frame after a meteor hit
    spawnTimer: 0.4,
    shake: 0,
    flash: 0,
    invuln: 0, // seconds left of post-hit invulnerability; meteors cannot hurt in it
    comboGrace: 0, // seconds left of combo grace after a miss; a second miss breaks it
    banner: null, // { text, life }
    player: { x: VIEW.width / 2, tilt: 0, hurt: 0, bob: 0, vx: 0 },
    falls: [],
    particles: [],
    popups: [],
    events: [], // { type: 'catch'|'comet'|'hit'|'heart'|'wave'|'over'|'miss', ... }
    stars: [],
    shooters: [], // occasional shooting stars: pure sky dressing, no gameplay
    shooterTimer: 5, // seconds until the first streak
    rng,
  };

  // A fixed night sky: 200 stars with their own size, twinkle phase and
  // drift, so the sky reads as a full night instead of a dark backdrop.
  // Most are soft cream dots; some are warm gold, and a rare few are
  // aurora teal — the v7 palette only, so the whole sky is one family.
  const starTints = ['#FFF3C4', '#FFF3C4', '#FFD166', '#FFD166', '#FFC94D', '#4ECDC4', '#FFF3C4'];
  for (let i = 0; i < SKY.stars; i++) {
    world.stars.push({
      x: rng() * VIEW.width,
      y: rng() * (VIEW.groundY - 120),
      r: range(rng, 0.5, 2.6),
      phase: rng() * Math.PI * 2,
      speed: range(rng, 0.4, 1.6),
      tint: starTints[Math.floor(rng() * starTints.length)],
      bright: false,
    });
  }
  for (let i = 0; i < SKY.brightStars; i++) {
    const s = world.stars[Math.floor(rng() * world.stars.length)];
    s.bright = true;
    s.r = range(rng, 2.4, 3.4);
  }
  return world;
}

// How far a fall sways side to side as it drops: comets drift wide, and a
// nova shard zigzags hard — the zigzag is how the player spots it. A void
// shard sways a little, like a slow meteor; a shield star barely sways.
export function swayOf(fall) {
  return fall.kind === 'nova' ? 40 : fall.kind === 'comet' ? 26 : fall.kind === 'void' ? 12 : 8;
}

// Shards that slipped past: generated minus caught, never below zero —
// the game-over screen's honest count of what the net missed.
export function missedCount(world) {
  return Math.max(0, (world.spawned || 0) - (world.shardCatches || 0));
}

export function multiplier(world) {
  return 1 + Math.min(Math.floor(world.combo / SCORE.comboStep), SCORE.comboMax - 1);
}

// The sailor's speed grows a little with each wave (capped), so the sailor
// keeps up as the falls get faster instead of the late game turning to luck.
export function playerSpeed(world) {
  const bonus = Math.min(PLAYER.speedMaxBonus, PLAYER.speedPerWave * (world.wave - 1));
  return PLAYER.speed * (1 + bonus);
}

// The meteor chance right now: the base wave chance, boosted while a
// meteor shower is running. Exported so probes can check it directly.
export function meteorChanceFor(world) {
  const base = Math.min(SPAWN.meteorChance + SPAWN.meteorPerWave * (world.wave - 1), SPAWN.meteorChanceMax);
  return world.shower > 0
    ? Math.min(base + SHOWER.meteorBonus, SHOWER.meteorChanceMax)
    : base;
}

// The spawn interval right now: the base wave interval, much shorter while
// a meteor shower is running. Exported so probes can check it directly.
export function spawnIntervalFor(world) {
  const base = Math.max(SPAWN.minInterval, SPAWN.baseInterval - SPAWN.intervalPerWave * (world.wave - 1));
  return world.shower > 0 ? base * SHOWER.intervalFactor : base;
}

export function startRun(world) {
  world.mode = 'playing';
  world.score = 0;
  world.lives = PLAYER.startLives;
  world.combo = 0;
  world.bestCombo = 0;
  world.catches = 0;
  world.novas = 0;
  world.grazes = 0;
  world.perfects = 0;
  world.perfectStreak = 0;
  world.flawless = 0;
  world.hits = 0;
  world.voidHits = 0;
  world.spawned = 0;
  world.shardCatches = 0;
  world.shield = false;
  world.golden = 0;
  world.constellations = 0;
  world.constellation = { index: 0, got: 0, points: [] };
  world.constellationLines = null;
  world.shower = 0;
  world.wave = 1;
  world.deathReason = null;
  world.hitStop = 0;
  world.spawnTimer = 0.5;
  world.falls = [];
  world.particles = [];
  world.popups = [];
  world.banner = null;
  world.shake = 0;
  world.flash = 0;
  world.invuln = 0;
  world.comboGrace = 0;
  world.shooters = [];
  world.shooterTimer = range(world.rng, 4, 8);
  world.player.x = VIEW.width / 2;
  world.player.tilt = 0;
  world.player.hurt = 0;
  world.player.vx = 0;
}

// A shooting star streaks across the sky: bright head, fading tail, gone in
// about a second. Pure dressing — it never touches gameplay or scoring.
function spawnShooter(world) {
  const rng = world.rng;
  const dir = rng() < 0.5 ? -1 : 1;
  const speed = range(rng, 380, 560);
  const life = range(rng, 0.9, 1.3);
  world.shooters.push({
    x: dir < 0 ? range(rng, 700, 1180) : range(rng, 100, 580),
    y: range(rng, 40, 200),
    vx: dir * speed,
    vy: range(rng, 170, 280),
    life,
    maxLife: life,
  });
}

function spawnFall(world) {
  const rng = world.rng;
  const wave = world.wave;
  const roll = rng();
  const meteorP = meteorChanceFor(world);
  // During a shower everything falls faster, so the storm feels like one.
  const speed = Math.pow(FALL.waveSpeed, wave - 1) * (world.shower > 0 ? SHOWER.speedFactor : 1);
  const heartEligible = world.lives < PLAYER.maxLives;
  let kind = 'shard';
  if (roll < meteorP) kind = 'meteor';
  else if (roll < meteorP + SPAWN.cometChance) kind = 'comet';
  else if (heartEligible && roll < meteorP + SPAWN.cometChance + SPAWN.heartChance) kind = 'heart';
  // A void shard is a dark orb in the middle of the roll: from wave 3,
  // about one spawn in twelve. It sits under the nova's top band, so the
  // two never collide.
  else if (wave >= VOID.minWave && roll < meteorP + SPAWN.cometChance + (heartEligible ? SPAWN.heartChance : 0) + VOID.chance) kind = 'void';
  // A golden shield star is the rarest good drop: just under the nova's band.
  else if (roll >= 1 - SPAWN.novaChance - SHIELD.chance && roll < 1 - SPAWN.novaChance) kind = 'shield';
  // A nova shard is the top of the roll: rare, and never mistaken for a shard.
  else if (roll >= 1 - SPAWN.novaChance) kind = 'nova';
  // Every shard, comet and nova that appears counts toward the missed
  // tally on the game-over screen.
  if (kind === 'shard' || kind === 'comet' || kind === 'nova') world.spawned += 1;

  const fall = {
    kind,
    x: range(rng, 50, VIEW.width - 50),
    y: -30,
    vy: 0,
    spin: range(rng, -1.2, 1.2),
    angle: rng() * Math.PI * 2,
    size: kind === 'comet' ? 17 : kind === 'meteor' ? int(rng, 15, 21) : kind === 'heart' ? 15 : kind === 'nova' ? 16 : kind === 'void' ? 16 : kind === 'shield' ? 16 : int(rng, 11, 14),
    wobble: rng() * Math.PI * 2,
    wobbleSpeed: kind === 'nova' ? range(rng, 2.6, 3.4) : range(rng, 0.6, 1.8),
    trail: [],
  };
  if (kind === 'shard') fall.vy = range(rng, FALL.shardMin, FALL.shardMax) * speed;
  else if (kind === 'comet') fall.vy = FALL.comet * speed;
  else if (kind === 'meteor') fall.vy = range(rng, FALL.meteorMin, FALL.meteorMax) * speed;
  else if (kind === 'nova') fall.vy = FALL.nova * speed;
  else if (kind === 'void') fall.vy = range(rng, FALL.voidMin, FALL.voidMax) * speed;
  else if (kind === 'shield') fall.vy = FALL.shield * speed;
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

// Stitch one node into the constellation being built: a shard or comet
// catch adds its position to the pattern. Completing the pattern pays a
// big bonus, draws the lines across the sky, and starts the next one.
// A miss never unthreads it — the constellation is a collection, not a
// streak, so it only ever grows.
function stitchConstellation(world, fall) {
  const c = world.constellation;
  const name = CONSTELLATION.names[c.index % CONSTELLATION.names.length];
  c.points.push({ x: fall.x + Math.sin(fall.wobble) * swayOf(fall), y: fall.y });
  c.got += 1;
  if (c.got < CONSTELLATION.need) return;
  const mult = multiplier(world);
  const bonus = CONSTELLATION.bonus * mult;
  world.score += bonus;
  world.constellations += 1;
  world.constellationLines = { points: c.points.slice(), life: 4, maxLife: 4 };
  burst(world, fall.x, fall.y, COLORS.gold, 22, 280, 0.9);
  popup(world, fall.x, fall.y - 44, `★ ${name} COMPLETE +${bonus}`, COLORS.gold);
  world.events.push({ type: 'constellation', name, bonus });
  world.constellation = { index: c.index + 1, got: 0, points: [] };
}

function catchFall(world, fall, index) {
  world.falls.splice(index, 1);
  world.combo += 1;
  world.catches += 1;
  world.bestCombo = Math.max(world.bestCombo, world.combo);
  world.comboGrace = 0; // a catch in time saves the combo: the grace is spent
  const mult = multiplier(world);
  // During golden hour every shard point is worth double.
  const golden = world.golden > 0 ? GOLDEN.factor : 1;
  // Shards, comets and novas are the tally the game-over screen counts.
  if (fall.kind === 'shard' || fall.kind === 'comet' || fall.kind === 'nova') world.shardCatches += 1;
  // A catch at the net's very edge is a perfect catch: it pays half again.
  const edge = Math.abs((fall.x + Math.sin(fall.wobble) * swayOf(fall)) - world.player.x) / PLAYER.netHalfWidth;
  const perfect = (fall.kind === 'shard' || fall.kind === 'comet') && edge >= SCORE.perfectEdge;
  // The perfect streak: three perfect edge catches in a row pay FLAWLESS.
  // A catch that is not perfect breaks the streak; a nova or a heart
  // leaves it alone — the streak is only about edge catches.
  if (fall.kind === 'shard' || fall.kind === 'comet') {
    if (perfect) {
      world.perfects += 1;
      world.perfectStreak += 1;
      if (world.perfectStreak >= SCORE.flawlessStreak) {
        world.perfectStreak = 0;
        world.flawless += 1;
        const bonus = SCORE.flawlessBonus * mult;
        world.score += bonus;
        burst(world, fall.x, fall.y, COLORS.gold, 18, 240, 0.8);
        popup(world, fall.x, fall.y - 44, `FLAWLESS +${bonus}`, COLORS.gold);
        world.events.push({ type: 'flawless' });
      }
    } else {
      world.perfectStreak = 0;
    }
  }
  if (fall.kind === 'nova') {
    world.novas += 1;
    const pts = SCORE.nova * mult * golden;
    world.score += pts;
    burst(world, fall.x, fall.y, COLORS.nova, 30, 320, 1.0);
    burst(world, fall.x, fall.y, COLORS.novaCore, 12, 200, 0.8);
    popup(world, fall.x, fall.y - 18, `NOVA +${pts}`, COLORS.novaCore);
    world.events.push({ type: 'nova', combo: world.combo });
  } else if (fall.kind === 'shard') {
    const pts = Math.round(SCORE.shard * mult * (perfect ? 1 + SCORE.perfectBonus : 1) * golden);
    world.score += pts;
    burst(world, fall.x, fall.y, COLORS.shard, 16, 190);
    popup(world, fall.x, fall.y - 14, perfect ? `PERFECT +${pts}` : `+${pts}`, perfect ? COLORS.gold : COLORS.shardCore);
    world.events.push({ type: 'catch', combo: world.combo, perfect });
  } else if (fall.kind === 'comet') {
    const pts = Math.round(SCORE.comet * mult * (perfect ? 1 + SCORE.perfectBonus : 1) * golden);
    world.score += pts;
    burst(world, fall.x, fall.y, COLORS.comet, 28, 280, 0.9);
    burst(world, fall.x, fall.y, COLORS.cometCore, 8, 180, 0.7);
    popup(world, fall.x, fall.y - 18, perfect ? `PERFECT +${pts}` : `+${pts}`, perfect ? COLORS.gold : COLORS.cometCore);
    world.events.push({ type: 'comet', combo: world.combo, perfect });
  } else if (fall.kind === 'shield') {
    // A shield star arms the halo: one hit blocked, then it shatters.
    // It never stacks — a second shield while one is up just refreshes it.
    world.shield = true;
    burst(world, fall.x, fall.y, COLORS.gold, 20, 200, 0.8);
    popup(world, fall.x, fall.y - 18, 'SHIELD UP!', COLORS.gold);
    world.events.push({ type: 'shield' });
  } else {
    world.lives = Math.min(world.lives + 1, PLAYER.maxLives);
    burst(world, fall.x, fall.y, COLORS.heart, 20, 200, 0.8);
    popup(world, fall.x, fall.y - 14, '+1 LIFE', COLORS.heartCore);
    world.events.push({ type: 'heart' });
  }
  // Shards and comets stitch the constellation; novas and hearts do not.
  if (fall.kind === 'shard' || fall.kind === 'comet') stitchConstellation(world, fall);
  const nextWave = 1 + Math.floor(world.catches / SCORE.catchesPerWave);
  if (nextWave > world.wave) {
    world.wave = nextWave;
    // Clearing a wave pays for the lives still standing: fifty per life,
    // shown as floating text above the net.
    const clearBonus = world.lives * SCORE.lifeBonus;
    if (clearBonus > 0) {
      world.score += clearBonus;
      popup(world, world.player.x, PLAYER.netTop - 64, `WAVE ${world.wave} CLEAR +${clearBonus}`, COLORS.gold);
      world.events.push({ type: 'waveClear', wave: world.wave, bonus: clearBonus });
    }
    if (world.wave % GOLDEN.everyWaves === 0) {
      // Every tenth wave the sky pays double: golden hour. It takes the
      // banner over the shower — a tenth wave is a golden wave, not a storm.
      world.golden = GOLDEN.durationSeconds;
      world.banner = { text: 'GOLDEN HOUR ×2!', life: 2.2, maxLife: 2.2 };
      world.events.push({ type: 'golden', wave: world.wave });
    } else if (world.wave % SHOWER.everyWaves === 0) {
      // Every fifth wave the sky turns on the player: a meteor shower,
      // denser and faster, announced by its own banner.
      world.shower = SHOWER.durationSeconds;
      world.banner = { text: 'METEOR SHOWER!', life: 2.2, maxLife: 2.2 };
      world.events.push({ type: 'shower', wave: world.wave });
    } else {
      world.banner = { text: `WAVE ${world.wave}`, life: 1.6, maxLife: 1.6 };
    }
    world.events.push({ type: 'wave', wave: world.wave });
  }
}

function hitByMeteor(world, fall, index) {
  // A shield halo eats one hit: it shatters, the sailor keeps the life
  // and the combo, and the run goes on.
  if (world.shield) {
    world.falls.splice(index, 1);
    world.shield = false;
    world.invuln = PLAYER.invulnSeconds; // a beat of grace after the block
    burst(world, fall.x, fall.y, COLORS.gold, 26, 300, 0.9);
    popup(world, world.player.x, PLAYER.netTop - 30, 'SHIELD BLOCK!', COLORS.gold);
    world.events.push({ type: 'shieldBlock' });
    return;
  }
  world.falls.splice(index, 1);
  world.lives -= 1;
  world.hits += 1;
  if (fall.kind === 'void') world.voidHits += 1;
  world.combo = 0;
  world.comboGrace = 0;
  world.perfectStreak = 0; // a hit ends the perfect streak too
  world.shake = 14;
  world.flash = 0.5;
  world.player.hurt = 0.9;
  world.invuln = PLAYER.invulnSeconds; // no second hit can land in this window
  world.hitStop = FEEL.hitStopSeconds; // the world freezes a beat, so the hit lands
  burst(world, fall.x, fall.y, COLORS.meteor, 24, 320, 0.9);
  burst(world, fall.x, fall.y, COLORS.meteorCrack, 10, 200, 0.7);
  popup(world, world.player.x, PLAYER.netTop - 30, 'OUCH!', COLORS.danger);
  popup(world, 90, 100, '−1 LIFE', COLORS.danger); // the cost, right under the hearts
  world.events.push({ type: 'hit' });
  if (world.lives <= 0) {
    world.lives = 0;
    world.mode = 'gameover';
    world.deathReason = fall.kind === 'void'
      ? `taken down by a void shard at wave ${world.wave}`
      : `taken down by a meteor at wave ${world.wave}`;
    if (world.score > world.best) world.best = world.score;
    world.events.push({ type: 'over', score: world.score, wave: world.wave, catches: world.catches });
  }
}

export { spawnFall };

export function updateWorld(world, input, dt) {
  // Hit-stop: the world freezes a beat after a meteor lands, so the hit
  // reads. Nothing advances — not the clock, not the falls, not the timers.
  if (world.hitStop > 0) {
    world.hitStop -= dt;
    world.events.length = 0;
    return;
  }
  world.time += dt;
  world.events.length = 0;

  // Screen shake and the red hurt flash decay every frame.
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 34);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 1.4);
  if (world.invuln > 0) world.invuln = Math.max(0, world.invuln - dt);
  if (world.comboGrace > 0) world.comboGrace = Math.max(0, world.comboGrace - dt);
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

  // A completed constellation's lines hang in the sky for a few seconds,
  // then fade — they are a moment, not a permanent drawing.
  if (world.constellationLines) {
    world.constellationLines.life -= dt;
    if (world.constellationLines.life <= 0) world.constellationLines = null;
  }

  // Shooting stars drift across the sky on the title screen and in play.
  // In a staged screenshot dt is 0, so nothing spawns or moves there — the
  // scenes place their own streaks instead (see shots.js).
  world.shooterTimer -= dt;
  if (world.shooterTimer <= 0) {
    spawnShooter(world);
    world.shooterTimer = range(world.rng, SKY.shooterMin, SKY.shooterMax);
  }
  for (let i = world.shooters.length - 1; i >= 0; i--) {
    const s = world.shooters[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) world.shooters.splice(i, 1);
  }

  if (world.mode !== 'playing') return;

  // --- steering: keys give velocity, the mouse pulls the sailor toward it ---
  const dir = input.steer();
  const target = input.mouseX;
  const speed = playerSpeed(world);
  const xBefore = world.player.x;
  if (dir !== 0) {
    world.player.x += dir * speed * dt;
    world.player.tilt += ((dir * 0.22) - world.player.tilt) * Math.min(1, dt * 12);
  } else if (target !== null && target !== undefined) {
    const dx = target - world.player.x;
    world.player.x += dx * Math.min(1, dt * 14);
    world.player.tilt += ((Math.max(-1, Math.min(1, dx / 160)) * 0.22) - world.player.tilt) * Math.min(1, dt * 12);
  } else {
    world.player.tilt += (0 - world.player.tilt) * Math.min(1, dt * 10);
  }
  world.player.x = Math.max(56, Math.min(VIEW.width - 56, world.player.x));
  // Smoothed sideways speed, for the net's glow trail: it only shows when
  // the sailor is really moving.
  const vx = dt > 0 ? (world.player.x - xBefore) / dt : 0;
  world.player.vx += (vx - world.player.vx) * Math.min(1, dt * 10);
  world.player.bob = Math.sin(world.time * 3.2) * 2;

  // --- the meteor shower: while it runs the sky is denser and faster;
  // when it ends, a short banner says so and the sky calms down. ---
  if (world.shower > 0) {
    world.shower -= dt;
    if (world.shower <= 0) {
      world.shower = 0;
      world.banner = { text: 'SHOWER OVER', life: 1.2, maxLife: 1.2 };
      world.events.push({ type: 'showerEnd' });
    }
  }

  // --- golden hour: while it runs every shard pays double; when it ends,
  // a short banner says so and scoring goes back to normal. ---
  if (world.golden > 0) {
    world.golden -= dt;
    if (world.golden <= 0) {
      world.golden = 0;
      world.banner = { text: 'GOLDEN HOUR OVER', life: 1.2, maxLife: 1.2 };
      world.events.push({ type: 'goldenEnd' });
    }
  }

  // --- spawning ---
  const interval = spawnIntervalFor(world);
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
    const sway = Math.sin(f.wobble) * swayOf(f);
    const fx = f.x + sway;
    if (f.kind === 'comet') {
      f.trail.push({ x: fx, y: f.y });
      if (f.trail.length > 14) f.trail.shift();
    }

    // The net catches shards, comets, hearts, novas and shield stars —
    // never meteors, never void shards: those fall straight through it.
    if (f.kind !== 'meteor' && f.kind !== 'void' && f.y >= PLAYER.netTop && f.y <= PLAYER.netTop + 26) {
      if (Math.abs(fx - world.player.x) < PLAYER.netHalfWidth) {
        catchFall(world, f, i);
        continue;
      }
    }
    // A meteor or a void shard only hurts when it reaches the sailor's
    // body — and never while the post-hit invulnerability is still running.
    if ((f.kind === 'meteor' || f.kind === 'void') && f.y >= PLAYER.y - 46 && f.y <= PLAYER.y + 16) {
      if (Math.abs(fx - world.player.x) < 52 && world.invuln <= 0) {
        hitByMeteor(world, f, i);
        continue;
      }
      // A graze: the meteor threads the body band close by without
      // touching — close enough to feel, far enough to live. It pays once
      // per meteor, never while the post-hit invulnerability is running.
      // Void shards never graze: letting one pass is already free.
      if (f.kind === 'meteor' && !f.grazed && world.invuln <= 0 && Math.abs(fx - world.player.x) < SCORE.grazeBand) {
        f.grazed = true;
        world.grazes += 1;
        const pts = SCORE.graze * multiplier(world);
        world.score += pts;
        burst(world, fx, f.y, COLORS.gold, 10, 160, 0.5);
        popup(world, fx, f.y - 26, `GRAZE +${pts}`, COLORS.gold);
        world.events.push({ type: 'graze' });
      }
    }
    // Anything that reaches the ground is gone.
    if (f.y > VIEW.groundY + 24) {
      if (f.kind === 'shard' || f.kind === 'comet' || f.kind === 'nova') {
        if (world.combo > 0) {
          if (world.comboGrace > 0) {
            // A second miss inside the grace window: the combo breaks.
            if (world.combo >= 5) popup(world, fx, VIEW.groundY - 30, 'COMBO LOST', COLORS.textDim);
            world.combo = 0;
            world.comboGrace = 0;
            world.perfectStreak = 0; // the streak goes with the combo
            world.events.push({ type: 'miss' });
          } else {
            // First miss: the combo gets a grace window — catch again in
            // time and it survives.
            if (world.combo >= 5) popup(world, fx, VIEW.groundY - 30, 'COMBO AT RISK', COLORS.gold);
            world.comboGrace = SCORE.graceSeconds;
          }
        }
      } else if (f.kind === 'meteor') {
        burst(world, fx, VIEW.groundY, COLORS.meteorCrack, 8, 120, 0.5);
      } else if (f.kind === 'void') {
        burst(world, fx, VIEW.groundY, COLORS.void, 8, 120, 0.5);
      }
      world.falls.splice(i, 1);
    }
  }
}
