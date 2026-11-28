// Boot and the one loop: input is read every frame, the game advances in fixed 1/60 s steps and the
// renderer paints what is there. Title, play, paused, won and lost screens, and the best descent kept
// in local storage.
//
// ?seed=N heals the same vein. ?shot=start|play|build|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
window.__hushvein = game;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(seconds) {
  try {
    window.localStorage.setItem(BEST_KEY, String(Math.floor(seconds)));
  } catch {
    // Storage can be off: the best descent then lasts this visit only.
  }
}

function runShot(name) {
  const best = stageShot(name, game);
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2 };
  let painted = 0;
  function paint() {
    renderer.draw(game, mouse, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function finish() {
    if (game.run.mode === MODE_WON && (best === 0 || game.run.time < best)) {
      best = Math.floor(game.run.time);
      writeBest(game.run.time);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const mode = game.run.mode;
    if (actions & ACTION_MUTE) {
      const muted = game.audio.toggleMute();
      game.toast(muted ? 'Sound off' : 'Sound on', 1.6);
    }
    if (actions & ACTION_CONFIRM) game.audio.unlock();
    if (actions & ACTION_RESTART) {
      game.reset();
      game.run.mode = MODE_PLAY;
    } else if (actions & ACTION_CONFIRM && (mode === MODE_TITLE || mode === MODE_WON || mode === MODE_LOST)) {
      game.reset();
      game.run.mode = MODE_PLAY;
      game.toast('Find the embers. Fit blocks where you dig.', 3.6);
    } else if (actions & ACTION_PAUSE && mode === MODE_PLAY) {
      game.run.mode = MODE_PAUSED;
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && mode === MODE_PAUSED) {
      game.run.mode = MODE_PLAY;
    }

    while (accumulator >= STEP) {
      const clicks = input.takeClicks();
      const before = game.run.mode;
      game.tick(STEP, {
        move: input.move(),
        jump: input.jump(),
        slot: input.takeSlot(),
        dig: clicks.dig,
        place: clicks.place,
        mouse: input.mouse,
      });
      const now = game.run.mode;
      if (before === MODE_PLAY && now !== MODE_PLAY && now !== MODE_PAUSED) finish();
      accumulator -= STEP;
    }
    renderer.draw(game, input.mouse, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
