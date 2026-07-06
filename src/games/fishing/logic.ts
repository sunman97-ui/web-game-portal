/**
 * Pure logic module (PLAN.md §2.6): state in → state out.
 * No DOM, no canvas, no timers — unit-testable with zero mocking.
 */

/** Injectable RNG: returns [0, 1). Defaults to Math.random. */
export type Rng = () => number;

export type Status = 'ready' | 'waiting' | 'biting' | 'game-over';

export interface FishingState {
  status: Status;
  /** Fish caught this run. */
  score: number;
  /** Remaining wait-for-bite time (ms), valid while 'waiting'. */
  waitMs: number;
  /** Remaining time to finish reeling (ms), valid while 'biting'. */
  biteMs: number;
  /** Total time budget for the current fish, for the countdown bar. */
  biteTotalMs: number;
  /** Size (1-5) of the fish currently on the line, valid while 'biting'. */
  fishSize: number;
  /** Taps required to land the current fish. */
  tapsRequired: number;
  /** Taps landed so far on the current fish. */
  taps: number;
}

const MIN_WAIT_MS = 1000;
const MAX_WAIT_MS = 4000;
const BASE_BITE_MS = 4000;
const BITE_MS_PER_SIZE = 300;
const MIN_BITE_MS = 1500;
/** Escalation: each catch shrinks the time budget, floored so it stays playable. */
const ESCALATION_PER_CATCH = 0.03;
const MIN_ESCALATION_FACTOR = 0.4;
/** Escalation: each catch biases the size roll toward bigger fish. */
const SIZE_BIAS_PER_CATCH = 0.15;
const MAX_SIZE_BIAS = 0.6;
const MIN_SIZE = 1;
const MAX_SIZE = 5;
const TAPS_BASE = 3;
const TAPS_PER_SIZE = 2;

export function createState(): FishingState {
  return {
    status: 'ready',
    score: 0,
    waitMs: 0,
    biteMs: 0,
    biteTotalMs: 0,
    fishSize: 0,
    tapsRequired: 0,
    taps: 0,
  };
}

function randomWaitMs(rng: Rng): number {
  return MIN_WAIT_MS + rng() * (MAX_WAIT_MS - MIN_WAIT_MS);
}

/** Weighted 1-5 roll; higher `score` skews toward bigger fish. */
export function rollFishSize(score: number, rng: Rng): number {
  const bias = Math.min(score * SIZE_BIAS_PER_CATCH, MAX_SIZE_BIAS);
  const skewed = Math.pow(rng(), 1 - bias);
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(MIN_SIZE + skewed * (MAX_SIZE - MIN_SIZE))));
}

export function tapsForSize(size: number): number {
  return TAPS_BASE + size * TAPS_PER_SIZE;
}

/** Time budget (ms) for a fish of `size`, tightened as `score` climbs. */
export function biteTimeMs(size: number, score: number): number {
  const raw = Math.max(MIN_BITE_MS, BASE_BITE_MS - size * BITE_MS_PER_SIZE);
  const factor = Math.max(MIN_ESCALATION_FACTOR, 1 - score * ESCALATION_PER_CATCH);
  return Math.max(MIN_BITE_MS, Math.round(raw * factor));
}

/** Starts a run: 'ready' → 'waiting' for the first bite. No-op otherwise. */
export function start(state: FishingState, rng: Rng = Math.random): FishingState {
  if (state.status !== 'ready') return state;
  return { ...state, status: 'waiting', waitMs: randomWaitMs(rng) };
}

/** Advance the clock by deltaMs. No-op unless 'waiting' or 'biting'. */
export function tick(state: FishingState, deltaMs: number, rng: Rng = Math.random): FishingState {
  if (state.status === 'waiting') {
    const waitMs = state.waitMs - deltaMs;
    if (waitMs > 0) return { ...state, waitMs };
    const fishSize = rollFishSize(state.score, rng);
    const tapsRequired = tapsForSize(fishSize);
    const biteTotalMs = biteTimeMs(fishSize, state.score);
    return {
      ...state,
      status: 'biting',
      waitMs: 0,
      fishSize,
      tapsRequired,
      taps: 0,
      biteMs: biteTotalMs,
      biteTotalMs,
    };
  }
  if (state.status === 'biting') {
    const biteMs = state.biteMs - deltaMs;
    if (biteMs <= 0) return { ...state, biteMs: 0, status: 'game-over' };
    return { ...state, biteMs };
  }
  return state;
}

/**
 * Register one reel tap. No-op unless 'biting' — presses during 'waiting'
 * (before the bite) or on 'ready'/'game-over' screens are ignored.
 */
export function tapReel(state: FishingState, rng: Rng = Math.random): FishingState {
  if (state.status !== 'biting') return state;
  const taps = state.taps + 1;
  if (taps < state.tapsRequired) return { ...state, taps };
  return {
    ...state,
    status: 'waiting',
    score: state.score + 1,
    waitMs: randomWaitMs(rng),
    taps: 0,
    tapsRequired: 0,
    fishSize: 0,
    biteMs: 0,
    biteTotalMs: 0,
  };
}
