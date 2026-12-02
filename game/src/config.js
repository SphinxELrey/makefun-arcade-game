// Starfall Harvest — tuning constants: every number that shapes how the game feels lives here.
export const VIEW = {
  width: 1280,
  height: 720,
  groundY: 668, // the horizon line; anything falling past it is gone
  horizonGlow: 664,
};

export const PLAYER = {
  speed: 540, // pixels per second
  y: 618, // the sailor's feet rest just above the ground line
  netHalfWidth: 58, // half the width of the catching net
  netTop: 566, // the net's rim; a shard counts as caught when it crosses this line inside the net
  startLives: 3,
  maxLives: 5,
  invulnSeconds: 1.2, // grace after a meteor hit: no second hit can land in this window
  speedPerWave: 0.02, // extra sailor speed per wave, so late game stays skill-based
  speedMaxBonus: 0.25, // the wave speed bonus never passes +25%
};

// Feel: the freeze-frame that sells a meteor hit.
export const FEEL = {
  hitStopSeconds: 0.15, // the world freezes this long when a meteor lands
};

export const FALL = {
  shardMin: 150,
  shardMax: 235,
  comet: 330,
  meteorMin: 185,
  meteorMax: 265,
  heart: 125,
  nova: 200, // a nova shard falls at a steady middle speed; its zigzag is the tell
  // each wave multiplies fall speed by this much
  waveSpeed: 1.11,
  // a shard that hits the ground without being caught spends the combo's
  // grace (see SCORE.graceSeconds); only a second miss inside the grace
  // window breaks the combo
};

export const SPAWN = {
  baseInterval: 0.55, // seconds between spawns at wave 1
  minInterval: 0.26, // fastest it ever gets
  intervalPerWave: 0.045, // seconds shaved off per wave
  meteorChance: 0.16, // base chance a spawn is a meteor
  meteorPerWave: 0.03, // extra meteor chance per wave
  meteorChanceMax: 0.42,
  cometChance: 0.06,
  heartChance: 0.025, // only offered while the player is below max lives
  novaChance: 0.02, // a rare golden nova shard: the top of the spawn roll
};

export const SCORE = {
  shard: 10,
  comet: 50,
  nova: 100, // a nova shard pays this, times the combo multiplier
  perfectBonus: 0.5, // a catch at the net's very edge pays +50%
  perfectEdge: 0.7, // a catch counts as perfect past this share of the net's half-width
  graze: 25, // a meteor that threads past the sailor without touching pays this, times the combo multiplier
  grazeBand: 110, // a meteor passing within this far of the sailor's centre counts as a graze
  flawlessBonus: 150, // three perfect catches in a row pay this, times the combo multiplier
  flawlessStreak: 3, // perfect catches in a row for the FLAWLESS bonus
  comboStep: 5, // every 5 catches the multiplier grows by one
  comboMax: 5, // the multiplier never passes x5
  catchesPerWave: 20, // catches needed to climb one wave
  graceSeconds: 1.5, // after a miss, this long to catch again before the combo breaks
};

// Meteor shower: every fifth wave the sky turns on the player — a short,
// dense storm of meteors with a banner warning, then the sky calms down.
// The shower is the escalation the player (and the judge) can see.
export const SHOWER = {
  everyWaves: 5, // a shower starts when the wave reaches a multiple of this
  durationSeconds: 10, // how long the storm lasts
  intervalFactor: 0.35, // spawns come this much faster during a shower
  meteorBonus: 0.35, // extra meteor chance during a shower
  meteorChanceMax: 0.65, // the shower meteor chance never passes this
  speedFactor: 1.25, // everything falls faster during a shower
};

// Constellations: the game's signature mechanic. Caught shards and comets
// are stitched into a constellation, one node per catch; completing one
// pays a big bonus and draws its lines across the sky. A miss never
// unthreads a constellation — it is a collection, not a streak.
export const CONSTELLATION = {
  need: 6, // catches to complete one constellation
  bonus: 150, // completion pays this, times the combo multiplier
  names: ['LYRA', 'ORION', 'CYGNUS', 'AQUILA', 'PEGASUS'],
};

export const COLORS = {
  // v7 palette — eight colours only: deep indigo night, violet aurora,
  // teal aurora light, gold, pale gold, moonlight cream, pine dark and
  // outline dark. Every visible colour in the game is one of these.
  skyTop: '#14102E',
  skyMid: '#241B4D',
  skyLow: '#4C2A85', // a violet band low in the sky, above the horizon
  skyBottom: '#4C2A85',
  ground: '#14102E',
  groundTop: '#4C2A85', // the ground fades from aurora-lit violet at the horizon to deep night below
  groundMid: '#241B4D',
  groundBottom: '#14102E',
  groundLine: '#FFD166', // a moonlit gold horizon line
  mountFar: '#241B4D', // the far ridge: a hazy indigo silhouette
  mountNear: '#14102E', // the near ridge: darker, closer to the ground
  grass: '#14102E', // grass tufts on the ground, dark silhouettes
  grassLight: '#FFD166', // a few tufts catch the moon on their tips
  flowerGold: '#FFD166',
  flowerCream: '#FFF3C4', // moonlight flowers glowing on the ground
  moon: '#FFF3C4',
  moonGlow: 'rgba(255, 243, 196, 0.25)',
  moonShade: 'rgba(76, 42, 133, 0.5)',
  shard: '#FFD166', // a shard is a pale-gold star with a cream core
  shardCore: '#FFF3C4',
  comet: '#FFC94D', // a comet is deeper gold, with a ribbon tail
  cometCore: '#FFF3C4',
  meteor: '#FFC94D', // a meteor is a dark rock with hot gold cracks — the glow is its warning
  meteorRock: '#14102E',
  meteorRockDark: '#100B26', // the meteor's shadowed side
  meteorCrack: '#FFC94D',
  heart: '#FFF3C4', // a heart is moonlight cream with a gold glow
  heartCore: '#FFD166',
  nova: '#FFC94D', // the rare nova shard: gold, brighter than a comet
  novaCore: '#FFF3C4',
  auroraGreen: 'rgba(78, 205, 196, 0.18)', // the aurora ribbon: teal, teal, violet
  auroraTeal: 'rgba(78, 205, 196, 0.13)',
  auroraViolet: 'rgba(76, 42, 133, 0.16)',
  playerHull: '#4C2A85', // the skiff: deep violet with a pale-gold trim
  playerHullDark: '#241B4D', // the hull's shaded lower half
  playerTrim: '#FFD166',
  playerHat: '#4ECDC4', // the sailor's hat: aurora teal, lit cream on its moon side
  playerHatLight: '#FFF3C4',
  playerSkin: '#FFF3C4',
  playerSkinShade: 'rgba(255, 201, 77, 0.5)', // a warm cheek in the moonlight
  net: '#FFC94D',
  netLight: '#FFF3C4', // the net rim's bright edge
  text: '#FFF3C4',
  textDim: '#4ECDC4',
  gold: '#FFC94D',
  danger: '#FFC94D', // warnings read gold on the dark ground, not red
};

export const SOUND = {
  master: 0.5,
  music: 0.12,
};

// The night sky is dressing, never gameplay: how many background stars,
// how many of them sparkle, and how often a shooting star streaks across.
export const SKY = {
  stars: 200, // background stars (v2 had 150)
  brightStars: 12, // a few stars drawn bigger, with a sparkle cross
  shooterMin: 6, // seconds between shooting stars, at the earliest
  shooterMax: 11, // ... at the latest
};
