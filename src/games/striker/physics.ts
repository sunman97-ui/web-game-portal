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
  PENALTY_DISTANCE,
  PITCH_HALF_X,
  PITCH_HALF_Z,
  POST_RADIUS,
} from './logic/constants';

export type EntityType = 'ball' | 'keeper' | 'goal-sensor' | 'frame' | 'ground';

export interface PhysicsState {
  ball: { position: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number } };
  keeper: { position: { x: number; y: number; z: number } };
  ballSettlingTime: number; // consecutive steps ball is below settle speed
  hitWoodwork: boolean;
  ballSinceGoal: boolean;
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
    .setCcdEnabled(true);
  const ballBody = world.createRigidBody(ballRigidBodyDesc);
  const ballColliderDesc = RAPIER.ColliderDesc.ball(BALL_RADIUS)
    .setRestitution(0.65)
    .setFriction(0.4);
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
  const keeperRigidBodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, -PENALTY_DISTANCE);
  const keeperBody = world.createRigidBody(keeperRigidBodyDesc);
  const keeperColliderDesc = RAPIER.ColliderDesc.cuboid(0.4, 0.9, 0.3);
  const keeperCollider = world.createCollider(keeperColliderDesc, keeperBody);
  entityMap.set(keeperCollider.handle, 'keeper');

  // === Goal-line trigger (sensor) ===
  const goalSensorRigidBodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
    0,
    GOAL_HEIGHT / 2,
    -PENALTY_DISTANCE - 0.05
  );
  const goalSensorBody = world.createRigidBody(goalSensorRigidBodyDesc);
  const goalSensorColliderDesc = RAPIER.ColliderDesc.cuboid(GOAL_WIDTH / 2, GOAL_HEIGHT / 2, 0.05).setSensor(true);
  const goalSensor = world.createCollider(goalSensorColliderDesc, goalSensorBody);
  entityMap.set(goalSensor.handle, 'goal-sensor');

  const state: PhysicsState = {
    ball: { position: { x: 0, y: BALL_RADIUS, z: 0 }, velocity: { x: 0, y: 0, z: 0 } },
    keeper: { position: { x: 0, y: 1, z: -PENALTY_DISTANCE } },
    ballSettlingTime: 0,
    hitWoodwork: false,
    ballSinceGoal: false,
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
 */
export function stepPhysics(
  world: World,
  state: PhysicsState,
  ballBodyHandle: RigidBodyHandle,
  entityMap: Map<number, EntityType>,
  eventQueue: EventQueue
): {
  goalDetected: boolean;
  saveDetected: boolean;
  ballSettled: boolean;
} {
  // Step the world
  world.step(eventQueue);

  // Get ball body
  const ballBody = world.getRigidBody(ballBodyHandle);
  if (!ballBody) {
    return { goalDetected: false, saveDetected: false, ballSettled: false };
  }

  // Update ball position and velocity in state
  const ballPos = ballBody.translation();
  state.ball.position = { x: ballPos.x, y: ballPos.y, z: ballPos.z };
  const ballVel = ballBody.linvel();
  state.ball.velocity = { x: ballVel.x, y: ballVel.y, z: ballVel.z };

  // Check ball settling
  const ballSpeed = Math.sqrt(ballVel.x ** 2 + ballVel.y ** 2 + ballVel.z ** 2);
  if (ballSpeed < 0.05) {
    state.ballSettlingTime++;
  } else {
    state.ballSettlingTime = 0;
  }
  const ballSettled = state.ballSettlingTime >= 30;

  // Process collision events
  let goalDetected = false;
  let saveDetected = false;

  eventQueue.drainCollisionEvents((handle1: number, handle2: number, started: boolean) => {
    const type1 = entityMap.get(handle1);
    const type2 = entityMap.get(handle2);

    if (started) {
      // Goal sensor + ball started contact = GOAL
      if ((type1 === 'goal-sensor' && type2 === 'ball') || (type1 === 'ball' && type2 === 'goal-sensor')) {
        goalDetected = true;
      }

      // Keeper + ball contact (before goal) = SAVE
      if (
        (type1 === 'keeper' && type2 === 'ball') ||
        (type1 === 'ball' && type2 === 'keeper')
      ) {
        if (!goalDetected) {
          saveDetected = true;
        }
      }

      // Frame (posts/crossbar) + ball = mark woodwork
      if (
        (type1 === 'frame' && type2 === 'ball') ||
        (type1 === 'ball' && type2 === 'frame')
      ) {
        state.hitWoodwork = true;
      }
    }
  });

  return { goalDetected, saveDetected, ballSettled };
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
 * Set the ball's position and velocity.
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
  }
}

/**
 * Free the physics world.
 */
export function freePhysicsWorld(world: World): void {
  world.free();
}
