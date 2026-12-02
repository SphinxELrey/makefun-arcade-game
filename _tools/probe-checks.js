// Starfall Harvest — scripted probe for the six polish changes.
// Evaluated inside the page (window.__starfall debug handle, ?debug).
// Returns a JSON summary: one entry per check, each with pass/fail + detail.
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

  // --- start a run with spawning held off so the probe stays deterministic
  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(120);
  check('run_starts', w.mode === 'playing', `mode=${w.mode} lives=${w.lives}`);

  // --- 1. invincibility frames -------------------------------------------
  // Test meteors fall (vy 220) so one that arrives during invulnerability
  // keeps falling to the ground instead of parking on the sailor.
  w.falls.push(mkFall('meteor', 640, 600, 220));
  await sleep(200);
  const livesAfterFirst = w.lives;
  const invulnAfterFirst = w.invuln;
  check('invuln_first_hit', livesAfterFirst === 2 && invulnAfterFirst > 0,
    `lives=${livesAfterFirst} invuln=${invulnAfterFirst.toFixed(2)}`);
  w.falls.push(mkFall('meteor', 640, 600, 220));
  await sleep(200);
  check('invuln_blocks_second_hit', w.lives === 2,
    `lives=${w.lives} (still 2 while invulnerable) invuln=${w.invuln.toFixed(2)}`);
  await sleep(1400); // invuln is 1.2s; wait it out
  w.falls.push(mkFall('meteor', 640, 600, 220));
  await sleep(200);
  check('invuln_expires', w.lives === 1, `lives=${w.lives} after invuln expired`);
  w.falls.length = 0; // clear any test meteor still falling
  w.lives = 3; // restore for the rest of the probe
  w.spawnTimer = 3600;

  // --- 2. player speed scales with wave ----------------------------------
  w.wave = 1;
  const s1 = S.playerSpeed(w);
  w.wave = 10;
  const s10 = S.playerSpeed(w);
  w.wave = 20;
  const s20 = S.playerSpeed(w);
  w.wave = 3;
  check('speed_scales', Math.abs(s1 - 540) < 0.01 && Math.abs(s10 - 637.2) < 0.5 && Math.abs(s20 - 675) < 0.01,
    `wave1=${s1.toFixed(1)} wave10=${s10.toFixed(1)} (expect 637.2) wave20=${s20.toFixed(1)} (capped at 675)`);

  // --- 3. combo grace -----------------------------------------------------
  w.combo = 10; w.catches = 10;
  w.falls.push(mkFall('shard', 200, 700)); // a miss: shard reaches the ground
  await sleep(150);
  check('combo_first_miss_kept', w.combo === 10 && w.comboGrace > 0,
    `combo=${w.combo} grace=${w.comboGrace.toFixed(2)}`);
  // A catch inside the grace window saves the combo and spends the grace.
  w.falls.push(mkFall('shard', 640, 566)); // right in the net
  await sleep(150);
  check('combo_catch_saves_grace', w.combo === 11 && w.comboGrace === 0,
    `combo=${w.combo} grace=${w.comboGrace}`);
  // Two misses in a row inside the window: the second one breaks it.
  w.combo = 10;
  w.falls.push(mkFall('shard', 200, 700));
  await sleep(150);
  const graceStarted = w.combo === 10 && w.comboGrace > 0;
  w.falls.push(mkFall('comet', 300, 700));
  await sleep(150);
  const lostPopup = w.popups.some((p) => p.text === 'COMBO LOST');
  check('combo_second_miss_breaks', graceStarted && w.combo === 0 && lostPopup,
    `graceStarted=${graceStarted} combo=${w.combo} COMBO LOST popup=${lostPopup}`);
  w.combo = 12; // restore a lively HUD for the marker check
  w.spawnTimer = 3600;

  // --- 4. meteor ground marker --------------------------------------------
  w.falls.push(mkFall('meteor', 400, 300)); // frozen mid-air, marker under it
  await sleep(200);
  const canvas = document.getElementById('game');
  const ctx2d = canvas.getContext('2d');
  const strip = (x0) => {
    const d = ctx2d.getImageData(x0 - 26, 668, 53, 9).data;
    let maxR = 0;
    for (let i = 0; i < d.length; i += 4) maxR = Math.max(maxR, d[i]);
    return maxR;
  };
  const markerR = strip(400);
  const controlR = strip(1000); // no meteor above: ground only
  check('meteor_marker', markerR > controlR + 30,
    `red under meteor=${markerR} control=${controlR}`);
  w.falls.length = 0;

  // --- 5. mobile pause button ---------------------------------------------
  const btn = document.getElementById('pauseBtn');
  const display = () => getComputedStyle(btn).display;
  check('pause_btn_visible_while_playing', !!btn && display() === 'block',
    `button=${!!btn} display=${btn ? display() : 'n/a'} glyph=${btn ? btn.textContent : ''}`);
  btn.click();
  await sleep(120);
  check('pause_btn_pauses', w.mode === 'paused' && btn.textContent === '▶',
    `mode=${w.mode} glyph=${btn.textContent}`);
  btn.click();
  await sleep(120);
  check('pause_btn_resumes', w.mode === 'playing' && btn.textContent === '❚❚',
    `mode=${w.mode} glyph=${btn.textContent}`);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
  await sleep(120);
  const pPauses = w.mode === 'paused';
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
  await sleep(120);
  check('p_key_still_works', pPauses && w.mode === 'playing',
    `after KeyP x2 mode=${w.mode}`);

  // --- 6. music volume -----------------------------------------------------
  // Page loads over file://, so the config is fetched by relative path.
  const cfg = await fetch('src/config.js').then((r) => r.text());
  check('music_volume', cfg.includes('music: 0.12'), 'config SOUND.music is 0.12');

  // --- final state ----------------------------------------------------------
  check('game_alive', w.mode === 'playing' && w.lives === 3, `mode=${w.mode} lives=${w.lives}`);
  return out;
})()
