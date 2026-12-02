// Starfall Harvest — scripted probe for the v8 changes (GRAZE, FLAWLESS,
// hit feedback, game-over stats, title GRAZE line).
// Evaluated inside the page (window.__starfall debug handle, ?debug).
// Returns a JSON summary: one entry per check, each with pass/fail + detail.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = window.__starfall;
  const out = {};
  const check = (name, pass, detail) => { out[name] = { pass, detail }; };

  if (!S) return { fatal: 'no __starfall debug handle (?debug missing?)' };
  const w = S.world;
  const canvas = document.getElementById('game');
  const ctx2d = canvas.getContext('2d');

  const mkFall = (kind, x, y, vy = 0) => ({
    kind, x, y, vy, spin: 0, angle: 0,
    size: kind === 'meteor' ? 18 : kind === 'nova' ? 16 : 12,
    wobble: 0, wobbleSpeed: 0, trail: [],
  });

  // --- 0. title panel names the GRAZE rule -------------------------------
  await sleep(300);
  const grazeLineGold = (() => {
    // The second gold line sits at y=500, x 340..940: count gold pixels.
    const d = ctx2d.getImageData(360, 492, 560, 16).data;
    let gold = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 120) gold++;
    }
    return gold;
  })();
  check('title_graze_line', grazeLineGold > 40,
    `gold text px in GRAZE line=${grazeLineGold}`);

  // --- start a run with spawning held off ---------------------------------
  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(120);
  check('run_starts', w.mode === 'playing', `mode=${w.mode} lives=${w.lives}`);

  // --- 1a. a meteor threading past at 60px pays GRAZE +25 ----------------
  const s0 = w.score;
  w.falls.push(mkFall('meteor', 700, 560, 220)); // gap 60: inside the graze band
  let grazed = false;
  for (let i = 0; i < 40 && !grazed; i++) {
    await sleep(50);
    grazed = w.grazes === 1;
  }
  check('graze_pays', grazed && w.score === s0 + 25 && w.lives === 3
    && w.popups.some((p) => p.text === 'GRAZE +25'),
    `grazes=${w.grazes} score ${s0} -> ${w.score} (expect +25) lives=${w.lives}`);
  await sleep(600); // let the meteor reach the ground and leave
  w.falls.length = 0;

  // --- 1b. a meteor far away (gap 260) pays nothing -----------------------
  const s1 = w.score;
  w.falls.push(mkFall('meteor', 900, 560, 220));
  await sleep(700);
  check('graze_no_far', w.grazes === 1 && w.score === s1 && w.lives === 3,
    `grazes=${w.grazes} score=${w.score} (expect unchanged ${s1}) lives=${w.lives}`);
  w.falls.length = 0;

  // --- 1c. a meteor on the sailor still hits, never grazes ----------------
  w.falls.push(mkFall('meteor', 640, 600, 220));
  let hit = false;
  for (let i = 0; i < 40 && !hit; i++) {
    await sleep(50);
    hit = w.lives === 2;
  }
  check('graze_no_hit_zone', hit && w.grazes === 1 && w.hits === 1
    && w.popups.some((p) => p.text === '−1 LIFE'),
    `lives=${w.lives} grazes=${w.grazes} hits=${w.hits} -1 LIFE popup=${w.popups.some((p) => p.text === '−1 LIFE')}`);
  w.falls.length = 0;
  w.lives = 3;
  w.invuln = 0;
  w.hitStop = 0;

  // --- 2a. three perfect catches in a row pay FLAWLESS +150 ---------------
  const s2 = w.score;
  for (let k = 0; k < 3; k++) {
    w.falls.push(mkFall('shard', 688, 566)); // 48px off centre: edge 0.83
    await sleep(150);
  }
  check('flawless_streak', w.flawless === 1 && w.perfects === 3
    && w.score === s2 + 15 + 15 + 15 + 150
    && w.popups.some((p) => p.text === 'FLAWLESS +150'),
    `score ${s2} -> ${w.score} (expect +195) perfects=${w.perfects} flawless=${w.flawless}`);

  // --- 2b. a centre catch breaks the streak --------------------------------
  w.falls.push(mkFall('shard', 688, 566)); // perfect: streak 1
  await sleep(150);
  w.falls.push(mkFall('shard', 640, 566)); // centre: streak resets
  await sleep(150);
  w.falls.push(mkFall('shard', 688, 566)); // perfect: streak 1
  await sleep(150);
  w.falls.push(mkFall('shard', 688, 566)); // perfect: streak 2, no FLAWLESS yet
  await sleep(150);
  check('flawless_resets', w.flawless === 1 && w.perfectStreak === 2,
    `flawless=${w.flawless} (still 1) perfectStreak=${w.perfectStreak}`);
  w.falls.length = 0;

  // --- 3. game-over stats carry grazes, perfects and hits ------------------
  w.lives = 1;
  w.wave = 5;
  w.falls.push(mkFall('meteor', 640, 600, 220));
  let over = false;
  for (let i = 0; i < 40 && !over; i++) {
    await sleep(50);
    over = w.mode === 'gameover';
  }
  check('gameover_stats', over
    && w.deathReason === 'taken down by a meteor at wave 5'
    && w.hits === 2 && w.grazes === 1 && w.perfects === 6,
    `mode=${w.mode} deathReason=${JSON.stringify(w.deathReason)} hits=${w.hits} grazes=${w.grazes} perfects=${w.perfects}`);

  // --- 4. restart is still instant -----------------------------------------
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
  await sleep(60);
  check('restart_instant', w.mode === 'playing' && w.score === 0 && w.lives === 3
    && w.grazes === 0 && w.hits === 0 && w.perfectStreak === 0,
    `mode=${w.mode} after KeyR (60ms) score=${w.score} lives=${w.lives} counters reset`);
  w.spawnTimer = 3600;

  // --- 5. fps over 2s of live play -----------------------------------------
  await sleep(100);
  let frames = 0;
  const t0 = performance.now();
  await new Promise((resolve) => {
    const tick = () => {
      frames++;
      if (performance.now() - t0 < 2000) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  const fps = frames / ((performance.now() - t0) / 1000);
  check('fps_55', fps >= 55, `fps=${fps.toFixed(1)} over ${frames} frames`);

  // --- final state -----------------------------------------------------------
  check('game_alive', w.mode === 'playing', `mode=${w.mode}`);
  return out;
})()
