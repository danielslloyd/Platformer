// Keyboard input with edge detection (pressed = this frame only).

const down = new Set();
const pressed = new Set();

const MAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyZ: 'jump',
  KeyX: 'action', KeyE: 'interact', Enter: 'interact',
  KeyC: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
  Escape: 'menu',
};

export function initInput() {
  addEventListener('keydown', e => {
    const k = MAP[e.code];
    if (!k) return;
    if (!down.has(k)) pressed.add(k);
    down.add(k);
    if (['jump', 'up', 'down', 'action', 'dash'].includes(k)) e.preventDefault();
  });
  addEventListener('keyup', e => { const k = MAP[e.code]; if (k) down.delete(k); });
  addEventListener('blur', () => down.clear());
}

export const input = {
  held: k => down.has(k),
  hit: k => pressed.has(k),
  endFrame: () => pressed.clear(),
};
