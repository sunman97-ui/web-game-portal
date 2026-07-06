/**
 * Pure logic module (PLAN.md §2.6): state in → state out.
 * No DOM, no canvas, no timers — unit-testable with zero mocking.
 */

export const COLS = 24;
export const ROWS = 18; // 24×18 keeps the 4:3 aspect of the manifest

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Point {
  x: number;
  y: number;
}

export type Status = 'ready' | 'running' | 'game-over';

export interface SnakeState {
  /** Head first. */
  snake: Point[];
  dir: Dir;
  /** Direction presses buffered between ticks (max 2, reversal-guarded). */
  pendingDirs: Dir[];
  food: Point;
  score: number;
  status: Status;
}

/** Injectable RNG: returns [0, 1). Defaults to Math.random. */
export type Rng = () => number;

const OPPOSITE: Record<Dir, Dir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const DELTA: Record<Dir, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function createState(rng: Rng = Math.random): SnakeState {
  const midY = Math.floor(ROWS / 2);
  const headX = Math.floor(COLS / 3);
  const snake: Point[] = [
    { x: headX, y: midY },
    { x: headX - 1, y: midY },
    { x: headX - 2, y: midY },
  ];
  return {
    snake,
    dir: 'right',
    pendingDirs: [],
    food: spawnFood(snake, rng),
    score: 0,
    status: 'ready',
  };
}

/** Pick a free cell for food. Assumes the board is never full (win = full board, out of scope). */
export function spawnFood(snake: Point[], rng: Rng): Point {
  const occupied = new Set(snake.map((p) => p.x + p.y * COLS));
  const free: number[] = [];
  for (let i = 0; i < COLS * ROWS; i++) if (!occupied.has(i)) free.push(i);
  const cell = free[Math.min(free.length - 1, Math.floor(rng() * free.length))];
  return { x: cell % COLS, y: Math.floor(cell / COLS) };
}

/**
 * Buffer a direction change. Guards against reversing onto yourself: the new
 * direction is checked against the last buffered direction (or the current
 * one), so two quick presses within one tick can't cause a 180° turn.
 * Starts the game when pressed in the 'ready' state.
 */
export function queueDir(state: SnakeState, dir: Dir): SnakeState {
  if (state.status === 'game-over') return state;
  const effective = state.pendingDirs[state.pendingDirs.length - 1] ?? state.dir;
  const status = state.status === 'ready' ? 'running' : state.status;
  if (dir === effective || dir === OPPOSITE[effective]) {
    return state.status === status ? state : { ...state, status };
  }
  if (state.pendingDirs.length >= 2) return { ...state, status };
  return { ...state, status, pendingDirs: [...state.pendingDirs, dir] };
}

/** Advance one fixed-timestep tick. No-op unless running. */
export function step(state: SnakeState, rng: Rng = Math.random): SnakeState {
  if (state.status !== 'running') return state;

  const [nextDir, ...pendingDirs] = state.pendingDirs;
  const dir = nextDir ?? state.dir;
  const head = state.snake[0];
  const d = DELTA[dir];
  const nx = head.x + d.x;
  const ny = head.y + d.y;

  // Wall collision
  if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
    return { ...state, dir, pendingDirs, status: 'game-over' };
  }

  const eats = nx === state.food.x && ny === state.food.y;
  // Tail cell is vacated this tick unless we grow, so exclude it from self-collision.
  const body = eats ? state.snake : state.snake.slice(0, -1);
  if (body.some((p) => p.x === nx && p.y === ny)) {
    return { ...state, dir, pendingDirs, status: 'game-over' };
  }

  const snake = [{ x: nx, y: ny }, ...body];
  return {
    ...state,
    snake,
    dir,
    pendingDirs,
    food: eats ? spawnFood(snake, rng) : state.food,
    score: eats ? state.score + 1 : state.score,
  };
}
