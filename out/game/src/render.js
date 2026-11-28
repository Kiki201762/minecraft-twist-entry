// Drawing, and only drawing: the night above the ground, the vein's blocks with their textures, the
// embers' glow and the mint glow of blocks the vein has just grown back, the miner, the aim, the HUD
// (embers, breath, depth, clock, the two fitted blocks carried) and the title, pause, won and lost
// screens over the world. Nothing here changes the run.
import { AIR, BLOCKS, BREATH, CORE, EMBER, GOAL_EMBERS, PLACED_LOAM, PLACED_VUG, SHRINE_X, TILE, VEIN, VIEW, VUG, WORLD } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { canReach } from './player.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MINT = '#7cf0c8';
const AMBER = '#ffc978';
const INK = '#080b12';
const PAPER = '#e9f3ef';

/** A stable pseudo-random number for a cell, so a block's speckles never flicker. */
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function wrap(value, span) {
  return ((value % span) + span) % span;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const g = canvas.getContext('2d');

  function roundRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + radius, y);
    g.arcTo(x + w, y, x + w, y + h, radius);
    g.arcTo(x + w, y + h, x, y + h, radius);
    g.arcTo(x, y + h, x, y, radius);
    g.arcTo(x, y, x + w, y, radius);
    g.closePath();
  }

  function panel(x, y, w, h, alpha = 0.62) {
    g.fillStyle = `rgba(8,12,20,${alpha})`;
    roundRect(x, y, w, h, 12);
    g.fill();
    g.strokeStyle = 'rgba(160,230,210,0.18)';
    g.lineWidth = 1;
    g.stroke();
  }

  /** Night sky above the ground, dark rock and faint strata below it, the moon over the shrine. */
  function drawBackdrop(game) {
    const { camera, time } = game;
    const horizon = (WORLD.sky - camera.y) * TILE;
    g.fillStyle = '#070a11';
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    const skyBottom = Math.min(VIEW.height, horizon);
    if (skyBottom > 0) {
      const grad = g.createLinearGradient(0, 0, 0, Math.max(1, skyBottom));
      grad.addColorStop(0, '#070c17');
      grad.addColorStop(0.55, '#14213a');
      grad.addColorStop(1, '#33506a');
      g.fillStyle = grad;
      g.fillRect(0, 0, VIEW.width, skyBottom);

      for (let i = 0; i < 90; i += 1) {
        const sx = wrap(hash(i, 11) * VIEW.width - camera.x * 4, VIEW.width);
        const sy = hash(i, 29) * skyBottom * 0.8;
        const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(time * 0.8 + i * 1.7));
        g.fillStyle = `rgba(204,240,228,${0.2 + 0.55 * twinkle})`;
        g.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }

      const moonX = (SHRINE_X - 26 - camera.x * 0.5) * TILE;
      const moonY = (WORLD.sky - 12 - camera.y * 0.35) * TILE;
      if (moonY < skyBottom + 120 && moonX > -200 && moonX < VIEW.width + 200) {
        const halo = g.createRadialGradient(moonX, moonY, 6, moonX, moonY, 120);
        halo.addColorStop(0, 'rgba(168,244,214,0.28)');
        halo.addColorStop(1, 'rgba(168,244,214,0)');
        g.fillStyle = halo;
        g.beginPath();
        g.arc(moonX, moonY, 120, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#dff3e9';
        g.beginPath();
        g.arc(moonX, moonY, 26, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(120,160,150,0.22)';
        g.beginPath();
        g.arc(moonX - 8, moonY - 6, 7, 0, Math.PI * 2);
        g.arc(moonX + 9, moonY + 5, 5, 0, Math.PI * 2);
        g.arc(moonX + 2, moonY + 13, 3, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Bedrock darkness and slow strata: a hint of depth under the ground.
    const rockTop = Math.max(0, horizon);
    g.fillStyle = '#060810';
    g.fillRect(0, rockTop, VIEW.width, VIEW.height - rockTop);
    g.strokeStyle = 'rgba(96,120,150,0.05)';
    g.lineWidth = 2;
    for (let i = 0; i < 14; i += 1) {
      const y = rockTop + wrap(i * 96 - camera.y * TILE * 0.35, VIEW.height + 96);
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= VIEW.width; x += 80) {
        g.lineTo(x, y + Math.sin((x + camera.x * TILE) * 0.004 + i) * 6);
      }
      g.stroke();
    }
  }

  /** The veins of shade that make one block read as a block. A lit lip is drawn only where the
   * block meets open air above, so a mass of stone reads as stone and not as stacked terraces. */
  function drawBlockTexture(id, sx, sy, x, y, capTop, capBottom) {
    const block = BLOCKS[id];
    g.fillStyle = block.base;
    g.fillRect(sx, sy, TILE, TILE);

    if (capTop) {
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.fillRect(sx, sy, TILE, 3);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(sx, sy + 3, TILE, 2);
    }
    if (capBottom) {
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(sx, sy + TILE - 4, TILE, 4);
    }

    if (id === CORE) {
      g.fillStyle = BLOCKS[id].accent;
      g.globalAlpha = 0.5;
      g.fillRect(sx + 6, sy + 6, 3, TILE - 14);
      g.fillRect(sx + TILE - 10, sy + 9, 3, TILE - 18);
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(124,240,200,0.12)';
      g.strokeRect(sx + 1.5, sy + 1.5, TILE - 3, TILE - 3);
      return;
    }

    if (id === EMBER) {
      const pulse = 0.55 + 0.45 * Math.sin(x * 0.6 + y * 0.4 + gameTime * 2.4);
      const core = g.createRadialGradient(sx + TILE / 2, sy + TILE / 2, 1, sx + TILE / 2, sy + TILE / 2, TILE * 0.62);
      core.addColorStop(0, `rgba(255,245,208,${0.55 + 0.35 * pulse})`);
      core.addColorStop(0.45, 'rgba(255,196,110,0.5)');
      core.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = core;
      g.fillRect(sx - 6, sy - 6, TILE + 12, TILE + 12);
      g.fillStyle = block.accent;
      g.beginPath();
      g.moveTo(sx + TILE / 2, sy + 5);
      g.lineTo(sx + TILE - 6, sy + TILE / 2);
      g.lineTo(sx + TILE / 2, sy + TILE - 5);
      g.lineTo(sx + 6, sy + TILE / 2);
      g.closePath();
      g.fill();
      return;
    }

    if (id === PLACED_LOAM || id === PLACED_VUG) {
      // Fitted blocks carry a chiselled inset, so a build reads as the miner's work.
      g.fillStyle = block.edge;
      g.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
      g.fillStyle = block.accent;
      g.fillRect(sx + 7, sy + 7, TILE - 14, TILE - 14);
      g.fillStyle = block.base;
      g.fillRect(sx + 11, sy + 11, TILE - 22, TILE - 22);
    }

    const flecks = id === PLACED_LOAM || id === PLACED_VUG ? 2 : 4;
    for (let i = 0; i < flecks; i += 1) {
      const fx = sx + 4 + hash(x * 7 + i, y * 13 + i * 5) * (TILE - 9);
      const fy = sy + 5 + hash(x * 11 + i * 3, y * 5 + i) * (TILE - 11);
      g.fillStyle = i % 2 === 0 ? block.accent : block.edge;
      g.globalAlpha = 0.55;
      g.fillRect(fx, fy, 3, 2);
      g.globalAlpha = 1;
    }

    if (id === VUG || id === PLACED_VUG) {
      g.strokeStyle = 'rgba(147,160,200,0.35)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(sx + 5, sy + TILE - 6);
      g.lineTo(sx + TILE - 6, sy + 5);
      g.stroke();
    }
  }

  let gameTime = 0;

  function drawTiles(game) {
    const { world, camera } = game;
    const x0 = Math.floor(camera.x) - 1;
    const y0 = Math.floor(camera.y) - 1;
    const cols = Math.ceil(VIEW.width / TILE) + 2;
    const rows = Math.ceil(VIEW.height / TILE) + 2;
    for (let y = y0; y <= y0 + rows; y += 1) {
      for (let x = x0; x <= x0 + cols; x += 1) {
        const id = world.get(x, y);
        if (id === AIR) continue;
        const sx = Math.round((x - camera.x) * TILE);
        const sy = Math.round((y - camera.y) * TILE);
        drawBlockTexture(id, sx, sy, x, y, !world.solid(x, y - 1), !world.solid(x, y + 1));
        const fresh = world.freshAt(x, y);
        if (fresh > 0) {
          const k = Math.min(1, fresh / VEIN.fresh);
          g.globalCompositeOperation = 'lighter';
          g.fillStyle = `rgba(96,255,200,${0.16 * k})`;
          g.fillRect(sx - 2, sy - 2, TILE + 4, TILE + 4);
          g.globalCompositeOperation = 'source-over';
          g.strokeStyle = `rgba(150,255,220,${0.75 * k})`;
          g.lineWidth = 2;
          g.strokeRect(sx + 1.5, sy + 1.5, TILE - 3, TILE - 3);
          g.fillStyle = `rgba(200,255,236,${0.8 * k})`;
          g.fillRect(sx + TILE / 2 - 1, sy + TILE / 2 - 1, 2, 2);
        }
      }
    }
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    g.lineWidth = 1;
  }

  /** Light pools: each ember, the shrine's empty socket, the miner's lamp. Additive, never a shadow. */
  function drawLights(game) {
    const { world, camera, body } = game;
    const x0 = Math.floor(camera.x) - 3;
    const y0 = Math.floor(camera.y) - 3;
    const cols = Math.ceil(VIEW.width / TILE) + 6;
    const rows = Math.ceil(VIEW.height / TILE) + 6;
    g.globalCompositeOperation = 'lighter';
    for (let y = y0; y <= y0 + rows; y += 1) {
      for (let x = x0; x <= x0 + cols; x += 1) {
        if (world.get(x, y) !== EMBER) continue;
        const cx = (x + 0.5 - camera.x) * TILE;
        const cy = (y + 0.5 - camera.y) * TILE;
        const glow = g.createRadialGradient(cx, cy, 2, cx, cy, TILE * 3);
        glow.addColorStop(0, 'rgba(255,196,120,0.22)');
        glow.addColorStop(1, 'rgba(255,150,60,0)');
        g.fillStyle = glow;
        g.fillRect(cx - TILE * 3, cy - TILE * 3, TILE * 6, TILE * 6);
      }
    }

    // The shrine: a socket of light, amber when the embers are all in hand.
    const shrineX = (SHRINE_X + 0.5 - camera.x) * TILE;
    const shrineY = (WORLD.sky - 3 - camera.y) * TILE;
    const ready = game.run.embers >= GOAL_EMBERS;
    const socket = g.createRadialGradient(shrineX, shrineY, 3, shrineX, shrineY, TILE * 4.5);
    socket.addColorStop(0, ready ? 'rgba(255,214,140,0.34)' : 'rgba(124,240,200,0.16)');
    socket.addColorStop(1, 'rgba(124,240,200,0)');
    g.fillStyle = socket;
    g.fillRect(shrineX - TILE * 4.5, shrineY - TILE * 4.5, TILE * 9, TILE * 9);

    const lampX = (body.x + body.w / 2 - camera.x) * TILE;
    const lampY = (body.y + 0.55 - camera.y) * TILE;
    const lamp = g.createRadialGradient(lampX, lampY, 8, lampX, lampY, TILE * 7);
    lamp.addColorStop(0, 'rgba(255,214,150,0.12)');
    lamp.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = lamp;
    g.fillRect(lampX - TILE * 7, lampY - TILE * 7, TILE * 14, TILE * 14);
    g.globalCompositeOperation = 'source-over';
  }

  function drawParticles(game) {
    for (const p of game.particles) {
      const sx = (p.x - game.camera.x) * TILE;
      const sy = (p.y - game.camera.y) * TILE;
      if (sx < -30 || sy < -30 || sx > VIEW.width + 30 || sy > VIEW.height + 30) continue;
      const fade = Math.max(0, p.life / p.max);
      if (p.kind === 'spore') {
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = p.color;
        g.globalAlpha = 0.65 * fade;
        g.beginPath();
        g.arc(sx, sy, p.size * 1.6, 0, Math.PI * 2);
        g.fill();
        g.globalCompositeOperation = 'source-over';
      } else {
        g.fillStyle = p.color;
        g.globalAlpha = 0.8 * fade;
        g.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
      }
      g.globalAlpha = 1;
    }
  }

  /** The miner: a small hooded figure with a lamp, a pick and the climb in its step. */
  function drawMiner(game) {
    const b = game.body;
    const px = (b.x - game.camera.x) * TILE;
    const py = (b.y - game.camera.y) * TILE;
    const w = b.w * TILE;
    const h = b.h * TILE;
    const walk = b.onGround ? Math.sin(b.walk * 4.4) : 0;

    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(px + w / 2, py + h - 1, w * 0.55, 4, 0, 0, Math.PI * 2);
    g.fill();

    // Boots and legs.
    g.fillStyle = '#2a3340';
    g.fillRect(px + 3, py + h - 11, 7, 11 - Math.max(0, walk) * 2);
    g.fillRect(px + w - 10, py + h - 11 + Math.max(0, walk) * 2, 7, 11);

    // The cloak: a trapezoid of patched mint cloth.
    g.fillStyle = '#3f9c85';
    g.beginPath();
    g.moveTo(px + 5, py + h - 8);
    g.lineTo(px + w * 0.18 + walk * 1.2, py + 7);
    g.lineTo(px + w * 0.82 + walk * 1.2, py + 7);
    g.lineTo(px + w - 5, py + h - 8);
    g.closePath();
    g.fill();
    g.fillStyle = '#2c7566';
    g.fillRect(px + w * 0.42, py + 12, 3, h - 22);
    g.fillStyle = 'rgba(180,255,230,0.22)';
    g.fillRect(px + 6, py + 10, 3, h - 22);

    // The hood and the lamp at the brow.
    g.fillStyle = '#26574e';
    roundRect(px + w * 0.16, py - 1, w * 0.68, 13, 5);
    g.fill();
    g.fillStyle = '#101a1e';
    g.fillRect(px + w * 0.28, py + 3, w * 0.44, 6);
    g.fillStyle = AMBER;
    g.fillRect(px + (b.facing > 0 ? w * 0.5 : w * 0.3), py + 5, 3, 3);

    // The pick, swinging while a block is being worked.
    const swinging = game.mine ? Math.sin(game.mine.t * 22) * 0.55 : 0.18;
    const handX = px + (b.facing > 0 ? w - 3 : 3);
    const handY = py + h * 0.48;
    g.save();
    g.translate(handX, handY);
    g.scale(b.facing, 1);
    g.rotate(-0.5 + swinging);
    g.strokeStyle = '#7a5a3a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(15, 0);
    g.stroke();
    g.strokeStyle = '#cfd8d2';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(11, -7);
    g.lineTo(19, 7);
    g.stroke();
    g.restore();

    // An ember's light at the belt once one is carried.
    if (game.run.embers > 0) {
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(255,196,120,0.65)';
      g.beginPath();
      g.arc(px + w * 0.3, py + h * 0.55, 3, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = 'source-over';
    }
  }

  /** The cell under the pointer: bright when the pick can take it, dim when it is out of reach. */
  function drawAim(game) {
    const cell = game.aim;
    if (!cell) return;
    const sx = (cell.x - game.camera.x) * TILE;
    const sy = (cell.y - game.camera.y) * TILE;
    if (sx < -TILE || sy < -TILE || sx > VIEW.width || sy > VIEW.height) return;
    const mineable = game.world.mineable(cell.x, cell.y);
    const open = game.world.open(cell.x, cell.y);
    const reach = canReach(game.body, cell.x, cell.y);
    const color = !reach ? 'rgba(200,210,220,0.25)' : mineable ? MINT : open ? '#dfe9e4' : 'rgba(200,210,220,0.35)';
    const len = 8;
    g.strokeStyle = color;
    g.lineWidth = 2;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x = sx + dx * TILE;
      const y = sy + dy * TILE;
      g.beginPath();
      g.moveTo(x + (dx ? -len : len), y);
      g.lineTo(x, y);
      g.lineTo(x, y + (dy ? -len : len));
      g.stroke();
    }

    if (game.mine && game.mine.x === cell.x && game.mine.y === cell.y) {
      const hardness = Math.max(0.01, game.world.hardness(cell.x, cell.y));
      const progress = Math.min(1, game.mine.t / hardness);
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(sx + TILE / 2, sy + TILE / 2, TILE * 0.58, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(12,14,20,0.7)';
      g.lineWidth = 1;
      const cracks = 1 + Math.floor(progress * 4);
      for (let i = 0; i < cracks; i += 1) {
        const a = (i / 4) * Math.PI * 2 + 0.6;
        g.beginPath();
        g.moveTo(sx + TILE / 2, sy + TILE / 2);
        g.lineTo(sx + TILE / 2 + Math.cos(a) * TILE * 0.4 * progress, sy + TILE / 2 + Math.sin(a) * TILE * 0.4 * progress);
        g.stroke();
      }
    }
  }

  /** The dark closes in with depth; the lamp keeps a pool of sight around the miner, and a closed vein
   * pushes red in from the edges. */
  function drawGloom(game) {
    const b = game.body;
    const cx = (b.x + b.w / 2 - game.camera.x) * TILE;
    const cy = (b.y + b.h / 2 - game.camera.y) * TILE;
    const depth = Math.max(0, game.camera.y + VIEW.height / TILE / 2 - WORLD.sky);
    const dark = Math.min(0.5, 0.04 + depth * 0.0055);
    const tunnel = g.createRadialGradient(cx, cy, TILE * 2.5, cx, cy, TILE * 11);
    tunnel.addColorStop(0, 'rgba(4,7,13,0)');
    tunnel.addColorStop(1, `rgba(4,7,13,${dark})`);
    g.fillStyle = tunnel;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    if (game.run.mode === MODE_PLAY) {
      const breath = game.run.breath / BREATH.max;
      const alarm = game.run.sealed ? 0.5 + 0.5 * Math.sin(gameTime * 7) : Math.max(0, 1 - breath - 0.25);
      if (alarm > 0) {
        const red = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.25, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.78);
        red.addColorStop(0, 'rgba(180,40,40,0)');
        red.addColorStop(1, `rgba(180,40,40,${0.4 * Math.min(1, alarm)})`);
        g.fillStyle = red;
        g.fillRect(0, 0, VIEW.width, VIEW.height);
      }
    }
  }

  function emberPips(game, x, y) {
    for (let i = 0; i < GOAL_EMBERS; i += 1) {
      const px = x + i * 21;
      const filled = i < game.run.embers;
      g.beginPath();
      g.moveTo(px + 7, y);
      g.lineTo(px + 14, y + 7);
      g.lineTo(px + 7, y + 14);
      g.lineTo(px, y + 7);
      g.closePath();
      if (filled) {
        g.fillStyle = AMBER;
        g.fill();
        g.strokeStyle = '#fff3d0';
      } else {
        g.strokeStyle = 'rgba(255,201,120,0.35)';
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
  }

  function drawBreath(game) {
    const run = game.run;
    const x = 24;
    const y = VIEW.height - 66;
    const w = 220;
    const h = 14;
    const ratio = Math.max(0, Math.min(1, run.breath / BREATH.max));
    panel(x - 10, y - 26, w + 28, 58, 0.55);
    g.textAlign = 'left';
    g.font = `bold 12px ${FONT}`;
    g.fillStyle = 'rgba(200,235,225,0.75)';
    g.fillText('BREATH', x, y - 9);
    g.fillStyle = 'rgba(255,255,255,0.1)';
    roundRect(x, y, w, h, 7);
    g.fill();
    const color = ratio > 0.5 ? MINT : ratio > 0.25 ? AMBER : '#ff7b6b';
    g.fillStyle = color;
    roundRect(x + 2, y + 2, Math.max(0, (w - 4) * ratio), h - 4, 5);
    g.fill();
    if (run.sealed) {
      g.fillStyle = '#ff8f7a';
      g.font = `bold 11px ${FONT}`;
      g.textAlign = 'right';
      g.fillText('SEALED', x + w, y - 9);
    }
  }

  function slotCard(game, index, id, count, label) {
    const w = 168;
    const h = 58;
    const x = VIEW.width / 2 - w - 8 + index * (w + 16);
    const y = VIEW.height - 84;
    const selected = game.run.slot === index;
    g.fillStyle = selected ? 'rgba(18,34,32,0.92)' : 'rgba(8,12,20,0.72)';
    roundRect(x, y, w, h, 10);
    g.fill();
    g.strokeStyle = selected ? MINT : 'rgba(160,190,180,0.25)';
    g.lineWidth = selected ? 2 : 1;
    g.stroke();
    g.fillStyle = BLOCKS[id].base;
    g.fillRect(x + 8, y + 8, h - 16, h - 16);
    g.fillStyle = BLOCKS[id].accent;
    g.fillRect(x + 14, y + 14, h - 28, h - 28);
    g.textAlign = 'left';
    g.fillStyle = selected ? PAPER : 'rgba(233,243,239,0.7)';
    g.font = `bold 14px ${FONT}`;
    g.fillText(label, x + 52, y + 24);
    g.font = `12px ${FONT}`;
    g.fillStyle = 'rgba(233,243,239,0.55)';
    g.fillText(`carried ${count}`, x + 52, y + 42);
    g.textAlign = 'right';
    g.font = `bold 12px ${FONT}`;
    g.fillStyle = 'rgba(233,243,239,0.45)';
    g.fillText(String(index + 1), x + w - 10, y + 18);
  }

  function drawHud(game) {
    const run = game.run;
    const panelW = 300;
    panel(18, 18, panelW, 92, 0.58);
    g.textAlign = 'left';
    g.fillStyle = 'rgba(200,235,225,0.7)';
    g.font = `bold 12px ${FONT}`;
    g.fillText('EMBERS RETURNED', 32, 42);
    emberPips(game, 32, 50);
    g.fillStyle = PAPER;
    g.font = `bold 22px ${FONT}`;
    g.fillText(`${run.embers} / ${GOAL_EMBERS}`, 32, 92);
    g.textAlign = 'right';
    g.font = `13px ${FONT}`;
    g.fillStyle = 'rgba(233,243,239,0.7)';
    g.fillText(`depth ${run.depth}`, 18 + panelW - 14, 68);
    g.fillText(formatTime(run.time), 18 + panelW - 14, 92);

    drawBreath(game);
    slotCard(game, 0, PLACED_LOAM, run.loam, 'Fitted Loam');
    slotCard(game, 1, PLACED_VUG, run.vug, 'Fitted Vug');

    // The twist, kept on screen: the vein is awake.
    g.textAlign = 'right';
    g.font = `12px ${FONT}`;
    g.fillStyle = 'rgba(124,240,200,0.65)';
    g.fillText('the vein grows back', VIEW.width - 26, VIEW.height - 30);
    g.fillStyle = 'rgba(233,243,239,0.35)';
    g.fillText('R restart   P pause   M sound', VIEW.width - 26, VIEW.height - 50);

    if (run.embers >= GOAL_EMBERS) {
      const pulse = 0.55 + 0.45 * Math.sin(gameTime * 3);
      g.textAlign = 'center';
      g.font = `bold 16px ${FONT}`;
      g.fillStyle = `rgba(255,201,120,${0.6 + 0.4 * pulse})`;
      g.fillText('All embers in hand — bring them back to the shrine', VIEW.width / 2, 52);
    }

    if (game.audio.muted) {
      g.textAlign = 'left';
      g.font = `bold 12px ${FONT}`;
      g.fillStyle = 'rgba(233,243,239,0.4)';
      g.fillText('SOUND OFF', 32, VIEW.height - 96);
    }

    if (game.toastTime > 0 && game.toastText) {
      const fade = Math.min(1, game.toastTime / 0.6);
      g.globalAlpha = fade;
      g.textAlign = 'center';
      g.font = `bold 15px ${FONT}`;
      const width = Math.min(880, g.measureText(game.toastText).width + 44);
      const bx = VIEW.width / 2 - width / 2;
      g.fillStyle = 'rgba(8,14,18,0.78)';
      roundRect(bx, 76, width, 40, 10);
      g.fill();
      g.strokeStyle = 'rgba(124,240,200,0.35)';
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = PAPER;
      g.fillText(game.toastText, VIEW.width / 2, 102);
      g.globalAlpha = 1;
    }
  }

  function cardScrim(alpha = 0.62) {
    g.fillStyle = `rgba(4,7,12,${alpha})`;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function centered(lines) {
    g.textAlign = 'center';
    for (const [text, size, y, color, weight] of lines) {
      if (!text) continue;
      g.font = `${weight ?? (size >= 40 ? 'bold ' : '')}${size}px ${FONT}`;
      g.fillStyle = color ?? PAPER;
      g.fillText(text, VIEW.width / 2, y);
    }
  }

  function drawTitle(best) {
    cardScrim(0.78);
    const glow = g.createRadialGradient(VIEW.width / 2, 232, 20, VIEW.width / 2, 232, 360);
    glow.addColorStop(0, 'rgba(124,240,200,0.16)');
    glow.addColorStop(1, 'rgba(124,240,200,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, VIEW.width, 520);

    g.textAlign = 'center';
    g.fillStyle = MINT;
    g.font = `bold 13px ${FONT}`;
    g.fillText('A  B L O C K  S A N D B O X  I N  T H E  D A R K', VIEW.width / 2, 178);
    g.fillStyle = PAPER;
    g.font = `bold 88px ${FONT}`;
    g.fillText('HUSHVEIN', VIEW.width / 2, 272);
    g.fillStyle = AMBER;
    g.fillRect(VIEW.width / 2 - 132, 294, 264, 3);

    centered([
      ['Dig for the embers. Fit blocks to hold the dark open. Bring all eight home.', 20, 344, 'rgba(233,243,239,0.82)'],
      ['', 12, 366],
      ['Every block you break, the vein grows back — and it grows toward you.', 20, 400, MINT],
      ['', 12, 420],
      ['A / D walk    W or Space jump    left click mine    right click fit a block', 17, 452, 'rgba(233,243,239,0.72)'],
      ['1 / 2 choose fitted loam or vug    P pause    R restart    M sound', 17, 478, 'rgba(233,243,239,0.55)'],
      ['', 12, 498],
      ['Fitted blocks never grow back and shield the cells beside them. Walled in, your breath runs out.', 17, 526, 'rgba(255,201,120,0.8)'],
    ]);

    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 360);
    g.globalAlpha = pulse;
    g.fillStyle = PAPER;
    g.font = `bold 22px ${FONT}`;
    g.fillText('Press Space or click to head below', VIEW.width / 2, 596);
    g.globalAlpha = 1;
    if (best > 0) {
      g.fillStyle = 'rgba(233,243,239,0.5)';
      g.font = `14px ${FONT}`;
      g.fillText(`Best descent ${formatTime(best)}`, VIEW.width / 2, 630);
    }
  }

  function drawPaused() {
    cardScrim(0.55);
    centered([
      ['Hush', 54, 318],
      ['The vein waits. Press P or Space to go on.', 20, 372, 'rgba(233,243,239,0.78)'],
    ]);
  }

  function drawWon(run) {
    cardScrim(0.76);
    centered([
      ['The shrine wakes', 52, 252, AMBER],
      ['All eight embers come home.', 22, 300, 'rgba(233,243,239,0.85)'],
      [`Time ${formatTime(run.time)}`, 30, 366],
      [`${run.dug} blocks dug, ${run.placed} fitted, ${run.regrown} grown back over your tracks`, 18, 402, 'rgba(233,243,239,0.6)'],
      ['Press Space or click to descend again', 20, 474, MINT],
    ]);
  }

  function drawLost(run) {
    cardScrim(0.7);
    centered([
      [run.cause || 'The dark takes the rest', 46, 258, '#ff9b86'],
      [`${run.embers} of ${GOAL_EMBERS} embers in ${formatTime(run.time)}`, 24, 318, 'rgba(233,243,239,0.85)'],
      [`${run.dug} blocks dug, ${run.placed} fitted, ${run.regrown} grown back`, 17, 352, 'rgba(233,243,239,0.55)'],
      ['Press Space or click to try again', 20, 420, MINT],
    ]);
  }

  /** Paint the whole frame for `game` in its mode; `best` is the best time kept (0 for none). */
  function draw(game, mouse, best) {
    gameTime = game.time;
    drawBackdrop(game);
    drawTiles(game);
    drawLights(game);
    drawParticles(game);
    drawMiner(game);
    const run = game.run;
    if (run.mode === MODE_PLAY) drawAim(game);
    drawGloom(game);
    if (run.mode === MODE_PLAY) drawHud(game);
    else if (run.mode === MODE_TITLE) drawTitle(run.best || best);
    else if (run.mode === MODE_PAUSED) {
      drawHud(game);
      drawPaused();
    } else if (run.mode === MODE_WON) drawWon(run);
    else if (run.mode === MODE_LOST) drawLost(run);
  }

  return { draw };
}
