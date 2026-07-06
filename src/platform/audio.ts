import type { AudioBus, ScopedStorage } from './game-api';

/**
 * Shell-side AudioBus: a global mute flag, persisted across visits.
 * Games see the read-only `AudioBus` interface; the shell (overlay) also
 * gets `setMuted`/`toggle`.
 */
export class ShellAudioBus implements AudioBus {
  private readonly listeners = new Set<(muted: boolean) => void>();
  private mutedState: boolean;

  constructor(private readonly storage: ScopedStorage) {
    this.mutedState = storage.get<boolean>('muted') ?? false;
  }

  get muted(): boolean {
    return this.mutedState;
  }

  onMuteChange(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setMuted(muted: boolean): void {
    if (muted === this.mutedState) return;
    this.mutedState = muted;
    this.storage.set('muted', muted);
    for (const listener of this.listeners) listener(muted);
  }

  toggle(): void {
    this.setMuted(!this.mutedState);
  }
}
