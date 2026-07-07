/**
 * Shot state machine: aim → power → strike.
 * Pure logic (no side effects). State in → state out.
 */

import {
  AIM_RETICLE_SPEED,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  HIGH_POWER_ERROR,
  HIGH_POWER_THRESHOLD,
  PENALTY_DISTANCE,
  POWER_METER_PERIOD_MS,
  SHOT_LOFT_FACTOR,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
} from './constants';

export type ShotStage = 'aim' | 'power' | 'striking';

export interface ShotState {
  stage: ShotStage;
  aimX: number; // horizontal position across goal (-GOAL_WIDTH/2 to GOAL_WIDTH/2)
  aimHeight: number; // vertical position (0 to GOAL_HEIGHT)
  power: number; // 0 to 100
  powerDirection: 'up' | 'down'; // for oscillation
  timeSinceShotStartMs: number; // for tracking power meter progression
}

/** Initialize a new shot: aim stage, at goal center. */
export function createShotState(): ShotState {
  return {
    stage: 'aim',
    aimX: 0,
    aimHeight: GOAL_HEIGHT / 2,
    power: 0,
    powerDirection: 'up',
    timeSinceShotStartMs: 0,
  };
}

/** Move aim left (negative) or right (positive). */
export function moveAim(state: ShotState, direction: -1 | 0 | 1, deltaMs: number): ShotState {
  if (state.stage !== 'aim') return state;

  const distance = AIM_RETICLE_SPEED * (deltaMs / 1000) * direction;
  const newAimX = Math.max(-GOAL_WIDTH / 2, Math.min(GOAL_WIDTH / 2, state.aimX + distance));

  return { ...state, aimX: newAimX };
}

/** Confirm aim and enter power stage. */
export function confirmAim(state: ShotState): ShotState {
  if (state.stage !== 'aim') return state;
  return {
    ...state,
    stage: 'power',
    power: 0,
    powerDirection: 'up',
    timeSinceShotStartMs: 0,
  };
}

/** Advance power meter (oscillates 0→100→0 over POWER_METER_PERIOD_MS). */
export function tickPowerMeter(state: ShotState, deltaMs: number): ShotState {
  if (state.stage !== 'power') return state;

  let { power, powerDirection, timeSinceShotStartMs } = state;
  timeSinceShotStartMs += deltaMs;

  // One full cycle: 0→100→0
  const cyclePosition = (timeSinceShotStartMs % POWER_METER_PERIOD_MS) / POWER_METER_PERIOD_MS;
  // 0.0–0.5: ramp up to 100, 0.5–1.0: ramp down to 0
  power = cyclePosition < 0.5 ? cyclePosition * 2 * 100 : (1 - cyclePosition) * 2 * 100;
  powerDirection = cyclePosition < 0.5 ? 'up' : 'down';

  return { ...state, power, powerDirection, timeSinceShotStartMs };
}

/** Lock in the power and transition to striking. */
export function confirmPower(state: ShotState): ShotState {
  if (state.stage !== 'power') return state;
  return { ...state, stage: 'striking' };
}

/**
 * Compute shot velocity from aim, power, and optional rng for accuracy error.
 * Power > 85 adds aim error (up to ±0.5m).
 *
 * Returns velocity { vx, vy, vz } in m/s, plus effectiveAimX and aimHeight
 * (the actual aim point after error is applied) so shot history can be recorded.
 */
export function computeShotVelocity(
  state: ShotState,
  rng: () => number = Math.random
): { vx: number; vy: number; vz: number; effectiveAimX: number; aimHeight: number } {
  let aimX = state.aimX;
  const aimHeight = state.aimHeight;
  const power = state.power;

  // Accuracy error when power > 85
  if (power > HIGH_POWER_THRESHOLD) {
    const errorFactor = (power - HIGH_POWER_THRESHOLD) / (100 - HIGH_POWER_THRESHOLD);
    const error = (rng() - 0.5) * 2 * HIGH_POWER_ERROR * errorFactor;
    aimX += error;
    aimX = Math.max(-GOAL_WIDTH / 2, Math.min(GOAL_WIDTH / 2, aimX));
  }

  // Speed from power (linear from SHOT_SPEED_MIN to SHOT_SPEED_MAX)
  const speedXZ = SHOT_SPEED_MIN + (power / 100) * (SHOT_SPEED_MAX - SHOT_SPEED_MIN);

  // Horizontal direction: toward goal (negative z), with lateral component from aimX
  const aimAngle = Math.atan2(aimX, PENALTY_DISTANCE);
  const vx = speedXZ * Math.sin(aimAngle);
  const vz = -speedXZ * Math.cos(aimAngle);

  // Vertical velocity: increases with power
  const vy = (power / 100) * SHOT_LOFT_FACTOR + aimHeight * 4;

  return { vx, vy, vz, effectiveAimX: aimX, aimHeight };
}
