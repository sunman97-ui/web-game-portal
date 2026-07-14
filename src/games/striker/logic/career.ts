/**
 * Career progression: rating, stats, persistence.
 * Pure logic (no side effects). State in → state out.
 */

import {
  RATING_LOSS,
  RATING_MAX,
  RATING_MIN,
  RATING_START,
  RATING_WIN_BASE,
  getDifficulty,
} from './constants';

export interface CareerState {
  rating: number; // 1–99
  matchesPlayed: number;
  wins: number;
  goalsScored: number;
  streak: number; // consecutive wins (can be negative for losses)
}

/** Initialize a fresh career. */
export function createCareerState(): CareerState {
  return {
    rating: RATING_START,
    matchesPlayed: 0,
    wins: 0,
    goalsScored: 0,
    streak: 0,
  };
}

/**
 * Apply match result (win or loss) and return updated career.
 */
export function tickCareer(state: CareerState, goalsScored: number, isWin: boolean): CareerState {
  const difficulty = getDifficulty(state.rating);
  const ratingDelta = isWin ? RATING_WIN_BASE + Math.floor(difficulty / 2) : RATING_LOSS;
  const newRating = Math.max(RATING_MIN, Math.min(RATING_MAX, state.rating + ratingDelta));
  const newStreak = isWin ? Math.max(state.streak, 0) + 1 : Math.min(state.streak, 0) - 1;

  return {
    ...state,
    rating: newRating,
    matchesPlayed: state.matchesPlayed + 1,
    wins: state.wins + (isWin ? 1 : 0),
    goalsScored: state.goalsScored + goalsScored,
    streak: newStreak,
  };
}

/**
 * Serialize career to JSON-friendly object for storage.
 */
export function serializeCareer(state: CareerState): Record<string, unknown> {
  return {
    rating: state.rating,
    matchesPlayed: state.matchesPlayed,
    wins: state.wins,
    goalsScored: state.goalsScored,
    streak: state.streak,
  };
}

/**
 * Deserialize career from stored data.
 * If data is undefined or corrupted, return a fresh career.
 */
export function deserializeCareer(data: unknown): CareerState {
  if (!data || typeof data !== 'object') {
    return createCareerState();
  }

  const obj = data as Record<string, unknown>;
  const rating =
    typeof obj.rating === 'number' && obj.rating >= RATING_MIN && obj.rating <= RATING_MAX
      ? obj.rating
      : RATING_START;
  const matchesPlayed =
    typeof obj.matchesPlayed === 'number' && Number.isFinite(obj.matchesPlayed)
      ? Math.max(0, obj.matchesPlayed)
      : 0;
  const wins =
    typeof obj.wins === 'number' && Number.isFinite(obj.wins)
      ? Math.max(0, Math.min(matchesPlayed, obj.wins))
      : 0;
  const goalsScored =
    typeof obj.goalsScored === 'number' && Number.isFinite(obj.goalsScored)
      ? Math.max(0, obj.goalsScored)
      : 0;
  const streak = typeof obj.streak === 'number' && Number.isFinite(obj.streak) ? obj.streak : 0;

  return {
    rating,
    matchesPlayed,
    wins,
    goalsScored,
    streak,
  };
}

/**
 * Get the current difficulty level (0–9) derived from rating.
 */
export function getCurrentDifficulty(state: CareerState): number {
  return getDifficulty(state.rating);
}
