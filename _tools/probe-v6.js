// Starfall Harvest — visual probe for the v6 cloud/tree refinement pass.
// Evaluated inside the page (window.__starfall debug handle, ?debug).
// Checks that the new layered clouds and ridge pines actually render,
// that the frame rate holds, and that nothing else broke.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = window.__starfall;
  const out = {};
  const check = (name, pass, detail) => { out[name] = { pass, detail }; };
  if (!S) return { fatal: 'no __starfall debug handle (?debug missing?)' };
  const w = S.world;
  const canvas = document.getElementById('game');
  const ctx2d = canvas.getContext('2d');

  await sleep(400); // let the title screen render

  // --- 1. layered clouds: lit pale pixels in the sky band ----------------
  // Measured during play (after startRun), so the title text is gone.
  // A layered cloud reads roughly (85..130, 80..125, 130..180): pale
  // lavender-blue, brighter than the sky's own nebula/milky-way wash
  // (which caps near B=115 and R<55). The mid band separates the two:
  // v5's flat clouds score ~3,200 here, the layered ones ~7,500.
  // Band y=130..280 stays clear of the HUD, the combo badge and the wave
  // banner, and x stops before the moon's glow.
  S.startRun(w);
  await sleep(300);
  let cloudPx = 0;
  {
    const d = ctx2d.getImageData(60, 130, 900, 150).data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r >= 70 && r <= 140 && g >= 65 && g <= 140 && b >= 115 && b <= 185) cloudPx++;
    }
  }
  check('cloud_lit_pixels', cloudPx > 5000, `lit cloud pixels=${cloudPx} (v5 baseline ~3200)`);

  // --- 2. ridge pines: dark tree pixels in the horizon band ------------
  // A pine reads (26..40, 15..28, 55..72): darker than the sky band
  // (~51,24,92) and darker than the far ridge (51,33,95). The near ridge
  // (#20123f) is dark too, but its top stays below y=631, so the band
  // y=600..630 only catches trees (and ridge peaks above 630 are the far
  // ridge at R=51, excluded).
  let treePx = 0;
  {
    const d = ctx2d.getImageData(40, 600, 1200, 30).data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (r < 45 && g < 30 && b >= 50 && b < 78) treePx++;
    }
  }
  check('pine_pixels', treePx > 100, `dark tree pixels=${treePx}`);

  // --- 3. fps over 2s of live play ---------------------------------------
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

  // --- 4. game still plays ------------------------------------------------
  check('mode_after_play', w.mode === 'playing', `mode=${w.mode}`);
  return out;
})();
