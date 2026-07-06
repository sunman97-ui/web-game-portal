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
  if (x < 0) {
    x = 0;
    vx = -vx;
  } else if (x + state.size > state.width) {
    x = Math.max(0, state.width - state.size);
    vx = -vx;
  }
  if (y < 0) {
    y = 0;
    vy = -vy;
  } else if (y + state.size > state.height) {
    y = Math.max(0, state.height - state.size);
    vy = -vy;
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
