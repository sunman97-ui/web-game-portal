import type { GameFactory } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import {
  WORLD_W,
  createState,
  launch,
  movePaddle,
  tick,
  type BreakoutState,
} from './logic';
import { render } from './renderer';

/** Clamp huge deltas (restored tab etc.); logic sub-steps below this anyway. */
const MAX_DELTA_MS = 250;
/** Keyboard paddle speed, world units per ms. */
const KEY_PADDLE_SPEED = 0.35;

const BEST_KEY = 'best';

const createGame: GameFactory = (ctx) => {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'none';
  ctx.container.append(canvas);

  const c2d = canvas.getContext('2d');
  if (!c2d) throw new Error('2D canvas not supported');

  let state: BreakoutState = createState();
  let best = ctx.storage.get<number>(BEST_KEY) ?? 0;
  let paused = false;
  let left = false;
  let right = false;

  const draw = (): void => render(c2d, state, { best, paused });

  const onGameOver = (): void => {
    ctx.reportScore(state.score);
    if (state.score > best) {
      best = state.score;
      ctx.storage.set(BEST_KEY, best);
    }
  };

  // Continuous RAF with delta — no accumulator (contrast with Snake).
  const loop = createLoop((deltaMs) => {
    const dt = Math.min(deltaMs, MAX_DELTA_MS);
    if (left !== right) {
      state = movePaddle(state, state.paddleX + (right ? 1 : -1) * KEY_PADDLE_SPEED * dt);
    }
    const prev = state;
    state = tick(state, dt);
    if (prev.status === 'running' && state.status === 'game-over') onGameOver();
    draw();
  });

  const input = createInputBinder();
  input.on<PointerEvent>(canvas, 'pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WORLD_W;
    state = movePaddle(state, x);
  });
  input.on<PointerEvent>(canvas, 'pointerdown', () => {
    if (state.status !== 'game-over') state = launch(state);
  });
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      left = true;
    } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
      event.preventDefault();
      right = true;
    } else if (event.key === ' ') {
      event.preventDefault();
      if (state.status === 'game-over') {
        state = createState();
      } else {
        state = launch(state);
      }
    } else if (event.key === 'Escape') {
      ctx.requestExit();
    }
  });
  input.on<KeyboardEvent>(window, 'keyup', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') left = false;
    if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') right = false;
  });

  const setSize = (width: number, height: number): void => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    draw();
  };
  setSize(ctx.container.clientWidth || 640, ctx.container.clientHeight || 480);

  return {
    start: () => loop.start(),
    pause: () => {
      paused = true;
      left = false; // keys may be released while unfocused; don't ghost-move
      right = false;
      loop.stop();
      draw();
    },
    resume: () => {
      paused = false;
      loop.start(); // delta restarts fresh; MAX_DELTA_MS guards the first frame
    },
    resize: setSize,
    destroy: () => {
      loop.stop(); // cancels RAF
      input.dispose(); // removes all listeners
      canvas.remove();
    },
  };
};

export default createGame;
