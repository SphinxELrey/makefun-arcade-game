// Starfall Harvest — visual probe for the v7 palette pass.
// Evaluated inside the page (window.__starfall debug handle, ?debug).
// Checks the eight-colour palette actually renders, Fredoka loads offline,
// the grain/foreground layers exist, the aurora still reads, and fps holds.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = window.__starfall;
  const out = {};
  const check = (name, pass, detail) => { out[name] = { pass, detail }; };
  if (!S) return { fatal: 'no __starfall debug handle (?debug missing?)' };
  const w = S.world;
  const canvas = document.getElementById('game');
  const ctx2d = canvas.getContext('2d');
  const px = (x, y) => {
    const d = ctx2d.getImageData(x, y, 1, 1).data;
    return [d[0], d[1], d[2]];
  };
  const near = (p, rgb, tol) => Math.abs(p[0] - rgb[0]) <= tol && Math.abs(p[1] - rgb[1]) <= tol && Math.abs(p[2] - rgb[2]) <= tol;

  // --- 0. Fredoka actually loaded (offline woff2, no network) ------------
  await sleep(1200); // fonts load from local files; give them a beat
  const fontOk = document.fonts.check('700 84px Fredoka') && document.fonts.check('600 44px Fredoka');
  check('fredoka_loaded', fontOk, `fonts.check 700/600=${fontOk}`);

  // --- 1. sky is the palette indigo, not the old violet --------------------
  // Sample several points across the top band and take the median: stars
  // are sparse, the median is sky. Top of sky is #14102E (20,16,46).
  const skySamples = [];
  for (let x = 100; x <= 1180; x += 90) skySamples.push(px(x, 12));
  const med = (i) => {
    const v = skySamples.map((p) => p[i]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  const skyMed = [med(0), med(1), med(2)];
  check('sky_palette', near(skyMed, [20, 16, 46], 14), `sky median rgb=${skyMed} (expect ~20,16,46)`);

  S.startRun(w);
  w.spawnTimer = 3600;
  w.player.x = 640;
  await sleep(150);

  // --- 2. a shard reads pale gold with a cream core ------------------------
  const mkFall = (kind, x, y) => ({
    kind, x, y, vy: 0, spin: 0, angle: 0,
    size: kind === 'meteor' ? 18 : kind === 'heart' ? 15 : 12,
    wobble: 0, wobbleSpeed: 0, trail: [],
  });
  w.falls.push(mkFall('shard', 300, 200));
  await sleep(120);
  let shardGold = 0;
  {
    const d = ctx2d.getImageData(280, 180, 40, 40).data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 220 && d[i + 1] > 180 && d[i + 2] > 80 && d[i + 2] < 160) shardGold++;
    }
  }
  check('shard_gold', shardGold > 15, `pale-gold shard px=${shardGold}`);
  w.falls.length = 0;

  // --- 3. a meteor is a dark rock, not a red blob --------------------------
  // The rock body is pine-dark; the gold is only the rim, the cracks and
  // the ember sparks — so the check counts dark body pixels in the rock's
  // box (the exact centre sits on a glowing crack, by design).
  w.falls.push(mkFall('meteor', 700, 200));
  await sleep(120);
  let rockDarkPx = 0;
  let meteorGold = 0;
  {
    const d = ctx2d.getImageData(682, 182, 36, 36).data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r < 70 && g < 70 && b >= 35 && b < 110) rockDarkPx++;
      if (r > 200 && g > 150 && b < 120) meteorGold++;
    }
  }
  check('meteor_dark_rock', rockDarkPx > 100 && meteorGold > 5,
    `dark rock body px=${rockDarkPx} gold rim/crack px=${meteorGold}`);
  w.falls.length = 0;

  // --- 4. a heart reads moonlight cream ------------------------------------
  w.falls.push(mkFall('heart', 1000, 200));
  await sleep(120);
  let heartCream = 0;
  {
    const d = ctx2d.getImageData(985, 185, 30, 30).data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 230 && d[i + 1] > 220 && d[i + 2] > 170) heartCream++;
    }
  }
  check('heart_cream', heartCream > 10, `cream heart px=${heartCream}`);
  w.falls.length = 0;

  // --- 5. foreground blades in the bottom corners --------------------------
  const bladePx = px(52, 700);
  check('foreground_blades', bladePx[0] < 45 && bladePx[1] < 40 && bladePx[2] < 75,
    `blade pixel rgb=${bladePx} (expect dark pine)`);

  // --- 6. aurora still renders (teal band brighter in green than clear sky)
  const greenP95 = (y0, y1) => {
    const vals = [];
    for (let y = y0; y < y1; y += 6) {
      const d = ctx2d.getImageData(60, y, 840, 1).data;
      for (let i = 1; i < d.length; i += 4 * 3) vals.push(d[i]);
    }
    vals.sort((a, b) => a - b);
    return vals[Math.floor(vals.length * 0.95)] ?? 0;
  };
  const auroraG = greenP95(120, 240);
  const controlG = greenP95(330, 430);
  check('aurora_renders', auroraG > controlG + 10,
    `aurora band green p95=${auroraG} vs clear sky=${controlG}`);

  // --- 7. fps over 2s of live play -----------------------------------------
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

  // --- 8. game still plays ---------------------------------------------------
  check('game_alive', w.mode === 'playing', `mode=${w.mode}`);
  return out;
})()
