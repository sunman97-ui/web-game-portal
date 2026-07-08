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

describe('pause/resume semantics with power meter', () => {
  it('tickPowerMeter is pure: same elapsed time yields same power regardless of frame pattern', () => {
    // Scenario 1: 1000ms as a single tick
    let state1 = createShotState();
    state1 = confirmAim(state1);
    state1 = tickPowerMeter(state1, 1000);
    const power1 = state1.power;

    // Scenario 2: 1000ms as many small ticks (simulating pause/resume)
    let state2 = createShotState();
    state2 = confirmAim(state2);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    state2 = tickPowerMeter(state2, 100);
    const power2 = state2.power;

    // Both should reach the same power after 1000ms of elapsed time
    expect(power1).toBeCloseTo(power2, 2);
    expect(state1.timeSinceShotStartMs).toBe(1000);
    expect(state2.timeSinceShotStartMs).toBe(1000);
  });

  it('power meter freezes when ticks stop (pause), resumes when ticks resume', () => {
    let state = createShotState();
    state = confirmAim(state);

    // Tick for 300ms
    state = tickPowerMeter(state, 300);
    const powerAt300 = state.power;
    const elapsedAt300 = state.timeSinceShotStartMs;

    // Simulate pause: no ticks for 500ms wall clock (elapsed time doesn't advance)
    // This is a no-op in the pure function; pause() in index.ts stops calling tickPowerMeter

    // Resume: tick for another 300ms
    state = tickPowerMeter(state, 300);
    const powerAt600 = state.power;
    const elapsedAt600 = state.timeSinceShotStartMs;

    // Elapsed time should be exactly the sum of ticks, not including the pause
    expect(elapsedAt600).toBe(600);
    expect(elapsedAt300).toBe(300);

    // Power at 300ms and 600ms should be deterministic based on elapsed time
    // (not affected by the pause interval that never happened in tick calls)
    expect(powerAt300).not.toBeCloseTo(powerAt600, 0);
  });

  it('timeSinceShotStartMs advances only during active ticks, never during pause', () => {
    let state = createShotState();
    state = confirmAim(state);

    state = tickPowerMeter(state, 250);
    expect(state.timeSinceShotStartMs).toBe(250);

    state = tickPowerMeter(state, 250);
    expect(state.timeSinceShotStartMs).toBe(500);

    // If pause() stops calling tickPowerMeter entirely (which it does in index.ts),
    // then no deltaMs additions happen, so timeSinceShotStartMs stays at 500.
    // When resume() restarts ticks, the next call continues from 500:

    state = tickPowerMeter(state, 250);
    expect(state.timeSinceShotStartMs).toBe(750);

    // The meter never accumulated time during the pause interval
  });
});
