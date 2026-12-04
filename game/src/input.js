// Keyboard and pointer input. Held keys give a thrust direction and a survey hold; one-shot
// presses (launch, scan, pause, mute) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. A click is reported once,
// with its position, so the game can set a waypoint on a planet.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['Space']);
const MUTE = new Set(['KeyM']);
const SURVEY = new Set(['KeyE']);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, survey: false };
  let actions = 0;
  let click = null;

  function mark(code, on) {
    if (UP.has(code)) held.up = on;
    else if (DOWN.has(code)) held.down = on;
    else if (LEFT.has(code)) held.left = on;
    else if (RIGHT.has(code)) held.right = on;
    else if (SURVEY.has(code)) held.survey = on;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code) || SURVEY.has(event.code)) {
      mark(event.code, true);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (SCAN.has(event.code)) actions |= ACTION_SCAN;
    else if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => mark(event.code, false));
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    held.survey = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The thrust direction from held keys, as {x, y} with each component -1, 0 or 1. */
    thrust() {
      return { x: (held.right ? 1 : 0) - (held.left ? 1 : 0), y: (held.down ? 1 : 0) - (held.up ? 1 : 0) };
    },
    /** Whether the survey key is held down right now. */
    surveying() {
      return held.survey;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click's position in canvas pixels, once, then null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
