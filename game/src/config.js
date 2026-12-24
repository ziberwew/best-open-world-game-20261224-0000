// config.js — world dimensions, palette, tuning constants and tiny math helpers.
// One job: shared constants. No game logic lives here.

export const WORLD_W = 5200;
export const WORLD_H = 3600;
export const TILE = 40;
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const TUNING = {
  walkSpeed: 235,
  sprintSpeed: 365,
  wadeSpeed: 120,
  roadBonus: 1.18,
  bikeSpeed: 520,
  boatBaseSpeed: 300,
  boatMaxSpeed: 640,
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 20,
  interactRadius: 86,
  discoverRadius: 460,
  stampRadius: 300,
  dayLengthSeconds: 420,
};

export const PALETTE = {
  deepWater: '#155e7d',
  water: '#1d7fa3',
  shallow: '#3fa8bf',
  foam: '#cdeef2',
  sand: '#eed9a4',
  grass: '#79b657',
  grassDark: '#5f9c46',
  meadow: '#93c967',
  forestFloor: '#4e8a4a',
  hill: '#8a9a5b',
  rock: '#8d8578',
  snow: '#f4f7f7',
  road: '#d9bd8a',
  roadEdge: '#b99a68',
  bridgeWood: '#9a6b45',
  ink: '#21303a',
  parchment: '#f3e5c3',
  gold: '#f2b33d',
  coral: '#e4572e',
  teal: '#177e89',
  plum: '#6c4a7d',
};

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const angleLerp = (a, b, t) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
// Deterministic 0..1 hash for tile speckles and scatter, stable between frames.
export const hash2 = (x, y) => {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
export const formatDistance = (px) => `${Math.round(px / 10)} m`;
export const compassName = (angle) => {
  const names = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const idx = Math.round(((angle % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8;
  return names[idx];
};
