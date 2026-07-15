import type { GameContext, GameInstance, ScopedStorage } from '../platform/game-api';
import type { ShellAudioBus } from '../platform/audio';
import type { GameEntry } from '../platform/registry';
import { createGameStorage } from '../platform/storage';

/**
 * Game host (PLAN.md §2.4): lazy-load chunk → fresh container → factory →
 * start; blur/hidden → pause; navigate away → destroy + discard container
 * (belt-and-braces against DOM leaks even if a game's destroy() is imperfect).
 * Mount/start are wrapped in an error boundary (§7): a broken game shows an
 * error panel and never takes down the portal.
 */

export interface StageDeps {
  audio: ShellAudioBus;
  shellStorage: ScopedStorage;
  onExit(): void;
  onBestScore?(gameId: string, best: number): void;
  /**
   * Fired when the tab blurs/hides while a game runs. The shell responds by
   * opening the pause menu (which pauses); the stage no longer auto-resumes
   * on focus — resuming is always an explicit player action, so returning to
   * the tab can't restart a game mid-flight.
   */
  onAutoPause?(): void;
}

export interface Stage {
  readonly mounted: boolean;
  mount(entry: GameEntry): Promise<void>;
  unmount(): void;
  pause(): void;
  resume(): void;
}

export function bestScoreKey(gameId: string): string {
  return `best:${gameId}`;
}

export function createStage(host: HTMLElement, deps: StageDeps): Stage {
  let instance: GameInstance | null = null;
  let container: HTMLElement | null = null;
  let stageListeners: AbortController | null = null;
  let paused = false;
  let mountToken = 0;
  let resizeTimer = 0;

  function pause(): void {
    if (!instance || paused) return;
    paused = true;
    try {
      instance.pause();
    } catch (error) {
      console.error('Game pause() threw:', error);
    }
  }

  function resume(): void {
    if (!instance || !paused) return;
    paused = false;
    try {
      instance.resume();
    } catch (error) {
      console.error('Game resume() threw:', error);
    }
  }

  function notifyResize(): void {
    if (!instance || !container) return;
    instance.resize?.(container.clientWidth, container.clientHeight);
  }

  function scheduleResize(): void {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = 0;
      notifyResize();
    }, 100);
  }

  function renderError(title: string): void {
    host.innerHTML = '';
    const panel = document.createElement('div');
    panel.className = 'stage-error';
    const message = document.createElement('p');
    message.textContent = `${title} hit an error and couldn't run. The rest of the portal is unaffected.`;
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Back to catalogue';
    back.addEventListener('click', () => deps.onExit());
    panel.append(message, back);
    host.append(panel);
  }

  function unmount(): void {
    mountToken++; // invalidates any in-flight mount
    stageListeners?.abort();
    stageListeners = null;
    clearTimeout(resizeTimer);
    resizeTimer = 0;
    if (instance) {
      try {
        instance.destroy();
      } catch (error) {
        console.error('Game destroy() threw:', error);
      }
      instance = null;
    }
    container?.remove();
    container = null;
    host.innerHTML = '';
    paused = false;
  }

  async function mount(entry: GameEntry): Promise<void> {
    unmount();
    const token = mountToken;
    const { manifest } = entry;

    const frame = document.createElement('div');
    frame.className = 'stage-frame';
    frame.style.aspectRatio = String(manifest.aspectRatio);
    // Cap width by the 80vh height budget (theme.css .stage-frame max-height) so
    // the aspect-ratio height can't exceed it and get cropped by overflow:hidden
    // on wide screens (e.g. breakout's paddle disappearing at full width).
    frame.style.maxWidth = `calc(80vh * ${manifest.aspectRatio})`;
    frame.textContent = 'Loading…';
    host.append(frame);

    try {
      const factory = await entry.loadGame();
      if (token !== mountToken) return; // navigated away mid-load

      frame.textContent = '';
      const gameContainer = document.createElement('div');
      gameContainer.className = 'stage-container';
      gameContainer.tabIndex = -1; // focus lands here on mount (a11y)
      frame.append(gameContainer);

      const ctx: GameContext = {
        container: gameContainer,
        storage: createGameStorage(manifest.id),
        audio: deps.audio,
        reportScore: (score) => {
          if (!Number.isFinite(score)) return;
          const key = bestScoreKey(manifest.id);
          const best = deps.shellStorage.get<number>(key) ?? 0;
          if (score > best) {
            deps.shellStorage.set(key, score);
            deps.onBestScore?.(manifest.id, score);
          }
        },
        requestExit: () => deps.onExit(),
      };

      const created = await factory(ctx);
      if (token !== mountToken) {
        // navigated away while the factory ran — clean up the orphan
        try {
          created.destroy();
        } catch (error) {
          console.error('Game destroy() threw:', error);
        }
        gameContainer.remove();
        return;
      }

      instance = created;
      container = gameContainer;

      stageListeners = new AbortController();
      const { signal } = stageListeners;
      const autoPause = (): void => {
        if (paused) return;
        pause();
        deps.onAutoPause?.();
      };
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) autoPause();
        },
        { signal },
      );
      window.addEventListener('blur', autoPause, { signal });
      window.addEventListener('resize', scheduleResize, { signal });

      instance.start();
      notifyResize();
      gameContainer.focus();
    } catch (error) {
      if (token !== mountToken) return;
      console.error(`Game "${manifest.id}" failed to start:`, error);
      unmount();
      renderError(manifest.title);
    }
  }

  return {
    get mounted() {
      return instance !== null;
    },
    mount,
    unmount,
    pause,
    resume,
  };
}
