import { describe, expect, it } from 'vitest';

import {
  BALL_R,
  BASE_SPEED,
  BRICK_COLS,
  BRICK_ROWS,
  MAX_SPEED,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  START_LIVES,
  WORLD_H,
  WORLD_W,
  ballSpeed,
  buildBricks,
  createState,
  launch,
  movePaddle,
  tick,
  type BreakoutState,
} from '../src/games/breakout/logic';

function launched(): BreakoutState {
  return launch(createState());
}

describe('breakout logic', () => {
  it('creates a ready state: ball attached, full brick wall, 3 lives', () => {
    const s = createState();
    expect(s.status).toBe('ready');
    expect(s.attached).toBe(true);
    expect(s.bricks).toHaveLength(BRICK_COLS * BRICK_ROWS);
    expect(s.bricks.every((b) => b.alive)).toBe(true);
    expect(s.lives).toBe(START_LIVES);
  });

  it('movePaddle clamps to the world and carries the attached ball', () => {
    let s = movePaddle(createState(), -100);
    expect(s.paddleX).toBe(PADDLE_W / 2);
    expect(s.ballX).toBe(s.paddleX);
    s = movePaddle(s, WORLD_W + 100);
    expect(s.paddleX).toBe(WORLD_W - PADDLE_W / 2);
  });

  it('launch detaches the ball, sets speed for the level, starts running', () => {
    const s = launched();
    expect(s.attached).toBe(false);
    expect(s.status).toBe('running');
    expect(Math.hypot(s.ballVX, s.ballVY)).toBeCloseTo(ballSpeed(1), 6);
    expect(s.ballVY).toBeLessThan(0);
  });

  it('tick is a no-op when attached or not running', () => {
    const s = createState();
    expect(tick(s, 16)).toBe(s);
  });

  it('is delta-independent: two 8ms ticks equal one 16ms tick', () => {
    const s = launched();
    const a = tick(tick(s, 8), 8);
    const b = tick(s, 16);
    expect(a.ballX).toBeCloseTo(b.ballX, 9);
    expect(a.ballY).toBeCloseTo(b.ballY, 9);
  });

  it('bounces off side walls', () => {
    const s: BreakoutState = {
      ...launched(),
      ballX: BALL_R + 0.1,
      ballY: WORLD_H / 2,
      ballVX: -0.2,
      ballVY: 0.01,
    };
    const s1 = tick(s, 8);
    expect(s1.ballVX).toBeGreaterThan(0);
    expect(s1.ballX).toBeGreaterThanOrEqual(BALL_R);
  });

  it('paddle bounce angle follows the hit offset (left half → leftward)', () => {
    const base = launched();
    const mk = (ballX: number): BreakoutState => ({
      ...base,
      paddleX: WORLD_W / 2,
      ballX,
      ballY: PADDLE_Y - BALL_R - 0.5,
      ballVX: 0,
      ballVY: 0.2,
    });
    const leftHit = tick(mk(WORLD_W / 2 - PADDLE_W / 4), 8);
    const rightHit = tick(mk(WORLD_W / 2 + PADDLE_W / 4), 8);
    expect(leftHit.ballVY).toBeLessThan(0);
    expect(leftHit.ballVX).toBeLessThan(0);
    expect(rightHit.ballVX).toBeGreaterThan(0);
    // Speed is preserved by the bounce
    expect(Math.hypot(leftHit.ballVX, leftHit.ballVY)).toBeCloseTo(0.2, 6);
  });

  it('destroys a brick, scores its points, and reflects the ball', () => {
    const base = launched();
    const target = base.bricks[BRICK_COLS * (BRICK_ROWS - 1)]; // bottom-left brick
    const s: BreakoutState = {
      ...base,
      ballX: target.x + target.w / 2,
      ballY: target.y + target.h + BALL_R + 0.5,
      ballVX: 0,
      ballVY: -0.2,
    };
    const s1 = tick(s, 8);
    const destroyed = s1.bricks.filter((b) => !b.alive);
    expect(destroyed).toHaveLength(1);
    expect(s1.score).toBe(destroyed[0].points);
    expect(s1.ballVY).toBeGreaterThan(0);
  });

  it('loses a life and re-attaches when the ball falls out', () => {
    const s: BreakoutState = {
      ...launched(),
      ballY: WORLD_H - 1,
      ballX: 10, // away from the paddle
      ballVX: 0,
      ballVY: 0.3,
    };
    const s1 = tick(s, 100);
    expect(s1.lives).toBe(START_LIVES - 1);
    expect(s1.attached).toBe(true);
    expect(s1.status).toBe('running');
  });

  it('game over on the last life', () => {
    const s: BreakoutState = {
      ...launched(),
      lives: 1,
      ballY: WORLD_H - 1,
      ballX: 10,
      ballVX: 0,
      ballVY: 0.3,
    };
    const s1 = tick(s, 100);
    expect(s1.status).toBe('game-over');
    expect(s1.lives).toBe(0);
    expect(launch(s1)).toBe(s1); // can't launch a dead game
  });

  it('clearing the last brick advances the level and rebuilds the wall', () => {
    const base = launched();
    const last = base.bricks[0];
    const oneBrick: BreakoutState = {
      ...base,
      bricks: base.bricks.map((b, i) => (i === 0 ? b : { ...b, alive: false })),
      ballX: last.x + last.w / 2,
      ballY: last.y + last.h + BALL_R + 0.5,
      ballVX: 0,
      ballVY: -0.2,
    };
    const s1 = tick(oneBrick, 8);
    expect(s1.level).toBe(2);
    expect(s1.bricks.every((b) => b.alive)).toBe(true);
    expect(s1.attached).toBe(true);
    // Next launch is faster
    expect(ballSpeed(2)).toBeGreaterThan(ballSpeed(1));
    // Level-2 bricks are worth more
    expect(s1.bricks[0].points).toBe(base.bricks[0].points * 2);
  });

  it('score carries across a level clear', () => {
    const base = launched();
    const last = base.bricks[0];
    const s: BreakoutState = {
      ...base,
      score: 50,
      bricks: base.bricks.map((b, i) => (i === 0 ? b : { ...b, alive: false })),
      ballX: last.x + last.w / 2,
      ballY: last.y + last.h + BALL_R + 0.5,
      ballVX: 0,
      ballVY: -0.2,
    };
    const s1 = tick(s, 8);
    expect(s1.score).toBe(50 + last.points);
  });

  it('buildBricks scales points with level', () => {
    const l1 = buildBricks(1);
    const l3 = buildBricks(3);
    expect(l3[0].points).toBe(l1[0].points * 3);
  });

  it('ball speed is capped so the ball cannot tunnel at high levels', () => {
    expect(ballSpeed(1)).toBeCloseTo(BASE_SPEED, 6);
    expect(ballSpeed(200)).toBe(MAX_SPEED);
    // The cap keeps per-substep travel inside the paddle's capture window.
    expect(ballSpeed(200) * 8).toBeLessThan(PADDLE_H + 2 * BALL_R);
  });

  it('speed still ramps with level below the cap', () => {
    expect(ballSpeed(3)).toBeGreaterThan(ballSpeed(2));
    expect(ballSpeed(3)).toBeLessThan(MAX_SPEED);
  });
});
