/**
 * Pure logic module (PLAN.md §2.6): state in → state out.
 * No DOM, no canvas, no timers. All positions live in a fixed world
 * coordinate space (WORLD_W × WORLD_H, 4:3) — the renderer scales to pixels.
 * Movement is delta-based (units per ms): Breakout is the continuous-RAF
 * stress test of the contract, unlike Snake's fixed timestep.
 */

export const WORLD_W = 400;
export const WORLD_H = 300;

export const PADDLE_W = 64;
export const PADDLE_H = 10;
export const PADDLE_Y = WORLD_H - 18; // top of paddle
export const BALL_R = 5;

export const BRICK_COLS = 10;
export const BRICK_ROWS = 5;
export const BRICK_TOP = 32;
export const BRICK_H = 13;
export const BRICK_GAP = 3;

export const START_LIVES = 3;
/** Base ball speed in world units per ms; each level multiplies it. */
export const BASE_SPEED = 0.2;
export const LEVEL_SPEED_FACTOR = 0.15;
/**
 * Speed ceiling (world units per ms). At MAX_SUBSTEP_MS the ball travels at
 * most half the paddle's ~20-unit capture window, so it can never tunnel
 * through the paddle or a brick. Reached around level 36.
 */
export const MAX_SPEED = 1.25;
/** Max deflection angle off the paddle, radians from vertical. */
const MAX_BOUNCE_ANGLE = Math.PI / 3;
/** Sub-step ceiling (ms) so a large clamped delta can't tunnel through bricks. */
const MAX_SUBSTEP_MS = 8;

export type Status = 'ready' | 'running' | 'game-over';

export interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  alive: boolean;
  points: number;
}

export interface BreakoutState {
  paddleX: number; // center
  ballX: number;
  ballY: number;
  ballVX: number; // units per ms
  ballVY: number;
  /** True while the ball rides the paddle awaiting launch. */
  attached: boolean;
  bricks: Brick[];
  lives: number;
  score: number;
  level: number;
  status: Status;
}

export function buildBricks(level: number): Brick[] {
  const bricks: Brick[] = [];
  const w = (WORLD_W - BRICK_GAP * (BRICK_COLS + 1)) / BRICK_COLS;
  for (let row = 0; row < BRICK_ROWS; row++) {
    for (let col = 0; col < BRICK_COLS; col++) {
      bricks.push({
        x: BRICK_GAP + col * (w + BRICK_GAP),
        y: BRICK_TOP + row * (BRICK_H + BRICK_GAP),
        w,
        h: BRICK_H,
        row,
        alive: true,
        // Top rows are worth more; deeper levels are worth more.
        points: (BRICK_ROWS - row) * level,
      });
    }
  }
  return bricks;
}

export function ballSpeed(level: number): number {
  return Math.min(MAX_SPEED, BASE_SPEED * (1 + LEVEL_SPEED_FACTOR * (level - 1)));
}

export function createState(): BreakoutState {
  return {
    paddleX: WORLD_W / 2,
    ballX: WORLD_W / 2,
    ballY: PADDLE_Y - BALL_R,
    ballVX: 0,
    ballVY: 0,
    attached: true,
    bricks: buildBricks(1),
    lives: START_LIVES,
    score: 0,
    level: 1,
    status: 'ready',
  };
}

/** Move the paddle center to x (clamped). The attached ball rides along. */
export function movePaddle(state: BreakoutState, x: number): BreakoutState {
  const half = PADDLE_W / 2;
  const paddleX = Math.min(WORLD_W - half, Math.max(half, x));
  return state.attached
    ? { ...state, paddleX, ballX: paddleX, ballY: PADDLE_Y - BALL_R }
    : { ...state, paddleX };
}

/** Launch the attached ball. Starts the game from 'ready'. */
export function launch(state: BreakoutState): BreakoutState {
  if (!state.attached || state.status === 'game-over') return state;
  const speed = ballSpeed(state.level);
  // Slight fixed tilt so a dead-vertical infinite bounce can't happen at launch.
  const angle = Math.PI / 12;
  return {
    ...state,
    attached: false,
    status: 'running',
    ballVX: speed * Math.sin(angle),
    ballVY: -speed * Math.cos(angle),
  };
}

/** Advance by deltaMs (already clamped by the caller). */
export function tick(state: BreakoutState, deltaMs: number): BreakoutState {
  if (state.status !== 'running' || state.attached) return state;
  let s = state;
  let remaining = deltaMs;
  while (remaining > 0 && s.status === 'running' && !s.attached) {
    const dt = Math.min(remaining, MAX_SUBSTEP_MS);
    remaining -= dt;
    s = substep(s, dt);
  }
  return s;
}

function substep(state: BreakoutState, dt: number): BreakoutState {
  let { ballX, ballY, ballVX, ballVY, score } = state;
  let bricks = state.bricks;

  ballX += ballVX * dt;
  ballY += ballVY * dt;

  // Side + top walls
  if (ballX < BALL_R) {
    ballX = BALL_R;
    ballVX = Math.abs(ballVX);
  } else if (ballX > WORLD_W - BALL_R) {
    ballX = WORLD_W - BALL_R;
    ballVX = -Math.abs(ballVX);
  }
  if (ballY < BALL_R) {
    ballY = BALL_R;
    ballVY = Math.abs(ballVY);
  }

  // Paddle (only when falling)
  const half = PADDLE_W / 2;
  if (
    ballVY > 0 &&
    ballY + BALL_R >= PADDLE_Y &&
    ballY - BALL_R <= PADDLE_Y + PADDLE_H &&
    ballX >= state.paddleX - half - BALL_R &&
    ballX <= state.paddleX + half + BALL_R
  ) {
    // Deflection angle depends on where the ball hits the paddle.
    const offset = Math.max(-1, Math.min(1, (ballX - state.paddleX) / half));
    const angle = offset * MAX_BOUNCE_ANGLE;
    const speed = Math.hypot(ballVX, ballVY);
    ballVX = speed * Math.sin(angle);
    ballVY = -speed * Math.cos(angle);
    ballY = PADDLE_Y - BALL_R;
  }

  // Bricks — at most one per substep; bounce off the shallower penetration axis.
  const hitIndex = bricks.findIndex(
    (b) =>
      b.alive &&
      ballX + BALL_R > b.x &&
      ballX - BALL_R < b.x + b.w &&
      ballY + BALL_R > b.y &&
      ballY - BALL_R < b.y + b.h,
  );
  if (hitIndex !== -1) {
    const b = bricks[hitIndex];
    bricks = bricks.map((br, i) => (i === hitIndex ? { ...br, alive: false } : br));
    score += b.points;
    const overlapX = Math.min(ballX + BALL_R - b.x, b.x + b.w - (ballX - BALL_R));
    const overlapY = Math.min(ballY + BALL_R - b.y, b.y + b.h - (ballY - BALL_R));
    if (overlapX < overlapY) {
      ballVX = ballX < b.x + b.w / 2 ? -Math.abs(ballVX) : Math.abs(ballVX);
    } else {
      ballVY = ballY < b.y + b.h / 2 ? -Math.abs(ballVY) : Math.abs(ballVY);
    }
  }

  // Level cleared → rebuild, re-attach, speed up on next launch.
  if (!bricks.some((b) => b.alive)) {
    const level = state.level + 1;
    return {
      ...state,
      score,
      level,
      bricks: buildBricks(level),
      attached: true,
      ballX: state.paddleX,
      ballY: PADDLE_Y - BALL_R,
      ballVX: 0,
      ballVY: 0,
    };
  }

  // Floor → lose a life (re-attach) or game over.
  if (ballY - BALL_R > WORLD_H) {
    const lives = state.lives - 1;
    if (lives <= 0) {
      return { ...state, bricks, score, lives: 0, status: 'game-over' };
    }
    return {
      ...state,
      bricks,
      score,
      lives,
      attached: true,
      ballX: state.paddleX,
      ballY: PADDLE_Y - BALL_R,
      ballVX: 0,
      ballVY: 0,
    };
  }

  return { ...state, ballX, ballY, ballVX, ballVY, score, bricks };
}
