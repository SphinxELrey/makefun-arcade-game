// Starfall Harvest — scripted probe for the v9 changes (meteor shower
// event, constellation collection, HUD row, title constellation line).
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
  const goldPx = (x, y, ww, hh) => {
    const d = ctx2d.getImageData(x, y, ww, hh).data;
    let gold = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 120) gold++;
    }
    return gold;
  };

  // --- 0. title panel names the constellation rule (third gold line) -----
  await sleep(300);
  const constLineGold = goldPx(360, 508, 560, 16);
  check('title_constellation_line', constLineGold > 40,
    `gold text px in constellation line=${constLineGold}`);

  // --- start a run with spawning held off ---------------------------------
  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(120);
  check('run_starts', w.mode === 'playing', `mode=${w.mode} lives=${w.lives}`);

  // --- 1. the 80th catch climbs to wave 5 and starts a meteor shower -----
  w.catches = 79;
  w.wave = 4;
  w.falls.push(mkFall('shard', 640, 566));
  await sleep(150);
  check('shower_triggers', w.wave === 5 && w.shower > 0 && w.shower <= 10
    && w.banner && w.banner.text === 'METEOR SHOWER!',
    `wave=${w.wave} shower=${w.shower.toFixed(2)} banner=${w.banner && w.banner.text}`);

  // --- 2. during a shower, meteors are likelier and spawns are faster ----
  const chance = S.meteorChanceFor(w);
  const interval = S.spawnIntervalFor(w);
  check('shower_boosts', Math.abs(chance - 0.63) < 0.001 && Math.abs(interval - 0.1295) < 0.005,
    `meteorChance=${chance.toFixed(3)} (expect 0.63) interval=${interval.toFixed(4)} (expect 0.1295)`);

  // --- 3. the shower ends on its own and the sky calms down ---------------
  w.shower = 0.3;
  await sleep(600);
  const calmChance = S.meteorChanceFor(w);
  check('shower_ends', w.shower === 0 && w.banner && w.banner.text === 'SHOWER OVER'
    && Math.abs(calmChance - 0.28) < 0.001,
    `shower=${w.shower} banner=${w.banner && w.banner.text} chance=${calmChance.toFixed(3)} (expect 0.28)`);

  // --- 4. six shard catches complete LYRA and pay the bonus ---------------
  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(120);
  const s0 = w.score;
  for (let k = 0; k < 6; k++) {
    w.falls.push(mkFall('shard', 640, 566));
    await sleep(150);
  }
  // Shards pay 10,10,10,10,20,20 = 80; the 6th catch completes LYRA at
  // multiplier x2, so the bonus is 150 x 2 = 300; total +380.
  check('constellation_completes', w.constellations === 1 && w.constellation.index === 1
    && w.constellation.got === 0 && w.score === s0 + 380
    && w.constellationLines && w.constellationLines.points.length === 6
    && w.popups.some((p) => p.text === '★ LYRA COMPLETE +300'),
    `score ${s0} -> ${w.score} (expect +380) constellations=${w.constellations} index=${w.constellation.index} lines=${w.constellationLines && w.constellationLines.points.length} popup=${w.popups.some((p) => p.text.startsWith('★ LYRA COMPLETE'))}`);

  // --- 5. the completed lines hang, then fade ------------------------------
  const lifeBefore = w.constellationLines ? w.constellationLines.life : 0;
  await sleep(1000);
  const lifeAfter = w.constellationLines ? w.constellationLines.life : 0;
  check('constellation_lines_fade', lifeBefore > 3.5 && lifeAfter < lifeBefore && lifeAfter > 0,
    `lines life ${lifeBefore.toFixed(2)} -> ${lifeAfter.toFixed(2)}`);

  // --- 6. a miss does not unthread the constellation -----------------------
  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(120);
  for (let k = 0; k < 3; k++) {
    w.falls.push(mkFall('shard', 640, 566));
    await sleep(150);
  }
  w.falls.push(mkFall('shard', 200, 700)); // already past the ground line
  await sleep(150);
  check('constellation_survives_miss', w.constellation.got === 3 && w.combo === 3 && w.comboGrace > 0,
    `got=${w.constellation.got} (expect 3) combo=${w.combo} grace=${w.comboGrace.toFixed(2)}`);

  // --- 7. the HUD constellation row renders (LYRA + 3 filled nodes) -------
  const rowGold = goldPx(460, 122, 360, 20);
  check('hud_constellation_row', rowGold > 20,
    `gold px in constellation HUD row=${rowGold}`);

  // --- 8. game-over keeps the constellation count and the death reason -----
  w.constellations = 2;
  w.lives = 1;
  w.wave = 5;
  w.falls.push(mkFall('meteor', 640, 600, 220));
  let over = false;
  for (let i = 0; i < 40 && !over; i++) {
    await sleep(50);
    over = w.mode === 'gameover';
  }
  check('gameover_constellations', over
    && w.deathReason === 'taken down by a meteor at wave 5'
    && w.constellations === 2,
    `mode=${w.mode} deathReason=${JSON.stringify(w.deathReason)} constellations=${w.constellations}`);

  // --- 9. restart is still instant and resets the new state ---------------
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
  await sleep(60);
  check('restart_instant', w.mode === 'playing' && w.score === 0 && w.lives === 3
    && w.constellation.got === 0 && w.constellation.index === 0
    && w.constellations === 0 && w.shower === 0 && w.constellationLines === null,
    `mode=${w.mode} after KeyR (60ms) score=${w.score} lives=${w.lives} got=${w.constellation.got} index=${w.constellation.index} constellations=${w.constellations} shower=${w.shower}`);
  w.spawnTimer = 3600;

  // --- 10. fps over 2s of live play ----------------------------------------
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
