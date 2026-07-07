import { describe, expect, it } from 'vitest';

import {
  GOAL_HEIGHT,
  GOAL_WIDTH,
  POWER_METER_PERIOD_MS,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
} from '../../src/games/striker/logic/constants';
import {
  confirmAim,
  confirmPower,
  computeShotVelocity,
  createShotState,
  moveAim,
  tickPowerMeter,
} from '../../src/games/striker/logic/shot';

describe('shot state machine', () => {
  it('creates initial shot state in aim stage', () => {
    const state = createShotState();
    expect(state.stage).toBe('aim');
    expect(state.aimX).toBe(0);
    expect(state.aimHeight).toBe(GOAL_HEIGHT / 2);
    expect(state.power).toBe(0);
  });

  it('moveAim updates aimX and stays within goal bounds', () => {
    let state = createShotState();

    // Move right
    state = moveAim(state, 1, 100);
    expect(state.aimX).toBeGreaterThan(0);
    const rightPos = state.aimX;

    // Move left
    state = moveAim(state, -1, 100);
    expect(state.aimX).toBeLessThan(rightPos);

    // Clamp at left edge
    state = moveAim(state, -1, 10000);
    expect(state.aimX).toBe(-GOAL_WIDTH / 2);

    // Clamp at right edge
    state = moveAim(state, 1, 10000);
    expect(state.aimX).toBe(GOAL_WIDTH / 2);
  });

  it('moveAim corrects units: 16 ms delta moves ~0.051 m', () => {
    let state = createShotState();
    const startX = state.aimX;

    // AIM_RETICLE_SPEED is 3.2 m/s
    // At 16 ms (0.016 s), should move: 3.2 * 0.016 = 0.0512 m
    state = moveAim(state, 1, 16);
    const movement = state.aimX - startX;

    expect(movement).toBeCloseTo(0.0512, 3); // within ±0.0005 m
  });

  it('moveAim does nothing in power stage', () => {
    let state = createShotState();
    state = confirmAim(state);
    const originalAimX = state.aimX;

    state = moveAim(state, 1, 100);
    expect(state.aimX).toBe(originalAimX);
  });

  it('confirmAim transitions to power stage with zero power', () => {
    let state = createShotState();
    state = confirmAim(state);

    expect(state.stage).toBe('power');
    expect(state.power).toBe(0);
    expect(state.powerDirection).toBe('up');
  });

  it('tickPowerMeter oscillates from 0 to 100 and back', () => {
    let state = createShotState();
    state = confirmAim(state);

    const powers: number[] = [];

    // Tick through a full cycle
    for (let i = 0; i < 12; i++) {
      state = tickPowerMeter(state, POWER_METER_PERIOD_MS / 12);
      powers.push(state.power);
    }

    // Power should go up, reach near 100, then go back down
    expect(powers[0]).toBeLessThan(powers[3]); // ascending
    expect(powers[5]).toBeGreaterThan(80); // near peak
    expect(powers[6]).toBeGreaterThan(powers[11]); // descending
  });

  it('confirmPower locks power and transitions to striking', () => {
    let state = createShotState();
    state = confirmAim(state);
    state = tickPowerMeter(state, POWER_METER_PERIOD_MS / 2);
    const lockedPower = state.power;

    state = confirmPower(state);
    expect(state.stage).toBe('striking');
    expect(state.power).toBe(lockedPower);
  });

  it('computeShotVelocity maps power to speed (SHOT_SPEED_MIN to MAX)', () => {
    let state = createShotState();
    state = confirmAim(state);

    // Minimum power
    state.power = 0;
    let vel = computeShotVelocity(state);
    const minSpeed = Math.hypot(vel.vx, vel.vz);
    expect(minSpeed).toBeCloseTo(SHOT_SPEED_MIN, 1);

    // Maximum power
    state.power = 100;
    vel = computeShotVelocity(state);
    const maxSpeed = Math.hypot(vel.vx, vel.vz);
    expect(maxSpeed).toBeCloseTo(SHOT_SPEED_MAX, 1);

    // Mid power
    state.power = 50;
    vel = computeShotVelocity(state);
    const midSpeed = Math.hypot(vel.vx, vel.vz);
    expect(midSpeed).toBeCloseTo((SHOT_SPEED_MIN + SHOT_SPEED_MAX) / 2, 1);
  });

  it('computeShotVelocity includes vertical component from power', () => {
    let state = createShotState();
    state = confirmAim(state);

    state.power = 0;
    let vel = computeShotVelocity(state);
    const lowVy = vel.vy;

    state.power = 100;
    vel = computeShotVelocity(state);
    const highVy = vel.vy;

    expect(highVy).toBeGreaterThan(lowVy);
  });

  it('high power (>85) adds aim error', () => {
    let state = createShotState();
    state = confirmAim(state);
    state.power = 90;

    const vel1 = computeShotVelocity(state, () => 0.1); // low error
    const vel2 = computeShotVelocity(state, () => 0.9); // high error

    // Different rng values should produce different vx due to error
    expect(Math.abs(vel1.vx - vel2.vx)).toBeGreaterThan(0.01);
  });

  it('error is 0 at power 85 and increases with power up to 100', () => {
    let state = createShotState();
    state = confirmAim(state);

    // At power 85, no error (same rng values should produce same vx)
    state.power = 85;
    const vel85a = computeShotVelocity(state, () => 0.0); // min error
    const vel85b = computeShotVelocity(state, () => 1.0); // max error
    const error85 = Math.abs(vel85a.vx - vel85b.vx);

    // At power 92, some error
    state.power = 92;
    const vel92a = computeShotVelocity(state, () => 0.0);
    const vel92b = computeShotVelocity(state, () => 1.0);
    const error92 = Math.abs(vel92a.vx - vel92b.vx);

    // At power 100, maximum error
    state.power = 100;
    const vel100a = computeShotVelocity(state, () => 0.0);
    const vel100b = computeShotVelocity(state, () => 1.0);
    const error100 = Math.abs(vel100a.vx - vel100b.vx);

    // Error should increase with power
    expect(error85).toBeLessThan(0.01); // negligible at 85
    expect(error92).toBeGreaterThan(error85);
    expect(error100).toBeGreaterThan(error92);
  });

  it('aimX affects direction of shot toward goal', () => {
    let state = createShotState();
    state = confirmAim(state);
    state.power = 50;

    // Aim left
    state.aimX = -GOAL_WIDTH / 4;
    const velLeft = computeShotVelocity(state);

    // Aim right
    state.aimX = GOAL_WIDTH / 4;
    const velRight = computeShotVelocity(state);

    // Left aim should have negative vx, right aim should have positive vx
    expect(velLeft.vx).toBeLessThan(0);
    expect(velRight.vx).toBeGreaterThan(0);
    expect(velLeft.vx).toBeCloseTo(-velRight.vx, 1);
  });

  it('returns effectiveAimX matching aimX when power <= 85 (no error)', () => {
    let state = createShotState();
    state = confirmAim(state);
    state.power = 85;
    state.aimX = 1.5;

    const result = computeShotVelocity(state, () => 0.5);
    expect(result.effectiveAimX).toBeCloseTo(state.aimX, 5);
  });

  it('returns effectiveAimX differing from aimX when power > 85 (error applied)', () => {
    let state = createShotState();
    state = confirmAim(state);
    state.power = 100;
    state.aimX = 0;

    // With rng = 0.0 (max negative error)
    const result1 = computeShotVelocity(state, () => 0.0);
    // With rng = 1.0 (max positive error)
    const result2 = computeShotVelocity(state, () => 1.0);

    // Both should differ from base aimX and from each other
    expect(result1.effectiveAimX).not.toBeCloseTo(state.aimX, 2);
    expect(result2.effectiveAimX).not.toBeCloseTo(state.aimX, 2);
    expect(result1.effectiveAimX).not.toBeCloseTo(result2.effectiveAimX, 2);
  });

  it('returns aimHeight unchanged (passed through)', () => {
    let state = createShotState();
    state = confirmAim(state);
    state.aimHeight = 1.5;
    state.power = 50;

    const result = computeShotVelocity(state);
    expect(result.aimHeight).toBe(state.aimHeight);
  });
});
