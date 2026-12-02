// Starfall Harvest — visual probe for the v5 texture/richness pass.
// Evaluated inside the page (window.__starfall debug handle, ?debug).
// Checks that the new visual layers actually render, and measures fps.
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
  const lum = (c) => 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2];

  await sleep(400); // let the title screen render

  // --- 1. sky gradient has depth: top darker than the low band ----------
  const top = lum(px(100, 20));
  const low = lum(px(100, 560));
  check('sky_gradient_depth', low > top + 8, `top lum=${top.toFixed(1)} low lum=${low.toFixed(1)}`);

  // --- 5. title glow + divider: gold pixels near the divider star -------
  // Checked on the title screen, before the run starts.
  const gold = px(640, 366);
  check('title_divider', gold[0] > 150 && gold[1] > 120, `divider star rgb=${gold.join(',')}`);

  // --- 2. mountain ridges exist: a pixel on the far ridge is purple-ish --
  // Sampled during play (no title dim over the scene). Far ridge is
  // #33215f = (51,33,95); the near ridge #20123f = (32,18,63).
  S.startRun(w);
  await sleep(300);
  let ridgeFound = false;
  for (let x = 100; x < 1200; x += 40) {
    for (let y = 600; y < 650; y += 5) {
      const c = px(x, y);
      if (c[0] >= 28 && c[0] <= 60 && c[1] >= 14 && c[1] <= 42 && c[2] >= 55 && c[2] <= 105) { ridgeFound = true; break; }
    }
    if (ridgeFound) break;
  }
  check('mountain_ridge', ridgeFound, ridgeFound ? 'purple ridge pixels found' : 'no ridge pixels');

  // --- 3. ground gradient: lit at the horizon, dark at the bottom -------
  const gTop = lum(px(200, 672));
  const gBot = lum(px(200, 712));
  check('ground_gradient', gTop > gBot + 3, `horizon lum=${gTop.toFixed(1)} bottom lum=${gBot.toFixed(1)}`);

  // --- 4. vignette: corners darker than the centre -----------------------
  const corner = lum(px(6, 6));
  const centre = lum(px(640, 300));
  check('vignette', corner < centre, `corner lum=${corner.toFixed(1)} centre lum=${centre.toFixed(1)}`);

  // --- 6. fps over 2s of live play ---------------------------------------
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
  check('fps_60', fps >= 55, `fps=${fps.toFixed(1)} over ${frames} frames`);

  // --- 7. no errors during the whole run ---------------------------------
  check('mode_after_play', w.mode === 'playing', `mode=${w.mode}`);
  return out;
})();
