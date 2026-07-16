import type { GameFactory } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import { createBeeper } from '../../platform/helpers/sound';
import type { Dir, GameEvent, PacManState } from './logic';
import { TICKS_PER_SECOND, createState, setDirection, tick } from './logic';
import { render } from './renderer';

/** Fixed-timestep tick length (ms) — logic runs at exactly 60 Hz. */
const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Clamp huge deltas (tab restored, debugger, etc.) so we never fast-forward. */
const MAX_DELTA_MS = 250;

const BEST_KEY = 'best';

const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
};

/** freq (Hz) / duration (ms) per game event; 'dot' alternates for the waka. */
const SOUNDS: Record<GameEvent, [number, number]> = {
  dot: [660, 40],
  pellet: [330, 250],
  'ghost-eaten': [990, 180],
  death: [160, 500],
  'extra-life': [1320, 300],
  'level-clear': [880, 250],
};

const createGame: GameFactory = (ctx) => {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  ctx.container.append(canvas);

  const c2d = canvas.getContext('2d');
  if (!c2d) throw new Error('2D canvas not supported');

  let state: PacManState = createState();
  let best = ctx.storage.get<number>(BEST_KEY) ?? 0;
  let paused = false;
  let accumulator = 0;
  let wakaHigh = false;
  const beeper = createBeeper(ctx.audio);

  const draw = (): void => render(c2d, state, { best, paused });

  const playEvents = (events: readonly GameEvent[]): void => {
    for (const event of events) {
      const [freq, ms] = SOUNDS[event];
      if (event === 'dot') {
        wakaHigh = !wakaHigh; // alternate the waka
        beeper.play(wakaHigh ? 660 : 440, ms);
      } else {
        beeper.play(freq, ms);
      }
    }
  };

  const onGameOver = (): void => {
    ctx.reportScore(state.score);
    if (state.score > best) {
      best = state.score;
      ctx.storage.set(BEST_KEY, best);
    }
  };

  const loop = createLoop((deltaMs) => {
    accumulator += Math.min(deltaMs, MAX_DELTA_MS);
    while (accumulator >= TICK_MS) {
      accumulator -= TICK_MS;
      const prev = state;
      state = tick(state);
      playEvents(state.events);
      if (prev.status !== 'game-over' && state.status === 'game-over') onGameOver();
    }
    draw();
  });

  const input = createInputBinder();
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    const dir = KEY_DIRS[event.key];
    if (dir) {
      event.preventDefault();
      state = setDirection(state, dir);
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      if (state.status === 'game-over') {
        state = createState();
        accumulator = 0;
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
  setSize(ctx.container.clientWidth || 640, ctx.container.clientHeight || 800);

  return {
    start: () => loop.start(),
    pause: () => {
      paused = true;
      loop.stop();
      draw();
    },
    resume: () => {
      paused = false;
      accumulator = 0; // don't fast-forward the time spent paused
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
