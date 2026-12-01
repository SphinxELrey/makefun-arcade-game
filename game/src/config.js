// Starfall Harvest — tuning constants.
// Every number that shapes how the game feels lives here, in one place,
// so balancing is a matter of editing this file and nothing else.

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
};

export const FALL = {
  shardMin: 150,
  shardMax: 235,
  comet: 330,
  meteorMin: 185,
  meteorMax: 265,
  heart: 125,
  // each wave multiplies fall speed by this much
  waveSpeed: 1.11,
  // a shard that hits the ground without being caught breaks the combo
  missResetsCombo: true,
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
};

export const SCORE = {
  shard: 10,
  comet: 50,
  comboStep: 5, // every 5 catches the multiplier grows by one
  comboMax: 5, // the multiplier never passes x5
  catchesPerWave: 20, // catches needed to climb one wave
};

export const COLORS = {
  skyTop: '#0d1030',
  skyMid: '#1b1550',
  skyBottom: '#3a1c5e',
  ground: '#160f2e',
  groundLine: '#7a5cff',
  moon: '#f5ead0',
  moonGlow: 'rgba(245, 234, 208, 0.25)',
  shard: '#59e6ff',
  shardCore: '#e8fbff',
  comet: '#ffc93c',
  cometCore: '#fff6d8',
  meteor: '#ff5a4e',
  meteorRock: '#5c1f1a',
  meteorCrack: '#ffb03c',
  heart: '#ff6fa5',
  heartCore: '#ffe3ef',
  playerHull: '#ff9f43',
  playerTrim: '#ffd166',
  playerHat: '#2ec4b6',
  playerSkin: '#ffe0b8',
  net: '#ffd166',
  text: '#f4f1ff',
  textDim: '#b9b3e6',
  gold: '#ffd166',
  danger: '#ff5a4e',
};

export const SOUND = {
  master: 0.5,
  music: 0.05,
};
