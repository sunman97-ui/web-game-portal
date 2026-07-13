/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';

import { stepPhysics, resetShot, type PhysicsState, type EntityType, type ShotOutcome } from '../../src/games/striker/physics';
import { BALL_RADIUS, SETTLE_STEPS } from '../../src/games/striker/logic/constants';

/**
 * Minimal fake RAPIER world: a ball at rest at the penalty spot, no collisions.
 * Enough surface (getRigidBody + the rigid-body methods stepPhysics/setBallState touch)
 * for the real stepPhysics()/resetShot() to run against without a real RAPIER instance.
 */
function createStationaryBallWorld() {
  const rigidBody = {
    translation: () => ({ x: 0, y: BALL_RADIUS, z: 0 }),
    linvel: () => ({ x: 0, y: 0, z: 0 }),
    setTranslation: () => {},
    setLinvel: () => {},
    setAngvel: () => {},
    resetForces: () => {},
    resetTorques: () => {},
  };
  const world = {
    step: () => {},
    getRigidBody: () => rigidBody,
  };
  const eventQueue = {
    drainCollisionEvents: () => {},
  };
  return { world, eventQueue };
}

function freshState(): PhysicsState {
  return {
    ball: { position: { x: 0, y: BALL_RADIUS, z: 0 }, velocity: { x: 0, y: 0, z: 0 } },
    keeper: { position: { x: 0, y: 1, z: -11 } },
    ballSettlingTime: 0,
    hitWoodwork: false,
    keeperTouchedBall: false,
    ballLeftFrame: false,
    stepsSinceStrike: 0,
  };
}

describe('physics: settle detection on a not-yet-launched ball', () => {
  it('resolves a stationary ball as "miss" within SETTLE_STEPS ticks', () => {
    const { world, eventQueue } = createStationaryBallWorld();
    const state = freshState();
    const entityMap = new Map<number, EntityType>();

    let lastOutcome: ShotOutcome = null;
    for (let i = 0; i < SETTLE_STEPS + 1; i++) {
      const { outcome } = stepPhysics(world as any, state, 0, entityMap, eventQueue as any);
      lastOutcome = outcome;
    }

    // Root cause of the M2 deferred-launch regression: a ball that hasn't launched yet
    // (still resting at the penalty spot through aim/power/run-up) settles and resolves
    // as a false 'miss' within SETTLE_STEPS (~0.5s) — well before a run-up animation
    // finishes. index.ts must gate outcome handling on an explicit "has the ball actually
    // launched" flag rather than trusting shotFlow.state === 'striking' alone.
    expect(lastOutcome).toBe('miss');
  });

  it('does not resolve an outcome before the settle threshold is reached', () => {
    const { world, eventQueue } = createStationaryBallWorld();
    const state = freshState();
    const entityMap = new Map<number, EntityType>();

    let outcome: ShotOutcome = null;
    for (let i = 0; i < SETTLE_STEPS - 1; i++) {
      ({ outcome } = stepPhysics(world as any, state, 0, entityMap, eventQueue as any));
    }

    expect(outcome).toBeNull();
  });

  it('resetShot() clears stepsSinceStrike and settling time so a fresh shot starts clean', () => {
    const { world } = createStationaryBallWorld();
    const state = freshState();
    state.stepsSinceStrike = 500;
    state.ballSettlingTime = 100;
    state.hitWoodwork = true;
    state.keeperTouchedBall = true;
    state.ballLeftFrame = true;

    resetShot(world as any, state, 0);

    expect(state.stepsSinceStrike).toBe(0);
    expect(state.ballSettlingTime).toBe(0);
    expect(state.hitWoodwork).toBe(false);
    expect(state.keeperTouchedBall).toBe(false);
    expect(state.ballLeftFrame).toBe(false);
  });
});
