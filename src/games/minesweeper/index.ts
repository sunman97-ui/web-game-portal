import type { GameFactory } from '../../platform/game-api';
import { createInputBinder } from '../../platform/helpers/input';
import { createState, reveal, toggleFlag, type MinesweeperState } from './logic';
import { createBoard } from './renderer';

/**
 * Minesweeper is deliberately loop-less: no createLoop, no RAF. Every state
 * change is an event (click / right-click), which stress-tests that the
 * contract isn't secretly canvas- or loop-shaped. The only recurring work is
 * a low-frequency interval that repaints the elapsed-time display.
 */

const BEST_TIME_KEY = 'best-time'; // seconds, lower is better (game-private)
/** Shell best-score is higher-is-better, so report a 999s-capped countdown. */
const SCORE_CAP = 999;

const createGame: GameFactory = (ctx) => {
  const board = createBoard(ctx.container);

  let state: MinesweeperState = createState();
  let bestTime = ctx.storage.get<number>(BEST_TIME_KEY);

  // Elapsed time: accumulated across pauses, counted only while running.
  let accumulatedMs = 0;
  let runningSince: number | undefined;
  let timerId: number | undefined;

  const elapsedMs = (): number =>
    accumulatedMs + (runningSince !== undefined ? Date.now() - runningSince : 0);
  const elapsedSec = (): number => Math.floor(elapsedMs() / 1000);

  const startClock = (): void => {
    if (runningSince === undefined) runningSince = Date.now();
    if (timerId === undefined) {
      timerId = window.setInterval(() => board.setTimer(`Time: ${elapsedSec()}s`), 250);
    }
  };
  const stopClock = (): void => {
    if (runningSince !== undefined) {
      accumulatedMs += Date.now() - runningSince;
      runningSince = undefined;
    }
    if (timerId !== undefined) {
      window.clearInterval(timerId);
      timerId = undefined;
    }
  };

  const statusText = (): string => {
    if (state.status === 'won') {
      const t = elapsedSec();
      const bestNote = bestTime !== undefined ? ` (best ${bestTime}s)` : '';
      return `Cleared in ${t}s${bestNote} — Space to restart`;
    }
    if (state.status === 'lost') return 'Boom — Space to restart, Esc to exit';
    if (state.status === 'ready') return 'Click a cell to start';
    return bestTime !== undefined ? `Best: ${bestTime}s` : '';
  };

  const repaint = (): void => {
    board.update(state, statusText());
    board.setTimer(`Time: ${elapsedSec()}s`);
  };

  const onEnd = (): void => {
    stopClock();
    if (state.status === 'won') {
      const t = elapsedSec();
      ctx.reportScore(Math.max(1, SCORE_CAP - t));
      if (bestTime === undefined || t < bestTime) {
        bestTime = t;
        ctx.storage.set(BEST_TIME_KEY, bestTime);
      }
    }
  };

  const restart = (): void => {
    stopClock();
    accumulatedMs = 0;
    state = createState();
    repaint();
  };

  const cellIndex = (target: EventTarget | null): number | undefined => {
    if (!(target instanceof HTMLElement)) return undefined;
    const raw = target.dataset.index;
    return raw === undefined ? undefined : Number(raw);
  };

  const input = createInputBinder();
  input.on<MouseEvent>(board.root, 'click', (event) => {
    const i = cellIndex(event.target);
    if (i === undefined) return;
    const prev = state;
    if (prev.status === 'ready') startClock();
    state = reveal(state, i, Math.random);
    if (state !== prev) {
      if (state.status === 'won' || state.status === 'lost') onEnd();
      repaint();
    }
  });
  input.on<MouseEvent>(board.root, 'contextmenu', (event) => {
    event.preventDefault();
    const i = cellIndex(event.target);
    if (i === undefined) return;
    const prev = state;
    state = toggleFlag(state, i);
    if (state !== prev) repaint();
  });
  input.on<KeyboardEvent>(window, 'keydown', (event) => {
    if (event.key === ' ' && (state.status === 'won' || state.status === 'lost')) {
      event.preventDefault();
      restart();
    } else if (event.key === 'Escape') {
      ctx.requestExit();
    }
  });

  repaint();

  return {
    start: () => {
      // Nothing to run: the game idles until the first click starts the clock.
    },
    pause: () => stopClock(),
    resume: () => {
      // Only re-run the clock if a game is actually in progress.
      if (state.status === 'running') startClock();
    },
    // No resize handler: the CSS grid is fluid (vmin-based cells).
    destroy: () => {
      stopClock(); // clears the interval
      input.dispose(); // removes all listeners
      board.root.remove();
    },
  };
};

export default createGame;
