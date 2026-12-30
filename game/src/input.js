// Mouse and keyboard state. The game reads this each frame; events only
// record, they never mutate game state directly.
export const input = {
  mouseX: 0, mouseY: 0, mouseDown: false, mousePressed: false, mouseReleased: false,
  keys: new Set(), pressed: new Set(),
};

export function attachInput(canvas) {
  const rect = () => canvas.getBoundingClientRect();
  canvas.addEventListener('mousemove', (e) => {
    const r = rect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = rect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
    input.mouseDown = true; input.mousePressed = true;
  });
  window.addEventListener('mouseup', () => {
    if (input.mouseDown) input.mouseReleased = true;
    input.mouseDown = false;
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!input.keys.has(k)) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
export function endFrame() {
  input.mousePressed = false;
  input.mouseReleased = false;
  input.pressed.clear();
}
export function held(...keys) { return keys.some((k) => input.keys.has(k)); }
export function tapped(...keys) { return keys.some((k) => input.pressed.has(k)); }
