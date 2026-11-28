// The vein: a grid of blocks generated from the seed, read and written by the miner, and the twist
// itself — the seam slowly pushes new blocks into the open cells beside it, faster the deeper it
// goes. Blocks the miner fits never grow, and every open cell touching one of them is shielded, so
// the only way to hold a tunnel open is to spend what you dug.
import { AIR, BLOCKS, CORE, EMBER, LOAM, PLACED_LOAM, PLACED_VUG, SHRINE_X, VEIN, VUG, WORLD } from './config.js';
import { makePatch, makeRidge } from './random.js';

const W = WORLD.width;
const H = WORLD.height;
const SKY = WORLD.sky;
const isPlaced = (id) => id === PLACED_LOAM || id === PLACED_VUG;

export function createWorld(random) {
  const cells = new Uint8Array(W * H);
  const fresh = new Float32Array(W * H);
  const state = {
    cells,
    fresh,
    surface: new Int16Array(W),
    embers: [],
    chambers: [],
    grown: 0,
    localAcc: 0,
    trickleAcc: 0,
  };

  const index = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const get = (x, y) => (inside(x, y) ? cells[index(x, y)] : CORE);
  const setCell = (x, y, id) => {
    if (!inside(x, y)) return;
    cells[index(x, y)] = id;
    fresh[index(x, y)] = 0;
  };
  const solid = (x, y) => BLOCKS[get(x, y)].solid;
  const open = (x, y) => get(x, y) === AIR;
  const mineable = (x, y) => {
    const id = get(x, y);
    return id !== AIR && id !== CORE;
  };
  const hardness = (x, y) => BLOCKS[get(x, y)].hard;
  const surfaceAt = (x) => state.surface[Math.max(0, Math.min(W - 1, Math.floor(x)))];

  /** Carve a round pocket of cave, leaving the core and the shrine's clearing alone. */
  function carve(cx, cy, radius) {
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y += 1) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x += 1) {
        if (!inside(x, y) || x < 1 || x > W - 2 || y < 1 || y > H - 3) continue;
        if (Math.abs(x - SHRINE_X) <= 4 && y < SKY + 3) continue;
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy > radius * radius) continue;
        if (cells[index(x, y)] === CORE) continue;
        cells[index(x, y)] = AIR;
      }
    }
  }

  /** Carve an oval chamber, the big rooms where the embers sit. */
  function carveOval(cx, cy, rx, ry) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        if (!inside(x, y) || x < 1 || x > W - 2 || y < 1 || y > H - 3) continue;
        if (Math.abs(x - SHRINE_X) <= 4 && y < SKY + 3) continue;
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy > 1) continue;
        if (cells[index(x, y)] === CORE) continue;
        cells[index(x, y)] = AIR;
      }
    }
  }

  /** Embers: a few on each chamber's rim, then seams in the deep vug until the vein hides enough. */
  function scatterEmbers() {
    for (const chamber of state.chambers) {
      const wanted = 1 + Math.floor(random() * 3);
      let placed = 0;
      for (let tries = 0; tries < 120 && placed < wanted; tries += 1) {
        const angle = random() * Math.PI * 2;
        const x = Math.round(chamber.x + Math.cos(angle) * (chamber.rx + 0.7));
        const y = Math.round(chamber.y + Math.sin(angle) * (chamber.ry + 0.7));
        if (!inside(x, y) || y < SKY + 8) continue;
        const id = cells[index(x, y)];
        if (id !== LOAM && id !== VUG) continue;
        if (state.embers.some(([ex, ey]) => Math.abs(ex - x) < 3 && Math.abs(ey - y) < 3)) continue;
        cells[index(x, y)] = EMBER;
        state.embers.push([x, y]);
        placed += 1;
      }
    }
    let guard = 0;
    while (state.embers.length < 18 && guard < 600) {
      guard += 1;
      const x = 4 + Math.floor(random() * (W - 8));
      const y = SKY + 26 + Math.floor(random() * Math.max(1, H - SKY - 36));
      if (cells[index(x, y)] !== VUG) continue;
      const length = 2 + Math.floor(random() * 3);
      let dy = 0;
      for (let i = 0; i < length; i += 1) {
        const ex = x + i;
        const ey = y + dy;
        if (!inside(ex, ey)) break;
        const id = cells[index(ex, ey)];
        if (id !== VUG && id !== LOAM) continue;
        cells[index(ex, ey)] = EMBER;
        state.embers.push([ex, ey]);
        if (random() < 0.4) dy += random() < 0.5 ? 1 : -1;
      }
    }
  }

  function generate() {
    cells.fill(AIR);
    fresh.fill(0);
    state.embers.length = 0;
    state.chambers.length = 0;
    state.grown = 0;
    state.localAcc = 0;
    state.trickleAcc = 0;

    const ridge = makeRidge(random, 9);
    const patch = makePatch(random, 5, W, H);

    for (let x = 0; x < W; x += 1) {
      const ground = Math.round(SKY - 1 + (ridge(x) - 0.5) * 10);
      state.surface[x] = ground;
      for (let y = Math.max(0, ground); y < H; y += 1) {
        const depth = y - ground;
        let id;
        if (depth === 0) id = LOAM;
        else if (depth < 4) id = patch(x, y) > 0.35 ? LOAM : VUG;
        else id = patch(x * 0.75, y * 0.75) > 0.64 ? LOAM : VUG;
        cells[index(x, y)] = id;
      }
    }

    // The shrine stands on a flat shelf of loam.
    for (let x = SHRINE_X - 5; x <= SHRINE_X + 5; x += 1) {
      state.surface[x] = SKY;
      for (let y = 0; y < H; y += 1) {
        if (y < SKY) cells[index(x, y)] = AIR;
        else if (y === SKY || y === SKY + 1) cells[index(x, y)] = LOAM;
        else cells[index(x, y)] = patch(x * 0.75, y * 0.75) > 0.6 ? LOAM : VUG;
      }
    }

    // Unbreakable core at the world's edges and floor.
    for (let y = 0; y < H; y += 1) {
      cells[index(0, y)] = CORE;
      cells[index(W - 1, y)] = CORE;
    }
    for (let x = 0; x < W; x += 1) {
      cells[index(x, H - 1)] = CORE;
      cells[index(x, H - 2)] = CORE;
    }

    // Wandering tunnels, roughly half of them vertical so the vein reads as a deep shaft.
    for (let i = 0; i < 16; i += 1) {
      let cx = 4 + random() * (W - 8);
      let cy = SKY + 5 + random() * (H - SKY - 14);
      const vertical = random() < 0.45;
      let angle = vertical ? (random() < 0.5 ? 1 : -1) * (Math.PI / 2) + (random() - 0.5) * 0.5 : random() * Math.PI * 2;
      const length = 45 + Math.floor(random() * 85);
      const width = 1 + random() * 1.1;
      for (let step = 0; step < length; step += 1) {
        carve(cx, cy, width * (0.8 + 0.28 * Math.sin(step * 0.3)));
        angle += (random() - 0.5) * 0.55;
        cx += Math.cos(angle) * 0.9;
        cy += Math.sin(angle) * 0.9;
        if (cx < 3 || cx > W - 4) angle = Math.PI - angle;
        if (cy < SKY + 4) angle = Math.abs(angle);
        if (cy > H - 6) angle = -Math.abs(angle);
      }
    }

    // Chambers: the rooms worth the climb down.
    for (let i = 0; i < 10; i += 1) {
      const cx = 8 + random() * (W - 16);
      const depth = 12 + random() * (H - SKY - 26);
      const cy = SKY + depth;
      const rx = 3.5 + random() * 5;
      const ry = 2.4 + random() * 3.2;
      carveOval(cx, cy, rx, ry);
      state.chambers.push({ x: cx, y: cy, rx, ry });
    }

    // A cave mouth just off the shrine, so the first descent shows the way.
    let entranceX = SHRINE_X + 7;
    let entranceY = SKY - 1;
    for (let step = 0; step < 30; step += 1) {
      carve(entranceX, entranceY, 1.35);
      entranceX += 0.55;
      entranceY += 1;
    }

    // The shrine: two core pillars and a lintel, with the receiving light drawn by the renderer.
    const shelf = SKY - 1;
    for (const side of [-3, 3]) {
      for (let lift = 0; lift < 4; lift += 1) cells[index(SHRINE_X + side, shelf - lift)] = CORE;
    }
    for (let dx = -3; dx <= 3; dx += 1) cells[index(SHRINE_X + dx, shelf - 4)] = CORE;

    scatterEmbers();
  }

  /** Mine the cell: the block comes out (AIR when there was nothing to mine). */
  function mine(x, y) {
    if (!inside(x, y)) return AIR;
    const id = cells[index(x, y)];
    if (id === AIR || id === CORE) return AIR;
    setCell(x, y, AIR);
    if (id === EMBER) {
      const at = state.embers.findIndex(([ex, ey]) => ex === x && ey === y);
      if (at >= 0) state.embers.splice(at, 1);
    }
    return id;
  }

  /** Fit a block into an empty cell; false when the cell is taken. */
  function place(x, y, id) {
    if (!inside(x, y) || cells[index(x, y)] !== AIR) return false;
    setCell(x, y, id);
    return true;
  }

  /** True when an open cell is shielded by a fitted block beside it. */
  function shielded(x, y) {
    return isPlaced(get(x + 1, y)) || isPlaced(get(x - 1, y)) || isPlaced(get(x, y + 1)) || isPlaced(get(x, y - 1));
  }

  /** May the vein grow into this open cell? Not beside a fitted block, not inside the miner, not in
   * the open sky, and not in the shrine's clearing. */
  function fillable(x, y, box) {
    if (!inside(x, y) || cells[index(x, y)] !== AIR) return false;
    if (y < surfaceAt(x)) return false;
    if (Math.abs(x - SHRINE_X) <= VEIN.safeRadius && y < SKY + VEIN.safeDepth) return false;
    if (shielded(x, y)) return false;
    if (box && x + 1 > box.x && x < box.x + box.w && y + 1 > box.y && y < box.y + box.h) return false;
    return true;
  }

  /** Push one block from the seam into a nearby open cell: the twist, one cell at a time. */
  function sprout(rand, cx, cy, radius, box) {
    for (let attempt = 0; attempt < 36; attempt += 1) {
      const x = Math.floor(cx + (rand() * 2 - 1) * radius);
      const y = Math.floor(cy + (rand() * 2 - 1) * radius);
      if (!fillable(x, y, box)) continue;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const start = Math.floor(rand() * 4);
      for (let d = 0; d < 4; d += 1) {
        const [dx, dy] = dirs[(start + d) % 4];
        const id = get(x + dx, y + dy);
        if (id === AIR || !BLOCKS[id].natural) continue;
        const grown = id === EMBER ? VUG : id;
        cells[index(x, y)] = grown;
        fresh[index(x, y)] = VEIN.fresh;
        state.grown += 1;
        return [x, y, grown];
      }
    }
    return null;
  }

  /** Advance the regrowth by dt: a steady local rate near the miner plus a slow trickle anywhere. */
  function grow(dt, box, rand, localRate) {
    const spawned = [];
    const centreX = box ? Math.floor(box.x + box.w / 2) : SHRINE_X;
    const centreY = box ? Math.floor(box.y + box.h / 2) : SKY;
    state.localAcc += localRate * dt;
    while (state.localAcc >= 1) {
      state.localAcc -= 1;
      const spot = sprout(rand, centreX, centreY, VEIN.localRadius, box);
      if (spot) spawned.push(spot);
    }
    state.trickleAcc += VEIN.globalRate * dt;
    while (state.trickleAcc >= 1) {
      state.trickleAcc -= 1;
      const spot = sprout(rand, 3 + Math.floor(rand() * (W - 6)), SKY + Math.floor(rand() * (H - SKY - 4)), 4, null);
      if (spot) spawned.push(spot);
    }
    return spawned;
  }

  /** Fade the mint glow on blocks the vein just grew. */
  function tick(dt) {
    for (let i = 0; i < fresh.length; i += 1) {
      if (fresh[i] > 0) fresh[i] = Math.max(0, fresh[i] - dt);
    }
  }

  const freshAt = (x, y) => (inside(x, y) ? fresh[index(x, y)] : 0);

  generate();

  return {
    state,
    width: W,
    height: H,
    sky: SKY,
    get,
    setCell,
    solid,
    open,
    mineable,
    hardness,
    surfaceAt,
    mine,
    place,
    grow,
    tick,
    freshAt,
    generate,
  };
}
