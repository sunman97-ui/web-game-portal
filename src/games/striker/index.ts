/**
 * Striker game factory with dependency injection.
 * Supports real rendering/physics or test fakes via deps parameter.
 */

import * as THREE from 'three';
import type { GameFactory, GameInstance } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import { createPhysicsWorld, freePhysicsWorld, stepPhysics, resetShot, setBallState, setKeeperPosition } from './physics';
import { createRenderer } from './render/renderer';
import { createWorld, updateCameraAspect } from './render/world';
import { createUI } from './ui';
import { createTrainingScene, startNewShot, recordOutcome, resetForNextShot, enterPowerStage, beginStrike } from './scenes';
import { confirmAim, moveAim, tickPowerMeter, confirmPower, computeShotVelocity } from './logic/shot';
import { selectDiveZone, getKeeperTargetPosition } from './logic/keeper';
import { getDifficulty, KEEPER_DIVE_TIME_MS, BALL_RADIUS } from './logic/constants';
import type { ShotOutcome } from './physics';

export type CreateRenderer = typeof createRenderer;
export type CreatePhysics = typeof createPhysicsWorld;

export interface RendererInstance {
  renderer: THREE.WebGLRenderer;
  resize(width: number, height: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
  forceContextLoss(): void;
}

export type PhysicsInstance = Awaited<ReturnType<typeof createPhysicsWorld>>;

export interface GameDependencies {
  createRenderer?: CreateRenderer;
  createPhysics?: CreatePhysics;
}

/**
 * Core game implementation with dependency injection.
 * This can be tested by passing mock implementations in deps.
 */
export async function createStrikerGame(
  ctx: import('../../platform/game-api').GameContext,
  deps: GameDependencies = {}
): Promise<GameInstance> {
  // Use real implementations by default
  const createRendererImpl = deps.createRenderer || createRenderer;
  const createPhysicsImpl = deps.createPhysics || createPhysicsWorld;

  // === Create physics ===
  const physics = await createPhysicsImpl();
  const {
    world,
    state: physicsState,
    entityMap,
    ballBodyHandle,
    keeperBodyHandle,
    eventQueue,
  } = physics;

  // === Create renderer ===
  const rendererInstance = createRendererImpl(ctx.container);
  const { resize: resizeRenderer, render: renderFrame, dispose: disposeRenderer, forceContextLoss } = rendererInstance;

  // === Create world ===
  const { scene, camera, ball, keeper, disposables } = createWorld(ctx.container.clientWidth, ctx.container.clientHeight);

  // === Create UI ===
  const ui = createUI(ctx.container);

  // === Create training scene ===
  let trainingScene = createTrainingScene();

  // === Keeper dive animation state ===
  interface KeeperDiveState {
    active: boolean;
    startTime: number;
    startPos: { x: number; y: number; z: number };
    targetPos: { x: number; y: number; z: number };
  }
  const keeperDive: KeeperDiveState = {
    active: false,
    startTime: 0,
    startPos: { x: 0, y: 1, z: -11 },
    targetPos: { x: 0, y: 1, z: -11 },
  };

  // === Outcome display state ===
  let outcomeShowTime: number | null = null;
  const OUTCOME_DISPLAY_MS = 2000;

  // === Physics accumulator ===
  let accumulatedTime = 0;
  const PHYSICS_STEP = 1000 / 60; // 1/60s in ms

  // === Input state ===
  const inputState = {
    aimDirection: 0 as -1 | 0 | 1,
    powerKeyDown: false,
    powerLockTime: 0,
  };

  // === Helper: start a new shot ===
  function startNewShotFlow(): void {
    trainingScene = startNewShot(trainingScene);
    ui.hideOutcome();
    resetShot(world, physicsState, ballBodyHandle);

    // Reset keeper to start position
    keeperDive.active = false;
    keeper.position.set(0, 1, -11);
    keeper.rotation.set(0, 0, 0);
    setKeeperPosition(world, keeperBodyHandle, 0, 1, -11);

    trainingScene.keeperState = selectDiveZone(
      trainingScene.keeperState,
      getDifficulty(50) // TODO: M4 - use actual career rating
    );
  }

  // === Helper: record and display outcome ===
  function recordOutcomeFlow(outcome: Exclude<ShotOutcome, null>): void {
    trainingScene = recordOutcome(trainingScene, outcome as 'goal' | 'save' | 'miss' | 'post');
    ui.showOutcome(outcome);
    outcomeShowTime = 0;
    // Keeper dive has ended by this point
  }

  // === Helper: strike the ball ===
  function strikeTheBall(): void {
    const velocity = computeShotVelocity(trainingScene.shotState);
    setBallState(
      world,
      ballBodyHandle,
      0,
      BALL_RADIUS,
      0,
      velocity.vx,
      velocity.vy,
      velocity.vz
    );

    // Start keeper dive animation
    const keeperTarget = getKeeperTargetPosition(trainingScene.keeperState.diveZone!);
    keeperDive.active = true;
    keeperDive.startTime = 0;
    keeperDive.startPos = { x: 0, y: 1, z: -11 }; // keeper start position
    keeperDive.targetPos = { x: keeperTarget.x, y: keeperTarget.y, z: -11 };
    keeper.position.copy(new THREE.Vector3(keeperDive.startPos.x, keeperDive.startPos.y, keeperDive.startPos.z));
  }

  // === Create loop ===
  const loop = createLoop((deltaMs) => {

    // === Update aim (during aim stage) ===
    if (trainingScene.state === 'aiming') {
      trainingScene.shotState = moveAim(trainingScene.shotState, inputState.aimDirection, deltaMs);
      ui.updateAimReticle(trainingScene.shotState.aimX);
    }

    // === Update power meter (during power stage) ===
    if (trainingScene.state === 'powering') {
      trainingScene.shotState = tickPowerMeter(trainingScene.shotState, deltaMs);
      ui.updatePowerMeter(trainingScene.shotState.power);
    }

    // === Update keeper dive animation ===
    if (keeperDive.active) {
      keeperDive.startTime += deltaMs;
      const progress = Math.min(keeperDive.startTime / KEEPER_DIVE_TIME_MS, 1);

      // Lateral x: linear interpolation
      const x = keeperDive.startPos.x + (keeperDive.targetPos.x - keeperDive.startPos.x) * progress;
      const z = keeperDive.startPos.z + (keeperDive.targetPos.z - keeperDive.startPos.z) * progress;

      // Vertical y: arc based on dive zone (low = dip down, high = overshoot up)
      const diveZone = trainingScene.keeperState.diveZone;
      const isLow = diveZone && diveZone.includes('low');
      let y = keeperDive.startPos.y + (keeperDive.targetPos.y - keeperDive.startPos.y) * progress;
      if (isLow) {
        // Low dives: dip down arc (negative sine bump)
        y -= 0.35 * Math.sin(progress * Math.PI);
      } else {
        // High dives: overshoot up arc (positive sine bump)
        y += 0.25 * Math.sin(progress * Math.PI);
      }

      keeper.position.set(x, y, z);

      // Body tilt for left/right zones (visual only).
      // Camera looks down -z, so a POSITIVE z-rotation tips the head toward -x
      // (the 'left' zone side) — head/hands must lead the dive, not the feet.
      if (diveZone) {
        if (diveZone.includes('left')) {
          keeper.rotation.z = progress * 1.2; // head leads toward -x
        } else if (diveZone.includes('right')) {
          keeper.rotation.z = -progress * 1.2; // head leads toward +x
        } else {
          keeper.rotation.z = 0; // no tilt for centre
        }
      }

      setKeeperPosition(world, keeperBodyHandle, x, y, z);

      if (progress >= 1) {
        keeperDive.active = false;
      }
    }

    // === Update outcome display ===
    if (outcomeShowTime !== null) {
      outcomeShowTime += deltaMs;
      if (outcomeShowTime >= OUTCOME_DISPLAY_MS) {
        outcomeShowTime = null;
        trainingScene = resetForNextShot(trainingScene);
        startNewShotFlow();
      }
    }

    // === Accumulate delta time for fixed physics step ===
    accumulatedTime += deltaMs;

    // === Step physics at fixed 1/60s ===
    while (accumulatedTime >= PHYSICS_STEP) {
      const { outcome } = stepPhysics(world, physicsState, ballBodyHandle, entityMap, eventQueue);

      // === Outcome detection: resolve and display ===
      if (outcome && trainingScene.state === 'striking') {
        recordOutcomeFlow(outcome);
      }

      accumulatedTime -= PHYSICS_STEP;
    }

    // === Update ball position in scene ===
    const ballPos = physicsState.ball.position;
    ball.position.set(ballPos.x, ballPos.y, ballPos.z);

    // === Render ===
    renderFrame(scene, camera);
  });

  // === Create input ===
  const input = createInputBinder();

  // Escape to exit
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'Escape') {
      ctx.requestExit();
    }
  });

  // Left arrow: aim left
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      inputState.aimDirection = -1;
    }
  });

  // Right arrow: aim right
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'ArrowRight') {
      inputState.aimDirection = 1;
    }
  });

  // Stop aiming when arrow key is released
  input.on<KeyboardEvent>(window, 'keyup', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      inputState.aimDirection = 0;
    }
  });

  // Space: confirm aim → power, or lock power → strike
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.code === 'Space' || event.key === 'Enter') {
      event.preventDefault();

      if (trainingScene.state === 'aiming') {
        // Confirm aim, enter power stage
        trainingScene.shotState = confirmAim(trainingScene.shotState);
        trainingScene = enterPowerStage(trainingScene);
        inputState.powerKeyDown = true;
      } else if (trainingScene.state === 'powering') {
        // Lock power, strike
        trainingScene.shotState = confirmPower(trainingScene.shotState);
        trainingScene = beginStrike(trainingScene);
        strikeTheBall();
        inputState.powerKeyDown = false;
      }
    }
  });

  // === Resize handling ===
  const handleResize = (width: number, height: number) => {
    resizeRenderer(width, height);
    updateCameraAspect(camera, width, height);
  };

  // === Game lifecycle ===
  let audioUnsubscribe: (() => void) | null = null;

  return {
    start() {
      loop.start();
      audioUnsubscribe = ctx.audio.onMuteChange(() => {
        // Silence game audio when muted (M5: implement actual audio)
      });
      // Start first shot flow on game start
      startNewShotFlow();
    },

    pause() {
      loop.stop();
    },

    resume() {
      loop.start();
    },

    resize(width: number, height: number) {
      handleResize(width, height);
    },

    destroy() {
      // === Destruction per §4.4 checklist ===

      // 1. Stop loop (cancels RAF)
      loop.stop();

      // 2. Dispose input + unsubscribe audio
      input.dispose();
      if (audioUnsubscribe) {
        audioUnsubscribe();
      }

      // 3. Traverse Three scene and dispose geometry/material/texture
      scene.traverse((obj: THREE.Object3D) => {
        if (obj instanceof THREE.Mesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) {
            mesh.geometry.dispose();
          }
          if (mesh.material) {
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) {
              material.dispose();
            }
          }
        }
      });

      // Also dispose from the registered disposables list
      for (const disposable of disposables) {
        disposable.dispose();
      }

      // 4. Dispose UI
      ui.dispose();

      // 5. Dispose renderer then force context loss
      disposeRenderer();
      forceContextLoss();

      // 6. Free Rapier world
      freePhysicsWorld(world);

      // 7. Remove all DOM children the game appended
      while (ctx.container.firstChild) {
        ctx.container.removeChild(ctx.container.firstChild);
      }
    },
  };
}

/**
 * Default factory export that implements the GameFactory contract.
 * This is what the shell loads and calls.
 */
const createGame: GameFactory = (ctx) => {
  return createStrikerGame(ctx);
};

export default createGame;
