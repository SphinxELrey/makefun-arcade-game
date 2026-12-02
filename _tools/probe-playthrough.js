// Starfall Harvest — live playthrough probe for v8: a real run with live
// spawning and real key steering, all the way to game over and restart.
// Evaluated inside the page (window.__starfall debug handle, ?debug).
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = window.__starfall;
  const out = {};
  const check = (name, pass, detail) => { out[name] = { pass, detail }; };

  if (!S) return { fatal: 'no __starfall debug handle (?debug missing?)' };
  const w = S.world;

  S.startRun(w);
  // Steer with real key events toward the catchable fall nearest the net.
  let heldDir = 0;
  const setDir = (dir) => {
    if (dir === heldDir) return;
    if (heldDir === -1) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    if (heldDir === 1) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    heldDir = dir;
    if (dir === -1) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    if (dir === 1) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
  };
  const steer = setInterval(() => {
    if (w.mode !== 'playing') { setDir(0); return; }
    const targets = w.falls.filter((f) => f.kind === 'shard' || f.kind === 'comet' || f.kind === 'heart' || f.kind === 'nova');
    if (!targets.length) { setDir(0); return; }
    const t = targets.reduce((a, b) => (a.y > b.y ? a : b));
    const tx = t.x + Math.sin(t.wobble) * (t.kind === 'nova' ? 40 : t.kind === 'comet' ? 26 : 8);
    if (tx > w.player.x + 24) setDir(1);
    else if (tx < w.player.x - 24) setDir(-1);
    else setDir(0);
  }, 150);

  const t0 = performance.now();
  let maxWave = 1;
  let maxScore = 0;
  let sawGraze = false;
  let sawPerfect = false;
  while (performance.now() - t0 < 45000 && w.mode === 'playing') {
    await sleep(500);
    maxWave = Math.max(maxWave, w.wave);
    maxScore = Math.max(maxScore, w.score);
    if (w.grazes > 0) sawGraze = true;
    if (w.perfects > 0) sawPerfect = true;
  }
  clearInterval(steer);
  setDir(0);
  check('played_live', maxScore > 0 && w.catches > 0,
    `score=${maxScore} catches=${w.catches} wave=${maxWave} mode=${w.mode} lives=${w.lives}`);
  check('reached_wave_2', maxWave >= 2, `maxWave=${maxWave} (20 catches per wave)`);
  check('mechanics_seen', sawGraze || sawPerfect,
    `grazes=${w.grazes} perfects=${w.perfects} (at least one risk-reward moment in 30s)`);
  check('no_crash', w.mode === 'playing' || w.mode === 'gameover', `mode=${w.mode}`);

  // Finish the loop: force game over, then restart instantly.
  if (w.mode === 'playing') {
    w.lives = 1;
    w.invuln = 0;
    w.falls.push({ kind: 'meteor', x: w.player.x, y: 600, vy: 220, spin: 0, angle: 0, size: 18, wobble: 0, wobbleSpeed: 0, trail: [] });
    let over = false;
    for (let i = 0; i < 40 && !over; i++) { await sleep(50); over = w.mode === 'gameover'; }
    check('gameover_reached', over, `mode=${w.mode} deathReason=${JSON.stringify(w.deathReason)}`);
  } else {
    check('gameover_reached', w.mode === 'gameover', `mode=${w.mode} (died during live play)`);
  }
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
  await sleep(100);
  check('restart_after_playthrough', w.mode === 'playing' && w.score === 0 && w.lives === 3,
    `mode=${w.mode} score=${w.score} lives=${w.lives}`);
  return out;
})()
