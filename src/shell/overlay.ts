import type { ShellAudioBus } from '../platform/audio';

/**
 * In-game chrome: the header bar (back, title, controls hint, best score,
 * pause, mute) and the modal pause menu (Resume / Sound / Exit) with a small
 * focus trap. The shell owns both; games never see them.
 */

export interface OverlayDeps {
  audio: ShellAudioBus;
  onBack(): void;
  onPause(): void;
}

export interface OverlayInfo {
  title: string;
  controls: string;
  best: number;
}

export interface OverlayHandle {
  setBest(best: number): void;
  dispose(): void;
}

function muteLabel(muted: boolean): string {
  return muted ? 'Sound: off' : 'Sound: on';
}

export function renderOverlayBar(
  root: HTMLElement,
  deps: OverlayDeps,
  info: OverlayInfo,
): OverlayHandle {
  root.innerHTML = '';
  const bar = document.createElement('div');
  bar.className = 'overlay-bar';

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'overlay-back';
  back.textContent = '← Back';
  back.setAttribute('aria-label', 'Back to catalogue');
  back.addEventListener('click', () => deps.onBack());

  const title = document.createElement('strong');
  title.textContent = info.title;

  const controls = document.createElement('span');
  controls.className = 'overlay-controls';
  controls.textContent = info.controls;

  const best = document.createElement('span');
  best.className = 'overlay-best';
  const renderBest = (value: number): void => {
    best.textContent = value > 0 ? `Best: ${value}` : '';
  };
  renderBest(info.best);

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'overlay-pause';
  pauseBtn.textContent = 'Pause';
  pauseBtn.setAttribute('aria-label', 'Pause game (P)');
  pauseBtn.addEventListener('click', () => deps.onPause());

  const mute = document.createElement('button');
  mute.type = 'button';
  mute.className = 'overlay-mute';
  const renderMute = (muted: boolean): void => {
    mute.textContent = muteLabel(muted);
  };
  renderMute(deps.audio.muted);
  mute.addEventListener('click', () => deps.audio.toggle());
  const unsubscribe = deps.audio.onMuteChange(renderMute);

  bar.append(back, title, controls, best, pauseBtn, mute);
  root.append(bar);

  return {
    setBest: renderBest,
    dispose() {
      unsubscribe();
      root.innerHTML = '';
    },
  };
}

export interface PauseMenuDeps {
  audio: ShellAudioBus;
  onResume(): void;
  onExit(): void;
}

export interface PauseMenuHandle {
  close(): void;
}

/**
 * Modal pause menu. The caller pauses the game before opening and resumes on
 * onResume. Escape resumes; Tab cycles within the menu (focus trap); focus
 * returns to where it was on close.
 */
export function openPauseMenu(root: HTMLElement, deps: PauseMenuDeps): PauseMenuHandle {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const backdrop = document.createElement('div');
  backdrop.className = 'pause-backdrop';

  const menu = document.createElement('div');
  menu.className = 'pause-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-modal', 'true');
  menu.setAttribute('aria-label', 'Game paused');

  const heading = document.createElement('h2');
  heading.textContent = 'Paused';

  const resume = document.createElement('button');
  resume.type = 'button';
  resume.textContent = 'Resume';
  resume.addEventListener('click', () => deps.onResume());

  const mute = document.createElement('button');
  mute.type = 'button';
  mute.textContent = muteLabel(deps.audio.muted);
  mute.addEventListener('click', () => deps.audio.toggle());
  const unsubscribe = deps.audio.onMuteChange((muted) => {
    mute.textContent = muteLabel(muted);
  });

  const exit = document.createElement('button');
  exit.type = 'button';
  exit.textContent = 'Exit to catalogue';
  exit.addEventListener('click', () => deps.onExit());

  menu.append(heading, resume, mute, exit);
  backdrop.append(menu);
  root.append(backdrop);

  const buttons = [resume, mute, exit];

  /**
   * Keep the key from the game underneath, but leave the browser's own shortcuts
   * alone: cancelling a modifier combo would break Ctrl+R, F5 and friends while
   * paused. A modified key is never game input, so passing it through is safe.
   */
  const swallow = (event: KeyboardEvent): void => {
    if (!event.ctrlKey && !event.metaKey && !event.altKey) event.preventDefault();
    event.stopPropagation();
  };

  const onKeydown = (event: KeyboardEvent): void => {
    swallow(event);

    if (event.key === 'Escape') {
      deps.onResume();
      return;
    }
    if (event.key === 'Tab') {
      // Minimal focus trap across the three buttons.
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.shiftKey
        ? (index - 1 + buttons.length) % buttons.length
        : (index + 1) % buttons.length;
      buttons[Math.max(0, next)].focus();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      // Native Space/Enter-activates-button can't reach the target once we
      // stopPropagation() here at capture phase, so trigger it explicitly.
      // Key-repeat must not re-fire it: holding Space on Mute would otherwise
      // toggle sound at the OS repeat rate.
      if (event.repeat) return;
      if (
        document.activeElement instanceof HTMLButtonElement &&
        buttons.includes(document.activeElement)
      ) {
        document.activeElement.click();
      }
    }
  };

  /**
   * Releases are swallowed too — a game that acts on keyup (breakout, striker)
   * must not see one while paused. Deliberately does nothing else: onKeydown owns
   * Escape/Tab/activation, and re-running that on release would double-fire it.
   */
  const onKeyup = (event: KeyboardEvent): void => {
    swallow(event);
  };

  // Capture phase so the game underneath never sees keys while paused.
  window.addEventListener('keydown', onKeydown, { capture: true });
  window.addEventListener('keyup', onKeyup, { capture: true });

  resume.focus();

  return {
    close() {
      window.removeEventListener('keydown', onKeydown, { capture: true });
      window.removeEventListener('keyup', onKeyup, { capture: true });
      unsubscribe();
      backdrop.remove();
      previousFocus?.focus();
    },
  };
}
