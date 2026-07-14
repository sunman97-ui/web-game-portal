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
import { createCrowd, type Crowd } from './render/crowd';
import { createBallTrail, type BallTrail } from './render/ballTrail';
import { createCameraShake } from './render/cameraShake';
import { createUI } from './ui';
import { loadModel as loadModelReal, type LoadedModel } from './render/assets';
import { createStrikerAudio, type CreateAudio } from './audio';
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
import { selectDiveZone, getKeeperTargetPosition, getShotZone, recordShot, type KeeperZone } from './logic/keeper';
import { getDifficulty, KEEPER_BASE_Y, KEEPER_DIVE_TIME_MS, DIVE_CLIP_TIMESCALE, BALL_RADIUS, PENALTY_DISTANCE, PLAYER_IDLE_POS, PLAYER_STRIKE_POS, CHARACTER_SCALE } from './logic/constants';
import { recordGoal, recordStop, isMatchFinished, nextRound } from './logic/match';
import { deserializeCareer, serializeCareer, tickCareer } from './logic/career';
import type { ShotOutcome } from './physics';

export type CreateRenderer = typeof createRenderer;
export type CreatePhysics = typeof createPhysicsWorld;
export type LoadModel = typeof loadModelReal;
export type { CreateAudio };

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
  createAudio?: CreateAudio;
}

/**
 * Clip inventory contract (docs/striker-visuals-plan.md §3b). Every character GLB must
 * carry all of these; a missing one is a failed export, not a runtime fallback case.
 */
const REQUIRED_CLIPS = ['Idle', 'RunKick', 'Celebrate', 'DiveL', 'DiveR'] as const;

/**
 * Throw if a loaded model is missing any clip the game wires up.
 * A missing RunKick in particular leaves the deferred launch unreachable (it is gated on
 * playerRunKickAction), which soft-locks every shot with no outcome and no error — fail here.
 */
function assertClipInventory(model: LoadedModel, role: string): void {
  const present = new Set(model.animations.map((clip) => clip.name));
  const missing = REQUIRED_CLIPS.filter((name) => !present.has(name));
  if (missing.length > 0) {
    throw new Error(
      `striker: ${role} model is missing required animation clip(s): ${missing.join(', ')}. ` +
        `Found: ${present.size > 0 ? [...present].join(', ') : '(none)'}.`
    );
  }
}

/**
 * Release everything a loaded model owns: mixer bindings, skeleton bone textures, the
 * loader-registered disposables, and its place in the scene graph.
 *
 * `mixer` is null when a model is released before its mixer exists (factory acquisition
 * failure). uncacheRoot MUST be given the mixer's own root: the keeper's mixer is rooted on
 * its container group, not on the GLB scene, and uncacheRoot matches on root.uuid — passing
 * the wrong object makes it a silent no-op.
 */
function releaseModel(model: LoadedModel, mixer: THREE.AnimationMixer | null): void {
  if (mixer) {
    mixer.stopAllAction();
    mixer.uncacheRoot(mixer.getRoot());
  }
  model.scene.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh) {
      obj.skeleton.boneTexture?.dispose();
    }
  });
  for (const disposable of model.disposables) {
    disposable.dispose();
  }
  model.scene.parent?.remove(model.scene);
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
  const loadModelImpl = deps.loadModel || loadModelReal;
  const createAudioImpl = deps.createAudio || createStrikerAudio;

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

  // === Resource acquisition ===
  // Everything below is created before the factory returns, so the factory — not the shell —
  // owns releasing it if acquisition throws: the stage only calls destroy() on an instance it
  // actually received (src/shell/stage.ts), so a rejected factory would otherwise strand a
  // WebGL context and a rapier world on every failed mount.
  const acquired = await (async () => {
    let renderer: RendererInstance | undefined;
    let world3d: ReturnType<typeof createWorld> | undefined;
    let player: LoadedModel | undefined;
    let goalkeeper: LoadedModel | undefined;
    let crowd: Crowd | undefined;
    let ballTrail: BallTrail | undefined;

    try {
      // === Create renderer ===
      renderer = createRendererImpl(ctx.container);

      // === Create world ===
      const maxAnisotropy = renderer.renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
      world3d = createWorld(ctx.container.clientWidth, ctx.container.clientHeight, maxAnisotropy);

      // === Crowd (M4): consumes the seat anchors createWorld()/buildStadium() already computed.
      // Registered into world3d.disposables immediately so a later acquisition failure (e.g. a
      // failed model load below) releases it via the existing disposables drain in the catch.
      crowd = createCrowd(world3d.seatAnchors);
      world3d.scene.add(crowd.mesh);
      world3d.disposables.push(...crowd.disposables);

      // === Ball trail (M5): pooled, added empty; start()/update()/clear() driven from the loop.
      ballTrail = createBallTrail();
      world3d.scene.add(ballTrail.mesh);
      world3d.disposables.push(...ballTrail.disposables);

      // === Load two rigged characters (both use player.glb; differentiated by kit colour) ===
      player = await loadModelImpl(PLAYER_GLB);
      goalkeeper = await loadModelImpl(PLAYER_GLB);

      // Both models come from the same GLB today, so the second check is redundant — assert it
      // anyway: a future split keeper GLB (or a per-mount loader cache) must not silently lose
      // coverage.
      assertClipInventory(player, 'player');
      assertClipInventory(goalkeeper, 'keeper');

      return { renderer, world3d, player, goalkeeper, crowd, ballTrail };
    } catch (error) {
      // Release in reverse acquisition order, then rethrow unchanged so the shell's error panel
      // still fires. No mixers exist at this point — pass null explicitly rather than assume it.
      for (const model of [goalkeeper, player]) {
        if (model) releaseModel(model, null);
      }
      if (world3d) {
        for (const disposable of world3d.disposables) {
          disposable.dispose();
        }
      }
      if (renderer) {
        // Dispose after the world disposables so GL-backed resources go while the context lives.
        renderer.dispose();
        renderer.forceContextLoss();
      }
      freePhysicsWorld(world);
      throw error;
    }
  })();

  const rendererInstance = acquired.renderer;
  const sceneWorld = acquired.world3d;
  const playerModel: LoadedModel = acquired.player;
  const keeperModel: LoadedModel = acquired.goalkeeper;
  const crowd = acquired.crowd;
  const ballTrail = acquired.ballTrail;
  const cameraShake = createCameraShake();

  const { resize: resizeRenderer, render: renderFrame, dispose: disposeRenderer, forceContextLoss } = rendererInstance;
  const { scene, camera, ball, netRipple } = sceneWorld;
  const worldDisposables = sceneWorld.disposables;
  const worldPlayer = sceneWorld.player;
  let keeper = sceneWorld.keeper;

  // Remove placeholder groups from world
  scene.remove(worldPlayer);
  scene.remove(keeper);

  // --- Player setup ---
  playerModel.scene.scale.setScalar(CHARACTER_SCALE);
  playerModel.scene.position.set(PLAYER_IDLE_POS.x, PLAYER_IDLE_POS.y, PLAYER_IDLE_POS.z);
  const yaw = Math.atan2(0 - PLAYER_IDLE_POS.x, 0 - PLAYER_IDLE_POS.z);
  playerModel.scene.rotation.set(0, yaw, 0);
  setKitColor(playerModel.scene, 0xff6b00);
  setFrustumCulled(playerModel.scene);
  scene.add(playerModel.scene);

  // --- Keeper setup (replaces placeholder) ---
  keeperModel.scene.scale.setScalar(CHARACTER_SCALE);
  const keeperContainer = new THREE.Group();
  keeperModel.scene.position.set(0, -1, 0); // GLB origin is at the feet; -1 brings feet to container-local y=0
  keeperContainer.add(keeperModel.scene);
  keeperContainer.position.set(0, KEEPER_BASE_Y, -PENALTY_DISTANCE);
  keeperContainer.rotation.set(0, 0, 0);
  keeper = keeperContainer;
  setKitColor(keeperModel.scene, 0x0066cc);
  setFrustumCulled(keeperModel.scene);
  scene.add(keeper);

  // === Animation mixers (one per character for independent skeletons) ===
  const playerMixer = new THREE.AnimationMixer(playerModel.scene);
  const keeperMixer = new THREE.AnimationMixer(keeper);

  // Track current player animation actions for crossfading
  let playerCurrentAction: THREE.AnimationAction | null = null;
  let playerIdleAction: THREE.AnimationAction | null = null;
  let playerRunKickAction: THREE.AnimationAction | null = null;
  let playerCelebrateAction: THREE.AnimationAction | null = null;

  // Initialize animation actions (build them all upfront for crossfading)
  const idleClip = playerModel.animations.find(a => a.name === 'Idle');
  const runKickClip = playerModel.animations.find(a => a.name === 'RunKick');
  const celebrateClip = playerModel.animations.find(a => a.name === 'Celebrate');

  // Boot-to-ball contact frame in RunKick.glb: frame 14 of 40 @ 30 fps (Blender provenance:
  // one-stride Mixamo retarget, flattened root; see docs/striker-visuals-plan.md §3b).
  const RUNKICK_CONTACT_SEC = 14 / 30;

  if (idleClip) {
    playerIdleAction = playerMixer.clipAction(idleClip);
    playerIdleAction.loop = THREE.LoopRepeat;
    playerIdleAction.play();
    playerCurrentAction = playerIdleAction;
  }
  if (runKickClip) {
    playerRunKickAction = playerMixer.clipAction(runKickClip);
    playerRunKickAction.loop = THREE.LoopOnce;
  }
  if (celebrateClip) {
    playerCelebrateAction = playerMixer.clipAction(celebrateClip);
    playerCelebrateAction.loop = THREE.LoopOnce;
  }

  // Keeper animations: Idle loops at rest; DiveL/DiveR crossfade in when the dive tween starts.
  let keeperCurrentAction: THREE.AnimationAction | null = null;
  let keeperIdleAction: THREE.AnimationAction | null = null;
  let keeperDiveLAction: THREE.AnimationAction | null = null;
  let keeperDiveRAction: THREE.AnimationAction | null = null;
  let keeperCentreDiveToggle = false;

  const keeperIdleClip = keeperModel.animations.find(a => a.name === 'Idle') ?? keeperModel.animations[0];
  const keeperDiveLClip = keeperModel.animations.find(a => a.name === 'DiveL');
  const keeperDiveRClip = keeperModel.animations.find(a => a.name === 'DiveR');

  if (keeperIdleClip) {
    keeperIdleAction = keeperMixer.clipAction(keeperIdleClip);
    keeperIdleAction.loop = THREE.LoopRepeat;
    keeperIdleAction.play();
    keeperCurrentAction = keeperIdleAction;
  }
  if (keeperDiveLClip) {
    keeperDiveLAction = keeperMixer.clipAction(keeperDiveLClip);
    keeperDiveLAction.loop = THREE.LoopOnce;
    keeperDiveLAction.timeScale = DIVE_CLIP_TIMESCALE;
  }
  if (keeperDiveRClip) {
    keeperDiveRAction = keeperMixer.clipAction(keeperDiveRClip);
    keeperDiveRAction.loop = THREE.LoopOnce;
    keeperDiveRAction.timeScale = DIVE_CLIP_TIMESCALE;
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
    startPos: { x: 0, y: KEEPER_BASE_Y, z: -PENALTY_DISTANCE },
    targetPos: { x: 0, y: KEEPER_BASE_Y, z: -PENALTY_DISTANCE },
  };

  // === Deferred launch state (M2b root motion) ===
  // strikeTheBall() computes the shot but does not fire it; the ball/keeper-dive launch
  // is deferred until RunKick reaches boot contact (RUNKICK_CONTACT_SEC).
  interface PendingLaunch {
    vx: number;
    vy: number;
    vz: number;
    keeperTargetX: number;
    keeperTargetY: number;
    diveZone: KeeperZone;
  }
  let pendingLaunch: PendingLaunch | null = null;

  // True only from the instant the deferred launch actually fires until the next shot resets it.
  // pendingLaunch === null alone is ambiguous (it's also null before any strike this shot);
  // this flag makes "has the ball actually launched" an explicit, unambiguous signal for the
  // outcome-detection gate below (regression: the settle detector otherwise resolves 'miss'
  // on the still-stationary ball during the pre-launch run-up window).
  let ballLaunched = false;

  // === Outcome display state ===
  let outcomeShowTime: number | null = null;
  const OUTCOME_DISPLAY_MS = 2000;

  // === Physics accumulator ===
  let accumulatedTime = 0;
  const PHYSICS_STEP = 1000 / 60; // 1/60s in ms

  // === Input state ===
  const inputState = {
    aimDirection: 0 as -1 | 0 | 1,
  };

  // === Audio ===
  const sfx = createAudioImpl(ctx.audio);

  // === Helper: Initialize a new shot ===
  function initializeNewShot(): void {
    sfx.whistle();
    if (currentScene.type === 'training') {
      currentScene = trainingStartNewShot(currentScene);
    } else if (currentScene.type === 'match') {
      currentScene = matchStartNewShot(currentScene);
    }

    ui.hideOutcome();
    ui.hideAimReticle();
    ui.hidePowerMeter();
    ballTrail.clear();
    resetShot(world, physicsState, ballBodyHandle);
    pendingLaunch = null;
    ballLaunched = false;

    // === Reset player animation + root-motion position back to Idle ===
    if (playerCurrentAction && playerIdleAction && playerCurrentAction !== playerIdleAction) {
      playerIdleAction.reset();
      playerIdleAction.setEffectiveWeight(1);
      playerIdleAction.play();
      playerCurrentAction.crossFadeTo(playerIdleAction, 0.15, false);
      playerCurrentAction = playerIdleAction;
    }
    playerModel.scene.position.set(PLAYER_IDLE_POS.x, PLAYER_IDLE_POS.y, PLAYER_IDLE_POS.z);

    // Reset keeper position
    keeperDive.active = false;
    keeper.position.set(0, KEEPER_BASE_Y, -PENALTY_DISTANCE);
    setKeeperPosition(world, keeperBodyHandle, 0, KEEPER_BASE_Y, -PENALTY_DISTANCE);

    // Reset keeper animation back to Idle (in case mid-dive)
    if (keeperCurrentAction && keeperIdleAction && keeperCurrentAction !== keeperIdleAction) {
      keeperIdleAction.reset();
      keeperIdleAction.setEffectiveWeight(1);
      keeperIdleAction.play();
      keeperCurrentAction.crossFadeTo(keeperIdleAction, 0.15, false);
      keeperCurrentAction = keeperIdleAction;
    }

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

    // Flight is over for every outcome (goal/save/miss/post), not just goals.
    ballTrail.clear();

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

    // === Crossfade player animation: RunKick → Celebrate (if goal) ===
    if (outcome === 'goal') {
      sfx.goal();
      if (playerCurrentAction && playerCelebrateAction) {
        playerCelebrateAction.reset();
        playerCelebrateAction.clampWhenFinished = true; // Play once and hold
        playerCelebrateAction.setEffectiveWeight(1);
        playerCelebrateAction.play();
        playerCurrentAction.crossFadeTo(playerCelebrateAction, 0.15, false);
        playerCurrentAction = playerCelebrateAction;
        crowd.triggerGoalReaction();
        netRipple.trigger(physicsState.ball.position.x, physicsState.ball.position.y);
        cameraShake.trigger();
      }
    } else if (outcome === 'save') {
      sfx.save();
    } else if (outcome === 'miss') {
      sfx.miss();
    } else if (outcome === 'post') {
      sfx.woodwork();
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
    sfx.kick();

    // Record shot in keeper history so difficulty adaptation learns the player's pattern
    const zone = getShotZone(effectiveAimX, aimHeight);
    shotFlow.keeperState = recordShot(shotFlow.keeperState, zone);

    // === Crossfade player animation: Idle → RunKick ===
    if (playerCurrentAction && playerRunKickAction) {
      playerRunKickAction.reset();
      playerRunKickAction.clampWhenFinished = true; // Freeze on final frame (follow-through) after the clip plays out
      playerRunKickAction.setEffectiveWeight(1);
      playerRunKickAction.play();
      playerCurrentAction.crossFadeTo(playerRunKickAction, 0.15, false);
      playerCurrentAction = playerRunKickAction;
    }

    // === Defer ball launch + keeper dive until boot contact (RUNKICK_CONTACT_SEC) ===
    // (approved gameplay-timing exception to the physics-frozen rule — see M2 addendum)
    const keeperTarget = getKeeperTargetPosition(shotFlow.keeperState.diveZone!);
    pendingLaunch = {
      vx, vy, vz,
      keeperTargetX: keeperTarget.x,
      keeperTargetY: keeperTarget.y,
      diveZone: shotFlow.keeperState.diveZone!,
    };
  }

  // === Helper: Transition to menu ===
  function transitionToMenu(): void {
    sfx.stopRadio();
    ui.hideMenuButtons();
    ui.hideMatchHUD();
    ui.hideResultsScreen();
    ui.hideOutcome();
    ui.hideAimReticle();
    ui.hidePowerMeter();
    outcomeShowTime = null;

    // Reset player animation + root-motion position back to Idle (in case mid-RunKick/Celebrate)
    pendingLaunch = null;
    ballLaunched = false;
    ballTrail.clear();
    if (playerCurrentAction && playerIdleAction && playerCurrentAction !== playerIdleAction) {
      playerIdleAction.reset();
      playerIdleAction.setEffectiveWeight(1);
      playerIdleAction.play();
      playerCurrentAction.crossFadeTo(playerIdleAction, 0.15, false);
      playerCurrentAction = playerIdleAction;
    }
    playerModel.scene.position.set(PLAYER_IDLE_POS.x, PLAYER_IDLE_POS.y, PLAYER_IDLE_POS.z);

    // Reset keeper (in case mid-dive when transitioning)
    keeperDive.active = false;
    keeper.position.set(0, KEEPER_BASE_Y, -PENALTY_DISTANCE);
    setKeeperPosition(world, keeperBodyHandle, 0, KEEPER_BASE_Y, -PENALTY_DISTANCE);

    if (keeperCurrentAction && keeperIdleAction && keeperCurrentAction !== keeperIdleAction) {
      keeperIdleAction.reset();
      keeperIdleAction.setEffectiveWeight(1);
      keeperIdleAction.play();
      keeperCurrentAction.crossFadeTo(keeperIdleAction, 0.15, false);
      keeperCurrentAction = keeperIdleAction;
    }

    currentScene = createMenuScene();
    showMenuUI();
  }

  // === Helper: Show menu UI ===
  function showMenuUI(): void {
    ui.showMenuButtons(
      () => {
        // Training clicked
        ui.hideMenuButtons();
        sfx.startRadio();
        currentScene = createTrainingScene();
        initializeNewShot();
      },
      () => {
        // Match clicked
        ui.hideMenuButtons();
        sfx.startRadio();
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

  // === 3D helpers ===
  function setKitColor(root: THREE.Object3D, color: number): void {
    root.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of materials) {
          if ('color' in mat && mat.name === 'Shirt') {
            (mat as THREE.MeshStandardMaterial).color.setHex(color);
          }
        }
      }
    });
  }

  function setFrustumCulled(root: THREE.Object3D): void {
    root.traverse(obj => {
      if (obj instanceof THREE.SkinnedMesh) {
        obj.frustumCulled = false;
      }
    });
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

      // Body attitude during the dive now comes from the DiveL/DiveR clip itself (M2c);
      // the procedural rotation.z tilt is retired — see docs/striker-visuals-plan.md M2c addendum.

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

      // Detect outcome during striking — gated on the ball having actually launched, since the
      // ball sits stationary at the penalty spot throughout aim/power/run-up, and the settle
      // detector (SETTLE_SPEED × SETTLE_STEPS ≈ 0.5s) would otherwise resolve a false 'miss'
      // before the deferred launch fires. pendingLaunch === null is checked too since it's the
      // signal that no *new* launch is still in flight-pending (ballLaunched alone would stay
      // true across the whole shot once set, so both together bound the "truly in flight" window).
      if (outcome && (currentScene.type === 'training' || currentScene.type === 'match') &&
          currentScene.shotFlow.state === 'striking' && pendingLaunch === null && ballLaunched) {
        handleOutcome(outcome);
      }

      accumulatedTime -= PHYSICS_STEP;
    }

    // === Update ball position in scene ===
    const ballPos = physicsState.ball.position;
    ball.position.set(ballPos.x, ballPos.y, ballPos.z);
    ballTrail.update(ballPos);

    // === Update animation mixers (player + keeper, independent skeletons) ===
    playerMixer.update(deltaMs / 1000);
    keeperMixer.update(deltaMs / 1000);
    crowd.update(deltaMs / 1000);
    netRipple.update(deltaMs / 1000);
    cameraShake.update(deltaMs / 1000, camera);

    // === Root motion: RunKick lerps the player from idle to strike position ===
    // (approved gameplay-timing exception to the physics-frozen rule — M2 addendum, M2b revision)
    // Trigger is boot contact (RUNKICK_CONTACT_SEC), not clip end: progress — and the launch it
    // gates — reaches 1 at frame 14/30, then the clip keeps playing to frame 40 (follow-through)
    // with the position lerp already clamped at PLAYER_STRIKE_POS.
    if (pendingLaunch && playerRunKickAction) {
      const progress = Math.min(playerRunKickAction.time / RUNKICK_CONTACT_SEC, 1);
      const eased = progress * progress; // ease-in

      playerModel.scene.position.set(
        PLAYER_IDLE_POS.x + (PLAYER_STRIKE_POS.x - PLAYER_IDLE_POS.x) * eased,
        PLAYER_IDLE_POS.y + (PLAYER_STRIKE_POS.y - PLAYER_IDLE_POS.y) * eased,
        PLAYER_IDLE_POS.z + (PLAYER_STRIKE_POS.z - PLAYER_IDLE_POS.z) * eased
      );

      // Boot contact reached: fire the deferred ball launch + keeper dive together.
      // The shot timeout counter starts here, at actual launch, not at power-lock.
      if (progress >= 1) {
        setBallState(world, ballBodyHandle, 0, BALL_RADIUS, 0, pendingLaunch.vx, pendingLaunch.vy, pendingLaunch.vz);
        physicsState.stepsSinceStrike = 0;
        ballTrail.start();

        keeperDive.active = true;
        keeperDive.startTime = 0;
        keeperDive.startPos = { x: 0, y: KEEPER_BASE_Y, z: -PENALTY_DISTANCE };
        keeperDive.targetPos = { x: pendingLaunch.keeperTargetX, y: pendingLaunch.keeperTargetY, z: -PENALTY_DISTANCE };

        // === Crossfade keeper Idle → DiveL/DiveR, chosen from the dive zone ===
        // Centre zones have no dedicated clip yet; alternate L/R (see M2c addendum).
        const isLeftZone = pendingLaunch.diveZone.includes('left');
        const isRightZone = pendingLaunch.diveZone.includes('right');
        let diveAction = isLeftZone ? keeperDiveLAction : isRightZone ? keeperDiveRAction : null;
        if (!diveAction && !isLeftZone && !isRightZone) {
          diveAction = keeperCentreDiveToggle ? keeperDiveRAction : keeperDiveLAction;
          keeperCentreDiveToggle = !keeperCentreDiveToggle;
        }
        if (diveAction && keeperCurrentAction) {
          diveAction.reset();
          diveAction.clampWhenFinished = true;
          diveAction.setEffectiveWeight(1);
          diveAction.play();
          keeperCurrentAction.crossFadeTo(diveAction, 0.1, false);
          keeperCurrentAction = diveAction;
        }

        pendingLaunch = null;
        ballLaunched = true;
      }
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
      if (event.repeat) return;

      if (currentScene.shotFlow.state === 'aiming') {
        // Confirm aim, enter power stage
        currentScene.shotFlow.shotState = confirmAim(currentScene.shotFlow.shotState);
        if (currentScene.type === 'training') {
          currentScene = trainingEnterPowerStage(currentScene);
        } else if (currentScene.type === 'match') {
          currentScene = matchEnterPowerStage(currentScene);
        }
        ui.hideAimReticle();
      } else if (currentScene.shotFlow.state === 'powering') {
        // Lock power, strike
        currentScene.shotFlow.shotState = confirmPower(currentScene.shotFlow.shotState);
        if (currentScene.type === 'training') {
          currentScene = trainingBeginStrike(currentScene);
        } else if (currentScene.type === 'match') {
          currentScene = matchBeginStrike(currentScene);
        }
        ui.hidePowerMeter();
        strikeTheBall();
      }
    }
  });

  // === Resize handling ===
  const handleResize = (width: number, height: number) => {
    resizeRenderer(width, height);
    updateCameraAspect(camera, width, height);
  };

  // === Game lifecycle ===

  return {
    start() {
      loop.start();
      // Show menu on start
      showMenuUI();
    },

    pause() {
      loop.stop();
      // The overlay swallows the keyup, so a key held at the moment of pausing
      // would otherwise still read as down on resume and keep aiming.
      inputState.aimDirection = 0;
      if (currentScene.type !== 'menu') sfx.stopRadio();
    },

    resume() {
      loop.start();
      if (currentScene.type !== 'menu') sfx.startRadio();
    },

    resize(width: number, height: number) {
      handleResize(width, height);
    },

    destroy() {
      // === Destruction per §4.4 checklist ===

      // 1. Stop loop (cancels RAF)
      loop.stop();

      // 2. Dispose input
      input.dispose();

      // 2.5. Dispose audio (closes AudioContext, stops radio, unsubscribes mute)
      sfx.dispose();

      // 2.6. Release loaded models (player + keeper): mixer bindings, bone textures,
      //      loader-registered disposables, scene-graph detach.
      releaseModel(playerModel, playerMixer);
      releaseModel(keeperModel, keeperMixer);
      scene.remove(keeper);

      // 3. Dispose every scene resource via the single world-disposables registry: it already
      // contains a full generic Mesh-traverse sweep (built in render/world.ts, after every mesh
      // was added to the scene) plus the non-Mesh resources that sweep can't reach (pitch
      // texture, net LineSegments, directional light's shadow map). A second traverse here would
      // be pure duplication, not a safety net — see the note in render/world.ts.
      for (const disposable of worldDisposables) {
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
