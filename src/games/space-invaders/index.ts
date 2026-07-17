import type { GameFactory } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createLoop } from '../../platform/helpers/loop';
import { createBeeper } from '../../platform/helpers/sound';
import {
  PLAYER_SPEED,
  ROW_POINTS,
  UFO_BONUS_SET,
  createState,
  fire,
  movePlayer,
  tick,
  type SpaceInvadersState,
} from './logic';
import { render } from './renderer';

/** Clamp huge deltas (tab restored, debugger, etc.) so we never fast-forward. */
const MAX_DELTA_MS = 250;

const ALIEN_KILL_SCORES = new Set(ROW_POINTS);
const UFO_BONUS_SCORES = new Set(UFO_BONUS_SET);

const BEST_KEY = 'best';

const createGame: GameFactory = (ctx) => {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  ctx.container.append(canvas);

  const c2d = canvas.getContext('2d');
  if (!c2d) throw new Error('2D canvas not supported');

  let state: SpaceInvadersState = createState();
  let best = ctx.storage.get<number>(BEST_KEY) ?? 0;
  let paused = false;
  let left = false;
  let right = false;
  const beeper = createBeeper(ctx.audio);

  const draw = (): void => render(c2d, state, { best, paused });

  const onGameOver = (): void => {
    beeper.play(100, 400);
    ctx.reportScore(state.score);
    if (state.score > best) {
      best = state.score;
      ctx.storage.set(BEST_KEY, best);
    }
  };

  const loop = createLoop((deltaMs) => {
    const dt = Math.min(deltaMs, MAX_DELTA_MS);
    if (left !== right) state = movePlayer(state, (right ? 1 : -1) * PLAYER_SPEED * dt);

    const prev = state;
    state = tick(state, dt);

    if (prev.status === 'running' && state.status === 'game-over') {
      onGameOver();
    } else if (state.status === 'running') {
      const scoreDelta = state.score - prev.score;
      if (ALIEN_KILL_SCORES.has(scoreDelta)) beeper.play(500, 60);
      else if (UFO_BONUS_SCORES.has(scoreDelta)) beeper.play(1200, 120);
      if (state.lives < prev.lives) beeper.play(140, 200);
      if (state.lives > prev.lives) beeper.play(1500, 80);
      if (state.formation.animFrame !== prev.formation.animFrame) {
        beeper.play(state.formation.animFrame === 0 ? 80 : 100, 50);
      }
    }
    draw();
  });

  const input = createInputBinder();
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
        const prevBullet = state.playerBullet;
        state = fire(state);
        if (!prevBullet && state.playerBullet) beeper.play(900, 30);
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
