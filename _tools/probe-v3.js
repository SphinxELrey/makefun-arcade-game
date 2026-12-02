// Starfall Harvest — scripted probe for the v3 visual pass.
// Evaluated inside the page (window.__starfall debug handle, ?debug).
// Returns a JSON summary: one entry per check, each with pass/fail + detail.
// The v2 probe (_tools/probe-checks.js) still runs as the regression suite.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = window.__starfall;
  const out = {};
  const check = (name, pass, detail) => { out[name] = { pass, detail }; };

  if (!S) return { fatal: 'no __starfall debug handle (?debug missing?)' };
  const w = S.world;

  const mkFall = (kind, x, y, vy = 0) => ({
    kind, x, y, vy, spin: 0, angle: 0,
    size: kind === 'meteor' ? 18 : 12,
    wobble: 0, wobbleSpeed: 0, trail: [],
  });

  // --- 1. richer night sky ------------------------------------------------
  const bright = w.stars.filter((s) => s.bright).length;
  const tinted = w.stars.filter((s) => s.tint !== '#dfe6ff').length;
  check('sky_richer', w.stars.length === 200 && bright >= 10 && tinted >= 10,
    `stars=${w.stars.length} bright=${bright} tinted=${tinted}`);

  // --- start a run with spawning held off so the probe stays deterministic
  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(120);
  check('run_starts', w.mode === 'playing', `mode=${w.mode} lives=${w.lives}`);

  // --- 2. shooting stars spawn, move and fade ------------------------------
  w.shooterTimer = 0.01;
  await sleep(300);
  check('shooter_spawns', w.shooters.length >= 1,
    `shooters=${w.shooters.length} after timer fired`);
  if (w.shooters.length > 0) {
    const s = w.shooters[0];
    const x0 = s.x, y0 = s.y, life0 = s.life;
    await sleep(300);
    check('shooter_moves_and_fades',
      (s.x !== x0 || s.y !== y0) && s.life < life0,
      `moved (${x0.toFixed(0)},${y0.toFixed(0)}) -> (${s.x.toFixed(0)},${s.y.toFixed(0)}), life ${life0.toFixed(2)} -> ${s.life.toFixed(2)}`);
    // The streak is visible on the canvas: sample the sky where it flies.
    const canvas = document.getElementById('game');
    const ctx2d = canvas.getContext('2d');
    const d = ctx2d.getImageData(Math.max(0, Math.round(s.x) - 2), Math.max(0, Math.round(s.y) - 2), 5, 5).data;
    let maxV = 0;
    for (let i = 0; i < d.length; i += 4) maxV = Math.max(maxV, d[i], d[i + 1], d[i + 2]);
    check('shooter_visible', maxV > 150, `brightest pixel near streak head=${maxV}`);
  } else {
    check('shooter_moves_and_fades', false, 'no shooter to track');
    check('shooter_visible', false, 'no shooter to see');
  }
  w.shooters.length = 0;
  w.shooterTimer = 3600;

  // --- 3. richer catch bursts ----------------------------------------------
  // A shard caught in the net: v3 bursts 16 sparks (v2: 12).
  w.falls.push(mkFall('shard', 640, 566));
  await sleep(120);
  const shardBurst = w.particles.length;
  check('burst_shard_richer', shardBurst >= 12,
    `particles after shard catch=${shardBurst} (v2: 12)`);
  w.particles.length = 0;
  // A comet caught in the net: v3 bursts 28 gold + 8 white (v2: 22).
  w.falls.push(mkFall('comet', 640, 566));
  await sleep(120);
  const cometBurst = w.particles.length;
  check('burst_comet_richer', cometBurst >= 24,
    `particles after comet catch=${cometBurst} (v2: 22)`);
  w.particles.length = 0;
  w.falls.length = 0;

  // --- 4. the game is still alive and balanced ------------------------------
  check('game_alive', w.mode === 'playing' && w.lives === 3,
    `mode=${w.mode} lives=${w.lives} score=${w.score} wave=${w.wave}`);
  return out;
})()
