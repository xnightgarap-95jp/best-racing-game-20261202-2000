// Keyboard and mouse: arrows or WASD to drive, Space to brake, P to pause,
// M to mute, Enter or a click to confirm. The mouse also steers while it is
// held down — the car aims at the pointer's side of the screen.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseDown = false;
  let mouseX = 0;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === 'Enter' || event.key === ' ') actions |= ACTION_CONFIRM;
    if (event.key.toLowerCase() === 'p') actions |= ACTION_PAUSE;
    if (event.key.toLowerCase() === 'r') actions |= ACTION_RESTART;
    if (event.key.toLowerCase() === 'm') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function onMouseDown(event) {
    mouseDown = true;
    mouseX = event.clientX;
    actions |= ACTION_CONFIRM;
  }

  function onMouseUp() {
    mouseDown = false;
  }

  function onMouseMove(event) {
    mouseX = event.clientX;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);

  /** The driving input for this frame: throttle, brake and steer, each -1..1. */
  function drive() {
    const up = keys.has('w') || keys.has('arrowup');
    const down = keys.has('s') || keys.has('arrowdown');
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (mouseDown && steer === 0) {
      const rect = canvas.getBoundingClientRect();
      const rel = (mouseX - rect.left) / rect.width - 0.5;
      if (Math.abs(rel) > 0.08) steer = Math.max(-1, Math.min(1, rel * 2.4));
    }
    return {
      throttle: up ? 1 : 0,
      brake: down || keys.has(' ') ? 1 : 0,
      steer,
    };
  }

  /** The one-shot actions since the last call, then cleared. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { drive, takeActions };
}
