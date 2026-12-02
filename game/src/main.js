// Starfall Harvest — the entry point: wires world, renderer, input and sound, and runs the frame loop.
import { VIEW } from './config.js';
import { createWorld, startRun, updateWorld, playerSpeed, meteorChanceFor, spawnIntervalFor, spawnFall, missedCount } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { stageShot, readShotParams } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const world = createWorld();
const input = createInput(canvas);
const sound = createSound();

// The on-screen pause button: a real DOM button, so touch taps work where
// the P key does not reach. It only shows while playing or paused, and never
// in a staged screenshot.
const pauseBtn = document.getElementById('pauseBtn');
let pauseBtnVisible = null;
let pauseBtnGlyph = null;
function togglePause() {
  if (world.mode === 'playing') world.mode = 'paused';
  else if (world.mode === 'paused') world.mode = 'playing';
}
if (pauseBtn) {
  pauseBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    sound.unlock();
    sound.click();
    togglePause();
  });
}
function syncPauseBtn(shotStaged) {
  if (!pauseBtn) return;
  const show = !shotStaged && (world.mode === 'playing' || world.mode === 'paused');
  const glyph = world.mode === 'paused' ? '▶' : '❚❚';
  if (show === pauseBtnVisible && glyph === pauseBtnGlyph) return;
  pauseBtnVisible = show;
  pauseBtnGlyph = glyph;
  pauseBtn.style.display = show ? 'block' : 'none';
  pauseBtn.textContent = glyph;
}

// The best score survives between visits on this machine.
try {
  const saved = parseInt(window.localStorage.getItem('starfall-best') || '0', 10);
  if (!Number.isNaN(saved)) world.best = saved;
} catch {
  // Storage may be unavailable; the game plays on without it.
}

const shot = readShotParams();
let shotStaged = false;
if (shot) {
  shotStaged = stageShot(world, shot.shot, shot.seed);
}

// A gentle rain of shards behind the title screen, purely decorative.
let ambientTimer = 0;
function driftAmbient(dt) {
  ambientTimer -= dt;
  if (ambientTimer <= 0) {
    ambientTimer = 0.9;
    world.falls.push({
      kind: 'shard',
      x: 80 + Math.random() * (VIEW.width - 160),
      y: -20,
      vy: 90,
      spin: 0.5,
      angle: 0,
      size: 12,
      wobble: 0,
      wobbleSpeed: 1,
      trail: [],
    });
  }
  for (let i = world.falls.length - 1; i >= 0; i--) {
    const f = world.falls[i];
    f.y += f.vy * dt;
    f.angle += f.spin * dt;
    if (f.y > VIEW.groundY + 24) world.falls.splice(i, 1);
  }
}

function playEventSounds() {
  for (const e of world.events) {
    if (e.type === 'catch') {
      if (e.perfect) sound.perfect();
      else sound.catch(e.combo);
    } else if (e.type === 'comet') {
      if (e.perfect) sound.perfect();
      else sound.comet();
    } else if (e.type === 'nova') sound.nova();
    else if (e.type === 'graze') sound.graze();
    else if (e.type === 'flawless') sound.flawless();
    else if (e.type === 'shower') sound.shower();
    else if (e.type === 'golden') sound.golden();
    else if (e.type === 'shield') sound.shield();
    else if (e.type === 'shieldBlock') sound.shield();
    else if (e.type === 'constellation') sound.constellation();
    else if (e.type === 'hit') sound.hit();
    else if (e.type === 'heart') sound.heart();
    else if (e.type === 'wave') sound.waveUp();
    else if (e.type === 'over') {
      sound.gameOver();
      try {
        window.localStorage.setItem('starfall-best', String(world.best));
      } catch {
        // Storage may be unavailable; ignore.
      }
    }
  }
}

function handleKeys() {
  if (input.wasPressed('Enter') || input.wasPressed('Space') || input.wasPressed('Mouse')) {
    sound.unlock();
    if (world.mode === 'title') {
      sound.click();
      startRun(world);
    } else if (world.mode === 'gameover') {
      sound.click();
      startRun(world);
    }
  }
  if (input.wasPressed('KeyR')) {
    if (world.mode === 'playing' || world.mode === 'gameover') {
      sound.click();
      startRun(world);
    }
  }
  if (input.wasPressed('KeyP')) {
    togglePause();
  }
  if (input.wasPressed('KeyM')) {
    sound.toggleMute();
  }
}

let last = performance.now();
let frames = 0;

function frame(now) {
  const dt = shotStaged ? 0 : Math.min((now - last) / 1000, 1 / 30);
  last = now;

  handleKeys();
  syncPauseBtn(shotStaged);
  if (world.mode === 'title' && !shotStaged) driftAmbient(dt);
  updateWorld(world, input, dt);
  playEventSounds();
  render(ctx, world);
  input.endFrame();

  frames += 1;
  if (shotStaged && frames === 1) {
    window.__shotReady = true;
    document.title = 'shot-ready';
  }
  requestAnimationFrame(frame);
}

// A handle for play-tests and debugging: ?debug exposes the live state.
if (new URLSearchParams(window.location.search).has('debug')) {
  window.__starfall = { world, startRun, playerSpeed, meteorChanceFor, spawnIntervalFor, spawnFall, missedCount };
}

requestAnimationFrame(frame);
