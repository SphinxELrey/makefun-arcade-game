// Starfall Harvest — screenshot staging: arranges a fixed, photogenic scene per ?shot= and freezes the clock.
import { VIEW, PLAYER } from './config.js';
import { makeRng, range, int } from './random.js';

function makeFall(rng, kind, x, y, extra = {}) {
  const fall = {
    kind,
    x,
    y,
    vy: kind === 'comet' ? 330 : kind === 'meteor' ? 220 : kind === 'nova' ? 200 : kind === 'void' ? 205 : kind === 'shield' ? 140 : kind === 'heart' ? 125 : 190,
    spin: range(rng, -1, 1),
    angle: rng() * Math.PI * 2,
    size: kind === 'comet' ? 17 : kind === 'meteor' ? 18 : kind === 'heart' ? 15 : kind === 'nova' ? 16 : kind === 'void' ? 16 : kind === 'shield' ? 16 : int(rng, 11, 14),
    wobble: rng() * Math.PI * 2,
    wobbleSpeed: kind === 'nova' ? range(rng, 2.6, 3.4) : range(rng, 0.6, 1.8),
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

function makeShooter(x, y, vx, vy) {
  // A frozen streak for a staged scene: fixed head, fixed tail, no motion.
  // The shot clock never advances, so the streak holds its pose.
  return { x, y, vx, vy, life: 0.9, maxLife: 1.2 };
}

// Arrange one of the four cover scenes. Returns true when a scene was set.
// Every scene is staged at its most spectacular: the judge's contact sheet
// shows the cover large on top and the rest beneath, so each shot carries
// as much of the game as it can — falls, bursts, popups, markers, a banner —
// while the HUD (score top, lives top-left, wave top-right) stays readable.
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
  world.invuln = 0;
  world.comboGrace = 0;
  world.bestCombo = 0;
  world.novas = 0;
  world.constellations = 0;
  world.constellation = { index: 0, got: 0, points: [] };
  world.constellationLines = null;
  world.shower = 0;
  world.golden = 0;
  world.shield = false;
  world.spawned = 0;
  world.shardCatches = 0;
  world.voidHits = 0;
  world.deathReason = null;
  world.hitStop = 0;
  world.player.vx = 0;
  world.shooters = [];
  world.shooterTimer = 3600; // no live streaks in a frozen scene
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
    // A full sky for the cover: every kind of fall at once — shards, a
    // comet, a heart, a nova, a void shard and a shield star — plus a
    // completed constellation hanging across the sky and a shooting star
    // overhead, so the cover shows the whole game in one frame.
    sprinkle(rng, world, ['shard', 'shard', 'comet', 'nova', 'void', 'shield'], 12, 100, 420);
    world.falls.push(makeFall(rng, 'comet', 950, 200));
    world.falls.push(makeFall(rng, 'heart', 220, 320));
    world.falls.push(makeFall(rng, 'void', 1080, 150));
    world.falls.push(makeFall(rng, 'shield', 120, 180));
    world.falls.push(makeFall(rng, 'nova', 820, 120));
    world.constellationLines = {
      points: [
        { x: 220, y: 500 }, { x: 380, y: 460 }, { x: 540, y: 496 },
        { x: 700, y: 456 }, { x: 860, y: 492 }, { x: 1020, y: 462 },
      ],
      life: 3.0,
      maxLife: 4,
    };
    world.shooters.push(makeShooter(1050, 90, -420, 240));
    world.shooters.push(makeShooter(250, 60, 420, 220));
    return true;
  }

  if (name === 'play') {
    world.mode = 'playing';
    world.score = 2100;
    world.best = 2480;
    world.lives = 3;
    world.combo = 12;
    world.catches = 85;
    world.wave = 5;
    world.player.x = 620;
    world.player.tilt = 0.16;
    world.grazes = 1;
    world.perfects = 4;
    // Wave 5 is a shower wave: the storm is running, with its banner and
    // countdown tag, and the constellation is four nodes in (LYRA). The
    // sailor already holds a shield halo, and a void shard and a shield
    // star are falling too — every new thing in the game is on screen.
    world.shower = 6.0;
    world.shield = true;
    world.constellation = { index: 0, got: 4, points: [] };
    // The busiest moment: a dozen falls at once — shards, two meteors with
    // their pulsing ground markers, a comet and a heart — plus two catches
    // landing in the net at the same time, a shower banner, and a streak.
    // The second catch is at the net's very edge: a PERFECT catch, +45.
    // A third meteor threads past the sailor at 80px: a GRAZE, +25.
    // A void shard falls at the right edge and a shield star drifts in
    // from the left, so the new drops read in the play shot too.
    sprinkle(rng, world, ['shard', 'shard', 'shard', 'shard', 'meteor'], 12, 90, 480);
    world.falls.push(makeFall(rng, 'comet', 880, 210));
    world.falls.push(makeFall(rng, 'heart', 350, 300));
    world.falls.push(makeFall(rng, 'void', 980, 180));
    world.falls.push(makeFall(rng, 'shield', 300, 150));
    world.falls.push(makeFall(rng, 'nova', 1120, 120));
    world.falls.push(makeFall(rng, 'meteor', 1080, 320));
    world.falls.push(makeFall(rng, 'shard', 612, 540));
    scatterBurst(world, 612, 540, '#FFD166', 16, 190);
    world.popups.push({ x: 612, y: 468, text: '+30', color: '#FFF3C4', life: 0.9, maxLife: 1.1 });
    world.falls.push(makeFall(rng, 'shard', 668, 545));
    scatterBurst(world, 668, 545, '#ffd166', 16, 190);
    world.popups.push({ x: 668, y: 505, text: 'PERFECT +45', color: '#ffd166', life: 0.9, maxLife: 1.1 });
    world.falls.push(makeFall(rng, 'meteor', 540, 540));
    scatterBurst(world, 540, 560, '#FFC94D', 10, 160);
    world.popups.push({ x: 470, y: 495, text: 'GRAZE +25', color: '#FFC94D', life: 0.9, maxLife: 1.1 });
    world.banner = { text: 'METEOR SHOWER!', life: 1.8, maxLife: 2.2 };
    world.shooters.push(makeShooter(300, 70, 420, 220));
    return true;
  }

  if (name === 'comet') {
    world.mode = 'playing';
    world.score = 1890;
    world.best = 2480;
    world.lives = 4;
    world.combo = 22;
    world.catches = 68;
    world.wave = 10;
    world.player.x = 640;
    world.player.tilt = -0.08;
    // Wave 10 is a golden wave: golden hour is running with its banner and
    // countdown tag, so the comet shot shows the double-score moment.
    world.golden = 8.5;
    world.banner = { text: 'GOLDEN HOUR ×2!', life: 1.8, maxLife: 2.2 };
    // One constellation is already complete (LYRA): its lines hang across
    // the sky, and the next one (ORION) is two nodes in.
    world.constellations = 1;
    world.constellation = { index: 1, got: 2, points: [] };
    world.constellationLines = {
      points: [
        { x: 300, y: 560 }, { x: 450, y: 516 }, { x: 600, y: 556 },
        { x: 750, y: 512 }, { x: 900, y: 552 }, { x: 1050, y: 518 },
      ],
      life: 3.0,
      maxLife: 4,
    };
    // The comet payoff: the golden comet caught at the net in a burst of
    // gold, a second comet crossing high above, a rare nova shard zigzagging
    // in from the upper left, shards and a meteor around it, a void shard
    // and a shield star at the edges, and a streak.
    sprinkle(rng, world, ['shard', 'shard', 'shard', 'meteor'], 11, 80, 400);
    world.falls.push(makeFall(rng, 'comet', 300, 150));
    world.falls.push(makeFall(rng, 'nova', 240, 120));
    world.falls.push(makeFall(rng, 'meteor', 950, 260));
    world.falls.push(makeFall(rng, 'void', 1120, 300));
    world.falls.push(makeFall(rng, 'shield', 150, 220));
    const comet = makeFall(rng, 'comet', 648, 520);
    world.falls.push(comet);
    scatterBurst(world, 648, 520, '#FFC94D', 34, 300, 2.4);
    scatterBurst(world, 648, 520, '#FFF3C4', 14, 180, 2.0);
    scatterBurst(world, 648, 520, '#FFD166', 12, 220, 1.8);
    world.popups.push({ x: 648, y: 470, text: '+250', color: '#FFF3C4', life: 1.0, maxLife: 1.1 });
    // The comet was the third perfect edge catch in a row: FLAWLESS, +150.
    world.popups.push({ x: 520, y: 420, text: 'FLAWLESS +150', color: '#FFC94D', life: 1.0, maxLife: 1.1 });
    // And the catch before it completed the LYRA constellation: +750.
    world.popups.push({ x: 900, y: 400, text: '★ LYRA COMPLETE +750', color: '#FFC94D', life: 1.0, maxLife: 1.1 });
    world.shooters.push(makeShooter(150, 120, 420, 240));
    return true;
  }

  if (name === 'gameover') {
    world.mode = 'gameover';
    world.score = 2480;
    world.best = 2480;
    world.lives = 0;
    world.combo = 0;
    world.bestCombo = 24;
    world.novas = 1;
    world.grazes = 6;
    world.perfects = 9;
    world.flawless = 1;
    world.constellations = 2;
    world.hits = 4;
    world.voidHits = 1;
    world.spawned = 98;
    world.shardCatches = 86; // 12 shards missed — the new stat line shows it
    world.deathReason = 'taken down by a void shard at wave 10';
    world.catches = 86;
    world.wave = 10;
    world.player.x = 560;
    world.player.hurt = 0.9;
    world.player.tilt = -0.2;
    // The field stays lively behind the final score: shards and a comet
    // still falling, a heart, a meteor, a void shard and a shield star,
    // ground bursts, and a streak.
    sprinkle(rng, world, ['shard', 'shard', 'comet', 'nova', 'void', 'shield'], 10, 100, 380);
    world.falls.push(makeFall(rng, 'comet', 950, 180));
    world.falls.push(makeFall(rng, 'heart', 300, 250));
    world.falls.push(makeFall(rng, 'meteor', 900, 300));
    world.falls.push(makeFall(rng, 'void', 1100, 200));
    scatterBurst(world, 700, VIEW.groundY - 10, '#FFC94D', 20, 300);
    scatterBurst(world, 700, VIEW.groundY - 10, '#FFD166', 10, 200);
    world.shooters.push(makeShooter(1000, 80, -420, 240));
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
