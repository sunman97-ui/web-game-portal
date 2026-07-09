/**
 * Striker game factory with dependency injection.
 * Supports real rendering/physics or test fakes via deps parameter.
 * M4: Complete scene state machine (menu → training | match → results → menu).
 */

import * as THREE from 'three';
import type { GameFactory, GameInstance } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import { createPhysicsWorld, freePhysicsWorld, stepPhysics, resetShot, setBallState, setKeeperPosition } from './physics';
import { createRenderer } from './render/renderer';
import { createWorld, updateCameraAspect } from './render/world';
import { createUI } from './ui';
import { loadModel as loadModelReal, type LoadedModel } from './render/assets';
import PLAYER_GLB from './assets/player.glb?url';
import {
  createMenuScene,
  createTrainingScene,
  createMatchScene,
  createResultsScene,
  trainingStartNewShot,
  trainingEnterPowerStage,
  trainingBeginStrike,
  trainingRecordOutcome,
  trainingResetForNextShot,
  matchStartNewShot,
  matchEnterPowerStage,
  matchBeginStrike,
  matchRecordOutcome,
  matchResetForNextShot,
  type GameScene,
} from './scenes';
import { confirmAim, moveAim, tickPowerMeter, confirmPower, computeShotVelocity } from './logic/shot';
import { selectDiveZone, getKeeperTargetPosition, getShotZone, recordShot } from './logic/keeper';
import { getDifficulty, KEEPER_DIVE_TIME_MS, BALL_RADIUS } from './logic/constants';
import { recordGoal, recordStop, isMatchFinished, nextRound } from './logic/match';
import { deserializeCareer, serializeCareer, tickCareer } from './logic/career';
import type { ShotOutcome } from './physics';

export type CreateRenderer = typeof createRenderer;
export type CreatePhysics = typeof createPhysicsWorld;
export type LoadModel = typeof loadModelReal;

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
  loadModel?: LoadModel;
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

  // === Load animated character ===
  const loadModelImpl = deps.loadModel || loadModelReal;
  const loadedChar: LoadedModel = await loadModelImpl(PLAYER_GLB);
  loadedChar.scene.position.set(-5, 0, -5);
  scene.add(loadedChar.scene);

  let mixer: THREE.AnimationMixer | null = null;
  if (loadedChar.animations.length > 0) {
    mixer = new THREE.AnimationMixer(loadedChar.scene);
    const idleClip = loadedChar.animations.find(a => a.name === 'Idle');
    if (idleClip) {
      const action = mixer.clipAction(idleClip);
      action.play();
    }
  }

  // === Create UI ===
  const ui = createUI(ctx.container);

  // === Career management ===
  let career = deserializeCareer(ctx.storage.get('career'));

  // === Game state ===
  let currentScene: GameScene = createMenuScene();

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
  };

  // === Helper: Initialize a new shot ===
  function initializeNewShot(): void {
    if (currentScene.type === 'training') {
      currentScene = trainingStartNewShot(currentScene);
    } else if (currentScene.type === 'match') {
      currentScene = matchStartNewShot(currentScene);
    }

    ui.hideOutcome();
    resetShot(world, physicsState, ballBodyHandle);

    // Reset keeper position
    keeperDive.active = false;
    keeper.position.set(0, 1, -11);
    keeper.rotation.set(0, 0, 0);
    setKeeperPosition(world, keeperBodyHandle, 0, 1, -11);

    // Select keeper dive zone
    if (currentScene.type === 'training') {
      currentScene.shotFlow.keeperState = selectDiveZone(
        currentScene.shotFlow.keeperState,
        getDifficulty(career.rating)
      );
    } else if (currentScene.type === 'match') {
      currentScene.shotFlow.keeperState = selectDiveZone(
        currentScene.shotFlow.keeperState,
        getDifficulty(career.rating)
      );
    }
  }

  // === Helper: Record outcome and display ===
  function handleOutcome(outcome: ShotOutcome): void {
    if (!outcome || currentScene.type !== 'training' && currentScene.type !== 'match') return;

    // Record in game state
    if (currentScene.type === 'training') {
      currentScene = trainingRecordOutcome(currentScene, outcome);
    } else if (currentScene.type === 'match') {
      // Apply to match state
      if (outcome === 'goal') {
        currentScene.matchState = recordGoal(currentScene.matchState);
      } else {
        currentScene.matchState = recordStop(currentScene.matchState);
      }
      currentScene = matchRecordOutcome(currentScene, outcome);

      // Update HUD
      ui.updateMatchHUD(currentScene.matchState.round, currentScene.matchState.playerGoals, currentScene.matchState.stops);
    }

    ui.showOutcome(outcome);
    outcomeShowTime = 0;
  }

  // === Helper: Strike the ball ===
  function strikeTheBall(): void {
    const shotFlow = currentScene.type === 'training' || currentScene.type === 'match'
      ? currentScene.shotFlow
      : null;

    if (!shotFlow) return;

    const { vx, vy, vz, effectiveAimX, aimHeight } = computeShotVelocity(shotFlow.shotState);
    setBallState(world, ballBodyHandle, 0, BALL_RADIUS, 0, vx, vy, vz);

    // Record shot in keeper history so difficulty adaptation learns the player's pattern
    const zone = getShotZone(effectiveAimX, aimHeight);
    shotFlow.keeperState = recordShot(shotFlow.keeperState, zone);

    // Start keeper dive animation
    const keeperTarget = getKeeperTargetPosition(shotFlow.keeperState.diveZone!);
    keeperDive.active = true;
    keeperDive.startTime = 0;
    keeperDive.startPos = { x: 0, y: 1, z: -11 };
    keeperDive.targetPos = { x: keeperTarget.x, y: keeperTarget.y, z: -11 };
  }

  // === Helper: Transition to menu ===
  function transitionToMenu(): void {
    ui.hideMenuButtons();
    ui.hideMatchHUD();
    ui.hideResultsScreen();

    // Reset keeper (in case mid-dive when transitioning)
    keeperDive.active = false;
    keeper.position.set(0, 1, -11);
    keeper.rotation.set(0, 0, 0);
    setKeeperPosition(world, keeperBodyHandle, 0, 1, -11);

    currentScene = createMenuScene();
    showMenuUI();
  }

  // === Helper: Show menu UI ===
  function showMenuUI(): void {
    ui.showMenuButtons(
      () => {
        // Training clicked
        ui.hideMenuButtons();
        currentScene = createTrainingScene();
        initializeNewShot();
      },
      () => {
        // Match clicked
        ui.hideMenuButtons();
        currentScene = createMatchScene();
        initializeNewShot();
        ui.updateMatchHUD(1, 0, 0);
      },
      () => {
        // Exit clicked
        ctx.requestExit();
      }
    );
  }

  // === Create loop ===
  const loop = createLoop((deltaMs) => {
    // === Handle scene-specific input ===
    if (currentScene.type === 'training' || currentScene.type === 'match') {
      // Update aim
      if (currentScene.shotFlow.state === 'aiming') {
        currentScene.shotFlow.shotState = moveAim(currentScene.shotFlow.shotState, inputState.aimDirection, deltaMs);
        ui.updateAimReticle(currentScene.shotFlow.shotState.aimX);
      }

      // Update power meter
      if (currentScene.shotFlow.state === 'powering') {
        currentScene.shotFlow.shotState = tickPowerMeter(currentScene.shotFlow.shotState, deltaMs);
        ui.updatePowerMeter(currentScene.shotFlow.shotState.power);
      }
    }

    // === Update keeper dive animation ===
    if (keeperDive.active && (currentScene.type === 'training' || currentScene.type === 'match')) {
      keeperDive.startTime += deltaMs;
      const progress = Math.min(keeperDive.startTime / KEEPER_DIVE_TIME_MS, 1);

      const x = keeperDive.startPos.x + (keeperDive.targetPos.x - keeperDive.startPos.x) * progress;
      const z = keeperDive.startPos.z + (keeperDive.targetPos.z - keeperDive.startPos.z) * progress;

      // Vertical y: arc based on dive zone
      const diveZone = currentScene.shotFlow.keeperState.diveZone;
      const isLow = diveZone && diveZone.includes('low');
      let y = keeperDive.startPos.y + (keeperDive.targetPos.y - keeperDive.startPos.y) * progress;
      if (isLow) {
        y -= 0.35 * Math.sin(progress * Math.PI);
      } else {
        y += 0.25 * Math.sin(progress * Math.PI);
      }

      keeper.position.set(x, y, z);

      // Body tilt for left/right zones (visual-only; collider only tracks x/y position)
      // IMPORTANT: Camera looks down −z, so POSITIVE rotation.z tips the head toward −x (left).
      // Left dives: +progress * 1.2; right dives: −progress * 1.2. This makes hands lead the dive.
      // (Do not "fix" the sign convention — it was deliberately set this way in M3.)
      if (diveZone) {
        if (diveZone.includes('left')) {
          keeper.rotation.z = progress * 1.2; // positive = tilt toward −x (left side)
        } else if (diveZone.includes('right')) {
          keeper.rotation.z = -progress * 1.2; // negative = tilt toward +x (right side)
        } else {
          keeper.rotation.z = 0;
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

        if (currentScene.type === 'training') {
          currentScene = trainingResetForNextShot(currentScene);
          initializeNewShot();
        } else if (currentScene.type === 'match') {
          // Check if match is finished
          if (isMatchFinished(currentScene.matchState)) {
            // Transition to results
            const careerBefore = career;
            const isWin = currentScene.matchState.outcome === 'player-win';
            const careerAfter = tickCareer(career, currentScene.matchState.playerGoals, isWin);
            career = careerAfter;

            // Save career
            ctx.storage.set('career', serializeCareer(careerAfter));

            // Report score
            ctx.reportScore(careerAfter.rating);

            const matchState = currentScene.matchState;
            currentScene = createResultsScene(
              matchState.outcome,
              matchState.playerGoals,
              matchState.stops,
              careerBefore,
              careerAfter
            );

            ui.hideMatchHUD();
            ui.showResultsScreen(
              currentScene.matchOutcome,
              currentScene.matchGoals,
              currentScene.matchStops,
              currentScene.careerBefore.rating,
              currentScene.careerAfter.rating,
              () => {
                transitionToMenu();
              }
            );
          } else {
            // Next shot in match
            currentScene.matchState = nextRound(currentScene.matchState);
            currentScene = matchResetForNextShot(currentScene);
            initializeNewShot();
            ui.updateMatchHUD(currentScene.matchState.round, currentScene.matchState.playerGoals, currentScene.matchState.stops);
          }
        }
      }
    }

    // === Step physics ===
    accumulatedTime += deltaMs;

    while (accumulatedTime >= PHYSICS_STEP) {
      const { outcome } = stepPhysics(world, physicsState, ballBodyHandle, entityMap, eventQueue);

      // Detect outcome during striking
      if (outcome && (currentScene.type === 'training' || currentScene.type === 'match') &&
          currentScene.shotFlow.state === 'striking') {
        handleOutcome(outcome);
      }

      accumulatedTime -= PHYSICS_STEP;
    }

    // === Update ball position in scene ===
    const ballPos = physicsState.ball.position;
    ball.position.set(ballPos.x, ballPos.y, ballPos.z);

    // === Update animation mixer ===
    if (mixer) {
      mixer.update(deltaMs / 1000);
    }

    // === Render ===
    renderFrame(scene, camera);
  });

  // === Create input ===
  const input = createInputBinder();

  // Escape: menu→requestExit, training/match/results→menu
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'Escape') {
      if (currentScene.type === 'menu') {
        ctx.requestExit();
      } else if (currentScene.type === 'training' || currentScene.type === 'match' || currentScene.type === 'results') {
        transitionToMenu();
      }
    }
  });

  // Left arrow: aim left
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'ArrowLeft' && (currentScene.type === 'training' || currentScene.type === 'match')) {
      inputState.aimDirection = -1;
    }
  });

  // Right arrow: aim right
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'ArrowRight' && (currentScene.type === 'training' || currentScene.type === 'match')) {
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
    if ((event.code === 'Space' || event.key === 'Enter') &&
        (currentScene.type === 'training' || currentScene.type === 'match')) {
      event.preventDefault();

      if (currentScene.shotFlow.state === 'aiming') {
        // Confirm aim, enter power stage
        currentScene.shotFlow.shotState = confirmAim(currentScene.shotFlow.shotState);
        if (currentScene.type === 'training') {
          currentScene = trainingEnterPowerStage(currentScene);
        } else if (currentScene.type === 'match') {
          currentScene = matchEnterPowerStage(currentScene);
        }
        inputState.powerKeyDown = true;
      } else if (currentScene.shotFlow.state === 'powering') {
        // Lock power, strike
        currentScene.shotFlow.shotState = confirmPower(currentScene.shotFlow.shotState);
        if (currentScene.type === 'training') {
          currentScene = trainingBeginStrike(currentScene);
        } else if (currentScene.type === 'match') {
          currentScene = matchBeginStrike(currentScene);
        }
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
      // Show menu on start
      showMenuUI();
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

      // 2.5. Dispose loaded character
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(loadedChar.scene);
      }
      loadedChar.scene.traverse((obj) => {
        if (obj instanceof THREE.SkinnedMesh) {
          obj.skeleton.boneTexture?.dispose();
        }
      });
      for (const d of loadedChar.disposables) {
        d.dispose();
      }
      scene.remove(loadedChar.scene);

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
