/**
 * Scene state machine for Striker (training scene only; menu/match/results in M4).
 * Pure logic: manages game flow, shot outcomes, training loop.
 */

import type { ShotState } from './logic/shot';
import { createShotState } from './logic/shot';
import type { KeeperState } from './logic/keeper';
import { createKeeperState } from './logic/keeper';

export type TrainingSceneState = 'idle' | 'aiming' | 'powering' | 'striking' | 'outcome';

export interface TrainingScene {
  state: TrainingSceneState;
  shotState: ShotState;
  keeperState: KeeperState;
  lastOutcome: 'goal' | 'save' | 'miss' | 'post' | null;
  shotsAttempted: number;
}

/** Initialize a new training scene. */
export function createTrainingScene(): TrainingScene {
  return {
    state: 'idle',
    shotState: createShotState(),
    keeperState: createKeeperState(),
    lastOutcome: null,
    shotsAttempted: 0,
  };
}

/** Start a new shot (transition from idle to aiming). */
export function startNewShot(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    state: 'aiming',
    shotState: createShotState(),
    lastOutcome: null,
    shotsAttempted: scene.shotsAttempted + 1,
  };
}

/** Confirm aim and enter power stage. */
export function enterPowerStage(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    state: 'powering',
  };
}

/** Lock power and begin strike (transition to striking). */
export function beginStrike(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    state: 'striking',
  };
}

/** Record an outcome and transition to outcome state. */
export function recordOutcome(
  scene: TrainingScene,
  outcome: 'goal' | 'save' | 'miss' | 'post'
): TrainingScene {
  return {
    ...scene,
    state: 'outcome',
    lastOutcome: outcome,
  };
}

/** Reset after outcome display (return to idle for next shot). */
export function resetForNextShot(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    state: 'idle',
  };
}
