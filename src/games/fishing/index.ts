import type { GameFactory } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import { createBeeper } from '../../platform/helpers/sound';
import { createState, start, tapReel, tick, type FishingState } from './logic';
import { render } from './renderer';

/** Clamp huge deltas (tab restored, debugger, etc.) so we never fast-forward. */
const MAX_DELTA_MS = 250;
const BITE_FREQ = 440;
const BITE_MS = 90;
const CATCH_FREQ = 880;
const CATCH_MS = 70;
const GAME_OVER_FREQ = 150;
const GAME_OVER_MS = 220;

const BEST_KEY = 'best';

const createGame: GameFactory = (ctx) => {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  ctx.container.append(canvas);

  const c2d = canvas.getContext('2d');
  if (!c2d) throw new Error('2D canvas not supported');

  let state: FishingState = createState();
  let best = ctx.storage.get<number>(BEST_KEY) ?? 0;
  let paused = false;
  const beeper = createBeeper(ctx.audio);

  const draw = (): void => render(c2d, state, { best, paused });

  const onGameOver = (): void => {
    beeper.play(GAME_OVER_FREQ, GAME_OVER_MS);
    ctx.reportScore(state.score);
    if (state.score > best) {
      best = state.score;
      ctx.storage.set(BEST_KEY, best);
    }
  };

  const loop = createLoop((deltaMs) => {
    const dt = Math.min(deltaMs, MAX_DELTA_MS);
    const prev = state;
    state = tick(state, dt);
    if (prev.status === 'waiting' && state.status === 'biting') beeper.play(BITE_FREQ, BITE_MS);
    if (prev.status === 'biting' && state.status === 'game-over') onGameOver();
    draw();
  });

  const input = createInputBinder();
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === ' ') {
      event.preventDefault();
      if (state.status === 'ready') {
        state = start(state);
      } else if (state.status === 'biting') {
        const prev = state;
        state = tapReel(state);
        if (prev.status === 'biting' && state.status === 'waiting') beeper.play(CATCH_FREQ, CATCH_MS);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (state.status === 'ready') {
        state = start(state);
      } else if (state.status === 'game-over') {
        state = createState();
      }
      return;
    }
    if (event.key === 'Escape') ctx.requestExit();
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
      loop.stop();
      draw();
    },
    resume: () => {
      paused = false;
      loop.start();
    },
    resize: setSize,
    destroy: () => {
      loop.stop(); // cancels RAF
      input.dispose(); // removes all listeners
      beeper.dispose(); // closes the AudioContext
      canvas.remove();
    },
  };
};

export default createGame;
