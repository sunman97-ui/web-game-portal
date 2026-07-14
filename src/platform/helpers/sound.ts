import type { AudioBus } from '../game-api';

/**
 * Tiny synthesized-tone player (no audio assets). The AudioContext is
 * created lazily on first play() — must happen after a user gesture, since
 * browsers block audio until then.
 */
export interface Beeper {
  /** Plays a short tone. No-ops while `audio.muted` is true. */
  play(freq: number, durationMs: number): void;
  /**
   * Closes the underlying AudioContext. Call from the game's destroy() —
   * browsers cap concurrent AudioContexts, so a beeper that outlives its
   * game is a real leak, not a cosmetic one.
   */
  dispose(): void;
}

export function createBeeper(audio: AudioBus): Beeper {
  let ctx: AudioContext | undefined;

  return {
    play(freq, durationMs) {
      if (audio.muted) return;
      // A zero/negative/NaN duration makes exponentialRampToValueAtTime ramp to
      // a time at or before `now`, which is inaudible at best and throws at worst.
      if (!Number.isFinite(durationMs) || durationMs <= 0) return;
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationMs / 1000);
    },
    dispose() {
      if (ctx && ctx.state !== 'closed') void ctx.close();
      ctx = undefined;
    },
  };
}
