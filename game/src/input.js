// Keyboard and mouse input. The stick is the arrow keys or the mouse
// (wherever the pointer sits relative to the screen centre); the throttle
// is W/S or the mouse wheel and stays where it is left, like a real lever.
// Discrete presses (Enter, C, P, R, Space) and clicks are queued for the
// game loop to consume once.

import { clamp } from './random.js';

/** Create the input tracker bound to the canvas and window. */
export function createInput(canvas) {
  const held = new Set();
  const presses = [];
  let clicks = 0;
  let mouseX = 0.5;
  let mouseY = 0.5;
  let mouseSeenAt = -Infinity;
  let wheelDelta = 0;

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) presses.push(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / rect.width;
    mouseY = (event.clientY - rect.top) / rect.height;
    mouseSeenAt = performance.now();
  });
  canvas.addEventListener('mousedown', () => { clicks += 1; });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheelDelta += event.deltaY < 0 ? 0.07 : -0.07;
  }, { passive: false });

  return {
    /** Continuous controls for one step: pitch/roll in [-1, 1], throttle delta. */
    pollControls(dt, now) {
      let pitch = 0;
      let roll = 0;
      if (held.has('ArrowUp')) pitch += 1;
      if (held.has('ArrowDown')) pitch -= 1;
      if (held.has('ArrowRight')) roll += 1;
      if (held.has('ArrowLeft')) roll -= 1;
      if (pitch === 0 && roll === 0 && now - mouseSeenAt < 6000) {
        pitch = clamp(-(mouseY - 0.52) * 2.6, -1, 1);
        roll = clamp((mouseX - 0.5) * 2.6, -1, 1);
        if (Math.abs(pitch) < 0.06) pitch = 0;
        if (Math.abs(roll) < 0.06) roll = 0;
      }
      let throttleDelta = wheelDelta;
      wheelDelta = 0;
      if (held.has('KeyW')) throttleDelta += 0.55 * dt;
      if (held.has('KeyS')) throttleDelta -= 0.55 * dt;
      return { pitchInput: pitch, rollInput: roll, throttleDelta };
    },
    /** Discrete key presses since the last call, oldest first. */
    takePresses() {
      return presses.splice(0, presses.length);
    },
    /** Clicks since the last call. */
    takeClicks() {
      const count = clicks;
      clicks = 0;
      return count;
    },
  };
}
