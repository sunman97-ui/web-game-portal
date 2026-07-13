import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { GameContext, GameInstance } from '../src/platform/game-api';
import { ShellAudioBus } from '../src/platform/audio';
import { createInputBinder } from '../src/platform/helpers/input';
import { createLoop } from '../src/platform/helpers/loop';
import type { GameEntry } from '../src/platform/registry';
import { createShellStorage } from '../src/platform/storage';
import { bestScoreKey, createStage, type Stage } from '../src/shell/stage';

describe('createLoop', () => {
  let raf: Mock;
  let caf: Mock;

  beforeEach(() => {
    raf = vi.fn().mockReturnValue(7);
    caf = vi.fn();
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', caf);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('cancels its pending frame on stop()', () => {
    const loop = createLoop(() => {});
    loop.start();
    expect(raf).toHaveBeenCalledTimes(1);
    loop.stop();
    expect(caf).toHaveBeenCalledWith(7);
    expect(loop.running).toBe(false);
  });

  it('ticks with a clamped delta and reschedules', () => {
    const tick = vi.fn();
    const loop = createLoop(tick);
    loop.start();
    const frame = raf.mock.calls[0][0] as (now: number) => void;
    frame(performance.now() + 5000); // huge gap (e.g. backgrounded tab)
    expect(tick).toHaveBeenCalledTimes(1);
    expect(tick.mock.calls[0][0]).toBeLessThanOrEqual(100);
    expect(raf).toHaveBeenCalledTimes(2); // rescheduled
  });

  it('does not tick after stop(), even if a frame slips through', () => {
    const tick = vi.fn();
    const loop = createLoop(tick);
    loop.start();
    const frame = raf.mock.calls[0][0] as (now: number) => void;
    loop.stop();
    frame(performance.now());
    expect(tick).not.toHaveBeenCalled();
  });

  it('marks running false and surfaces the error when tick() throws, without rescheduling', () => {
    const error = new Error('boom');
    const tick = vi.fn().mockImplementation(() => {
      throw error;
    });
    const loop = createLoop(tick);
    loop.start();
    const frame = raf.mock.calls[0][0] as (now: number) => void;
    expect(() => frame(performance.now())).toThrow(error);
    expect(loop.running).toBe(false);
    expect(raf).toHaveBeenCalledTimes(1); // not rescheduled after the throw
  });
});

describe('createInputBinder', () => {
  it('removes all listeners on dispose()', () => {
    const binder = createInputBinder();
    const target = document.createElement('div');
    const onClick = vi.fn();
    const onKey = vi.fn();
    binder.on(target, 'click', onClick);
    binder.on(window, 'keydown', onKey);

    target.dispatchEvent(new Event('click'));
    window.dispatchEvent(new Event('keydown'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onKey).toHaveBeenCalledTimes(1);

    binder.dispose();
    target.dispatchEvent(new Event('click'));
    window.dispatchEvent(new Event('keydown'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onKey).toHaveBeenCalledTimes(1);
  });
});

describe('stage lifecycle', () => {
  let host: HTMLElement;
  let stage: Stage;
  let onExit: Mock;
  let instance: GameInstance & {
    start: Mock;
    pause: Mock;
    resume: Mock;
    destroy: Mock;
    resize: Mock;
  };
  let capturedCtx: GameContext | undefined;

  function makeEntry(factoryBehavior?: 'throw'): GameEntry {
    return {
      manifest: {
        id: 'fake-game',
        title: 'Fake Game',
        description: 'Test double.',
        tags: ['test'],
        controls: 'None',
        aspectRatio: 4 / 3,
        version: '1.0.0',
      },
      loadGame: () =>
        Promise.resolve((ctx: GameContext) => {
          if (factoryBehavior === 'throw') throw new Error('boom');
          capturedCtx = ctx;
          return instance;
        }),
    };
  }

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.append(host);
    onExit = vi.fn();
    capturedCtx = undefined;
    instance = {
      start: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      destroy: vi.fn(),
      resize: vi.fn(),
    };
    stage = createStage(host, {
      audio: new ShellAudioBus(createShellStorage()),
      shellStorage: createShellStorage(),
      onExit,
    });
  });

  afterEach(() => {
    stage.unmount();
    vi.restoreAllMocks();
  });

  it('mounts a fresh container and starts the game', async () => {
    await stage.mount(makeEntry());
    expect(instance.start).toHaveBeenCalledTimes(1);
    expect(capturedCtx?.container.isConnected).toBe(true);
    expect(stage.mounted).toBe(true);
  });

  it('unmount destroys the game and discards the container', async () => {
    await stage.mount(makeEntry());
    const container = capturedCtx!.container;
    stage.unmount();
    expect(instance.destroy).toHaveBeenCalledTimes(1);
    expect(container.isConnected).toBe(false);
    expect(host.innerHTML).toBe('');
    expect(stage.mounted).toBe(false);
  });

  it('pauses on window blur and does NOT auto-resume on focus (resume is explicit)', async () => {
    await stage.mount(makeEntry());
    window.dispatchEvent(new Event('blur'));
    expect(instance.pause).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event('focus'));
    expect(instance.resume).not.toHaveBeenCalled();
    stage.resume(); // the pause menu's Resume is the only path back
    expect(instance.resume).toHaveBeenCalledTimes(1);
  });

  it('removes its own listeners on unmount (blur no longer pauses)', async () => {
    await stage.mount(makeEntry());
    stage.unmount();
    window.dispatchEvent(new Event('blur'));
    expect(instance.pause).not.toHaveBeenCalled();
  });

  it('tracks best score via reportScore, only increasing', async () => {
    const shellStorage = createShellStorage();
    await stage.mount(makeEntry());
    capturedCtx!.reportScore(10);
    expect(shellStorage.get<number>(bestScoreKey('fake-game'))).toBe(10);
    capturedCtx!.reportScore(5);
    expect(shellStorage.get<number>(bestScoreKey('fake-game'))).toBe(10);
    capturedCtx!.reportScore(12);
    expect(shellStorage.get<number>(bestScoreKey('fake-game'))).toBe(12);
  });

  it('shows an error panel instead of crashing when a game throws on mount', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await stage.mount(makeEntry('throw'));
    expect(stage.mounted).toBe(false);
    const panel = host.querySelector('.stage-error');
    expect(panel).not.toBeNull();
    panel!.querySelector('button')!.dispatchEvent(new Event('click'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('never starts a game whose chunk finishes loading after navigation away', async () => {
    const mountPromise = stage.mount(makeEntry());
    stage.unmount(); // navigate away before the chunk resolves
    await mountPromise;
    expect(instance.start).not.toHaveBeenCalled();
    expect(capturedCtx).toBeUndefined(); // factory never even ran
    expect(host.innerHTML).toBe('');
  });

  it('destroys an instance whose factory finishes after navigation away', async () => {
    let resolveFactory!: (value: GameInstance) => void;
    let factoryCalled = false;
    const entry: GameEntry = {
      ...makeEntry(),
      loadGame: () =>
        Promise.resolve(() => {
          factoryCalled = true;
          return new Promise<GameInstance>((resolve) => {
            resolveFactory = resolve;
          });
        }),
    };
    const mountPromise = stage.mount(entry);
    await vi.waitFor(() => expect(factoryCalled).toBe(true));
    stage.unmount(); // navigate away while the (async) factory is still running
    resolveFactory(instance);
    await mountPromise;
    expect(instance.start).not.toHaveBeenCalled();
    expect(instance.destroy).toHaveBeenCalledTimes(1);
  });

  it('debounces window resize (~100ms trailing) before notifying the game', async () => {
    vi.useFakeTimers();
    await stage.mount(makeEntry());
    const before = instance.resize.mock.calls.length;
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(instance.resize.mock.calls.length).toBe(before);
    vi.advanceTimersByTime(100);
    expect(instance.resize.mock.calls.length).toBe(before + 1);
    vi.useRealTimers();
  });
});
