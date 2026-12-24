// input.js — keyboard and mouse state with edge detection for one-shot
// actions (interact, map, pause). One job: turn devices into intent.

export function createInput(canvas, onFirstInput) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false },
    anyInput: false,
    axis() {
      let x = 0, y = 0;
      if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
      const len = Math.hypot(x, y);
      return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprinting() { return this.keys.has('shift'); },
    wasPressed(key) { return this.pressed.has(key); },
    endFrame() { this.pressed.clear(); this.mouse.clicked = false; },
  };
  const wake = () => { if (!input.anyInput) { input.anyInput = true; onFirstInput?.(); } };
  addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
    if (!input.keys.has(key)) input.pressed.add(key === ' ' ? 'space' : key);
    input.keys.add(key);
    wake();
  });
  addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('pointerdown', () => { input.mouse.down = true; input.mouse.clicked = true; wake(); });
  addEventListener('pointerup', () => { input.mouse.down = false; });
  return input;
}
