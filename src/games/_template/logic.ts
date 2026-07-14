/**
 * Pure logic module (PLAN.md §2.6): state in → state out.
 * No DOM, no canvas, no timers — unit-testable with zero mocking.
 */

export interface TemplateState {
  x: number;
  y: number;
  vx: number; // px per ms
  vy: number;
  size: number;
  width: number;
  height: number;
  score: number;
}

export function createState(width: number, height: number): TemplateState {
  return { x: 24, y: 24, vx: 0.12, vy: 0.09, size: 48, width, height, score: 0 };
}

/** Advance the square by deltaMs, bouncing off the edges. */
export function tick(state: TemplateState, deltaMs: number): TemplateState {
  let { x, y, vx, vy } = state;
  x += vx * deltaMs;
  y += vy * deltaMs;
  const maxX = state.width - state.size;
  const maxY = state.height - state.size;
  // A box smaller than the sprite has no room to bounce in: pin to 0 and leave
  // the velocity alone, or the sprite would flip direction every tick forever.
  if (maxX <= 0) {
    x = 0;
  } else if (x < 0) {
    x = 0;
    vx = Math.abs(vx);
  } else if (x > maxX) {
    x = maxX;
    vx = -Math.abs(vx);
  }
  if (maxY <= 0) {
    y = 0;
  } else if (y < 0) {
    y = 0;
    vy = Math.abs(vy);
  } else if (y > maxY) {
    y = maxY;
    vy = -Math.abs(vy);
  }
  return { ...state, x, y, vx, vy };
}

export function hitTest(state: TemplateState, px: number, py: number): boolean {
  return (
    px >= state.x && px <= state.x + state.size && py >= state.y && py <= state.y + state.size
  );
}

/** A hit scores a point and speeds the square up slightly. */
export function applyHit(state: TemplateState): TemplateState {
  return { ...state, score: state.score + 1, vx: state.vx * 1.08, vy: state.vy * 1.08 };
}

export function resizeState(state: TemplateState, width: number, height: number): TemplateState {
  return {
    ...state,
    width,
    height,
    x: Math.min(state.x, Math.max(0, width - state.size)),
    y: Math.min(state.y, Math.max(0, height - state.size)),
  };
}
