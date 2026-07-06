import { describe, expect, it } from 'vitest';

import {
  COLS,
  ROWS,
  createState,
  queueDir,
  spawnFood,
  step,
  type Rng,
  type SnakeState,
} from '../src/games/snake/logic';

/** RNG that always picks the first free cell — deterministic food placement. */
const firstFree: Rng = () => 0;

function running(rng: Rng = firstFree): SnakeState {
  return { ...createState(rng), status: 'running' };
}

describe('snake logic', () => {
  it('creates a 3-long snake heading right, ready, with food on a free cell', () => {
    const s = createState(firstFree);
    expect(s.snake).toHaveLength(3);
    expect(s.dir).toBe('right');
    expect(s.status).toBe('ready');
    expect(s.score).toBe(0);
    expect(s.snake.some((p) => p.x === s.food.x && p.y === s.food.y)).toBe(false);
  });

  it('step is a no-op unless running', () => {
    const s = createState(firstFree);
    expect(step(s, firstFree)).toBe(s);
  });

  it('queueDir starts the game from ready', () => {
    const s = queueDir(createState(firstFree), 'up');
    expect(s.status).toBe('running');
  });

  it('moves one cell per step and vacates the tail', () => {
    const s0 = running();
    const s1 = step(s0, firstFree);
    expect(s1.snake[0]).toEqual({ x: s0.snake[0].x + 1, y: s0.snake[0].y });
    expect(s1.snake).toHaveLength(3);
    expect(s1.snake).not.toContainEqual(s0.snake[2]);
  });

  it('ignores a 180° reversal', () => {
    const s = queueDir(running(), 'left'); // current dir is right
    expect(s.pendingDirs).toEqual([]);
  });

  it('blocks a two-press reversal within one tick (up then down)', () => {
    let s = running();
    s = queueDir(s, 'up');
    s = queueDir(s, 'down'); // reverses the buffered 'up' → rejected
    expect(s.pendingDirs).toEqual(['up']);
  });

  it('buffers at most two direction changes', () => {
    let s = running();
    s = queueDir(s, 'up');
    s = queueDir(s, 'right');
    s = queueDir(s, 'down');
    expect(s.pendingDirs).toEqual(['up', 'right']);
  });

  it('grows and scores on eating, and respawns food off the snake', () => {
    const s0 = running();
    const head = s0.snake[0];
    const fed: SnakeState = { ...s0, food: { x: head.x + 1, y: head.y } };
    const s1 = step(fed, firstFree);
    expect(s1.score).toBe(1);
    expect(s1.snake).toHaveLength(4);
    expect(s1.snake.some((p) => p.x === s1.food.x && p.y === s1.food.y)).toBe(false);
  });

  it('dies on the right wall', () => {
    let s = running();
    for (let i = 0; i < COLS + 1 && s.status === 'running'; i++) s = step(s, firstFree);
    expect(s.status).toBe('game-over');
    // Head never leaves the board
    expect(s.snake[0].x).toBeLessThan(COLS);
  });

  it('dies on all four walls', () => {
    for (const dir of ['up', 'down', 'left', 'right'] as const) {
      let s = running();
      s = dir === 'left' ? queueDir(queueDir(s, 'up'), 'left') : queueDir(s, dir);
      for (let i = 0; i < (COLS + ROWS) * 2 && s.status === 'running'; i++) s = step(s, firstFree);
      expect(s.status).toBe('game-over');
    }
  });

  it('dies when biting its own body', () => {
    // Grow to length 5, then turn in a tight loop: up, left, down → hits body.
    let s = running();
    // Feed twice by placing food directly ahead.
    for (let i = 0; i < 2; i++) {
      const head = s.snake[0];
      s = step({ ...s, food: { x: head.x + 1, y: head.y } }, firstFree);
    }
    expect(s.snake).toHaveLength(5);
    s = step(queueDir(s, 'up'), firstFree);
    s = step(queueDir(s, 'left'), firstFree);
    s = step(queueDir(s, 'down'), firstFree);
    expect(s.status).toBe('game-over');
  });

  it('does not die moving into the cell its tail just vacated', () => {
    // Length 4 in a 2×2 loop: head chases the tail cell, which vacates each tick.
    const square: SnakeState = {
      snake: [
        { x: 5, y: 5 },
        { x: 6, y: 5 },
        { x: 6, y: 6 },
        { x: 5, y: 6 }, // tail — vacates (5,6) this tick as the head moves into it
      ],
      dir: 'down',
      pendingDirs: [],
      food: { x: 0, y: 0 },
      score: 0,
      status: 'running',
    };
    const s1 = step(square, firstFree);
    expect(s1.status).toBe('running');
    expect(s1.snake[0]).toEqual({ x: 5, y: 6 });
  });

  it('queueDir is a no-op after game over', () => {
    const dead: SnakeState = { ...running(), status: 'game-over' };
    expect(queueDir(dead, 'up')).toBe(dead);
  });

  it('spawnFood never lands on the snake', () => {
    const snake = createState(firstFree).snake;
    for (const r of [0, 0.25, 0.5, 0.75, 0.999999]) {
      const f = spawnFood(snake, () => r);
      expect(snake.some((p) => p.x === f.x && p.y === f.y)).toBe(false);
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThan(COLS);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThan(ROWS);
    }
  });
});
