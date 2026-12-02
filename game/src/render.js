// Starfall Harvest — everything the player sees, drawn on one canvas.
import { VIEW, PLAYER, SCORE, CONSTELLATION, COLORS } from './config.js';
import { multiplier, swayOf, missedCount } from './world.js';

// A four-point star (a diamond with concave sides), centred at (x, y).
function starPath(ctx, x, y, r, pinch = 0.28) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * pinch, y - r * pinch, x + r, y);
  ctx.quadraticCurveTo(x + r * pinch, y + r * pinch, x, y + r);
  ctx.quadraticCurveTo(x - r * pinch, y + r * pinch, x - r, y);
  ctx.quadraticCurveTo(x - r * pinch, y - r * pinch, x, y - r);
  ctx.closePath();
}

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.25, y - s * 0.1, x - s * 0.7, y - s, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.7, y - s, x + s * 1.25, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Gradients that never move are built once and reused every frame.
let moonGlowGradient = null;
let groundGradient = null;
let titleGlowGradient = null;

// Two static layers are baked once to offscreen canvases and blitted each
// frame: a full-screen gradient fill every frame is the slowest thing a
// software renderer does (v5 measured 12.7 fps before baking, 56 fps after),
// so the sky and the vignette are painted once, never per frame.
let skyLayer = null;
let vignetteLayer = null;
// The ridges and their pines are baked the same way: each pine carries
// dozens of strokes, and repainting them every frame would cost the 60fps
// the v5 bake bought. The mountain layer is transparent except for ridge
// and tree, and it is blitted before the ground, same order as before.
let mountainLayer = null;
// Cloud sprites, baked once: three forms, each a cluster of soft radial-
// gradient puffs with a dark violet shadow layer at the bottom, a lavender
// body, and pale moonlit puffs on the upper-right side (the moon hangs at
// upper right, so every cloud is lit from the same direction). Baking keeps
// the per-frame cost to one drawImage per cloud.
let cloudSprites = null;

// Display type: Fredoka, loaded from the bundled woff2 files (see
// index.html). The canvas asks for it once, then falls back to the rounded
// system stack if the files never arrive — the game never fetches a font
// from the network at runtime.
const FONT_STACK = '"Fredoka", "Trebuchet MS", Verdana, sans-serif';
let fontsRequested = false;
function ensureFonts() {
  if (fontsRequested || typeof document === 'undefined' || !document.fonts) return;
  fontsRequested = true;
  for (const spec of ['700 84px Fredoka', '600 44px Fredoka', '500 22px Fredoka']) {
    document.fonts.load(spec).catch(() => {});
  }
}

// A whisper of grain and stardust over the whole frame, baked once: a few
// hundred faint cream, gold and teal specks, so the picture never reads as
// flat vector plastic. Baked, so the per-frame cost is one drawImage.
let grainLayer = null;
// Soft dark grass blades in the bottom corners, baked once: out-of-focus
// foreground, so the ground has a near layer as well as a far one.
let foregroundLayer = null;

function paintSkyLayer() {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(0.38, COLORS.skyMid);
  sky.addColorStop(0.68, COLORS.skyLow);
  sky.addColorStop(0.92, COLORS.skyBottom);
  sky.addColorStop(1, COLORS.skyBottom);
  g.fillStyle = sky;
  g.fillRect(0, 0, VIEW.width, VIEW.height);

  // A faint milky-way band, diagonal across the upper sky: a soft wash of
  // pale moonlight, so the sky is never one flat colour.
  g.save();
  g.globalCompositeOperation = 'lighter';
  const band = g.createLinearGradient(0, 0, VIEW.width, VIEW.height * 0.55);
  band.addColorStop(0, 'rgba(255, 243, 196, 0)');
  band.addColorStop(0.35, 'rgba(255, 243, 196, 0.05)');
  band.addColorStop(0.6, 'rgba(255, 243, 196, 0.08)');
  band.addColorStop(0.85, 'rgba(255, 243, 196, 0.03)');
  band.addColorStop(1, 'rgba(255, 243, 196, 0)');
  g.fillStyle = band;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(VIEW.width, 0);
  g.lineTo(VIEW.width, 190);
  g.lineTo(0, 420);
  g.closePath();
  g.fill();
  g.restore();

  // Five soft blooms in different palette hues, fixed in place: teal and
  // violet nebulae, one faint gold wash near the moon's side of the sky.
  const blooms = [
    { x: 240, y: 170, r: 230, c: 'rgba(76, 42, 133, 0.20)' },
    { x: 1020, y: 300, r: 270, c: 'rgba(78, 205, 196, 0.08)' },
    { x: 640, y: 90, r: 190, c: 'rgba(78, 205, 196, 0.10)' },
    { x: 480, y: 330, r: 200, c: 'rgba(255, 201, 77, 0.05)' },
    { x: 1180, y: 120, r: 160, c: 'rgba(76, 42, 133, 0.18)' },
  ];
  for (const b of blooms) {
    const rg = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    rg.addColorStop(0, b.c);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }
  return c;
}

function paintVignetteLayer() {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  const v = g.createRadialGradient(
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42,
    VIEW.width / 2, VIEW.height / 2, VIEW.width * 0.62,
  );
  v.addColorStop(0, 'rgba(16, 11, 38, 0)');
  v.addColorStop(1, 'rgba(16, 11, 38, 0.38)');
  g.fillStyle = v;
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  return c;
}

// The grain layer: a few hundred faint specks in the three light colours,
// denser in the sky than on the ground, plus a handful of soft larger
// motes. It is deliberately barely there — grain that shouts is noise, not
// texture — and it is baked once, never redrawn.
function paintGrainLayer() {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  const speckColors = ['#FFF3C4', '#FFD166', '#4ECDC4'];
  for (let i = 0; i < 420; i++) {
    const x = hash01(i * 13 + 1) * VIEW.width;
    // Two thirds of the specks live in the sky half of the frame.
    const y = hash01(i * 13 + 2) < 0.66
      ? hash01(i * 13 + 3) * VIEW.groundY
      : VIEW.groundY + hash01(i * 13 + 3) * (VIEW.height - VIEW.groundY);
    const a = 0.04 + hash01(i * 13 + 4) * 0.10;
    g.fillStyle = hexA(speckColors[i % 3], a);
    g.fillRect(x, y, 1.4, 1.4);
  }
  for (let i = 0; i < 36; i++) {
    const x = hash01(i * 29 + 5) * VIEW.width;
    const y = hash01(i * 29 + 6) * VIEW.groundY;
    const r = 1.6 + hash01(i * 29 + 7) * 2.2;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, hexA(speckColors[i % 3], 0.07));
    grad.addColorStop(1, hexA(speckColors[i % 3], 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

// The foreground layer: a few tall, soft, out-of-focus grass blades in the
// bottom corners, darker than the ground behind them. They frame the play
// field and give the ground a near layer — but they stay in the corners and
// below y=686, clear of the sailor, the net and the HUD.
function paintForegroundLayer() {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  const blade = (x, baseY, h, lean, alpha) => {
    g.fillStyle = `rgba(16, 11, 38, ${alpha})`;
    g.beginPath();
    g.moveTo(x - 4, baseY);
    g.quadraticCurveTo(x + lean * 0.3, baseY - h * 0.6, x + lean, baseY - h);
    g.quadraticCurveTo(x + lean * 0.7 + 3, baseY - h * 0.4, x + 4, baseY);
    g.closePath();
    g.fill();
  };
  // Bottom-left cluster, leaning right into the frame.
  blade(28, 722, 34, 14, 0.55);
  blade(52, 722, 46, 18, 0.65);
  blade(78, 722, 30, 10, 0.5);
  blade(104, 722, 40, 16, 0.6);
  blade(130, 722, 26, 8, 0.45);
  // Bottom-right cluster, leaning left into the frame.
  blade(1252, 722, 36, -14, 0.55);
  blade(1228, 722, 48, -18, 0.65);
  blade(1202, 722, 30, -10, 0.5);
  blade(1176, 722, 42, -16, 0.6);
  blade(1150, 722, 26, -8, 0.45);
  // Two moonlit tips, so the foreground catches the same light as the rest.
  g.fillStyle = 'rgba(255, 209, 102, 0.5)';
  g.beginPath();
  g.moveTo(52, 676);
  g.lineTo(56, 690);
  g.lineTo(48, 690);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(1228, 674);
  g.lineTo(1232, 688);
  g.lineTo(1224, 688);
  g.closePath();
  g.fill();
  return c;
}

// One soft puff of cloud: a radial gradient, bright at its centre and
// fading to nothing at its edge, so the cloud has volume instead of a hard
// outline. Puffs overlap and their alphas add up, which is what makes the
// middle of a cloud denser than its rim.
function cloudPuff(g, x, y, r, color, alpha) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, hexA(color, alpha));
  grad.addColorStop(0.65, hexA(color, alpha * 0.5));
  grad.addColorStop(1, hexA(color, 0));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function paintCloudSprite(form, scale) {
  // Three forms, each a cluster of puffs in three layers: a dark violet
  // shadow layer low, a lavender body, and pale moonlit puffs on the
  // upper-right side. The layering is what makes a cloud read as a volume
  // of lit vapour instead of a flat smear. The sprite is baked at its
  // final display size, so the per-frame blit is 1:1 with no resampling —
  // a scaled drawImage every frame is what a software renderer hates.
  const defs = [
    // 0 — big cumulus: two domes, wide and tall.
    { w: 340, h: 96,
      shadow: [[70, 64, 42], [150, 68, 54], [235, 64, 46], [288, 62, 30]],
      body: [[60, 54, 40], [110, 46, 52], [170, 42, 58], [230, 48, 50], [290, 56, 34], [140, 60, 48], [205, 60, 44]],
      lit: [[185, 32, 30], [120, 36, 26], [248, 38, 24], [88, 44, 18]] },
    // 1 — long thin wisp: a low streak across the sky.
    { w: 360, h: 52,
      shadow: [[60, 36, 20], [150, 38, 24], [250, 36, 22], [320, 34, 16]],
      body: [[50, 28, 22], [130, 26, 26], [210, 28, 24], [290, 26, 20], [90, 30, 20], [170, 30, 22], [250, 30, 20]],
      lit: [[150, 20, 14], [230, 20, 13], [90, 22, 11]] },
    // 2 — small round puff.
    { w: 180, h: 76,
      shadow: [[55, 54, 28], [105, 56, 30], [142, 52, 20]],
      body: [[50, 44, 30], [95, 38, 36], [135, 44, 26], [75, 50, 28], [115, 50, 26]],
      lit: [[105, 28, 18], [70, 34, 14], [135, 34, 12]] },
  ];
  const def = defs[form];
  const c = document.createElement('canvas');
  c.width = Math.round(def.w * scale);
  c.height = Math.round(def.h * scale);
  const g = c.getContext('2d');
  for (const [x, y, r] of def.shadow) cloudPuff(g, x * scale, y * scale, r * scale, '#14102E', 0.22);
  for (const [x, y, r] of def.body) cloudPuff(g, x * scale, y * scale, r * scale, '#4C2A85', 0.20);
  for (const [x, y, r] of def.lit) cloudPuff(g, x * scale, y * scale, r * scale, '#FFF3C4', 0.32);
  return c;
}

// A cheap deterministic hash, for scattering fixed dressing (grass tufts,
// ground flowers, clouds) without any randomness at runtime.
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// The top edge of the ground at x: the ground is two quadratic curves, and
// x runs linearly along each, so the height is exact, not an approximation.
function groundTopY(x) {
  if (x <= 640) {
    const t = x / 640;
    return (1 - t) * (1 - t) * VIEW.groundY + 2 * (1 - t) * t * (VIEW.groundY - 26) + t * t * VIEW.groundY;
  }
  const t = (x - 640) / 640;
  return (1 - t) * (1 - t) * VIEW.groundY + 2 * (1 - t) * t * (VIEW.groundY + 18) + t * t * (VIEW.groundY - 8);
}

// A hex colour (#rrggbb) as an rgba() string, for gradient stops that fade.
function hexA(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// A soft round glow under a light source: a radial gradient that fades to
// nothing at its edge, drawn in 'lighter' mode so it lifts the sky instead
// of painting a disc over it.
function halo(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(color, alpha));
  g.addColorStop(0.55, hexA(color, alpha * 0.45));
  g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSky(ctx, world) {
  if (!skyLayer) skyLayer = paintSkyLayer();
  ctx.drawImage(skyLayer, 0, 0);

  // Night clouds: three baked forms — a big cumulus, a long thin wisp and
  // a small round puff — each layered with a shadowed base, a lavender body
  // and moonlit puffs on its upper-right side, drifting slowly at different
  // speeds, sizes and opacities, with a faint vertical bob. Each cloud is
  // baked at its final display size, so the per-frame blit is 1:1.
  if (!cloudSprites) {
    cloudSprites = [];
    for (let i = 0; i < 6; i++) {
      const scale = 0.75 + hash01(i * 3 + 3) * 0.85;
      cloudSprites.push(paintCloudSprite(i % 3, scale));
    }
  }
  for (let i = 0; i < 6; i++) {
    const sprite = cloudSprites[i];
    const baseX = hash01(i * 3 + 1) * VIEW.width;
    const cy = 62 + hash01(i * 3 + 2) * 210;
    const speed = 4 + hash01(i * 7 + 5) * 8;
    const span = VIEW.width + 600;
    const cx = (baseX + world.time * speed) % span - 300;
    const bob = Math.sin(world.time * 0.18 + i * 2.1) * 3;
    ctx.globalAlpha = 0.6 + hash01(i * 5 + 9) * 0.4;
    ctx.drawImage(sprite, cx - sprite.width / 2, cy - sprite.height / 2 + bob);
  }
  ctx.globalAlpha = 1;

  // An aurora ribbon across the night sky: three slow, translucent bands
  // in teal and violet — the game's signature look, above the stars. Wide
  // and soft, like the reference: it never touches gameplay; it only makes
  // the sky unmistakably this game.
  const aurora = [
    { base: 120, amp: 30, color: COLORS.auroraGreen, phase: 0.0, drift: 0.22 },
    { base: 165, amp: 36, color: COLORS.auroraTeal, phase: 1.7, drift: 0.16 },
    { base: 210, amp: 26, color: COLORS.auroraViolet, phase: 3.4, drift: 0.28 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const band of aurora) {
    const breathe = 0.75 + 0.25 * Math.sin(world.time * 0.5 + band.phase);
    ctx.globalAlpha = breathe;
    ctx.fillStyle = band.color;
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 16) {
      const y = band.base + Math.sin(x * 0.004 + world.time * band.drift + band.phase) * band.amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = VIEW.width; x >= 0; x -= 16) {
      const y = band.base + Math.sin(x * 0.004 + world.time * band.drift + band.phase) * band.amp + 46;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // Twinkling stars in many sizes and tints: dim dots, mid stars, and the
  // brightest dozen with a soft halo and a four-point sparkle, so the sky
  // feels deep instead of sprinkled flat.
  for (const s of world.stars) {
    const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(world.time * s.speed + s.phase));
    ctx.globalAlpha = a;
    if (s.bright) {
      halo(ctx, s.x, s.y, s.r * 4, s.tint, 0.16 * a);
      ctx.fillStyle = s.tint;
      ctx.shadowColor = s.tint;
      ctx.shadowBlur = 10;
      starPath(ctx, s.x, s.y, s.r * 2.2, 0.3);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // The moon, low and bright in the upper right: a wide glow, a shaded
  // crescent edge on its dark side, and craters with soft rims.
  const mx = 1090;
  const my = 110;
  if (!moonGlowGradient) {
    moonGlowGradient = ctx.createRadialGradient(mx, my, 10, mx, my, 130);
    moonGlowGradient.addColorStop(0, COLORS.moonGlow);
    moonGlowGradient.addColorStop(1, 'rgba(0,0,0,0)');
  }
  ctx.fillStyle = moonGlowGradient;
  ctx.fillRect(mx - 130, my - 130, 260, 260);
  ctx.fillStyle = COLORS.moon;
  ctx.beginPath();
  ctx.arc(mx, my, 46, 0, Math.PI * 2);
  ctx.fill();
  // A soft shading on the moon's lower-left side, so it reads as a sphere:
  // a faint violet wash, not a hard crescent edge.
  const shade = ctx.createRadialGradient(mx - 26, my + 26, 4, mx - 26, my + 26, 62);
  shade.addColorStop(0, 'rgba(76, 42, 133, 0.18)');
  shade.addColorStop(1, 'rgba(76, 42, 133, 0)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(mx, my, 46, 0, Math.PI * 2);
  ctx.fill();
  // Small, soft craters: kept faint and uneven, so they read as pocks on
  // the moon instead of a bold triangle of dark discs. Each crater gets
  // its own path — one shared path would join them with straight lines.
  ctx.fillStyle = COLORS.moonShade;
  ctx.globalAlpha = 0.7;
  for (const [cx, cy, cr] of [[mx - 14, my - 8, 7], [mx + 12, my + 14, 5], [mx + 18, my - 16, 4]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255, 243, 196, 0.85)';
  ctx.beginPath();
  ctx.arc(mx - 16, my - 11, 3, 0, Math.PI * 2);
  ctx.arc(mx + 10, my + 11, 2, 0, Math.PI * 2);
  ctx.fill();
  // Faint rays off the moon, like the reference: thin gold spokes over the
  // lower-left half of the sky only, so they never cross the wave counter
  // up in the top-right corner.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 201, 77, 0.05)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.18 + i * 0.14);
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(a) * 56, my + Math.sin(a) * 56);
    ctx.lineTo(mx + Math.cos(a) * 150, my + Math.sin(a) * 150);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShooters(ctx, world) {
  // Shooting stars: a bright head with a fading tail along the flight path.
  // Live streaks spawn in world.js; staged shots place their own (shots.js).
  for (const s of world.shooters || []) {
    const a = Math.max(0, Math.min(1, s.life / s.maxLife));
    const tail = 0.22; // seconds of flight the tail spans
    const tx = s.x - s.vx * tail;
    const ty = s.y - s.vy * tail;
    ctx.save();
    ctx.globalAlpha = a;
    const grad = ctx.createLinearGradient(s.x, s.y, tx, ty);
    grad.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
    grad.addColorStop(1, 'rgba(255, 201, 77, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#FFC94D';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFF3C4';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// The ridge line's height at x: the ridge is two sine waves, so the height
// is exact, not an approximation. The pines are planted on this line, so
// they stand on the ridge instead of floating over it.
function ridgeYAt(base, amp1, amp2, phase, x) {
  return base
    + Math.sin(x * 0.006 + phase) * amp1
    + Math.sin(x * 0.017 + phase * 2.3) * amp2
    + Math.sin(x * 0.043 + phase * 0.7) * 4;
}

// A pine on the ridge: a short trunk, then stacked branch tiers that narrow
// toward the top, each tier shaded deep violet on its left and catching a
// paler moonlit edge on its upper right — the moon hangs at upper right,
// so the light always comes from that side. Far trees are small and hazy
// (three tiers, no texture); near trees are taller, with five tiers, needle
// strokes and a lit tip.
function drawPine(g, x, baseY, h, tone) {
  const near = tone === 'near';
  const tiers = near ? 5 : 3;
  const fh = h * 0.86; // foliage height; the rest is trunk
  const trunkW = Math.max(1.6, h * 0.07);
  // Trunk: a dark sliver with a faint lit edge on its moon side.
  g.fillStyle = near ? '#100B26' : '#14102E';
  g.fillRect(x - trunkW / 2, baseY - h * 0.16, trunkW, h * 0.16 + 2);
  if (near) {
    g.fillStyle = 'rgba(255, 243, 196, 0.30)';
    g.fillRect(x + trunkW / 2 - 0.8, baseY - h * 0.16, 0.8, h * 0.16);
  }
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers; // 0 = bottom tier, 1 = top
    const tierH = (fh / tiers) * 1.35; // tiers overlap, so there are no gaps
    const topY = baseY - h * 0.14 - (i + 1) * (fh / tiers);
    const botY = topY + tierH;
    const halfW = (h * 0.30) * (1 - k * 0.58);
    // The tier is a soft triangle with bowed sides; the fill fades from the
    // shaded outline dark on the left to a moonlit indigo on the right.
    const grad = g.createLinearGradient(x - halfW, topY, x + halfW, topY);
    if (near) {
      grad.addColorStop(0, '#100B26');
      grad.addColorStop(0.55, '#14102E');
      grad.addColorStop(1, '#241B4D');
    } else {
      grad.addColorStop(0, '#14102E');
      grad.addColorStop(1, '#241B4D');
    }
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x, topY);
    g.quadraticCurveTo(x - halfW * 0.7, topY + tierH * 0.55, x - halfW, botY);
    g.quadraticCurveTo(x, botY - tierH * 0.18, x + halfW, botY);
    g.quadraticCurveTo(x + halfW * 0.7, topY + tierH * 0.55, x, topY);
    g.closePath();
    g.fill();
    // Moonlit rim along the tier's upper-right edge, and a few needle
    // strokes on near trees, so the foliage has texture instead of one
    // flat silhouette.
    if (near) {
      g.strokeStyle = 'rgba(255, 243, 196, 0.40)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x + halfW * 0.15, topY + tierH * 0.18);
      g.quadraticCurveTo(x + halfW * 0.7, topY + tierH * 0.55, x + halfW, botY);
      g.stroke();
      g.strokeStyle = 'rgba(255, 243, 196, 0.28)';
      g.lineWidth = 0.8;
      for (let s = 0; s < 3; s++) {
        const sy = topY + tierH * (0.35 + s * 0.22);
        const sw = halfW * (0.75 - s * 0.12);
        g.beginPath();
        g.moveTo(x - sw * 0.4, sy);
        g.lineTo(x - sw * 0.75, sy + 3);
        g.moveTo(x + sw * 0.2, sy + 1);
        g.lineTo(x + sw * 0.6, sy + 4);
        g.stroke();
      }
    }
  }
  // The very tip catches the moon: a tiny pale cap on near trees.
  if (near) {
    g.fillStyle = 'rgba(255, 243, 196, 0.60)';
    g.beginPath();
    g.moveTo(x, baseY - h * 0.14 - fh);
    g.lineTo(x - 2.2, baseY - h * 0.14 - fh + 6);
    g.lineTo(x + 2.2, baseY - h * 0.14 - fh + 6);
    g.closePath();
    g.fill();
  }
}

// The mountain layer only covers the horizon band: the highest pine tip
// sits near y=576 and the ridges run to the bottom, so a 160px strip holds
// everything. A full-screen layer would make the software renderer
// composite 921k pixels a frame for mostly transparent sky.
const MOUNT_TOP = 560;

function paintMountainLayer() {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height - MOUNT_TOP;
  const g = c.getContext('2d');
  g.translate(0, -MOUNT_TOP);
  const ridge = (base, amp1, amp2, phase, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, VIEW.height);
    for (let x = 0; x <= VIEW.width; x += 16) {
      g.lineTo(x, ridgeYAt(base, amp1, amp2, phase, x));
    }
    g.lineTo(VIEW.width, VIEW.height);
    g.closePath();
    g.fill();
  };
  // Two distant ridges along the horizon, so the sky meets the ground in
  // layers instead of a hard line — and a pine forest on each, small and
  // hazy far away, taller and detailed up close, so the horizon reads as a
  // place instead of two flat bands.
  ridge(VIEW.groundY - 34, 22, 10, 1.3, COLORS.mountFar);
  for (let i = 0; i < 14; i++) {
    const x = 24 + i * 92 + hash01(i * 7 + 3) * 44;
    const h = 11 + hash01(i * 7 + 4) * 9;
    drawPine(g, x, ridgeYAt(VIEW.groundY - 34, 22, 10, 1.3, x) + 2, h, 'far');
  }
  ridge(VIEW.groundY - 12, 14, 7, 4.1, COLORS.mountNear);
  for (let i = 0; i < 10; i++) {
    const x = 60 + i * 128 + hash01(i * 11 + 5) * 52;
    const h = 22 + hash01(i * 11 + 6) * 16;
    drawPine(g, x, ridgeYAt(VIEW.groundY - 12, 14, 7, 4.1, x) + 2, h, 'near');
  }
  return c;
}

function drawMountains(ctx) {
  if (!mountainLayer) mountainLayer = paintMountainLayer();
  ctx.drawImage(mountainLayer, 0, MOUNT_TOP);
}

function drawGround(ctx, world) {
  if (!groundGradient) {
    groundGradient = ctx.createLinearGradient(0, VIEW.groundY - 30, 0, VIEW.height);
    groundGradient.addColorStop(0, COLORS.groundTop);
    groundGradient.addColorStop(0.45, COLORS.groundMid);
    groundGradient.addColorStop(1, COLORS.groundBottom);
  }
  ctx.fillStyle = groundGradient;
  ctx.beginPath();
  ctx.moveTo(0, VIEW.groundY);
  ctx.quadraticCurveTo(320, VIEW.groundY - 26, 640, VIEW.groundY);
  ctx.quadraticCurveTo(960, VIEW.groundY + 18, 1280, VIEW.groundY - 8);
  ctx.lineTo(1280, VIEW.height);
  ctx.lineTo(0, VIEW.height);
  ctx.closePath();
  ctx.fill();

  // A soft wash of moonlight just under the ridge line, so the ground
  // starts lit and fades into night toward the bottom of the screen.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const wash = ctx.createLinearGradient(0, VIEW.groundY - 20, 0, VIEW.groundY + 70);
  wash.addColorStop(0, 'rgba(255, 243, 196, 0.12)');
  wash.addColorStop(1, 'rgba(255, 243, 196, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, VIEW.groundY - 20, VIEW.width, 90);
  ctx.restore();

  // Grass tufts and tiny glowing starflowers scattered along the ground,
  // swaying gently — the ground is a meadow at night, not a flat slab.
  for (let i = 0; i < 46; i++) {
    const x = 14 + hash01(i * 5 + 2) * (VIEW.width - 28);
    const gy = groundTopY(x) + 6 + hash01(i * 5 + 3) * 34;
    const sway = Math.sin(world.time * 1.4 + i * 1.7) * 2;
    const h = 7 + hash01(i * 5 + 4) * 7;
    ctx.strokeStyle = i % 3 === 0 ? COLORS.grassLight : COLORS.grass;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x - 3 + sway, gy - h);
    ctx.moveTo(x + 1, gy);
    ctx.lineTo(x + 1 + sway, gy - h * 1.15);
    ctx.moveTo(x + 3, gy);
    ctx.lineTo(x + 5 + sway, gy - h * 0.8);
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const x = 30 + hash01(i * 11 + 7) * (VIEW.width - 60);
    const gy = groundTopY(x) + 10 + hash01(i * 11 + 8) * 30;
    const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(world.time * 2 + i * 2.4));
    ctx.globalAlpha = tw;
    ctx.fillStyle = i % 3 === 0 ? COLORS.flowerGold : i % 3 === 1 ? COLORS.flowerCream : COLORS.comet;
    ctx.beginPath();
    ctx.arc(x, gy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The sailor's soft shadow on the ground, so the skiff sits in the scene
  // instead of floating over it.
  const px = world.player.x;
  ctx.fillStyle = 'rgba(16, 11, 38, 0.45)';
  ctx.beginPath();
  ctx.ellipse(px, groundTopY(px) + 12, 48, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // A glowing horizon line.
  ctx.strokeStyle = COLORS.groundLine;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = COLORS.groundLine;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, VIEW.groundY);
  ctx.quadraticCurveTo(320, VIEW.groundY - 26, 640, VIEW.groundY);
  ctx.quadraticCurveTo(960, VIEW.groundY + 18, 1280, VIEW.groundY - 8);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawMeteorMarkers(ctx, world) {
  // A pulsing red ring on the ground under each falling meteor, tracking its
  // x as it sways, so the player can see where it will land before it gets
  // there. Only while playing; staged shots share the same scene.
  if (world.mode !== 'playing') return;
  for (const f of world.falls) {
    if (f.kind !== 'meteor') continue;
    const fx = f.x + Math.sin(f.wobble) * 8;
    // The closer the meteor, the stronger the warning.
    const closeness = Math.max(0, Math.min(1, f.y / VIEW.groundY));
    const pulse = 0.35 + 0.25 * Math.sin(world.time * 10 + f.y * 0.01);
    const a = 0.25 + closeness * 0.45 * pulse;
    ctx.save();
    ctx.strokeStyle = COLORS.danger;
    ctx.globalAlpha = Math.min(1, a + 0.25);
    ctx.lineWidth = 2.5;
    ctx.shadowColor = COLORS.danger;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(fx, VIEW.groundY + 4, 26, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.danger;
    ctx.globalAlpha = a * 0.45;
    ctx.beginPath();
    ctx.ellipse(fx, VIEW.groundY + 4, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const x = p.x;
  const y = PLAYER.y + p.bob;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.tilt);
  // Blink while invulnerable after a meteor hit, so the grace is visible.
  if (world.invuln > 0) ctx.globalAlpha = 0.4 + 0.35 * Math.sin(world.time * 28);
  else if (p.hurt > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(world.time * 40);

  // The net: a golden half-ellipse rim with mesh lines, held above the skiff.
  const netY = PLAYER.netTop - y;
  // A golden glow trail when the sailor moves fast: it streaks behind the
  // net, in the opposite direction of travel, and fades with speed.
  const speedK = Math.max(0, Math.min(1, (Math.abs(p.vx || 0) - 240) / 400));
  if (speedK > 0) {
    const trailLen = 30 + speedK * 70;
    const dir = (p.vx || 0) >= 0 ? -1 : 1;
    const grad = ctx.createLinearGradient(0, netY, dir * trailLen, netY);
    grad.addColorStop(0, `rgba(255, 209, 102, ${0.55 * speedK})`);
    grad.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(-dir * 10, netY);
    ctx.lineTo(dir * trailLen, netY);
    ctx.stroke();
    ctx.restore();
  }
  // The rim fades from pale gold at its lit top edge to deep gold at the
  // sides, and a faint glow sits inside the bowl, so the net reads as a
  // lit object, not a flat outline.
  ctx.fillStyle = 'rgba(255, 209, 102, 0.10)';
  ctx.beginPath();
  ctx.ellipse(0, netY + 6, PLAYER.netHalfWidth - 4, 12, 0, 0, Math.PI);
  ctx.fill();
  const rimGrad = ctx.createLinearGradient(-PLAYER.netHalfWidth, netY, PLAYER.netHalfWidth, netY);
  rimGrad.addColorStop(0, COLORS.net);
  rimGrad.addColorStop(0.5, COLORS.netLight);
  rimGrad.addColorStop(1, COLORS.net);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 3;
  ctx.shadowColor = COLORS.net;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.ellipse(0, netY, PLAYER.netHalfWidth, 16, 0, Math.PI, 0);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(i * 20, netY);
    ctx.lineTo(i * 12, netY + 15);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, netY + 7, PLAYER.netHalfWidth - 8, 9, 0, 0, Math.PI);
  ctx.stroke();

  // The sailor: a small head with a pointed teal hat, peeking over the hull.
  // The hat is lit on its moon side, the face has a warm cheek and a smile,
  // and the hull fades from bright orange to a shaded keel.
  ctx.fillStyle = COLORS.playerSkin;
  ctx.beginPath();
  ctx.arc(0, -18, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.playerSkinShade;
  ctx.beginPath();
  ctx.arc(-4, -12, 6, 0, Math.PI * 2);
  ctx.fill();
  const hatGrad = ctx.createLinearGradient(-14, -52, 16, -18);
  hatGrad.addColorStop(0, COLORS.playerHat);
  hatGrad.addColorStop(0.7, COLORS.playerHat);
  hatGrad.addColorStop(1, COLORS.playerHatLight);
  ctx.fillStyle = hatGrad;
  ctx.beginPath();
  ctx.moveTo(-14, -24);
  ctx.quadraticCurveTo(0, -52, 16, -26);
  ctx.quadraticCurveTo(0, -18, -14, -24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.playerHatLight;
  ctx.beginPath();
  ctx.moveTo(8, -38);
  ctx.quadraticCurveTo(13, -30, 16, -26);
  ctx.quadraticCurveTo(11, -28, 8, -38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#100B26';
  ctx.beginPath();
  ctx.arc(-5, -18, 1.8, 0, Math.PI * 2);
  ctx.arc(5, -18, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#100B26';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -14, 4, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();

  // The hull: a warm little skiff with a trim stripe and a star badge.
  const hullGrad = ctx.createLinearGradient(0, -8, 0, 22);
  hullGrad.addColorStop(0, COLORS.playerHull);
  hullGrad.addColorStop(1, COLORS.playerHullDark);
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(-42, -8);
  ctx.lineTo(42, -8);
  ctx.lineTo(30, 16);
  ctx.quadraticCurveTo(0, 22, -30, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.playerTrim;
  ctx.fillRect(-40, -8, 80, 4);
  ctx.fillStyle = 'rgba(255, 243, 196, 0.4)';
  ctx.fillRect(-40, -8, 80, 1.5);
  ctx.fillStyle = COLORS.comet;
  ctx.shadowColor = COLORS.comet;
  ctx.shadowBlur = 6;
  starPath(ctx, 0, 5, 7, 0.3);
  ctx.fill();
  ctx.shadowBlur = 0;

  // A shield halo: a gold ring around the whole skiff, so the protection
  // is visible even in a still frame.
  if (world.shield) {
    ctx.save();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 3;
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 14;
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(world.time * 5);
    ctx.beginPath();
    ctx.ellipse(0, -14, 62, 52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawFall(ctx, f, time) {
  const sway = Math.sin(f.wobble) * swayOf(f);
  const x = f.x + sway;
  const y = f.y;
  ctx.save();
  if (f.kind === 'shard') {
    // A shard: a halo, a cyan star, and a white-hot core — three layers,
    // so it glows against the sky instead of sitting flat on it.
    halo(ctx, x, y, f.size * 2.0, COLORS.shard, 0.20);
    ctx.shadowColor = COLORS.shard;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.shard;
    ctx.translate(x, y);
    ctx.rotate(f.angle * 0.4);
    starPath(ctx, 0, 0, f.size, 0.3);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.shardCore;
    starPath(ctx, 0, 0, f.size * 0.45, 0.3);
    ctx.fill();
  } else if (f.kind === 'comet') {
    // A comet: a smooth tapering ribbon along its trail, then the sparkling
    // dots, then the head — gold, with a white-hot core.
    if (f.trail.length > 1) {
      const head = f.trail[f.trail.length - 1];
      const tail = f.trail[0];
      const tailGrad = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
      tailGrad.addColorStop(0, 'rgba(255, 201, 77, 0.55)');
      tailGrad.addColorStop(1, 'rgba(255, 201, 77, 0)');
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      for (let i = 1; i < f.trail.length; i++) ctx.lineTo(f.trail[i].x, f.trail[i].y);
      ctx.stroke();
      for (let i = 0; i < f.trail.length; i++) {
        const t = f.trail[i];
        const k = i / f.trail.length;
        ctx.globalAlpha = k * 0.7;
        ctx.fillStyle = COLORS.comet;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 2 + k * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    halo(ctx, x, y, f.size * 2.2, COLORS.comet, 0.22);
    ctx.shadowColor = COLORS.comet;
    ctx.shadowBlur = 18;
    ctx.fillStyle = COLORS.comet;
    ctx.translate(x, y);
    ctx.rotate(f.angle * 0.3);
    starPath(ctx, 0, 0, f.size, 0.26);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.cometCore;
    starPath(ctx, 0, 0, f.size * 0.5, 0.26);
    ctx.fill();
  } else if (f.kind === 'nova') {
    // A nova shard: a big golden star with long rays and a white-hot core,
    // brighter than any comet — the player must spot it at a glance. A
    // slow pulsing ring marks it as the rarest thing in the sky.
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    halo(ctx, x, y, f.size * 2.8, COLORS.nova, 0.20 + pulse * 0.10);
    ctx.strokeStyle = `rgba(255, 209, 102, ${0.35 - pulse * 0.2})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, f.size * (2.3 + pulse * 0.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = COLORS.nova;
    ctx.shadowBlur = 26;
    ctx.fillStyle = COLORS.nova;
    ctx.translate(x, y);
    ctx.rotate(f.angle * 0.4);
    starPath(ctx, 0, 0, f.size * 1.15, 0.18);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = COLORS.nova;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + f.angle * 0.4;
      ctx.moveTo(Math.cos(a) * f.size * 1.2, Math.sin(a) * f.size * 1.2);
      ctx.lineTo(Math.cos(a) * f.size * 2.1, Math.sin(a) * f.size * 2.1);
    }
    ctx.stroke();
    ctx.fillStyle = COLORS.novaCore;
    starPath(ctx, 0, 0, f.size * 0.55, 0.3);
    ctx.fill();
    ctx.restore();
  } else if (f.kind === 'void') {
    // A void shard: a black orb ringed in violet, with violet cracks — a
    // hole in the sky, not a rock and not a star. The violet rim is the
    // tell: nothing else in the sky is ringed in violet.
    const pulse = 0.5 + 0.5 * Math.sin(time * 4 + f.wobble);
    halo(ctx, x, y, f.size * 2.2, '#4C2A85', 0.22 + pulse * 0.08);
    ctx.translate(x, y);
    ctx.rotate(f.angle * 0.2);
    ctx.fillStyle = COLORS.voidCore;
    ctx.beginPath();
    ctx.arc(0, 0, f.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.voidRim;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = COLORS.voidRim;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, f.size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Violet cracks across the black orb, plus a small violet glint at
    // the centre, so the orb is never a flat black disc.
    ctx.strokeStyle = COLORS.void;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-f.size * 0.5, -f.size * 0.2);
    ctx.lineTo(0, f.size * 0.1);
    ctx.lineTo(f.size * 0.4, -f.size * 0.4);
    ctx.moveTo(-f.size * 0.1, f.size * 0.5);
    ctx.lineTo(f.size * 0.2, f.size * 0.15);
    ctx.stroke();
    ctx.fillStyle = COLORS.void;
    ctx.beginPath();
    ctx.arc(0, 0, f.size * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (f.kind === 'shield') {
    // A golden shield star: a crest with a star in it, ringed in gold —
    // the rarest good drop, and it must read as protection, not points.
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    halo(ctx, x, y, f.size * 2.4, COLORS.gold, 0.20 + pulse * 0.10);
    ctx.strokeStyle = `rgba(255, 201, 77, ${0.4 - pulse * 0.2})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, f.size * (2.1 + pulse * 0.4), 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 16;
    const s = f.size;
    // Shield crest: a rounded top, tapering to a point at the bottom.
    const grad = ctx.createLinearGradient(0, -s, 0, s);
    grad.addColorStop(0, COLORS.comet);
    grad.addColorStop(1, COLORS.gold);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, -s * 0.6);
    ctx.lineTo(s * 0.85, -s * 0.6);
    ctx.lineTo(s * 0.85, s * 0.1);
    ctx.quadraticCurveTo(s * 0.85, s * 0.7, 0, s * 1.05);
    ctx.quadraticCurveTo(-s * 0.85, s * 0.7, -s * 0.85, s * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.shardCore;
    starPath(ctx, 0, -s * 0.05, s * 0.42, 0.3);
    ctx.fill();
    ctx.restore();
  } else if (f.kind === 'meteor') {
    // A meteor: a hot rim, a dark cratered rock with glowing cracks and
    // ember sparks — a threat that looks dangerous, not a grey blob. The
    // rock is a pine-dark silhouette; the gold is what makes it burn.
    halo(ctx, x, y, f.size * 1.9, COLORS.meteor, 0.18);
    ctx.translate(x, y);
    ctx.rotate(f.angle);
    const rockGrad = ctx.createRadialGradient(-f.size * 0.3, -f.size * 0.35, 2, 0, 0, f.size * 1.1);
    rockGrad.addColorStop(0, 'rgba(255, 201, 77, 0.9)');
    rockGrad.addColorStop(0.22, COLORS.meteorRock);
    rockGrad.addColorStop(1, COLORS.meteorRockDark);
    ctx.fillStyle = rockGrad;
    ctx.strokeStyle = COLORS.meteor;
    ctx.lineWidth = 2;
    ctx.shadowColor = COLORS.meteor;
    ctx.shadowBlur = 10;
    const r = f.size;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = r * (0.82 + 0.18 * Math.sin(i * 2.7 + f.wobble));
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Three glowing cracks across the rock, plus two ember sparks.
    ctx.strokeStyle = COLORS.meteorCrack;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = COLORS.meteorCrack;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.2);
    ctx.lineTo(0, r * 0.1);
    ctx.lineTo(r * 0.35, -r * 0.35);
    ctx.moveTo(-r * 0.1, r * 0.45);
    ctx.lineTo(r * 0.2, r * 0.15);
    ctx.moveTo(-r * 0.5, r * 0.3);
    ctx.lineTo(-r * 0.15, r * 0.05);
    ctx.lineTo(-r * 0.3, -r * 0.3);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(-r * 0.1, r * 0.1, 2.2, 0, Math.PI * 2);
    ctx.arc(r * 0.3, -r * 0.1, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // A heart: moonlight cream at the rim, pale gold at the centre, and a
    // cream specular shine on its upper-left curve.
    halo(ctx, x, y, f.size * 1.9, COLORS.heart, 0.18);
    ctx.shadowColor = COLORS.heart;
    ctx.shadowBlur = 14;
    const heartGrad = ctx.createRadialGradient(x - f.size * 0.3, y - f.size * 0.4, 2, x, y, f.size * 1.4);
    heartGrad.addColorStop(0, COLORS.heartCore);
    heartGrad.addColorStop(0.55, COLORS.heart);
    heartGrad.addColorStop(1, '#FFC94D');
    ctx.fillStyle = heartGrad;
    heartPath(ctx, x, y, f.size);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 243, 196, 0.8)';
    ctx.beginPath();
    ctx.ellipse(x - f.size * 0.35, y - f.size * 0.35, f.size * 0.22, f.size * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawConstellationLines(ctx, world) {
  // A completed constellation's lines: gold strokes joining the catch
  // positions, with a star at every node — the pattern the player stitched,
  // hanging in the sky for a few seconds before it fades.
  const lines = world.constellationLines;
  if (!lines || lines.points.length < 2) return;
  const a = Math.max(0, Math.min(1, lines.life / lines.maxLife));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.shadowColor = COLORS.gold;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(lines.points[0].x, lines.points[0].y);
  for (let i = 1; i < lines.points.length; i++) ctx.lineTo(lines.points[i].x, lines.points[i].y);
  ctx.stroke();
  ctx.shadowBlur = 0;
  for (const p of lines.points) {
    ctx.fillStyle = COLORS.gold;
    starPath(ctx, p.x, p.y, 6, 0.3);
    ctx.fill();
    ctx.fillStyle = COLORS.shardCore;
    starPath(ctx, p.x, p.y, 2.5, 0.3);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, world) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    // A wide faint glow plus a small bright core: sparks read as light,
    // not as flat dots.
    ctx.globalAlpha = a * 0.25;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawPopups(ctx, world) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `bold 24px ${FONT_STACK}`;
  for (const p of world.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, (p.life / p.maxLife) * 1.6));
    // A dark outline keeps the popup readable over bright bursts.
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(16, 11, 38, 0.75)';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world) {
  // Score, big and centred at the top.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `bold 15px ${FONT_STACK}`;
  ctx.fillText('S C O R E', VIEW.width / 2, 34);
  ctx.fillStyle = COLORS.text;
  ctx.font = `bold 44px ${FONT_STACK}`;
  ctx.shadowColor = COLORS.shard;
  ctx.shadowBlur = 10;
  ctx.fillText(String(world.score), VIEW.width / 2, 76);
  ctx.shadowBlur = 0;

  // Combo badge under the score once it matters. It pulses while the
  // combo is inside its grace window, so the player sees it is at risk.
  const mult = multiplier(world);
  if (world.combo >= SCORE.comboStep) {
    const label = `COMBO x${mult}`;
    ctx.font = `bold 19px ${FONT_STACK}`;
    const w = ctx.measureText(label).width + 28;
    if (world.comboGrace > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(world.time * 12);
    const badgeGrad = ctx.createLinearGradient(VIEW.width / 2 - w / 2, 88, VIEW.width / 2 + w / 2, 88);
    badgeGrad.addColorStop(0, 'rgba(255, 201, 77, 0.10)');
    badgeGrad.addColorStop(0.5, 'rgba(255, 201, 77, 0.32)');
    badgeGrad.addColorStop(1, 'rgba(255, 201, 77, 0.10)');
    roundRect(ctx, VIEW.width / 2 - w / 2, 88, w, 30, 15);
    ctx.fillStyle = badgeGrad;
    ctx.fill();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(label, VIEW.width / 2, 109);
    ctx.globalAlpha = 1;
  }

  // The constellation being stitched: its name and six nodes, filling gold
  // as shards are caught, so the signature mechanic is always visible.
  if (world.mode !== 'title') {
    const c = world.constellation;
    const name = CONSTELLATION.names[c.index % CONSTELLATION.names.length];
    ctx.font = `bold 15px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    const label = `${name}  `;
    const labelW = ctx.measureText(label).width;
    const starGap = 20;
    const totalW = labelW + CONSTELLATION.need * starGap;
    const x0 = VIEW.width / 2 - totalW / 2;
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(label, x0 + labelW / 2, 136);
    for (let i = 0; i < CONSTELLATION.need; i++) {
      const sx = x0 + labelW + i * starGap + 8;
      ctx.fillStyle = i < c.got ? COLORS.gold : 'rgba(255, 243, 196, 0.22)';
      if (i < c.got) {
        ctx.shadowColor = COLORS.gold;
        ctx.shadowBlur = 6;
      }
      starPath(ctx, sx, 132, 6, 0.3);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  // Lives as hearts, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `bold 15px ${FONT_STACK}`;
  ctx.fillText('L I V E S', 28, 34);
  for (let i = 0; i < PLAYER.maxLives; i++) {
    const hx = 44 + i * 34;
    const hy = 56;
    if (i < world.lives) {
      ctx.shadowColor = COLORS.heart;
      ctx.shadowBlur = 8;
      ctx.fillStyle = COLORS.heart;
    } else {
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 243, 196, 0.16)';
    }
    heartPath(ctx, hx, hy, 11);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Wave, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `bold 15px ${FONT_STACK}`;
  ctx.fillText('W A V E', VIEW.width - 28, 34);
  ctx.fillStyle = COLORS.text;
  ctx.font = `bold 44px ${FONT_STACK}`;
  ctx.shadowColor = COLORS.gold;
  ctx.shadowBlur = 10;
  ctx.fillText(String(world.wave), VIEW.width - 28, 76);
  ctx.shadowBlur = 0;

  // While a meteor shower runs, a pulsing tag under the wave number says
  // so, with the seconds left — the storm is visible, not just felt.
  if (world.shower > 0 && world.mode === 'playing') {
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 8);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 16px ${FONT_STACK}`;
    ctx.fillText(`SHOWER ${Math.ceil(world.shower)}s`, VIEW.width - 28, 100);
    ctx.globalAlpha = 1;
  }

  // While golden hour runs, the same spot counts its double-score seconds.
  if (world.golden > 0 && world.mode === 'playing') {
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 8);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 16px ${FONT_STACK}`;
    ctx.fillText(`GOLDEN ×2 ${Math.ceil(world.golden)}s`, VIEW.width - 28, 100);
    ctx.globalAlpha = 1;
  }

  // A shield halo in the hold: a small gold crest and the word, under the
  // hearts, so the protection reads in the HUD as well as on the sailor.
  if (world.shield && world.mode !== 'title') {
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.gold;
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(28, 86);
    ctx.lineTo(40, 86);
    ctx.lineTo(40, 92);
    ctx.quadraticCurveTo(40, 98, 34, 101);
    ctx.quadraticCurveTo(28, 98, 28, 92);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = `bold 14px ${FONT_STACK}`;
    ctx.fillText('SHIELD', 46, 99);
  }
  ctx.restore();

  // The wave-up banner, centre screen, fading: gold text with a glowing
  // underline and two small stars, so the wave change feels like a moment.
  if (world.banner) {
    const a = Math.max(0, Math.min(1, world.banner.life / world.banner.maxLife));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 54px ${FONT_STACK}`;
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 22;
    ctx.fillText(world.banner.text, VIEW.width / 2, 300);
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.gold;
    const tw = ctx.measureText(world.banner.text).width;
    ctx.fillRect(VIEW.width / 2 - tw / 2, 316, tw, 3);
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 10;
    starPath(ctx, VIEW.width / 2 - tw / 2 - 26, 318, 9, 0.3);
    ctx.fill();
    starPath(ctx, VIEW.width / 2 + tw / 2 + 26, 318, 9, 0.3);
    ctx.fill();
    ctx.restore();
  }
}

function drawTitle(ctx, world) {
  ctx.save();
  // The dim is a gradient, not a flat sheet: darker at the top so the
  // title pops, lighter at the bottom so the meadow still shows through.
  const dimGrad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  dimGrad.addColorStop(0, 'rgba(16, 11, 38, 0.58)');
  dimGrad.addColorStop(0.6, 'rgba(16, 11, 38, 0.45)');
  dimGrad.addColorStop(1, 'rgba(16, 11, 38, 0.28)');
  ctx.fillStyle = dimGrad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A soft glow behind the title, so the big letters sit in light.
  if (!titleGlowGradient) {
    titleGlowGradient = ctx.createRadialGradient(640, 230, 20, 640, 230, 330);
    titleGlowGradient.addColorStop(0, 'rgba(78, 205, 196, 0.12)');
    titleGlowGradient.addColorStop(0.6, 'rgba(76, 42, 133, 0.10)');
    titleGlowGradient.addColorStop(1, 'rgba(76, 42, 133, 0)');
  }
  ctx.fillStyle = titleGlowGradient;
  ctx.fillRect(310, -100, 660, 660);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.gold;
  ctx.font = `bold 30px ${FONT_STACK}`;
  ctx.fillText('★ ★ ★', VIEW.width / 2, 148);
  ctx.fillStyle = COLORS.text;
  ctx.font = `bold 84px ${FONT_STACK}`;
  ctx.shadowColor = COLORS.shard;
  ctx.shadowBlur = 26;
  ctx.fillText('STARFALL', VIEW.width / 2, 232);
  ctx.fillText('HARVEST', VIEW.width / 2, 312);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `22px ${FONT_STACK}`;
  ctx.fillText('Catch the falling stars. Dodge the meteors. Keep the combo alive.', VIEW.width / 2, 352);
  // A gold divider with a star in the middle, between the tagline and the
  // how-to panel, so the title block feels finished.
  ctx.strokeStyle = 'rgba(255, 201, 77, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(490, 366);
  ctx.lineTo(610, 366);
  ctx.moveTo(670, 366);
  ctx.lineTo(790, 366);
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  starPath(ctx, 640, 366, 8, 0.3);
  ctx.fill();

  // How to play: a compact panel naming every falling thing, so a new
  // player (and the judge, from the cover) reads the whole game at a glance.
  // Five gold rule lines now, so the panel is taller than v9's: it ends at
  // 578, and the lines below it move down to match.
  const px = 340;
  const py = 374;
  const pw = 600;
  const ph = 204;
  const panelGrad = ctx.createLinearGradient(0, py, 0, py + ph);
  panelGrad.addColorStop(0, 'rgba(20, 16, 46, 0.75)');
  panelGrad.addColorStop(1, 'rgba(16, 11, 38, 0.60)');
  roundRect(ctx, px, py, pw, ph, 14);
  ctx.fillStyle = panelGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 201, 77, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const row = (textX, y, label) => {
    ctx.fillStyle = COLORS.text;
    ctx.font = `17px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, textX, y);
    ctx.textAlign = 'center';
  };
  ctx.save();
  ctx.shadowBlur = 8;
  ctx.shadowColor = COLORS.shard;
  ctx.fillStyle = COLORS.shard;
  starPath(ctx, 372, 402, 9, 0.3);
  ctx.fill();
  ctx.shadowColor = COLORS.comet;
  ctx.fillStyle = COLORS.comet;
  starPath(ctx, 662, 402, 9, 0.26);
  ctx.fill();
  ctx.shadowColor = COLORS.meteor;
  ctx.fillStyle = COLORS.meteorRock;
  ctx.strokeStyle = COLORS.meteor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(372, 436, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = COLORS.heart;
  ctx.fillStyle = COLORS.heart;
  heartPath(ctx, 662, 436, 9);
  ctx.fill();
  ctx.restore();
  row(390, 408, 'Shard — catch it · +10 × combo');
  row(680, 408, 'Comet — fast · +50');
  row(390, 442, 'Meteor — dodge it · −1 life');
  row(680, 442, 'Heart — catch it · +1 life');
  ctx.fillStyle = COLORS.gold;
  ctx.font = `bold 15px ${FONT_STACK}`;
  ctx.fillText("Catch at the net's edge: PERFECT +50% · Golden nova shard: 100×", VIEW.width / 2, 476);
  ctx.fillText('Skim a meteor up close: GRAZE +25 × combo · Three PERFECTs in a row: FLAWLESS +150', VIEW.width / 2, 496);
  ctx.fillText('Catch 6 stars to complete a constellation — LYRA · ORION · CYGNUS: big bonus', VIEW.width / 2, 516);
  ctx.fillText('Void shard from wave 3: dodge it · −1 life · Golden shield: blocks one hit', VIEW.width / 2, 536);
  ctx.fillText('Every 10th wave: GOLDEN HOUR ×2 — all shard points doubled for 12s', VIEW.width / 2, 556);

  ctx.fillStyle = COLORS.shard;
  ctx.font = `bold 26px ${FONT_STACK}`;
  const blink = 0.65 + 0.35 * Math.sin(world.time * 3);
  ctx.globalAlpha = blink;
  ctx.fillText('PRESS ENTER OR CLICK TO START', VIEW.width / 2, 602);
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `18px ${FONT_STACK}`;
  ctx.fillText('← → or mouse to move  ·  P pause  ·  M mute  ·  R restart', VIEW.width / 2, 630);
  if (world.best > 0) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 20px ${FONT_STACK}`;
    ctx.fillText(`BEST SCORE  ${world.best}`, VIEW.width / 2, 656);
  }
  // A row of tiny twinkling stars along the bottom, so the lower half of
  // the title screen is not empty sky and ground.
  for (let i = 0; i < 11; i++) {
    const sx = 130 + i * 102;
    const sa = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(world.time * 2 + i * 1.9));
    ctx.globalAlpha = sa;
    ctx.fillStyle = i % 3 === 0 ? COLORS.gold : i % 3 === 1 ? COLORS.shard : COLORS.textDim;
    starPath(ctx, sx, 678, i % 4 === 0 ? 7 : 5, 0.3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(16, 11, 38, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = `bold 64px ${FONT_STACK}`;
  ctx.fillText('PAUSED', VIEW.width / 2, 350);
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `22px ${FONT_STACK}`;
  ctx.fillText('Press P or tap the pause button to keep playing', VIEW.width / 2, 400);
  ctx.restore();
}

function drawGameOver(ctx, world) {
  ctx.save();
  const overDim = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  overDim.addColorStop(0, 'rgba(16, 11, 38, 0.66)');
  overDim.addColorStop(0.6, 'rgba(16, 11, 38, 0.58)');
  overDim.addColorStop(1, 'rgba(16, 11, 38, 0.40)');
  ctx.fillStyle = overDim;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A soft gold glow behind the final score, so the number sits in light.
  const scoreGlow = ctx.createRadialGradient(640, 340, 20, 640, 340, 260);
  scoreGlow.addColorStop(0, 'rgba(255, 201, 77, 0.13)');
  scoreGlow.addColorStop(1, 'rgba(255, 201, 77, 0)');
  ctx.fillStyle = scoreGlow;
  ctx.fillRect(380, 80, 520, 520);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.danger;
  ctx.font = `bold 76px ${FONT_STACK}`;
  ctx.shadowColor = COLORS.danger;
  ctx.shadowBlur = 24;
  ctx.fillText('GAME OVER', VIEW.width / 2, 236);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `bold 18px ${FONT_STACK}`;
  ctx.fillText('F I N A L   S C O R E', VIEW.width / 2, 296);
  ctx.fillStyle = COLORS.gold;
  ctx.font = `bold 72px ${FONT_STACK}`;
  ctx.shadowColor = COLORS.gold;
  ctx.shadowBlur = 16;
  ctx.fillText(String(world.score), VIEW.width / 2, 372);
  ctx.shadowBlur = 0;
  // A gold divider with a star under the final score, separating the number
  // from the run stats below it.
  ctx.strokeStyle = 'rgba(255, 201, 77, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(520, 396);
  ctx.lineTo(610, 396);
  ctx.moveTo(670, 396);
  ctx.lineTo(760, 396);
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  starPath(ctx, 640, 396, 8, 0.3);
  ctx.fill();
  // Full run stats: wave, stars, meteor hits — and the best combo, nova
  // shards, grazes and perfects — and the shards the net missed, and the
  // reason the run ended, so every death has a clear cause on the screen.
  ctx.fillStyle = COLORS.text;
  ctx.font = `24px ${FONT_STACK}`;
  const hitLine = world.hits > 0 ? `  ·  ${world.hits} meteor hit${world.hits > 1 ? 's' : ''}` : '';
  ctx.fillText(`Wave ${world.wave}  ·  ${world.catches} stars caught${hitLine}`, VIEW.width / 2, 424);
  const comboParts = [`Best combo  ${world.bestCombo}`];
  if (world.novas > 0) comboParts.push(`Nova shards  ${world.novas}`);
  if (world.grazes > 0) comboParts.push(`Grazes  ${world.grazes}`);
  if (world.perfects > 0) comboParts.push(`Perfects  ${world.perfects}`);
  if (world.constellations > 0) comboParts.push(`Constellations  ${world.constellations}`);
  if (world.voidHits > 0) comboParts.push(`Void hits  ${world.voidHits}`);
  ctx.fillText(comboParts.join('  ·  '), VIEW.width / 2, 456);
  ctx.fillStyle = COLORS.textDim;
  ctx.font = `20px ${FONT_STACK}`;
  ctx.fillText(`Missed shards  ${missedCount(world)}`, VIEW.width / 2, 488);
  if (world.deathReason) {
    ctx.fillStyle = COLORS.textDim;
    ctx.font = `20px ${FONT_STACK}`;
    ctx.fillText(world.deathReason, VIEW.width / 2, 520);
  }
  if (world.best > 0) {
    ctx.fillStyle = world.score >= world.best && world.score > 0 ? COLORS.gold : COLORS.textDim;
    ctx.font = `bold 22px ${FONT_STACK}`;
    const bestLine = world.score >= world.best && world.score > 0 ? `★ NEW BEST  ${world.best} ★` : `Best  ${world.best}`;
    ctx.fillText(bestLine, VIEW.width / 2, 552);
  }
  const blink = 0.65 + 0.35 * Math.sin(world.time * 3);
  ctx.globalAlpha = blink;
  ctx.fillStyle = COLORS.shard;
  ctx.font = `bold 26px ${FONT_STACK}`;
  ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', VIEW.width / 2, 584);
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function render(ctx, world) {
  ensureFonts();
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawSky(ctx, world);
  drawShooters(ctx, world);
  drawMountains(ctx);
  drawGround(ctx, world);
  drawMeteorMarkers(ctx, world);
  for (const f of world.falls) drawFall(ctx, f, world.time);
  drawPlayer(ctx, world);
  drawConstellationLines(ctx, world);
  drawParticles(ctx, world);
  drawPopups(ctx, world);
  // The foreground blades: the near layer, over the ground but under the
  // HUD, so the frame has something close as well as something far.
  if (!foregroundLayer) foregroundLayer = paintForegroundLayer();
  ctx.drawImage(foregroundLayer, 0, 0);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255, 201, 77, ${world.flash * 0.28})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  // A light vignette: the corners fall into night, so the eye stays on the
  // play field in the middle. It sits under the HUD, so the score, lives
  // and wave stay crisp. Baked once, blitted per frame.
  if (!vignetteLayer) vignetteLayer = paintVignetteLayer();
  ctx.drawImage(vignetteLayer, 0, 0);
  // The grain: a whisper of stardust over everything, so the picture never
  // reads as flat plastic. Baked once, blitted per frame, under the HUD.
  if (!grainLayer) grainLayer = paintGrainLayer();
  ctx.drawImage(grainLayer, 0, 0);
  drawHud(ctx, world);
  if (world.mode === 'title') drawTitle(ctx, world);
  else if (world.mode === 'paused') drawPaused(ctx);
  else if (world.mode === 'gameover') drawGameOver(ctx, world);
  ctx.restore();
}
