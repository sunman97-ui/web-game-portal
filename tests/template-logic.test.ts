import { describe, expect, it } from 'vitest';
import { createState, tick } from '../src/games/_template/logic';

describe('template logic', () => {
  it('bounces off an edge and keeps moving away from it', () => {
    const s = { ...createState(200, 200), x: 190, y: 24, vx: 0.12, vy: 0 };
    const bounced = tick(s, 100);
    expect(bounced.x).toBe(200 - s.size);
    expect(bounced.vx).toBeLessThan(0);
    // The next tick must not flip back — it is moving away from the wall now.
    expect(tick(bounced, 100).vx).toBeLessThan(0);
  });

  it('does not oscillate when the box is smaller than the sprite', () => {
    const s = { ...createState(20, 20), vx: 0.12, vy: 0.09 };
    let cur = tick(s, 16);
    const firstVX = cur.vx;
    const firstVY = cur.vy;
    for (let i = 0; i < 5; i++) cur = tick(cur, 16);
    expect(cur.x).toBe(0);
    expect(cur.y).toBe(0);
    expect(cur.vx).toBe(firstVX);
    expect(cur.vy).toBe(firstVY);
  });
});
