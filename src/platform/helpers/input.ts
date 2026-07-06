/**
 * AbortController-based event listener helper.
 *
 * Register every listener through `on()`; a single `dispose()` removes them
 * all — call it from your game's `destroy()`.
 */
export interface InputBinder {
  on<E extends Event>(
    target: EventTarget,
    type: string,
    listener: (event: E) => void,
    options?: AddEventListenerOptions,
  ): void;
  dispose(): void;
}

export function createInputBinder(): InputBinder {
  const controller = new AbortController();
  return {
    on(target, type, listener, options) {
      target.addEventListener(type, listener as EventListener, {
        ...options,
        signal: controller.signal,
      });
    },
    dispose() {
      controller.abort();
    },
  };
}
