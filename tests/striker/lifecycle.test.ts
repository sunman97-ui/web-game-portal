/* eslint-disable @typescript-eslint/no-explicit-any */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { GameContext } from '../../src/platform/game-api';
import { ShellAudioBus } from '../../src/platform/audio';
import { createShellStorage } from '../../src/platform/storage';
import { createStrikerGame, type CreateRenderer, type CreatePhysics, type LoadModel, type CreateAudio } from '../../src/games/striker/index';
import type { DisposableResource, LoadedModel } from '../../src/games/striker/render/assets';

/**
 * The clip inventory contract (docs/striker-visuals-plan.md §3b). The factory asserts this at
 * load time, so every fake loader must satisfy it or the mount rejects.
 */
const CLIP_INVENTORY = ['Idle', 'RunKick', 'Celebrate', 'DiveL', 'DiveR'];

function makeClips(names: string[] = CLIP_INVENTORY): THREE.AnimationClip[] {
  // Zero-track clips: enough for clipAction()/crossFadeTo()/mixer.update() to run.
  return names.map((name) => new THREE.AnimationClip(name, 1, []));
}

/** Disposables that record whether the game actually disposed them. */
function makeRecordingDisposables(count = 3): DisposableResource[] {
  return Array.from({ length: count }, () => ({
    disposed: false,
    dispose(this: DisposableResource) {
      this.disposed = true;
    },
  }));
}

/**
 * Fake model loader. Returns a DISTINCT scene per call — the player and keeper are separate
 * Object3Ds in production (one parent each), and sharing one Group would let the keeper's
 * container silently steal the player's model.
 */
function createFakeLoader(clipNames: string[] = CLIP_INVENTORY): {
  loadModel: LoadModel;
  models: LoadedModel[];
} {
  const models: LoadedModel[] = [];
  const loadModel: LoadModel = async () => {
    const model: LoadedModel = {
      scene: new THREE.Group(),
      animations: makeClips(clipNames),
      disposables: makeRecordingDisposables(),
    };
    models.push(model);
    return model;
  };
  return { loadModel, models };
}

function createFakeRenderer(): {
  createRenderer: CreateRenderer;
  dispose: Mock;
  forceContextLoss: Mock;
  render: Mock;
  resize: Mock;
} {
  const dispose = vi.fn();
  const forceContextLoss = vi.fn();
  const render = vi.fn();
  const resize = vi.fn();
  return {
    createRenderer: () => ({ renderer: {} as any, dispose, forceContextLoss, render, resize }),
    dispose,
    forceContextLoss,
    render,
    resize,
  };
}

function createFakePhysics(): { createPhysics: CreatePhysics; free: Mock; step: Mock } {
  const free = vi.fn();
  const step = vi.fn();
  const createPhysics: CreatePhysics = async () => ({
    world: {
      free,
      step,
      getRigidBody: vi.fn().mockReturnValue({
        translation: () => ({ x: 0, y: 0, z: 0 }),
        linvel: () => ({ x: 0, y: 0, z: 0 }),
      }),
    } as any,
    state: {
      ball: { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 } },
      keeper: { position: { x: 0, y: 0, z: 0 } },
      ballSettlingTime: 0,
      hitWoodwork: false,
      keeperTouchedBall: false,
      ballLeftFrame: false,
      stepsSinceStrike: 0,
    },
    entityMap: new Map(),
    ballBodyHandle: 0 as any,
    keeperBodyHandle: 1 as any,
    goalSensorHandle: 2 as any,
    eventQueue: {} as any,
  });
  return { createPhysics, free, step };
}

function createFakeAudio(): { createAudio: CreateAudio; dispose: Mock; startRadio: Mock; stopRadio: Mock } {
  const dispose = vi.fn();
  const startRadio = vi.fn();
  const stopRadio = vi.fn();
  const createAudio: CreateAudio = () => ({
    whistle: vi.fn(),
    kick: vi.fn(),
    goal: vi.fn(),
    save: vi.fn(),
    miss: vi.fn(),
    woodwork: vi.fn(),
    startRadio,
    stopRadio,
    dispose,
  });
  return { createAudio, dispose, startRadio, stopRadio };
}

describe('striker lifecycle', () => {
  let raf: Mock;
  let caf: Mock;
  let container: HTMLElement;

  function makeContext(): GameContext {
    return {
      container,
      storage: createShellStorage(),
      audio: new ShellAudioBus(createShellStorage()),
      reportScore: vi.fn(),
      requestExit: vi.fn(),
    };
  }

  beforeEach(() => {
    // Stub RAF/CAF
    raf = vi.fn().mockReturnValue(1);
    caf = vi.fn();
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', caf);

    // jsdom has no real 2D canvas backend — buildPitchTexture()'s documented fallback path
    // (src/games/striker/render/models.ts) already handles a null context correctly; this just
    // stops jsdom's own "Not implemented" console noise from firing twice per createWorld() call
    // (once for the primary canvas, once for the fallback canvas) without touching that fallback
    // logic itself. Restored by afterEach's vi.restoreAllMocks().
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    // Create container
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('destroy() disposes renderer once, cancels RAF, frees physics, and removes listeners', async () => {
    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    // Start the game
    game.start();

    // Verify RAF was called
    expect(raf).toHaveBeenCalledTimes(1);
    const frameCallback = raf.mock.calls[0][0] as (now: number) => void;

    // Run one frame
    frameCallback(performance.now());

    // Destroy the game
    game.destroy();

    // Verify lifecycle cleanup
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(physics.free).toHaveBeenCalledTimes(1);
    expect(audio.dispose).toHaveBeenCalledTimes(1);

    // Verify RAF was cancelled
    expect(caf).toHaveBeenCalledWith(1);

    // Verify container is empty
    expect(container.children.length).toBe(0);
  });

  it('destroy() disposes all geometries and materials from world-builder', async () => {
    // Spy on THREE.js disposal methods to verify they are actually called
    const geometryDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    const materialDisposeSpy = vi.spyOn(THREE.Material.prototype, 'dispose');
    const textureDisposeSpy = vi.spyOn(THREE.Texture.prototype, 'dispose');

    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    game.start();
    game.destroy();

    // Verify that dispose() was called on geometries (pitch, goal, ball, stadium, net, sky)
    expect(geometryDisposeSpy.mock.calls.length).toBeGreaterThan(5);

    // Verify that dispose() was called on materials
    expect(materialDisposeSpy.mock.calls.length).toBeGreaterThan(3);

    // Verify CanvasTexture was disposed
    expect(textureDisposeSpy.mock.calls.length).toBeGreaterThan(0);

    // Verify DOM is also cleaned up
    expect(container.children.length).toBe(0);
  });

  it('pause() stops the loop; resume() restarts it', async () => {
    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    game.start();
    const rafCallsBeforePause = raf.mock.calls.length;

    game.pause();
    const rafCallsAfterPause = raf.mock.calls.length;

    game.resume();
    const rafCallsAfterResume = raf.mock.calls.length;

    // RAF should not be called between pause and resume
    expect(rafCallsAfterPause).toBe(rafCallsBeforePause);

    // RAF should be called again after resume
    expect(rafCallsAfterResume).toBeGreaterThan(rafCallsAfterPause);

    game.destroy();
  });

  it('no event listeners leak: AbortController signal aborted on destroy', async () => {
    // Spy on window.addEventListener to capture signals passed by the game
    const addEventListenerSpy = vi.spyOn(window, 'addEventListener');

    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    game.start();

    // Extract signals from addEventListener spy calls
    // Calls are in format: [type, listener, options]
    const capturedSignals: AbortSignal[] = [];
    for (const call of addEventListenerSpy.mock.calls) {
      const options = call[2];
      if (options && typeof options === 'object' && 'signal' in options) {
        const signal = (options as any).signal;
        if (signal instanceof AbortSignal) {
          capturedSignals.push(signal);
        }
      }
    }

    // Verify that game registered at least some listeners with signals
    expect(capturedSignals.length).toBeGreaterThan(0);

    // Verify all signals are NOT aborted before destroy
    for (const signal of capturedSignals) {
      expect(signal.aborted).toBe(false);
    }

    game.destroy();

    // Verify all signals ARE aborted after destroy (input.dispose() → controller.abort())
    for (const signal of capturedSignals) {
      expect(signal.aborted).toBe(true);
    }
  });

  it('destroy() drains both models’ disposables and uncaches each mixer on its OWN root', async () => {
    const stopAllActionSpy = vi.spyOn(THREE.AnimationMixer.prototype, 'stopAllAction');
    const uncacheRootSpy = vi.spyOn(THREE.AnimationMixer.prototype, 'uncacheRoot');

    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    game.start();

    // Player first, keeper second (index.ts loads in that order).
    expect(loader.models).toHaveLength(2);
    const [playerModel, keeperModel] = loader.models;
    expect(playerModel.scene).not.toBe(keeperModel.scene);

    // The keeper's GLB scene is wrapped in a container group; the keeper's mixer is rooted on
    // that container (the dive tween moves it), not on the GLB scene. Capture it before
    // destroy() detaches the model from its parent.
    const keeperContainer = keeperModel.scene.parent;
    expect(keeperContainer).toBeInstanceOf(THREE.Group);
    expect(keeperContainer).not.toBe(playerModel.scene);

    game.destroy();

    // Every loader-registered disposable actually disposed, for BOTH models.
    for (const model of loader.models) {
      expect(model.disposables.length).toBeGreaterThan(0);
      for (const disposable of model.disposables) {
        expect(disposable.disposed).toBe(true);
      }
    }

    // Both mixers torn down.
    expect(stopAllActionSpy).toHaveBeenCalledTimes(2);
    expect(uncacheRootSpy).toHaveBeenCalledTimes(2);

    // uncacheRoot matches on root.uuid, so it must receive each mixer's actual root: the GLB
    // scene for the player, the container for the keeper. Passing the keeper's GLB scene
    // (the pre-fix bug) matches nothing and silently frees no bindings.
    const uncachedRoots = uncacheRootSpy.mock.calls.map((call) => call[0]);
    expect(uncachedRoots).toContain(playerModel.scene);
    expect(uncachedRoots).toContain(keeperContainer);
    expect(uncachedRoots).not.toContain(keeperModel.scene);
  });

  it('destroy() disposes the crowd InstancedMesh (frees instanceMatrix/instanceColor buffers)', async () => {
    // The crowd is the only InstancedMesh the game creates, so this spy is a precise marker that
    // the M4 registration path (world3d.disposables) actually ran — geometry/material dispose
    // counts alone wouldn't distinguish crowd disposal from every other mesh in the scene.
    const instancedMeshDisposeSpy = vi.spyOn(THREE.InstancedMesh.prototype, 'dispose');

    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    game.start();
    game.destroy();

    expect(instancedMeshDisposeSpy).toHaveBeenCalledTimes(1);
  });

  it('pause()/resume() do not touch the radio while still on the main menu', async () => {
    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    game.start(); // shows the main menu; radio has not started yet
    game.pause();
    game.resume();

    expect(audio.stopRadio).not.toHaveBeenCalled();
    expect(audio.startRadio).not.toHaveBeenCalled();

    game.destroy();
  });

  it('factory rejects and releases renderer, world, and physics when a model fails to load', async () => {
    const geometryDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    const textureDisposeSpy = vi.spyOn(THREE.Texture.prototype, 'dispose');

    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const audio = createFakeAudio();

    const loadFailure = new Error('GLB fetch failed');
    const failingLoader: LoadModel = async () => {
      throw loadFailure;
    };

    // The original error reaches the shell unchanged, so its error panel still fires.
    await expect(
      createStrikerGame(makeContext(), {
        createRenderer: renderer.createRenderer,
        createPhysics: physics.createPhysics,
        loadModel: failingLoader,
        createAudio: audio.createAudio,
      })
    ).rejects.toBe(loadFailure);

    // Resources the factory acquired before failing are released — the shell cannot do this
    // for us, because it never received an instance to call destroy() on.
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(physics.free).toHaveBeenCalledTimes(1);

    // World disposables (pitch CanvasTexture, geometries, materials, stadium, net, sky) drained.
    expect(geometryDisposeSpy.mock.calls.length).toBeGreaterThan(5);
    expect(textureDisposeSpy.mock.calls.length).toBeGreaterThan(0);
  });

  it('factory rejects naming the missing clip when the GLB fails the inventory contract, and still cleans up', async () => {
    const geometryDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    const textureDisposeSpy = vi.spyOn(THREE.Texture.prototype, 'dispose');

    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const audio = createFakeAudio();
    // A GLB re-export that drops (or renames) RunKick: without this assertion the deferred launch
    // is unreachable and every shot soft-locks silently.
    const loader = createFakeLoader(['Idle', 'Celebrate', 'DiveL', 'DiveR']);

    await expect(
      createStrikerGame(makeContext(), {
        createRenderer: renderer.createRenderer,
        createPhysics: physics.createPhysics,
        loadModel: loader.loadModel,
        createAudio: audio.createAudio,
      })
    ).rejects.toThrow(/RunKick/);

    // Same cleanup path as a load failure: models, world, renderer, physics.
    expect(loader.models.length).toBeGreaterThan(0);
    for (const model of loader.models) {
      for (const disposable of model.disposables) {
        expect(disposable.disposed).toBe(true);
      }
    }
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(physics.free).toHaveBeenCalledTimes(1);
    expect(geometryDisposeSpy.mock.calls.length).toBeGreaterThan(5);
    expect(textureDisposeSpy.mock.calls.length).toBeGreaterThan(0);
  });

  it('pause()/resume() do not touch the radio while still on the main menu', async () => {
    const renderer = createFakeRenderer();
    const physics = createFakePhysics();
    const loader = createFakeLoader();
    const audio = createFakeAudio();

    const game = await createStrikerGame(makeContext(), {
      createRenderer: renderer.createRenderer,
      createPhysics: physics.createPhysics,
      loadModel: loader.loadModel,
      createAudio: audio.createAudio,
    });

    game.start(); // shows the main menu; radio has not started yet
    game.pause();
    game.resume();

    expect(audio.stopRadio).not.toHaveBeenCalled();
    expect(audio.startRadio).not.toHaveBeenCalled();

    game.destroy();
  });
});
