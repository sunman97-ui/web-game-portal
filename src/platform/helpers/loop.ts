/** Cap on frame delta so a backgrounded tab doesn't produce a huge time jump. */
const MAX_DELTA_MS = 100;

export interface GameLoop {
  readonly running: boolean;
  start(): void;
  stop(): void;
}

/**
 * requestAnimationFrame loop with delta time (ms).
 *
 * `stop()` always cancels the pending frame — call it from your game's
 * `destroy()` (and typically `pause()`); `resume()` maps to `start()`.
 */
export function createLoop(tick: (deltaMs: number) => void): GameLoop {
  let rafId = 0;
  let running = false;
  let last = 0;

  const frame = (now: number): void => {
    if (!running) return;
    const delta = Math.min(now - last, MAX_DELTA_MS);
    last = now;
    try {
      tick(delta);
    } catch (error) {
      running = false;
      throw error;
    }
    if (running) rafId = requestAnimationFrame(frame);
  };

  return {
    get running() {
      return running;
    },
    start() {
      if (running) return;
      running = true;
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(rafId);
    },
  };
}
