// The miner's body and the rules of moving it: gravity, a jump with a moment of coyote time and a
// buffer, axis-by-axis collision against the block grid, the reach for mining and fitting, and the
// test for being walled in.
import { MINER, WORLD } from './config.js';

export function createBody(x, y) {
  return {
    x,
    y,
    w: MINER.width,
    h: MINER.height,
    vx: 0,
    vy: 0,
    onGround: false,
    facing: 1,
    coyote: 0,
    buffer: 0,
    walk: 0,
  };
}

/** The cells the body overlaps. */
export function bodyCells(body) {
  return {
    x0: Math.floor(body.x),
    x1: Math.floor(body.x + body.w - 0.001),
    y0: Math.floor(body.y),
    y1: Math.floor(body.y + body.h - 0.001),
  };
}

/** Is the cell partly inside the body? */
export function overlapsCell(body, cx, cy) {
  return cx + 1 > body.x && cx < body.x + body.w && cy + 1 > body.y && cy < body.y + body.h;
}

/** The cell at the body's middle, used for depth and for the camera. */
export function centreCell(body) {
  return { x: Math.floor(body.x + body.w / 2), y: Math.floor(body.y + body.h / 2) };
}

/** Can the miner reach that cell from where it stands? */
export function canReach(body, x, y) {
  const cx = body.x + body.w / 2;
  const cy = body.y + body.h / 2;
  const dx = Math.max(0, Math.abs(cx - (x + 0.5)) - 0.5);
  const dy = Math.max(0, Math.abs(cy - (y + 0.5)) - 0.5);
  return Math.hypot(dx, dy) <= MINER.reach;
}

function blocked(world, x, y) {
  return world.solid(x, y);
}

/** Resolve the body out of any solid cell it overlaps, one axis at a time. */
function settleX(world, body, moving) {
  const cells = bodyCells(body);
  for (let y = cells.y0; y <= cells.y1; y += 1) {
    for (let x = cells.x0; x <= cells.x1; x += 1) {
      if (!blocked(world, x, y)) continue;
      if (moving > 0) body.x = x - body.w;
      else if (moving < 0) body.x = x + 1;
      body.vx = 0;
      return true;
    }
  }
  return false;
}

function settleY(world, body, moving) {
  const cells = bodyCells(body);
  for (let y = cells.y0; y <= cells.y1; y += 1) {
    for (let x = cells.x0; x <= cells.x1; x += 1) {
      if (!blocked(world, x, y)) continue;
      if (moving > 0) {
        body.y = y - body.h;
        body.onGround = true;
      } else if (moving < 0) {
        body.y = y + 1;
      }
      body.vy = 0;
      return true;
    }
  }
  return false;
}

/** Walk, fall and jump the body for one step. */
export function moveBody(world, body, dt, direction, jump) {
  body.vx = direction * MINER.speed;
  if (direction !== 0) {
    body.facing = direction;
    body.walk += Math.abs(body.vx) * dt;
  }

  body.vy = Math.min(body.vy + MINER.gravity * dt, MINER.maxFall);

  body.coyote = body.onGround ? MINER.coyote : Math.max(0, body.coyote - dt);
  body.buffer = jump ? MINER.buffer : Math.max(0, body.buffer - dt);
  if (body.buffer > 0 && body.coyote > 0) {
    body.vy = -MINER.jump;
    body.coyote = 0;
    body.buffer = 0;
    body.onGround = false;
  }

  body.x += body.vx * dt;
  settleX(world, body, Math.sign(body.vx));
  body.x = Math.max(0.05, Math.min(WORLD.width - body.w - 0.05, body.x));

  body.x = Math.max(0.05, Math.min(WORLD.width - body.w - 0.05, body.x));
  const falling = body.vy;
  body.y += body.vy * dt;
  body.onGround = false;
  settleY(world, body, Math.sign(falling));
  if (body.y < 0) {
    body.y = 0;
    body.vy = 0;
  }
}

/** Walled in: every cell around the body, its own two cells aside, is solid. */
export function isSealed(world, body) {
  const x0 = Math.floor(body.x) - 1;
  const x1 = Math.floor(body.x + body.w) + 1;
  const y0 = Math.floor(body.y) - 1;
  const y1 = Math.floor(body.y + body.h) + 1;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (overlapsCell(body, x, y)) continue;
      if (!world.solid(x, y)) return false;
    }
  }
  return true;
}
