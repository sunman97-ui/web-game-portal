/**
 * Physics simulation using Rapier.
 * Manages the RAPIER world, ball dynamics, colliders, and contact detection.
 */

import RAPIER from '@dimforge/rapier3d-compat';
import type { World, RigidBodyHandle, ColliderHandle, EventQueue } from '@dimforge/rapier3d-compat';
import {
  BALL_RADIUS,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  GRAVITY_Y,
  KEEPER_BASE_Y,
  PENALTY_DISTANCE,
  PITCH_HALF_X,
  PITCH_HALF_Z,
  POST_RADIUS,
  SETTLE_SPEED,
  SETTLE_STEPS,
  SHOT_TIMEOUT_STEPS,
} from './logic/constants';

export type EntityType = 'ball' | 'keeper' | 'goal-sensor' | 'frame' | 'ground';

/** Outcome of a shot, resolved with explicit precedence logic. */
export type ShotOutcome = 'goal' | 'save' | 'miss' | 'post' | null;

export interface PhysicsState {
  ball: { position: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number } };
  keeper: { position: { x: number; y: number; z: number } };
  ballSettlingTime: number; // consecutive steps ball is below settle speed
  hitWoodwork: boolean; // whether ball has contacted frame this shot
  keeperTouchedBall: boolean; // whether keeper collider has contacted ball this shot
  ballLeftFrame: boolean; // whether ball exited goal frame horizontally (implies miss)
  stepsSinceStrike: number; // steps since the ball was kicked; used for shot timeout
}

/**
 * Create and initialize the Rapier physics world.
 * Awaits RAPIER.init() internally.
 */
export async function createPhysicsWorld(): Promise<{
  world: World;
  state: PhysicsState;
  entityMap: Map<number, EntityType>;
  ballBodyHandle: RigidBodyHandle;
  keeperBodyHandle: RigidBodyHandle;
  goalSensorHandle: ColliderHandle;
  eventQueue: EventQueue;
}> {
  // Initialize RAPIER once per world creation
  await RAPIER.init();

  // Create world with gravity
  const world = new RAPIER.World({ x: 0, y: GRAVITY_Y, z: 0 });

  const entityMap = new Map<number, EntityType>();
  const eventQueue = new RAPIER.EventQueue(true);

  // === Ball ===
  const ballRigidBodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(0, BALL_RADIUS, 0)
    .setCcdEnabled(true)
    .setLinearDamping(0.4)
    .setAngularDamping(0.8);
  const ballBody = world.createRigidBody(ballRigidBodyDesc);
  const ballColliderDesc = RAPIER.ColliderDesc.ball(BALL_RADIUS)
    .setRestitution(0.65)
    .setFriction(0.4)
    .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
  const ballCollider = world.createCollider(ballColliderDesc, ballBody);
  entityMap.set(ballCollider.handle, 'ball');

  // === Ground ===
  const groundRigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.1, 0);
  const groundBody = world.createRigidBody(groundRigidBodyDesc);
  const groundColliderDesc = RAPIER.ColliderDesc.cuboid(PITCH_HALF_X, 0.1, PITCH_HALF_Z);
  const groundCollider = world.createCollider(groundColliderDesc, groundBody);
  entityMap.set(groundCollider.handle, 'ground');

  // === Posts and Crossbar ===
  // Left post
  const leftPostBottomRigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
    -GOAL_WIDTH / 2,
    GOAL_HEIGHT / 2,
    -PENALTY_DISTANCE
  );
  const leftPostBottomBody = world.createRigidBody(leftPostBottomRigidBodyDesc);
  const leftPostBottomColliderDesc = RAPIER.ColliderDesc.cylinder(GOAL_HEIGHT / 2, POST_RADIUS)
    .setRestitution(0.7);
  const leftPostBottomCollider = world.createCollider(leftPostBottomColliderDesc, leftPostBottomBody);
  entityMap.set(leftPostBottomCollider.handle, 'frame');

  // Right post
  const rightPostBottomRigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
    GOAL_WIDTH / 2,
    GOAL_HEIGHT / 2,
    -PENALTY_DISTANCE
  );
  const rightPostBottomBody = world.createRigidBody(rightPostBottomRigidBodyDesc);
  const rightPostBottomColliderDesc = RAPIER.ColliderDesc.cylinder(GOAL_HEIGHT / 2, POST_RADIUS)
    .setRestitution(0.7);
  const rightPostBottomCollider = world.createCollider(rightPostBottomColliderDesc, rightPostBottomBody);
  entityMap.set(rightPostBottomCollider.handle, 'frame');

  // Crossbar
  const crossbarRigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
    0,
    GOAL_HEIGHT,
    -PENALTY_DISTANCE
  );
  const crossbarBody = world.createRigidBody(crossbarRigidBodyDesc);
  const crossbarColliderDesc = RAPIER.ColliderDesc.cylinder(GOAL_WIDTH / 2, POST_RADIUS)
    .setRotation({ w: 0.7071, x: 0, y: 0, z: 0.7071 })
    .setRestitution(0.7);
  const crossbarCollider = world.createCollider(crossbarColliderDesc, crossbarBody);
  entityMap.set(crossbarCollider.handle, 'frame');

  // === Keeper (kinematic) ===
  const keeperRigidBodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, KEEPER_BASE_Y, -PENALTY_DISTANCE);
  const keeperBody = world.createRigidBody(keeperRigidBodyDesc);
  const keeperColliderDesc = RAPIER.ColliderDesc.cuboid(0.4, 0.9, 0.3);
  const keeperCollider = world.createCollider(keeperColliderDesc, keeperBody);
  entityMap.set(keeperCollider.handle, 'keeper');

  // === Goal-line trigger (sensor) ===
  // Positioned fully behind the line to catch only completely-crossed balls
  const goalSensorRigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
    0,
    GOAL_HEIGHT / 2,
    -(PENALTY_DISTANCE + 0.45)
  );
  const goalSensorBody = world.createRigidBody(goalSensorRigidBodyDesc);
  const goalSensorColliderDesc = RAPIER.ColliderDesc.cuboid(GOAL_WIDTH / 2, GOAL_HEIGHT / 2, 0.3).setSensor(true);
  const goalSensor = world.createCollider(goalSensorColliderDesc, goalSensorBody);
  entityMap.set(goalSensor.handle, 'goal-sensor');

  const state: PhysicsState = {
    ball: { position: { x: 0, y: BALL_RADIUS, z: 0 }, velocity: { x: 0, y: 0, z: 0 } },
    keeper: { position: { x: 0, y: KEEPER_BASE_Y, z: -PENALTY_DISTANCE } },
    ballSettlingTime: 0,
    hitWoodwork: false,
    keeperTouchedBall: false,
    ballLeftFrame: false,
    stepsSinceStrike: 0,
  };

  return {
    world,
    state,
    entityMap,
    ballBodyHandle: ballBody.handle,
    keeperBodyHandle: keeperBody.handle,
    goalSensorHandle: goalSensor.handle,
    eventQueue,
  };
}

/**
 * Step the physics simulation by a fixed time step (1/60s).
 * Returns the shot outcome if it's been determined, or null if still in flight.
 *
 * Outcome precedence (explicit logic):
 * 1. Sensor contact (goal) = GOAL (highest priority)
 * 2. Keeper contact before any goal sensor = SAVE
 * 3. Woodwork contact (posts/crossbar) without goal = MISS (post variant)
 * 4. Ball settled or left frame without any of the above = MISS
 */
export function stepPhysics(
  world: World,
  state: PhysicsState,
  ballBodyHandle: RigidBodyHandle,
  entityMap: Map<number, EntityType>,
  eventQueue: EventQueue
): {
  outcome: ShotOutcome;
  ballSettled: boolean;
} {
  // Step the world
  world.step(eventQueue);

  // Get ball body
  const ballBody = world.getRigidBody(ballBodyHandle);
  if (!ballBody) {
    return { outcome: null, ballSettled: false };
  }

  // Increment shot timer for timeout fallback
  state.stepsSinceStrike++;

  // Update ball position and velocity in state
  const ballPos = ballBody.translation();
  state.ball.position = { x: ballPos.x, y: ballPos.y, z: ballPos.z };
  const ballVel = ballBody.linvel();
  state.ball.velocity = { x: ballVel.x, y: ballVel.y, z: ballVel.z };

  // Check ball settling
  const ballSpeed = Math.sqrt(ballVel.x ** 2 + ballVel.y ** 2 + ballVel.z ** 2);
  if (ballSpeed < SETTLE_SPEED) {
    state.ballSettlingTime++;
  } else {
    state.ballSettlingTime = 0;
  }
  const ballSettled = state.ballSettlingTime >= SETTLE_STEPS;

  // Check if ball has left the goal frame (exited sideways)
  if (!state.ballLeftFrame && Math.abs(ballPos.x) > GOAL_WIDTH / 2 && ballPos.z < -PENALTY_DISTANCE) {
    state.ballLeftFrame = true;
  }

  // Detect ball exiting the play area vertically (missed high or low)
  const ballExitedFrame = ballPos.y > GOAL_HEIGHT + 1 || (ballPos.y < -1 && ballPos.z < -PENALTY_DISTANCE + 1);

  // Process collision events to track keeper/woodwork contacts this step
  let goalSensorContact = false;

  eventQueue.drainCollisionEvents((handle1: number, handle2: number, started: boolean) => {
    const type1 = entityMap.get(handle1);
    const type2 = entityMap.get(handle2);

    if (started) {
      // Goal sensor + ball started contact = GOAL
      if ((type1 === 'goal-sensor' && type2 === 'ball') || (type1 === 'ball' && type2 === 'goal-sensor')) {
        goalSensorContact = true;
      }

      // Keeper + ball contact
      if ((type1 === 'keeper' && type2 === 'ball') || (type1 === 'ball' && type2 === 'keeper')) {
        state.keeperTouchedBall = true;
      }

      // Frame (posts/crossbar) + ball
      if ((type1 === 'frame' && type2 === 'ball') || (type1 === 'ball' && type2 === 'frame')) {
        state.hitWoodwork = true;
      }
    }
  });

  // === Outcome resolution with explicit precedence ===
  let outcome: ShotOutcome = null;

  // PRECEDENCE 1: Sensor contact = GOAL
  if (goalSensorContact) {
    outcome = 'goal';
  }
  // PRECEDENCE 2: Keeper contact before goal sensor = SAVE
  else if (state.keeperTouchedBall && !goalSensorContact) {
    outcome = 'save';
  }
  // PRECEDENCE 3: Ball has settled or exited frame
  else if (ballSettled || state.ballLeftFrame || ballExitedFrame) {
    // If hit woodwork, it's a post/bar outcome
    if (state.hitWoodwork) {
      outcome = 'post';
    } else {
      outcome = 'miss';
    }
  }
  // FALLBACK: Belt-and-braces goal check for fast balls that may have bypassed sensor
  // If ball is deep behind goal line, within frame bounds, and below goal height, it's a goal
  else if (
    ballPos.z < -(PENALTY_DISTANCE + 2 * BALL_RADIUS) &&
    Math.abs(ballPos.x) < GOAL_WIDTH / 2 &&
    ballPos.y < GOAL_HEIGHT
  ) {
    outcome = 'goal';
  }
  // TIMEOUT FALLBACK: Guarantee resolution after 6 seconds if ball never settles
  // (e.g., post rebound rolling at low speed). Only fires if no other outcome has resolved yet.
  else if (state.stepsSinceStrike >= SHOT_TIMEOUT_STEPS) {
    // Resolve based on whether woodwork was hit
    outcome = state.hitWoodwork ? 'post' : 'miss';
  }

  return { outcome, ballSettled };
}

/**
 * Set the keeper's position for the next physics step.
 */
export function setKeeperPosition(
  world: World,
  keeperBodyHandle: RigidBodyHandle,
  x: number,
  y: number,
  z: number
): void {
  const keeperBody = world.getRigidBody(keeperBodyHandle);
  if (keeperBody) {
    keeperBody.setNextKinematicTranslation({ x, y, z });
  }
}

/**
 * Set the ball's position and velocity, clearing all rotational motion and forces.
 * Used to reset the ball between shots — clears angular velocity, forces, and torques
 * so the ball doesn't roll at the penalty spot.
 */
export function setBallState(
  world: World,
  ballBodyHandle: RigidBodyHandle,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number
): void {
  const ballBody = world.getRigidBody(ballBodyHandle);
  if (ballBody) {
    ballBody.setTranslation({ x, y, z }, true);
    ballBody.setLinvel({ x: vx, y: vy, z: vz }, true);
    ballBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    ballBody.resetForces(true);
    ballBody.resetTorques(true);
  }
}

/**
 * Reset the ball and tracking state for a new shot.
 * Called after an outcome is resolved to prepare for the next shot.
 */
export function resetShot(
  world: World,
  state: PhysicsState,
  ballBodyHandle: RigidBodyHandle
): void {
  // Reset ball to penalty spot
  setBallState(world, ballBodyHandle, 0, BALL_RADIUS, 0, 0, 0, 0);

  // Clear shot-tracking fields
  state.ballSettlingTime = 0;
  state.hitWoodwork = false;
  state.keeperTouchedBall = false;
  state.ballLeftFrame = false;
  state.stepsSinceStrike = 0;
}

/**
 * Free the physics world.
 */
export function freePhysicsWorld(world: World): void {
  world.free();
}
