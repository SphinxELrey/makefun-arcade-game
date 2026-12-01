// Starfall Harvest — a tiny seeded random number generator.
// The game uses this everywhere it needs chance (spawns, starfield, particles)
// so a screenshot scene can be replayed exactly by fixing the seed.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A number in [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// A whole number in [min, max] inclusive.
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Pick one element of an array.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// True with the given probability (0..1).
export function chance(rng, p) {
  return rng() < p;
}
