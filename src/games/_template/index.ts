import type { GameFactory } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import { applyHit, createState, hitTest, resizeState, tick } from './logic';
import { render } from './renderer';

/**
 * Template game: a bouncing square you click for points. Demonstrates the
 * full contract — loop helper, input binder, storage, reportScore,
 * requestExit, resize, and a leak-free destroy().
 */
const createGame: GameFactory = (ctx) => {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  ctx.container.append(canvas);

  const c2d = canvas.getContext('2d');
  if (!c2d) throw new Error('2D canvas not supported');

  let state = createState(canvas.width, canvas.height);
  // Example of per-game storage (survives revisits):
  ctx.storage.set('last-played', Date.now());

  const loop = createLoop((deltaMs) => {
    state = tick(state, deltaMs);
    render(c2d, state);
  });

  const input = createInputBinder();
  input.on<PointerEvent>(canvas, 'pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * state.width;
    const py = ((event.clientY - rect.top) / rect.height) * state.height;
    if (hitTest(state, px, py)) {
      state = applyHit(state);
      ctx.reportScore(state.score);
      // Respect ctx.audio.muted before making any noise (template stays silent).
    }
  });
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'Escape') ctx.requestExit();
  });

  const setSize = (width: number, height: number): void => {
    canvas.width = Math.max(1, Math.floor(width));
    canvas.height = Math.max(1, Math.floor(height));
    state = resizeState(state, canvas.width, canvas.height);
    render(c2d, state);
  };
  setSize(ctx.container.clientWidth || 640, ctx.container.clientHeight || 480);

  return {
    start: () => loop.start(),
    pause: () => loop.stop(),
    resume: () => loop.start(),
    resize: setSize,
    destroy: () => {
      loop.stop(); // cancels RAF
      input.dispose(); // removes all listeners
      canvas.remove();
    },
  };
};

export default createGame;
