// The run itself: the miner, the vein, the clock, breath, the embers carried and the four screens'
// modes, plus everything a step of play touches — mining, fitting blocks, the vein growing back,
// sealing, the win at the shrine and the two ways to lose.
import { AIR, BLOCKS, BREATH, EMBER, GOAL_EMBERS, LOAM, MINER, PLACED_LOAM, PLACED_VUG, SHRINE_X, START_KIT, TILE, VEIN, VIEW, VUG, WORLD } from './config.js';
import { createRandom } from './random.js';
import { canReach, centreCell, createBody, isSealed, moveBody, overlapsCell } from './player.js';
import { createWorld } from './world.js';
import { createAudio } from './audio.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const SLOT_LOAM = 0;
const SLOT_VUG = 1;

export function createGame(seed) {
  const audio = createAudio();
  const game = {
    seed,
    audio,
    random: createRandom(seed),
    world: null,
    body: createBody(0, 0),
    camera: { x: 0, y: 0 },
    particles: [],
    mine: null,
    aim: { x: SHRINE_X, y: WORLD.sky - 3 },
    placeClock: 0,
    hitClock: 0,
    alarmClock: 0,
    sporeClock: 0,
    toastText: '',
    toastTime: 0,
    time: 0,
    run: null,
  };

  function blankRun() {
    return {
      mode: MODE_TITLE,
      time: 0,
      embers: 0,
      breath: BREATH.max,
      sealed: false,
      depth: 0,
      slot: SLOT_VUG,
      loam: START_KIT.loam,
      vug: START_KIT.vug,
      dug: 0,
      placed: 0,
      regrown: 0,
      cause: '',
      best: 0,
    };
  }

  /** Start the vein over from the same seed; the best time survives a restart. */
  function reset() {
    const best = game.run ? game.run.best : 0;
    game.random = createRandom(seed);
    game.world = createWorld(game.random);
    game.run = blankRun();
    game.run.best = best;
    const ground = game.world.surfaceAt(SHRINE_X);
    game.body = createBody(SHRINE_X + 0.5 - MINER.width / 2, ground - MINER.height - 0.02);
    game.particles.length = 0;
    game.mine = null;
    game.aim = { x: SHRINE_X, y: ground - 3 };
    game.placeClock = 0;
    game.alarmClock = 0;
    game.toastText = '';
    game.toastTime = 0;
    snapCamera();
  }

  function toast(text, seconds = 3.2) {
    game.toastText = text;
    game.toastTime = seconds;
  }

  function cameraTarget() {
    return {
      x: game.body.x + game.body.w / 2 - VIEW.width / TILE / 2,
      y: game.body.y + game.body.h / 2 - VIEW.height / TILE / 2 + 1.4,
    };
  }

  function clampCamera() {
    game.camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width / TILE, game.camera.x));
    game.camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height / TILE, game.camera.y));
  }

  function snapCamera() {
    const target = cameraTarget();
    game.camera.x = target.x;
    game.camera.y = target.y;
    clampCamera();
  }

  function updateCamera(dt) {
    const target = cameraTarget();
    const ease = 1 - Math.exp(-dt * 7.5);
    game.camera.x += (target.x - game.camera.x) * ease;
    game.camera.y += (target.y - game.camera.y) * ease;
    clampCamera();
  }

  /** The cell under a point of the drawing surface. */
  function cellFromView(point) {
    return {
      x: Math.floor(point.x / TILE + game.camera.x),
      y: Math.floor(point.y / TILE + game.camera.y),
    };
  }

  function burst(x, y, color, count, kind = 'dust') {
    for (let i = 0; i < count; i += 1) {
      const life = kind === 'spore' ? 3 + Math.random() * 3 : 0.35 + Math.random() * 0.45;
      game.particles.push({
        x: x + 0.5 + (Math.random() - 0.5) * 0.8,
        y: y + 0.5 + (Math.random() - 0.5) * 0.8,
        vx: (Math.random() - 0.5) * (kind === 'spore' ? 0.5 : 3.4),
        vy: kind === 'spore' ? -0.35 - Math.random() * 0.4 : -1.5 - Math.random() * 2.6,
        life,
        max: life,
        color,
        size: kind === 'spore' ? 1 + Math.random() * 1.6 : 2 + Math.random() * 2.5,
        kind,
      });
    }
    if (game.particles.length > 220) game.particles.splice(0, game.particles.length - 220);
  }

  /** Mine a block outright: what a held pick finishes, and what the staged scenes dig. */
  function digAt(x, y) {
    const id = game.world.mine(x, y);
    if (id === AIR) return false;
    game.run.dug += 1;
    if (id === LOAM || id === PLACED_LOAM) game.run.loam += 1;
    else if (id === VUG || id === PLACED_VUG) game.run.vug += 1;
    else if (id === EMBER) {
      game.run.embers += 1;
      audio.ember();
      burst(x, y, '#ffcf7a', 16, 'dust');
      if (game.run.embers >= GOAL_EMBERS) toast('The shrine is calling. Climb.', 4);
      else toast(`Ember ${game.run.embers} of ${GOAL_EMBERS}`, 2.6);
    }
    if (id !== EMBER) audio.breakBlock(BLOCKS[id].key);
    burst(x, y, BLOCKS[id].accent, 7, 'dust');
    return true;
  }

  /** Fit the selected block into an empty cell within reach. */
  function placeAt(x, y, slot = game.run.slot) {
    const have = slot === SLOT_LOAM ? game.run.loam : game.run.vug;
    if (have <= 0) {
      toast(slot === SLOT_LOAM ? 'No fitted loam left - mine more' : 'No fitted vug left - mine more', 2);
      audio.deny();
      return false;
    }
    if (!game.world.open(x, y)) return false;
    if (!canReach(game.body, x, y)) return false;
    if (overlapsCell(game.body, x, y)) return false;
    const id = slot === SLOT_LOAM ? PLACED_LOAM : PLACED_VUG;
    if (!game.world.place(x, y, id)) return false;
    if (slot === SLOT_LOAM) game.run.loam -= 1;
    else game.run.vug -= 1;
    game.run.placed += 1;
    audio.place();
    burst(x, y, BLOCKS[id].accent, 4, 'dust');
    return true;
  }

  function nearShrine() {
    const cx = game.body.x + game.body.w / 2;
    const shelf = game.world.surfaceAt(SHRINE_X);
    return Math.abs(cx - SHRINE_X - 0.5) < 3.2 && game.body.y + game.body.h <= shelf + 0.6;
  }

  function win() {
    game.run.mode = MODE_WON;
    game.run.time = Math.round(game.run.time * 10) / 10;
    if (game.run.best === 0 || game.run.time < game.run.best) game.run.best = game.run.time;
    audio.win();
  }

  function lose(cause) {
    game.run.mode = MODE_LOST;
    game.run.cause = cause;
    if (game.run.best === 0 || game.run.time < game.run.best) game.run.best = game.run.time;
    audio.lose();
  }

  /** A pinch of mint motes drifting up near the camera, for air. */
  function updateAmbient(dt, rate) {
    game.sporeClock += dt;
    const interval = 1 / Math.max(0.01, rate);
    while (game.sporeClock >= interval) {
      game.sporeClock -= interval;
      const cx = game.camera.x + 2 + Math.random() * (VIEW.width / TILE - 4);
      const cy = game.camera.y + 2 + Math.random() * (VIEW.height / TILE - 4);
      const cell = game.world.get(Math.floor(cx), Math.floor(cy));
      if (cell !== AIR) continue;
      game.particles.push({
        x: cx,
        y: cy,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.2 - Math.random() * 0.35,
        life: 4 + Math.random() * 4,
        max: 8,
        color: Math.random() < 0.7 ? '#8ef0c8' : '#ffd9a0',
        size: 0.9 + Math.random() * 1.4,
        kind: 'spore',
      });
    }
  }

  function updateParticles(dt) {
    for (let i = game.particles.length - 1; i >= 0; i -= 1) {
      const p = game.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        game.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'dust') {
        p.vy += 18 * dt;
        p.vx *= 1 - 2.4 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  /** One step of play: move, mine, fit, breathe, let the vein grow, and settle the run's end. */
  function stepPlay(dt, controls) {
    const run = game.run;
    run.time += dt;

    moveBody(game.world, game.body, dt, controls.move, controls.jump);

    const aim = cellFromView(controls.mouse);
    game.aim = aim;

    if (controls.slot === SLOT_LOAM || controls.slot === SLOT_VUG) run.slot = controls.slot;

    const reachable = canReach(game.body, aim.x, aim.y);
    if (controls.dig && reachable && game.world.mineable(aim.x, aim.y)) {
      if (!game.mine || game.mine.x !== aim.x || game.mine.y !== aim.y) game.mine = { x: aim.x, y: aim.y, t: 0 };
      game.mine.t += dt;
      game.hitClock -= dt;
      if (game.hitClock <= 0) {
        game.hitClock = 0.19;
        audio.hit(BLOCKS[game.world.get(aim.x, aim.y)].key);
        burst(aim.x, aim.y, BLOCKS[game.world.get(aim.x, aim.y)].accent, 2, 'dust');
      }
      if (game.mine.t >= game.world.hardness(aim.x, aim.y)) {
        digAt(aim.x, aim.y);
        game.mine = null;
      }
    } else {
      game.mine = null;
    }

    game.placeClock -= dt;
    if (controls.place && game.placeClock <= 0) {
      game.placeClock = placeAt(aim.x, aim.y, run.slot) ? 0.14 : 0.07;
    }

    const centre = centreCell(game.body);
    run.depth = Math.max(0, centre.y - game.world.surfaceAt(centre.x));
    run.sealed = isSealed(game.world, game.body);
    if (run.sealed) {
      run.breath = Math.max(0, run.breath - BREATH.sealedDrain * dt);
      game.alarmClock -= dt;
      if (game.alarmClock <= 0) {
        game.alarmClock = 0.55;
        audio.alarm();
      }
      if (run.breath <= 0) {
        lose('The vein closed over you');
        return;
      }
    } else {
      run.breath = Math.min(BREATH.max, run.breath + BREATH.regen * dt);
    }

    const rate = Math.min(VEIN.localRateMax, VEIN.localRateBase + run.depth * VEIN.localRatePerDepth);
    const spawned = game.world.grow(dt, game.body, game.random, rate);
    run.regrown += spawned.length;
    for (const [sx, sy] of spawned) {
      if (Math.abs(sx - game.camera.x - VIEW.width / TILE / 2) < 16 && Math.abs(sy - game.camera.y - VIEW.height / TILE / 2) < 12) {
        burst(sx, sy, '#8ef0c8', 3, 'spore');
      }
    }
    game.world.tick(dt);

    if (run.embers >= GOAL_EMBERS && nearShrine()) win();
  }

  /** Advance the world in whatever mode it is: play steps, the rest keeps its air moving. */
  function tick(dt, controls) {
    game.time += dt;
    updateParticles(dt);
    if (game.toastTime > 0) game.toastTime -= dt;
    if (game.run.mode === MODE_PLAY) {
      stepPlay(dt, controls);
      updateAmbient(dt, 2.2);
      updateCamera(dt);
    } else {
      updateAmbient(dt, game.run.mode === MODE_TITLE ? 3.4 : 1.2);
    }
  }

  reset();

  return Object.assign(game, {
    reset,
    tick,
    toast,
    digAt,
    placeAt,
    snapCamera,
    cellFromView,
    nearShrine,
    win,
    lose,
    SLOT_LOAM,
    SLOT_VUG,
  });
}
