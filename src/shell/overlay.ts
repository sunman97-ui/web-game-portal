import type { ShellAudioBus } from '../platform/audio';

/**
 * Minimal in-game header bar: back, title, controls hint, best score, mute.
 * The full pause menu / polish arrives in Phase 4.
 */

export interface OverlayDeps {
  audio: ShellAudioBus;
  onBack(): void;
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

  const mute = document.createElement('button');
  mute.type = 'button';
  mute.className = 'overlay-mute';
  const renderMute = (muted: boolean): void => {
    mute.textContent = muted ? 'Sound: off' : 'Sound: on';
  };
  renderMute(deps.audio.muted);
  mute.addEventListener('click', () => deps.audio.toggle());
  const unsubscribe = deps.audio.onMuteChange(renderMute);

  bar.append(back, title, controls, best, mute);
  root.append(bar);

  return {
    setBest: renderBest,
    dispose() {
      unsubscribe();
      root.innerHTML = '';
    },
  };
}
