// Starfall Harvest — all sound is synthesized with WebAudio: no audio files are shipped.
import { SOUND } from './config.js';

export function createSound() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let musicOn = false;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : SOUND.master;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = SOUND.music;
    musicGain.connect(master);
    // A one-second white-noise buffer, reused by the thud and the burst.
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    startPad();
    return true;
  }

  // Two slow, detuned triangle waves a fifth apart: a quiet night-sky pad.
  function startPad() {
    if (musicOn || !ctx) return;
    musicOn = true;
    const notes = [110, 164.81, 220];
    for (const freq of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 8;
      const g = ctx.createGain();
      g.gain.value = 0.33;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07 + Math.random() * 0.05;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.15;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      osc.connect(g);
      g.connect(musicGain);
      osc.start();
      lfo.start();
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function burst(dur, vol, lowpass) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  return {
    // Call from any user gesture so the context is allowed to start.
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : SOUND.master;
      return muted;
    },
    get muted() {
      return muted;
    },
    // A catch blip that climbs in pitch as the combo grows.
    catch(combo) {
      if (!ensure()) return;
      const base = 540 + Math.min(combo, 25) * 14;
      tone(base, 0.09, 'sine', 0.5, 0, base * 1.6);
      tone(base * 2, 0.07, 'triangle', 0.18);
    },
    // A golden comet: a bright two-note chime.
    comet() {
      if (!ensure()) return;
      tone(880, 0.14, 'sine', 0.5);
      tone(1318, 0.22, 'sine', 0.45, 0.07);
      tone(1760, 0.18, 'triangle', 0.15, 0.07);
    },
    // A perfect edge catch: a crisp high ping, one octave above a catch.
    perfect() {
      if (!ensure()) return;
      tone(1568, 0.1, 'sine', 0.5);
      tone(2093, 0.18, 'sine', 0.4, 0.06);
    },
    // A graze: a quick bright whoosh-ping — the near miss, rewarded.
    graze() {
      if (!ensure()) return;
      tone(1174.66, 0.09, 'sine', 0.45, 0, 1760);
      tone(2093, 0.12, 'sine', 0.3, 0.05);
    },
    // A FLAWLESS streak: three perfects in a row, a little golden fanfare.
    flawless() {
      if (!ensure()) return;
      tone(1568, 0.1, 'sine', 0.5);
      tone(2093, 0.1, 'sine', 0.5, 0.08);
      tone(2637, 0.22, 'sine', 0.5, 0.16);
    },
    // A nova shard: a sparkling four-note climb.
    nova() {
      if (!ensure()) return;
      tone(1046.5, 0.12, 'sine', 0.5);
      tone(1318.5, 0.12, 'sine', 0.5, 0.07);
      tone(1568, 0.12, 'sine', 0.5, 0.14);
      tone(2093, 0.26, 'sine', 0.5, 0.21);
    },
    // A meteor shower: a low warning call, two falling notes.
    shower() {
      if (!ensure()) return;
      tone(220, 0.2, 'triangle', 0.5);
      tone(164.81, 0.3, 'triangle', 0.5, 0.18);
      burst(0.3, 0.25, 1200);
    },
    // Golden hour: a rising golden arpeggio — the sky is paying double.
    golden() {
      if (!ensure()) return;
      tone(783.99, 0.12, 'triangle', 0.5);
      tone(1046.5, 0.12, 'triangle', 0.5, 0.07);
      tone(1318.5, 0.12, 'triangle', 0.5, 0.14);
      tone(1568, 0.28, 'triangle', 0.5, 0.21);
    },
    // A shield star, or a shield blocking a hit: a bright protective chime.
    shield() {
      if (!ensure()) return;
      tone(1046.5, 0.12, 'sine', 0.5);
      tone(1568, 0.24, 'sine', 0.5, 0.09);
    },
    // A constellation completes: a bright four-note climb, higher than
    // the nova so the payoff sounds like the biggest one.
    constellation() {
      if (!ensure()) return;
      tone(783.99, 0.12, 'triangle', 0.5);
      tone(987.77, 0.12, 'triangle', 0.5, 0.07);
      tone(1174.66, 0.12, 'triangle', 0.5, 0.14);
      tone(1568, 0.28, 'triangle', 0.5, 0.21);
    },
    // A meteor hit: a low thud plus a short noise burst.
    hit() {
      if (!ensure()) return;
      tone(130, 0.25, 'sine', 0.7, 0, 55);
      burst(0.22, 0.5, 900);
    },
    // A heart: a warm rising arpeggio.
    heart() {
      if (!ensure()) return;
      tone(523.25, 0.12, 'sine', 0.4);
      tone(659.25, 0.12, 'sine', 0.4, 0.08);
      tone(783.99, 0.2, 'sine', 0.45, 0.16);
    },
    // A wave climbs: three quick rising notes.
    waveUp() {
      if (!ensure()) return;
      tone(392, 0.1, 'triangle', 0.4);
      tone(523.25, 0.1, 'triangle', 0.4, 0.09);
      tone(659.25, 0.18, 'triangle', 0.45, 0.18);
    },
    // Game over: a short falling phrase.
    gameOver() {
      if (!ensure()) return;
      tone(392, 0.22, 'triangle', 0.45);
      tone(311.13, 0.22, 'triangle', 0.45, 0.2);
      tone(233.08, 0.4, 'triangle', 0.5, 0.4);
    },
    // A soft click for menu actions.
    click() {
      if (!ensure()) return;
      tone(700, 0.05, 'sine', 0.3);
    },
  };
}
