// Keyboard and mouse, read once a frame: the keys held, the one-shot edges that matter (jump, the
// start/confirm press, pause, restart, sound, the two fitted-block slots) and the pointer in
// drawing-surface pixels, whatever size the window has been scaled to.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const BLOCKED = new Set([
  'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyW', 'ArrowUp', 'KeyS', 'ArrowDown',
  'Space', 'KeyP', 'Escape', 'KeyR', 'KeyM', 'Digit1', 'Digit2',
]);

export function createInput(canvas) {
  const held = new Set();
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2 };
  let actions = 0;
  let jumpQueued = false;
  let slotQueued = -1;

  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW.width / Math.max(1, rect.width);
    const scaleY = VIEW.height / Math.max(1, rect.height);
    mouse.x = Math.min(VIEW.width, Math.max(0, (event.clientX - rect.left) * scaleX));
    mouse.y = Math.min(VIEW.height, Math.max(0, (event.clientY - rect.top) * scaleY));
  }

  window.addEventListener('keydown', (event) => {
    if (BLOCKED.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyW' || event.code === 'ArrowUp') {
      jumpQueued = true;
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    } else if (event.code === 'Digit1') {
      slotQueued = 0;
    } else if (event.code === 'Digit2') {
      slotQueued = 1;
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('pointerdown', (event) => {
    aim(event);
    if (event.button === 0) {
      held.add('PointerLeft');
      actions |= ACTION_CONFIRM;
    } else if (event.button === 2) {
      held.add('PointerRight');
    }
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) held.delete('PointerLeft');
    if (event.button === 2) held.delete('PointerRight');
  });
  canvas.addEventListener('pointerleave', () => {
    held.delete('PointerLeft');
    held.delete('PointerRight');
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** The mouse buttons held this frame: mining and fitting. */
  function takeClicks() {
    return { dig: held.has('PointerLeft'), place: held.has('PointerRight') };
  }

  return {
    mouse,
    /** The actions pressed since the last call (edges only). */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    takeClicks,
    /** Left/right held: -1, 0 or 1. */
    move() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The jump press since the last call, once. */
    jump() {
      const out = jumpQueued;
      jumpQueued = false;
      return out;
    },
    /** The slot chosen since the last call, or -1. */
    takeSlot() {
      const out = slotQueued;
      slotQueued = -1;
      return out;
    },
  };
}
