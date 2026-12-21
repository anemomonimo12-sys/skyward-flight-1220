// Keyboard + mouse stick. Arrow keys / WASD fly, W/S work the throttle,
// the mouse acts as a stick while it moves, X drops cargo, C swaps camera.
export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, activeUntil: 0 };
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) hooks.onKey(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / innerWidth - 0.5) * 2;
    mouse.y = (e.clientY / innerHeight - 0.5) * 2;
    mouse.activeUntil = performance.now() + 2600;
  });
  canvas.addEventListener('pointerdown', () => hooks.onKey('Click'));
  return {
    /** Current stick: pitch pull +1, roll right +1, throttle delta, brake. */
    stick() {
      let pitch = 0, roll = 0;
      if (keys.has('ArrowUp')) pitch -= 1;
      if (keys.has('ArrowDown')) pitch += 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (performance.now() < mouse.activeUntil && pitch === 0 && roll === 0) {
        pitch = clamp(mouse.y * 1.5, -1, 1);
        roll = clamp(mouse.x * 1.5, -1, 1);
      }
      return {
        pitch, roll,
        throttleDelta: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
        brake: keys.has('Space'),
      };
    },
  };
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
