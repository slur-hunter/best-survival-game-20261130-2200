// Keyboard + mouse state, kept as one small object the game loop polls each frame.
// Clicks are queued so a fast click is never lost between frames.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false },
    clicks: [], // {x, y} in canvas pixels, consumed by the game loop
    pressed: new Set(), // keys pressed since last frame, consumed by the game loop
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.key.toLowerCase());
    input.keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    input.clicks.push(p);
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  input.endFrame = () => {
    input.clicks.length = 0;
    input.pressed.clear();
  };
  return input;
}

/** True while any of the given keys is held. */
export function keyDown(input, ...names) {
  return names.some((n) => input.keys.has(n));
}

/** True if the key was pressed since the last frame. */
export function keyPressed(input, ...names) {
  return names.some((n) => input.pressed.has(n));
}
