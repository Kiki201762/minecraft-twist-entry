// Every tuning number of Hushvein in one place: the screen, the vein's size, the kinds of block and
// their colours, the miner's body and the vein's regrowth. Tiles are the unit of length, seconds the
// unit of time; y grows downward, so a greater depth is a greater y.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The drawing surface, in pixels; the canvas is scaled to the window. */
export const VIEW = { width: 1280, height: 720 };
/** One tile on screen, in pixels. */
export const TILE = 44;
/** The vein, in tiles: sky is the rolling ground's resting height. */
export const WORLD = { width: 96, height: 132, sky: 22 };
/** The shrine's column; the miner starts on the turf above it and brings the embers back here. */
export const SHRINE_X = Math.floor(WORLD.width / 2);
/** Embers needed at the shrine to end the run well. */
export const GOAL_EMBERS = 8;

export const AIR = 0;
export const LOAM = 1;
export const VUG = 2;
export const EMBER = 3;
export const PLACED_LOAM = 4;
export const PLACED_VUG = 5;
export const CORE = 6;

/** Each block kind: its name, whether it is solid, whether the vein grows it, how long it takes to
 * mine and the four colours the renderer draws it with. */
export const BLOCKS = [
  { key: 'air', name: 'Air', solid: false, natural: false, hard: 0, light: 0, base: '#0a0c14', edge: '#0a0c14', accent: '#0a0c14' },
  { key: 'loam', name: 'Loam', solid: true, natural: true, hard: 0.16, light: 0, base: '#b7a37c', edge: '#877152', accent: '#dbcaa4' },
  { key: 'vug', name: 'Vugstone', solid: true, natural: true, hard: 0.34, light: 0, base: '#343a58', edge: '#1f2439', accent: '#5b6592' },
  { key: 'ember', name: 'Ember', solid: true, natural: true, hard: 0.4, light: 2.8, base: '#f2a441', edge: '#8f5620', accent: '#ffe7ae' },
  { key: 'placedLoam', name: 'Fitted Loam', solid: true, natural: false, hard: 0.2, light: 0, base: '#9d7b54', edge: '#66492f', accent: '#c9a877' },
  { key: 'placedVug', name: 'Fitted Vug', solid: true, natural: false, hard: 0.38, light: 0, base: '#5a648d', edge: '#333a58', accent: '#93a0c8' },
  { key: 'core', name: 'Deep Core', solid: true, natural: false, hard: Infinity, light: 0, base: '#161a24', edge: '#0a0c12', accent: '#2b3346' },
];

/** The miner: body size in tiles, how fast it walks and jumps, how far it reaches, and the two small
 * graces (a moment of coyote time and a jump buffer) that make the controls answer at once. */
export const MINER = {
  width: 0.78,
  height: 1.55,
  speed: 7.2,
  jump: 12.4,
  gravity: 34,
  maxFall: 27,
  reach: 4.6,
  coyote: 0.1,
  buffer: 0.12,
};

/** Breath: the miner's only health. It drains while walled in and comes back in open air. */
export const BREATH = { max: 100, sealedDrain: 34, regen: 9 };

/** The vein's twist: how often it pushes a new block into an open cell beside the miner, and how much
 * faster it does that deeper down. Blocks the miner fits never grow and shield the cells beside them. */
export const VEIN = {
  localRateBase: 0.55,
  localRatePerDepth: 0.013,
  localRateMax: 2.1,
  localRadius: 13,
  globalRate: 0.5,
  fresh: 2.4,
  safeRadius: 5,
  safeDepth: 4,
};

/** What the miner sets out with: enough fitted blocks to tunnel a little before the first mine. */
export const START_KIT = { loam: 6, vug: 10 };
export const BEST_KEY = 'hushvein-best-time';
