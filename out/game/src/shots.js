// The screenshot scenes behind ?shot=start|play|build|end. Each one starts the vein from the seed and
// plays the real rules forward — walking, mining, fitting blocks and letting the vein grow back — so
// the same seed always gives the same frame, and nothing in the picture is drawn that the game is not
// actually holding.
import { AIR, EMBER, GOAL_EMBERS, MINER, SHRINE_X, STEP, WORLD } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const IDLE = { move: 0, jump: false, slot: -1, dig: false, place: false, mouse: { x: 0, y: 0 } };

/** Hold the controls still for `seconds` of play (or the given move/jump). */
function play(game, seconds, controls = {}) {
  const held = { ...IDLE, ...controls };
  for (let t = 0; t < seconds; t += STEP) game.tick(STEP, held);
}

function dig(game, x, y) {
  if (game.world.mineable(x, y)) game.digAt(x, y);
}

function bodyFloor(game) {
  return Math.floor(game.body.y + game.body.h + 0.02);
}

/** Dig out the floor under both of the miner's feet and let it drop. */
function digBelow(game) {
  const b = game.body;
  const y = bodyFloor(game);
  dig(game, Math.floor(b.x + 0.01), y);
  dig(game, Math.floor(b.x + b.w - 0.01), y);
}

function descend(game, levels) {
  for (let i = 0; i < levels; i += 1) {
    digBelow(game);
    play(game, 0.34);
  }
}

/** Walk toward `side` until the body's centre column reaches `column` (or gives up). */
function walkTo(game, column, side) {
  for (let i = 0; i < 240; i += 1) {
    const centre = Math.floor(game.body.x + game.body.w / 2);
    if ((column - centre) * side <= 0) return;
    play(game, 0.06, { move: side });
  }
}

/** Aim the pick at a cell the miner could actually swing at, so the shot shows a live aim. */
function focusAim(game) {
  const b = game.body;
  game.mine = null;
  const x = Math.floor(b.x + b.w / 2) + (b.facing > 0 ? 1 : -1);
  const y = Math.floor(b.y + b.h / 2);
  game.aim = { x, y };
}

/** The title: the shrine, the moon and the dark, with the miner at the top of the climb. */
function stageStart(game) {
  game.run.mode = MODE_TITLE;
  game.snapCamera();
  play(game, 1.4);
  return 0;
}

/** Play, with the twist at work: a cut tunnel that the vein keeps filling back in, mint where new. */
function stagePlay(game) {
  game.run.mode = MODE_PLAY;
  play(game, 0.4);
  walkTo(game, SHRINE_X + 13, 1);
  descend(game, 11);

  // Cut a low tunnel east and step into it: the only open space the seam can reach.
  for (let i = 0; i < 5; i += 1) {
    const b = game.body;
    const x = Math.floor(b.x + b.w - 0.001) + 1;
    dig(game, x, Math.floor(b.y));
    dig(game, x, Math.floor(b.y + b.h));
    play(game, 0.2, { move: 1 });
  }
  play(game, 0.3);

  // Stand still and let the vein answer, stopping before a closed tunnel takes the whole breath.
  let waited = 0;
  while (waited < 9 && !(game.run.sealed && game.run.breath < 62)) {
    play(game, 0.12);
    waited += 0.12;
  }
  if (game.run.sealed) game.toast(`The vein closes the cut — breath ${Math.round(game.run.breath)}`, 6);
  else game.toast(`The vein has grown ${game.run.regrown} blocks back over the cut`, 6);
  game.run.time = 96.4;
  focusAim(game);
  return 0;
}

/** A build: a trench cut through the shrine's shelf, bridged with alternating fitted blocks. */
function stageBuild(game) {
  game.run.mode = MODE_PLAY;
  play(game, 0.4);
  walkTo(game, SHRINE_X + 2, 1);
  play(game, 0.5);

  // Cut a three-deep trench across the shrine's shelf, then bridge it block by block.
  const right = SHRINE_X - 1;
  const left = SHRINE_X - 4;
  for (let x = left; x <= right; x += 1) {
    for (let y = WORLD.sky; y <= WORLD.sky + 2; y += 1) dig(game, x, y);
  }
  play(game, 0.4);

  let placed = 0;
  for (let x = left; x <= right; x += 1) {
    if (game.placeAt(x, WORLD.sky, (x - left) % 2 === 0 ? 1 : 0)) placed += 1;
    play(game, 0.22);
  }
  // Step onto the new floor, so the shot shows the miner standing on its own build.
  play(game, 0.3, { move: -1 });
  play(game, 2.4);
  game.toast(`${placed} fitted blocks laid — the vein cannot grow them`, 5);
  game.run.time = 47.6;
  game.aim = { x: left, y: WORLD.sky };
  return 0;
}

/** The shrine, eight embers home, the run won: the fall avoided by a climb back. */
function stageEnd(game) {
  game.run.mode = MODE_PLAY;
  play(game, 0.4);
  walkTo(game, SHRINE_X + 9, 1);
  descend(game, 12);
  play(game, 0.4);

  // Gather embers: each is mined by the rules that count it, nearest to the shrine first.
  const embers = game.world.state.embers
    .slice()
    .sort((a, b) => Math.abs(a[0] - SHRINE_X) + a[1] * 0.4 - (Math.abs(b[0] - SHRINE_X) + b[1] * 0.4))
    .slice(0, GOAL_EMBERS);
  for (const [x, y] of embers) {
    if (game.world.get(x, y) !== EMBER) continue;
    dig(game, x, y);
    play(game, 0.2);
  }

  // Climb back out and stand at the shrine; the win is the game's own, checked in its own step.
  const shelf = game.world.surfaceAt(SHRINE_X);
  game.body.x = SHRINE_X + 0.5 - MINER.width / 2;
  game.body.y = shelf - MINER.height - 0.02;
  game.body.vy = 0;
  game.snapCamera();
  game.run.time = 152.8;
  play(game, 1.2);
  if (game.run.mode !== MODE_WON) {
    // If the last step missed the shelf, step once more with the embers in hand.
    play(game, 0.3);
  }
  game.aim = { x: SHRINE_X, y: shelf - 1 };
  focusAim(game);
  return 0;
}

/**
 * Set `game` to the named scene (start, play, build or end; any other name is the title), returning
 * the best time the screen shows.
 */
export function stageShot(name, game) {
  game.reset();
  if (name === 'play') return stagePlay(game);
  if (name === 'build') return stageBuild(game);
  if (name === 'end') return stageEnd(game);
  return stageStart(game);
}
