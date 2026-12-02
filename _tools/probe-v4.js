// Starfall Harvest — scripted probe for the v4 changes (judge's five criteria).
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
    wobble: 0, wobbleSpeed: kind === 'nova' ? 3 : 0, trail: [],
  });
  // Green-channel percentile of a horizontal strip, for glow detection that
  // bright stars cannot spike: stars are sparse, the 95th percentile is sky.
  // The strip stays left of the moon (x 1090) so its glow cannot fake a hit.
  const greenP95 = (y0, y1) => {
    const vals = [];
    for (let y = y0; y < y1; y += 6) {
      const d = ctx2d.getImageData(60, y, 840, 1).data;
      for (let i = 1; i < d.length; i += 4 * 3) vals.push(d[i]);
    }
    vals.sort((a, b) => a - b);
    return vals[Math.floor(vals.length * 0.95)] ?? 0;
  };

  // --- 1. title shows a how-to-play panel ---------------------------------
  await sleep(300); // let the title screen render
  const borderGold = (() => {
    // The panel's top border runs y=374, x 340..940: sample it for gold.
    // The border is drawn at 0.55 alpha over the dimmed sky, so its red
    // channel reads ~115, not 255 — the threshold allows for that.
    const d = ctx2d.getImageData(400, 374, 480, 2).data;
    let gold = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 100 && d[i + 1] > 80 && d[i + 2] < 90) gold++;
    }
    return gold;
  })();
  const panelText = (() => {
    // Inside the panel, rows of labels: count bright text pixels.
    const d = ctx2d.getImageData(360, 390, 560, 100).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 180 && d[i + 1] > 180 && d[i + 2] > 180) bright++;
    }
    return bright;
  })();
  check('title_howto', borderGold > 20 && panelText > 300,
    `panel border gold px=${borderGold} label px=${panelText}`);

  // --- start a run with spawning held off ---------------------------------
  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(120);
  check('run_starts', w.mode === 'playing', `mode=${w.mode} lives=${w.lives}`);

  // --- 2a. a centre catch pays the plain rate ------------------------------
  const s0 = w.score;
  w.falls.push(mkFall('shard', 640, 566));
  await sleep(150);
  check('catch_plain', w.score === s0 + 10 && w.popups.some((p) => p.text === '+10'),
    `score ${s0} -> ${w.score} (expect +10)`);

  // --- 2b. a catch at the net's edge is PERFECT and pays +50% --------------
  const s1 = w.score;
  w.falls.push(mkFall('shard', 688, 566)); // 48px off centre: edge 0.83 of the net
  await sleep(150);
  check('perfect_catch', w.score === s1 + 15 && w.popups.some((p) => p.text === 'PERFECT +15'),
    `score ${s1} -> ${w.score} (expect +15) perfect popup=${w.popups.some((p) => p.text.startsWith('PERFECT'))}`);

  // --- 2c. a nova shard spawns (forced roll), zigzags and pays 100x --------
  const origRng = w.rng;
  w.rng = () => 0.99; // top of the spawn roll: the nova branch
  w.spawnTimer = 0.01;
  await sleep(250);
  const spawnedNova = w.falls.find((f) => f.kind === 'nova');
  w.rng = origRng;
  w.spawnTimer = 3600;
  check('nova_spawns', !!spawnedNova,
    spawnedNova ? `nova at x=${spawnedNova.x.toFixed(0)} vy=${spawnedNova.vy}` : 'no nova spawned');
  if (spawnedNova) {
    // Zigzag: track the visual x (base x + sway) over half a second.
    let swing = 0;
    for (let i = 0; i < 6; i++) {
      await sleep(90);
      const f = w.falls.find((x) => x.kind === 'nova');
      if (!f) break;
      swing = Math.max(swing, Math.abs(Math.sin(f.wobble) * 40));
    }
    check('nova_zigzags', swing > 30, `max sway=${swing.toFixed(1)} (nova amplitude 40)`);
    // Catch it at the net: 100 x multiplier (combo is small, mult 1).
    const s2 = w.score;
    const nova = w.falls.find((f) => f.kind === 'nova');
    if (nova) {
      nova.x = 640; nova.y = 566; nova.vy = 0; nova.wobble = 0;
      await sleep(150);
      check('nova_pays_100x', w.score === s2 + 100 && w.novas === 1 && w.popups.some((p) => p.text === 'NOVA +100'),
        `score ${s2} -> ${w.score} (expect +100) novas=${w.novas}`);
    } else {
      check('nova_pays_100x', false, 'nova left the screen before the catch test');
    }
  } else {
    check('nova_zigzags', false, 'no nova to track');
    check('nova_pays_100x', false, 'no nova to catch');
  }
  w.falls.length = 0;

  // --- 2d. a missed nova spends combo grace, like a missed shard -----------
  w.combo = 10; w.catches = 10;
  w.falls.push(mkFall('nova', 200, 700)); // already past the ground line
  await sleep(150);
  check('nova_miss_grace', w.combo === 10 && w.comboGrace > 0,
    `combo=${w.combo} grace=${w.comboGrace.toFixed(2)}`);
  w.combo = 0; w.comboGrace = 0;

  // --- 3a. hit-stop freezes the world --------------------------------------
  w.falls.push(mkFall('shard', 500, 100, 100)); // the observed fall
  w.falls.push(mkFall('meteor', 640, 600, 220));
  let hitAt = null;
  for (let i = 0; i < 40 && hitAt === null; i++) {
    await sleep(50);
    if (w.lives === 2) hitAt = w.hitStop;
  }
  check('hit_lands', hitAt !== null, `lives=${w.lives} hitStop at detection=${hitAt?.toFixed(2) ?? 'n/a'}`);
  if (hitAt !== null) {
    const probe = w.falls.find((f) => f.kind === 'shard');
    const yFrozen = probe ? probe.y : null;
    await sleep(60); // still inside the 150ms freeze
    const yAfter = probe ? probe.y : null;
    check('hitstop_freezes', yFrozen !== null && yAfter === yFrozen && w.hitStop > 0,
      `fall y ${yFrozen} -> ${yAfter} during freeze, hitStop=${w.hitStop.toFixed(2)}`);
    await sleep(250); // freeze is over by now
    const yLater = probe ? probe.y : null;
    check('hitstop_releases', yLater !== null && yLater > yAfter,
      `fall y ${yAfter} -> ${yLater} after the freeze`);
  } else {
    check('hitstop_freezes', false, 'no hit to freeze on');
    check('hitstop_releases', false, 'no hit to freeze on');
  }
  w.falls.length = 0;
  w.lives = 3;
  w.invuln = 0;
  w.hitStop = 0;

  // --- 3b. death reason shows on the game-over screen ----------------------
  w.lives = 1;
  w.wave = 5;
  w.bestCombo = 24;
  w.falls.push(mkFall('meteor', 640, 600, 220));
  let over = false;
  for (let i = 0; i < 40 && !over; i++) {
    await sleep(50);
    over = w.mode === 'gameover';
  }
  check('death_reason', over && w.deathReason === 'taken down by a meteor at wave 5',
    `mode=${w.mode} deathReason=${JSON.stringify(w.deathReason)} bestCombo=${w.bestCombo}`);

  // --- 3c. restart is instant ----------------------------------------------
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
  await sleep(60);
  check('restart_instant', w.mode === 'playing' && w.score === 0 && w.lives === 3,
    `mode=${w.mode} after KeyR (60ms) score=${w.score} lives=${w.lives}`);
  w.spawnTimer = 3600;

  // --- 4a. the aurora ribbon renders ----------------------------------------
  await sleep(200);
  const auroraG = greenP95(120, 240);
  const controlG = greenP95(330, 430);
  check('aurora_renders', auroraG > controlG + 10,
    `aurora band green p95=${auroraG} vs clear sky=${controlG}`);

  // --- 4b. the net's glow trail renders when the sailor moves fast ---------
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
  await sleep(450);
  const px = w.player.x;
  const trailGold = (() => {
    // The trail streaks behind the net: sample just left of the sailor.
    const d = ctx2d.getImageData(Math.max(0, px - 100), 558, 90, 16).data;
    let gold = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 110) gold++;
    }
    return gold;
  })();
  const aheadGold = (() => {
    const d = ctx2d.getImageData(Math.min(1180, px + 70), 558, 90, 16).data;
    let gold = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 110) gold++;
    }
    return gold;
  })();
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
  check('net_trail', trailGold > 20 && trailGold > aheadGold + 15,
    `trail gold px=${trailGold} ahead=${aheadGold} playerX=${px.toFixed(0)} vx=${w.player.vx.toFixed(0)}`);

  // --- final state -----------------------------------------------------------
  check('game_alive', w.mode === 'playing', `mode=${w.mode} lives=${w.lives}`);
  return out;
})()
