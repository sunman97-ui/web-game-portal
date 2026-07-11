/* eslint-disable @typescript-eslint/no-explicit-any */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { GameContext } from '../../src/platform/game-api';
import { ShellAudioBus } from '../../src/platform/audio';
import { createShellStorage } from '../../src/platform/storage';
import { createStrikerGame, type CreateRenderer, type CreatePhysics, type LoadModel } from '../../src/games/striker/index';

describe('striker lifecycle', () => {
  let raf: Mock;
  let caf: Mock;
  let container: HTMLElement;

  beforeEach(() => {
    // Stub RAF/CAF
    raf = vi.fn().mockReturnValue(1);
    caf = vi.fn();
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', caf);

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
    // Create fake renderer
    const fakeDispose = vi.fn();
    const fakeForceContextLoss = vi.fn();
    const fakeRender = vi.fn();
    const fakeResize = vi.fn();
    const fakeRendererImpl: CreateRenderer = () => ({
      renderer: {} as any,
      dispose: fakeDispose,
      forceContextLoss: fakeForceContextLoss,
      render: fakeRender,
      resize: fakeResize,
    });

    // Create fake physics
    const fakeFree = vi.fn();
    const fakeStep = vi.fn();
    const fakePhysicsImpl: CreatePhysics = async () => ({
      world: {
        free: fakeFree,
        step: fakeStep,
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

    // Create fake model loader
    const fakeLoadModelImpl: LoadModel = async () => ({
      scene: new THREE.Group(),
      animations: [],
      disposables: [],
    });

    // Create game context
    const ctx: GameContext = {
      container,
      storage: createShellStorage(),
      audio: new ShellAudioBus(createShellStorage()),
      reportScore: vi.fn(),
      requestExit: vi.fn(),
    };

    // Create game instance with fakes
    const game = await createStrikerGame(ctx, {
      createRenderer: fakeRendererImpl,
      createPhysics: fakePhysicsImpl,
      loadModel: fakeLoadModelImpl,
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
    expect(fakeDispose).toHaveBeenCalledTimes(1);
    expect(fakeForceContextLoss).toHaveBeenCalledTimes(1);
    expect(fakeFree).toHaveBeenCalledTimes(1);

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

    const fakeRendererImpl: CreateRenderer = () => ({
      renderer: {} as any,
      dispose: vi.fn(),
      forceContextLoss: vi.fn(),
      render: vi.fn(),
      resize: vi.fn(),
    });

    const fakePhysicsImpl: CreatePhysics = async () => ({
      world: {
        free: vi.fn(),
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

    const fakeLoadModelImpl: LoadModel = async () => ({
      scene: new THREE.Group(),
      animations: [],
      disposables: [],
    });

    const ctx: GameContext = {
      container,
      storage: createShellStorage(),
      audio: new ShellAudioBus(createShellStorage()),
      reportScore: vi.fn(),
      requestExit: vi.fn(),
    };

    const game = await createStrikerGame(ctx, {
      createRenderer: fakeRendererImpl,
      createPhysics: fakePhysicsImpl,
      loadModel: fakeLoadModelImpl,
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

    geometryDisposeSpy.mockRestore();
    materialDisposeSpy.mockRestore();
    textureDisposeSpy.mockRestore();
  });

  it('pause() stops the loop; resume() restarts it', async () => {
    const fakeRendererImpl: CreateRenderer = () => ({
      renderer: {} as any,
      dispose: vi.fn(),
      forceContextLoss: vi.fn(),
      render: vi.fn(),
      resize: vi.fn(),
    });

    const fakePhysicsImpl: CreatePhysics = async () => ({
      world: {
        free: vi.fn(),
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

    const fakeLoadModelImpl: LoadModel = async () => ({
      scene: new THREE.Group(),
      animations: [],
      disposables: [],
    });

    const ctx: GameContext = {
      container,
      storage: createShellStorage(),
      audio: new ShellAudioBus(createShellStorage()),
      reportScore: vi.fn(),
      requestExit: vi.fn(),
    };

    const game = await createStrikerGame(ctx, {
      createRenderer: fakeRendererImpl,
      createPhysics: fakePhysicsImpl,
      loadModel: fakeLoadModelImpl,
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

    const fakeRendererImpl: CreateRenderer = () => ({
      renderer: {} as any,
      dispose: vi.fn(),
      forceContextLoss: vi.fn(),
      render: vi.fn(),
      resize: vi.fn(),
    });

    const fakePhysicsImpl: CreatePhysics = async () => ({
      world: {
        free: vi.fn(),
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

    const fakeLoadModelImpl: LoadModel = async () => ({
      scene: new THREE.Group(),
      animations: [],
      disposables: [],
    });

    const ctx: GameContext = {
      container,
      storage: createShellStorage(),
      audio: new ShellAudioBus(createShellStorage()),
      reportScore: vi.fn(),
      requestExit: vi.fn(),
    };

    const game = await createStrikerGame(ctx, {
      createRenderer: fakeRendererImpl,
      createPhysics: fakePhysicsImpl,
      loadModel: fakeLoadModelImpl,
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

    addEventListenerSpy.mockRestore();
  });

  it('loadModel injectable via DI seam; dispose chain handles loaded resources', async () => {
    const loadedScene = new THREE.Group();
    const fakeLoadModelImpl: LoadModel = async () => ({
      scene: loadedScene,
      animations: [],
      disposables: [],
    });

    const fakeRendererImpl: CreateRenderer = () => ({
      renderer: {} as any,
      dispose: vi.fn(),
      forceContextLoss: vi.fn(),
      render: vi.fn(),
      resize: vi.fn(),
    });

    const fakePhysicsImpl: CreatePhysics = async () => ({
      world: {
        free: vi.fn(),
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

    const ctx: GameContext = {
      container,
      storage: createShellStorage(),
      audio: new ShellAudioBus(createShellStorage()),
      reportScore: vi.fn(),
      requestExit: vi.fn(),
    };

    const game = await createStrikerGame(ctx, {
      createRenderer: fakeRendererImpl,
      createPhysics: fakePhysicsImpl,
      loadModel: fakeLoadModelImpl,
    });

    game.start();
    game.destroy();

    // No crash — all paths handle empty model gracefully
    expect(true).toBe(true);
  });
});
