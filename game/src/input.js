// Starfall Harvest — keyboard and mouse input.
// The game reads this every frame; it never talks to the DOM event system
// directly. Mouse movement steers the sailor, arrow keys (or A/D) do the same,
// and the action keys are edge-triggered (they fire once per press).

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const input = {
    mouseX: null, // the mouse's x in canvas pixels, or null when untouched
    mouseDown: false,
    // True while the key is held down.
    isHeld(code) {
      return held.has(code);
    },
    // True only on the frame the key went down.
    wasPressed(code) {
      return pressed.has(code);
    },
    // Steering: -1 (left), 0, or +1 (right), from keys or mouse.
    steer() {
      let dir = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) dir -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) dir += 1;
      return dir;
    },
    // Call at the end of each frame so edge triggers last exactly one frame.
    endFrame() {
      pressed.clear();
    },
  };

  const onKeyDown = (event) => {
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    if (
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight' ||
      event.code === 'Space'
    ) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event) => {
    held.delete(event.code);
  };
  const onMouseMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    input.mouseX = (event.clientX - rect.left) * scale;
  };
  const onMouseDown = (event) => {
    input.mouseDown = true;
    pressed.add('Mouse');
    onMouseMove(event);
  };
  const onMouseUp = () => {
    input.mouseDown = false;
  };
  const onBlur = () => {
    held.clear();
    input.mouseDown = false;
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return input;
}
