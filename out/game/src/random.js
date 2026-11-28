// One seeded random stream for the whole world: the same seed always heals the same vein, which is
// what makes `?seed=N` screenshots and a restart on the same world reproducible.

/** A mulberry32 generator: call it for a float in [0, 1). */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [0, n). */
export function randInt(random, n) {
  return Math.floor(random() * n);
}

/** One of the items, chosen with the stream. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** Smooth 1D value noise from the stream: `span` tiles between control points. */
export function makeRidge(random, span) {
  const nodes = Array.from({ length: Math.ceil(240 / span) + 4 }, () => random());
  return function ridge(x) {
    const t = Math.max(0, x) / span;
    const i = Math.floor(t);
    const f = t - i;
    const smooth = f * f * (3 - 2 * f);
    return nodes[i] * (1 - smooth) + nodes[i + 1] * smooth;
  };
}

/** Smooth 2D value noise from the stream, `step` tiles between control points. */
export function makePatch(random, step, width, height) {
  const cols = Math.ceil(width / step) + 2;
  const rows = Math.ceil(height / step) + 2;
  const nodes = new Float32Array(cols * rows);
  for (let i = 0; i < nodes.length; i += 1) nodes[i] = random();
  return function patch(x, y) {
    const tx = Math.max(0, x) / step;
    const ty = Math.max(0, y) / step;
    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    const fx = tx - ix;
    const fy = ty - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = nodes[iy * cols + ix] * (1 - sx) + nodes[iy * cols + ix + 1] * sx;
    const b = nodes[(iy + 1) * cols + ix] * (1 - sx) + nodes[(iy + 1) * cols + ix + 1] * sx;
    return a * (1 - sy) + b * sy;
  };
}
