import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellAudioBus } from '../src/platform/audio';
import { createShellStorage } from '../src/platform/storage';
import { openPauseMenu, renderOverlayBar } from '../src/shell/overlay';

function makeAudio(): ShellAudioBus {
  localStorage.clear();
  return new ShellAudioBus(createShellStorage());
}

describe('renderOverlayBar', () => {
  let root: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    root = document.createElement('div');
    document.body.append(root);
  });

  it('renders title, controls, and the back/pause/mute buttons', () => {
    renderOverlayBar(
      root,
      { audio: makeAudio(), onBack: vi.fn(), onPause: vi.fn() },
      { title: 'Snake', controls: 'Arrows to steer', best: 0 },
    );
    expect(root.querySelector('strong')?.textContent).toBe('Snake');
    expect(root.querySelector('.overlay-controls')?.textContent).toBe('Arrows to steer');
    expect(root.querySelector('.overlay-back')?.textContent).toBe('← Back');
    expect(root.querySelector('.overlay-pause')?.textContent).toBe('Pause');
    expect(root.querySelector('.overlay-mute')?.textContent).toBe('Sound: on');
  });

  it('shows the best score only when greater than zero', () => {
    renderOverlayBar(
      root,
      { audio: makeAudio(), onBack: vi.fn(), onPause: vi.fn() },
      { title: 'Snake', controls: '', best: 0 },
    );
    expect(root.querySelector('.overlay-best')?.textContent).toBe('');

    renderOverlayBar(
      root,
      { audio: makeAudio(), onBack: vi.fn(), onPause: vi.fn() },
      { title: 'Snake', controls: '', best: 42 },
    );
    expect(root.querySelector('.overlay-best')?.textContent).toBe('Best: 42');
  });

  it('clicking back calls onBack', () => {
    const onBack = vi.fn();
    renderOverlayBar(
      root,
      { audio: makeAudio(), onBack, onPause: vi.fn() },
      { title: 'Snake', controls: '', best: 0 },
    );
    root.querySelector<HTMLButtonElement>('.overlay-back')!.click();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('clicking pause calls onPause', () => {
    const onPause = vi.fn();
    renderOverlayBar(
      root,
      { audio: makeAudio(), onBack: vi.fn(), onPause },
      { title: 'Snake', controls: '', best: 0 },
    );
    root.querySelector<HTMLButtonElement>('.overlay-pause')!.click();
    expect(onPause).toHaveBeenCalledTimes(1);
  });

  it('clicking mute toggles the audio bus and updates its own label', () => {
    const audio = makeAudio();
    renderOverlayBar(
      root,
      { audio, onBack: vi.fn(), onPause: vi.fn() },
      { title: 'Snake', controls: '', best: 0 },
    );
    root.querySelector<HTMLButtonElement>('.overlay-mute')!.click();
    expect(audio.muted).toBe(true);
    expect(root.querySelector('.overlay-mute')?.textContent).toBe('Sound: off');
  });

  it('setBest updates the displayed score', () => {
    const handle = renderOverlayBar(
      root,
      { audio: makeAudio(), onBack: vi.fn(), onPause: vi.fn() },
      { title: 'Snake', controls: '', best: 0 },
    );
    handle.setBest(7);
    expect(root.querySelector('.overlay-best')?.textContent).toBe('Best: 7');
  });

  it('dispose empties the root and unsubscribes from mute changes', () => {
    const audio = makeAudio();
    const handle = renderOverlayBar(
      root,
      { audio, onBack: vi.fn(), onPause: vi.fn() },
      { title: 'Snake', controls: '', best: 0 },
    );
    handle.dispose();
    expect(root.innerHTML).toBe('');
    expect(() => audio.toggle()).not.toThrow();
  });
});

describe('openPauseMenu', () => {
  let root: HTMLElement;
  let trigger: HTMLButtonElement;
  let opened: ReturnType<typeof openPauseMenu>[];

  /**
   * Open through this, never openPauseMenu() directly: the menu attaches capture-phase
   * key listeners to the shared `window`, so a menu left open by one test would keep
   * swallowing keys in every later test in this file — quietly invalidating any
   * assertion about what does or doesn't reach the game underneath.
   */
  function openMenu(deps: Parameters<typeof openPauseMenu>[1]): ReturnType<typeof openPauseMenu> {
    const handle = openPauseMenu(root, deps);
    opened.push(handle);
    return handle;
  }

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    opened = [];
    root = document.createElement('div');
    trigger = document.createElement('button');
    document.body.append(trigger, root);
    trigger.focus();
  });

  afterEach(() => {
    opened.forEach((handle) => handle.close()); // close() is idempotent
    opened = [];
  });

  it('renders a modal dialog with heading and three buttons', () => {
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    const menu = root.querySelector('.pause-menu')!;
    expect(menu.getAttribute('role')).toBe('dialog');
    expect(menu.getAttribute('aria-modal')).toBe('true');
    expect(menu.querySelector('h2')?.textContent).toBe('Paused');
    const buttons = menu.querySelectorAll('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0].textContent).toBe('Resume');
    expect(buttons[2].textContent).toBe('Exit to catalogue');
  });

  it('focuses Resume on open', () => {
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    expect(document.activeElement?.textContent).toBe('Resume');
  });

  it('clicking Resume calls onResume', () => {
    const onResume = vi.fn();
    openMenu({ audio: makeAudio(), onResume, onExit: vi.fn() });
    root.querySelectorAll('button')[0].click();
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('clicking Exit calls onExit', () => {
    const onExit = vi.fn();
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit });
    root.querySelectorAll('button')[2].click();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('clicking mute toggles the audio bus and updates its label', () => {
    const audio = makeAudio();
    openMenu({ audio, onResume: vi.fn(), onExit: vi.fn() });
    root.querySelectorAll('button')[1].click();
    expect(audio.muted).toBe(true);
    expect(root.querySelectorAll('button')[1].textContent).toBe('Sound: off');
  });

  it('Escape calls onResume', () => {
    const onResume = vi.fn();
    openMenu({ audio: makeAudio(), onResume, onExit: vi.fn() });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('Tab cycles focus forward through the buttons and wraps', () => {
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    const buttons = Array.from(root.querySelectorAll('button'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(document.activeElement).toBe(buttons[1]);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(document.activeElement).toBe(buttons[2]);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    expect(document.activeElement).toBe(buttons[0]);
  });

  it('Shift+Tab cycles focus backward and wraps', () => {
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    const buttons = Array.from(root.querySelectorAll('button'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true }));
    expect(document.activeElement).toBe(buttons[2]);
  });

  it('close() removes the menu and restores focus to the previously focused element', () => {
    const handle = openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    handle.close();
    expect(root.innerHTML).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('close() removes the Escape listener', () => {
    const onResume = vi.fn();
    const handle = openMenu({ audio: makeAudio(), onResume, onExit: vi.fn() });
    handle.close();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onResume).not.toHaveBeenCalled();
  });

  it('swallows a non-Escape/Tab key and stops it reaching the game underneath', () => {
    const gameHandler = vi.fn();
    window.addEventListener('keydown', gameHandler); // stand-in for a game's own bubble-phase window listener
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    expect(gameHandler).not.toHaveBeenCalled();
    window.removeEventListener('keydown', gameHandler);
  });

  it('Space activates the focused button', () => {
    const onExit = vi.fn();
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit });
    const buttons = Array.from(root.querySelectorAll('button'));
    buttons[2].focus(); // Exit
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('a held Space does not re-activate the focused button on key-repeat', () => {
    const audio = makeAudio();
    openMenu({ audio, onResume: vi.fn(), onExit: vi.fn() });
    const buttons = Array.from(root.querySelectorAll('button'));
    buttons[1].focus(); // Mute — the one button a repeat would visibly thrash
    // Count activations directly: asserting on audio.muted can't tell one click from
    // three, since an odd number of toggles lands on the same value.
    const clicks = vi.fn();
    buttons[1].addEventListener('click', clicks);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    // OS key-repeat: further keydowns arrive with repeat === true and must be ignored.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true }));
    expect(clicks).toHaveBeenCalledTimes(1);
    expect(audio.muted).toBe(true);
  });

  it('swallows a key RELEASE so a game that acts on keyup never sees it', () => {
    const gameHandler = vi.fn();
    window.addEventListener('keyup', gameHandler); // breakout/striker both listen on keyup
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true }));
    expect(gameHandler).not.toHaveBeenCalled();
    window.removeEventListener('keyup', gameHandler);
  });

  it('close() removes the keyup listener too', () => {
    const gameHandler = vi.fn();
    window.addEventListener('keyup', gameHandler);
    const handle = openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    handle.close();
    document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true }));
    expect(gameHandler).toHaveBeenCalledTimes(1); // reaches the game again once unpaused
    window.removeEventListener('keyup', gameHandler);
  });

  it('does not cancel a browser shortcut (Ctrl+R), but still hides it from the game', () => {
    const gameHandler = vi.fn();
    window.addEventListener('keydown', gameHandler);
    openMenu({ audio: makeAudio(), onResume: vi.fn(), onExit: vi.fn() });
    const event = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false); // the browser still reloads
    expect(gameHandler).not.toHaveBeenCalled(); // the game still hears nothing
    window.removeEventListener('keydown', gameHandler);
  });
});
