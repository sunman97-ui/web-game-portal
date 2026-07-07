/**
 * Striker game factory with dependency injection.
 * Supports real rendering/physics or test fakes via deps parameter.
 */

import * as THREE from 'three';
import type { GameFactory, GameInstance } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import { createPhysicsWorld, freePhysicsWorld, stepPhysics } from './physics';
import { createRenderer } from './render/renderer';
import { createWorld, updateCameraAspect } from './render/world';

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
    eventQueue,
  } = physics;

  // === Create renderer ===
  const rendererInstance = createRendererImpl(ctx.container);
  const { resize: resizeRenderer, render: renderFrame, dispose: disposeRenderer, forceContextLoss } = rendererInstance;

  // === Create world ===
  const { scene, camera, ball, disposables } = createWorld(ctx.container.clientWidth, ctx.container.clientHeight);

  // === Physics accumulator ===
  let accumulatedTime = 0;
  const PHYSICS_STEP = 1000 / 60; // 1/60s in ms

  // === Create loop ===
  const loop = createLoop((deltaMs) => {
    // Accumulate delta time for fixed physics step
    accumulatedTime += deltaMs;

    // Step physics at fixed 1/60s
    while (accumulatedTime >= PHYSICS_STEP) {
      stepPhysics(
        world,
        physicsState,
        ballBodyHandle,
        entityMap,
        eventQueue
      );

      // TODO: M3 - wire shot outcome detection here

      accumulatedTime -= PHYSICS_STEP;
    }

    // Update ball position in scene
    const ballPos = physicsState.ball.position;
    ball.position.set(ballPos.x, ballPos.y, ballPos.z);

    // Render
    renderFrame(scene, camera);
  });

  // === Create input ===
  const input = createInputBinder();

  // Add escape to exit
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'Escape') {
      ctx.requestExit();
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

      // 4. Dispose renderer then force context loss
      disposeRenderer();
      forceContextLoss();

      // 5. Free Rapier world
      freePhysicsWorld(world);

      // 6. Remove all DOM children the game appended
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
