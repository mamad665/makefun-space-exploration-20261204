// Helm controls: keyboard thrust/turn/retro, mouse course plotting, panel
// shortcuts. Input only records intent; main.js turns intent into motion.
export function makeInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    controls: { turn: 0, thrust: false, brake: false },
    pressed: new Set(),   // edge-triggered keys consumed by main each frame
    click: null,          // {x, y} in canvas pixels, consumed by main
  };

  function refreshControls() {
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    input.controls.turn = (right ? 1 : 0) - (left ? 1 : 0);
    input.controls.thrust = keys.has('w') || keys.has('arrowup');
    input.controls.brake = keys.has('s') || keys.has('arrowdown');
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!keys.has(key)) input.pressed.add(key);
    keys.add(key);
    refreshControls();
    hooks.onAnyInput();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
    refreshControls();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    refreshControls();
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    hooks.onAnyInput();
  });

  return input;
}

/** World position of a canvas click, given the camera and viewport. */
export function clickToWorld(click, camera, view) {
  return {
    x: click.x + camera.x - view.w / 2,
    y: click.y + camera.y - view.h / 2,
  };
}

/** The body a click lands on (generous radius so plotting feels kind). */
export function pickBody(state, worldPos) {
  let best = null;
  let bestD = Infinity;
  for (const body of state.galaxy.bodies) {
    const d = Math.hypot(body.x - worldPos.x, body.y - worldPos.y);
    if (d < body.radius + 46 && d < bestD) {
      best = body;
      bestD = d;
    }
  }
  return best;
}
