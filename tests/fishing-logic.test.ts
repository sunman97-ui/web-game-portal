import { describe, expect, it } from 'vitest';

import {
  biteTimeMs,
  createState,
  rollFishSize,
  start,
  tapReel,
  tapsForSize,
  tick,
  type FishingState,
  type Rng,
} from '../src/games/fishing/logic';

const mid: Rng = () => 0.5;

function waiting(rng: Rng = mid): FishingState {
  return start(createState(), rng);
}

function biting(rng: Rng = mid): FishingState {
  const s = waiting(rng);
  return tick(s, s.waitMs, rng);
}

describe('fishing logic', () => {
  it('creates a ready state with zero score', () => {
    const s = createState();
    expect(s.status).toBe('ready');
    expect(s.score).toBe(0);
  });

  it('tick and tapReel are no-ops on ready', () => {
    const s = createState();
    expect(tick(s, 1000)).toBe(s);
    expect(tapReel(s)).toBe(s);
  });

  it('start transitions ready to waiting with a positive wait time', () => {
    const s = start(createState(), mid);
    expect(s.status).toBe('waiting');
    expect(s.waitMs).toBeGreaterThan(0);
  });

  it('start is a no-op unless ready', () => {
    const s = waiting();
    expect(start(s, mid)).toBe(s);
  });

  it('ticking down the wait timer without reaching zero stays waiting', () => {
    const s = waiting();
    const s1 = tick(s, s.waitMs - 1, mid);
    expect(s1.status).toBe('waiting');
    expect(s1.waitMs).toBeCloseTo(1, 5);
  });

  it('wait timer reaching zero transitions to biting with a rolled fish', () => {
    const s = biting();
    expect(s.status).toBe('biting');
    expect(s.fishSize).toBeGreaterThanOrEqual(1);
    expect(s.fishSize).toBeLessThanOrEqual(5);
    expect(s.tapsRequired).toBe(tapsForSize(s.fishSize));
    expect(s.biteMs).toBe(s.biteTotalMs);
    expect(s.taps).toBe(0);
  });

  it('tapReel during waiting is ignored (no penalty, no effect)', () => {
    const s = waiting();
    expect(tapReel(s, mid)).toBe(s);
  });

  it('tapReel increments taps without landing the fish early', () => {
    const s = biting();
    expect(s.tapsRequired).toBeGreaterThan(1);
    const s1 = tapReel(s, mid);
    expect(s1.status).toBe('biting');
    expect(s1.taps).toBe(1);
  });

  it('landing the required taps catches the fish: score+1, back to waiting', () => {
    let s = biting();
    const required = s.tapsRequired;
    for (let i = 0; i < required; i++) s = tapReel(s, mid);
    expect(s.status).toBe('waiting');
    expect(s.score).toBe(1);
    expect(s.waitMs).toBeGreaterThan(0);
  });

  it('tapReel is a no-op on game-over', () => {
    const dead: FishingState = { ...biting(), status: 'game-over' };
    expect(tapReel(dead, mid)).toBe(dead);
  });

  it('bite timer reaching zero before enough taps ends the game', () => {
    const s = biting();
    const s1 = tick(s, s.biteTotalMs, mid);
    expect(s1.status).toBe('game-over');
  });

  it('tick is a no-op on game-over', () => {
    const dead: FishingState = { ...biting(), status: 'game-over' };
    expect(tick(dead, 1000)).toBe(dead);
  });

  it('rollFishSize skews toward bigger fish as score climbs', () => {
    const low = rollFishSize(0, mid);
    const high = rollFishSize(20, mid);
    expect(high).toBeGreaterThanOrEqual(low);
  });

  it('rollFishSize stays within 1-5 across the RNG range', () => {
    for (const r of [0, 0.25, 0.5, 0.75, 0.999999]) {
      const rng: Rng = () => r;
      expect(rollFishSize(0, rng)).toBeGreaterThanOrEqual(1);
      expect(rollFishSize(0, rng)).toBeLessThanOrEqual(5);
      expect(rollFishSize(50, rng)).toBeGreaterThanOrEqual(1);
      expect(rollFishSize(50, rng)).toBeLessThanOrEqual(5);
    }
  });

  it('biteTimeMs shrinks as score climbs, floored at a playable minimum', () => {
    const size = 3;
    const early = biteTimeMs(size, 0);
    const later = biteTimeMs(size, 20);
    expect(later).toBeLessThanOrEqual(early);
    expect(later).toBeGreaterThanOrEqual(1500);
  });

  it('tapsForSize grows with size', () => {
    expect(tapsForSize(1)).toBeLessThan(tapsForSize(5));
  });

  it('restarting (createState) fully resets the run', () => {
    let s = biting();
    s = tapReel({ ...s, taps: s.tapsRequired - 1 }, mid);
    expect(s.score).toBe(1);
    const fresh = createState();
    expect(fresh.status).toBe('ready');
    expect(fresh.score).toBe(0);
  });
});
