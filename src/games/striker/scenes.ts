/**
 * Scene state machine for Striker: menu → training | match → results → menu.
 * Pure logic: manages game flow, scene transitions, shot outcomes.
 */

import type { ShotState } from './logic/shot';
import { createShotState } from './logic/shot';
import type { KeeperState } from './logic/keeper';
import { createKeeperState } from './logic/keeper';
import type { MatchState, MatchOutcome } from './logic/match';
import { createMatchState } from './logic/match';
import type { CareerState } from './logic/career';

// ===== Shot state (reused across training and match) =====
export type ShotStageState = 'idle' | 'aiming' | 'powering' | 'striking' | 'outcome';

export interface ShotFlow {
  state: ShotStageState;
  shotState: ShotState;
  keeperState: KeeperState;
  lastOutcome: 'goal' | 'save' | 'miss' | 'post' | null;
  shotsInMatch: number; // count within current match (1–5)
}

/** Initialize a new shot flow (used in both training and match). */
export function createShotFlow(shotsInMatch: number = 1): ShotFlow {
  return {
    state: 'idle',
    shotState: createShotState(),
    keeperState: createKeeperState(),
    lastOutcome: null,
    shotsInMatch,
  };
}

// ===== Scene types =====
export type GameSceneType = 'menu' | 'training' | 'match' | 'results';

export interface MenuScene {
  type: 'menu';
}

export interface TrainingScene {
  type: 'training';
  shotFlow: ShotFlow;
  shotsAttempted: number; // lifetime counter
}

export interface MatchScene {
  type: 'match';
  matchState: MatchState;
  shotFlow: ShotFlow;
}

export interface ResultsScene {
  type: 'results';
  matchOutcome: MatchOutcome;
  matchGoals: number;
  matchStops: number;
  careerBefore: CareerState;
  careerAfter: CareerState;
}

export type GameScene = MenuScene | TrainingScene | MatchScene | ResultsScene;

// ===== Scene factories =====

export function createMenuScene(): MenuScene {
  return { type: 'menu' };
}

export function createTrainingScene(): TrainingScene {
  return {
    type: 'training',
    shotFlow: createShotFlow(1),
    shotsAttempted: 0,
  };
}

export function createMatchScene(): MatchScene {
  return {
    type: 'match',
    matchState: createMatchState(),
    shotFlow: createShotFlow(1),
  };
}

export function createResultsScene(
  matchOutcome: MatchOutcome,
  matchGoals: number,
  matchStops: number,
  careerBefore: CareerState,
  careerAfter: CareerState
): ResultsScene {
  return {
    type: 'results',
    matchOutcome,
    matchGoals,
    matchStops,
    careerBefore,
    careerAfter,
  };
}

// ===== Shot flow transitions (used in both training and match) =====

export function startNewShot(flow: ShotFlow): ShotFlow {
  return {
    ...flow,
    state: 'aiming',
    shotState: createShotState(),
    lastOutcome: null,
    shotsInMatch: flow.shotsInMatch + 1,
  };
}

export function enterPowerStage(flow: ShotFlow): ShotFlow {
  return {
    ...flow,
    state: 'powering',
  };
}

export function beginStrike(flow: ShotFlow): ShotFlow {
  return {
    ...flow,
    state: 'striking',
  };
}

export function recordOutcome(flow: ShotFlow, outcome: 'goal' | 'save' | 'miss' | 'post'): ShotFlow {
  return {
    ...flow,
    state: 'outcome',
    lastOutcome: outcome,
  };
}

export function resetForNextShot(flow: ShotFlow): ShotFlow {
  return {
    ...flow,
    state: 'idle',
  };
}

// ===== Training scene transitions =====

export function trainingStartNewShot(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    shotFlow: startNewShot(scene.shotFlow),
    shotsAttempted: scene.shotsAttempted + 1,
  };
}

export function trainingEnterPowerStage(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    shotFlow: enterPowerStage(scene.shotFlow),
  };
}

export function trainingBeginStrike(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    shotFlow: beginStrike(scene.shotFlow),
  };
}

export function trainingRecordOutcome(
  scene: TrainingScene,
  outcome: 'goal' | 'save' | 'miss' | 'post'
): TrainingScene {
  return {
    ...scene,
    shotFlow: recordOutcome(scene.shotFlow, outcome),
  };
}

export function trainingResetForNextShot(scene: TrainingScene): TrainingScene {
  return {
    ...scene,
    shotFlow: resetForNextShot(scene.shotFlow),
  };
}

// ===== Match scene transitions =====

export function matchStartNewShot(scene: MatchScene): MatchScene {
  return {
    ...scene,
    shotFlow: startNewShot(scene.shotFlow),
  };
}

export function matchEnterPowerStage(scene: MatchScene): MatchScene {
  return {
    ...scene,
    shotFlow: enterPowerStage(scene.shotFlow),
  };
}

export function matchBeginStrike(scene: MatchScene): MatchScene {
  return {
    ...scene,
    shotFlow: beginStrike(scene.shotFlow),
  };
}

export function matchRecordOutcome(
  scene: MatchScene,
  outcome: 'goal' | 'save' | 'miss' | 'post'
): MatchScene {
  return {
    ...scene,
    shotFlow: recordOutcome(scene.shotFlow, outcome),
  };
}

export function matchResetForNextShot(scene: MatchScene): MatchScene {
  return {
    ...scene,
    shotFlow: resetForNextShot(scene.shotFlow),
  };
}
