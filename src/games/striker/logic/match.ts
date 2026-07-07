/**
 * Match rules: 5-penalty shootout.
 * Win with >= 3 goals; loss if >= 3 stops (saves + misses + woodwork).
 * Early decision as soon as either condition is met (no sudden death possible).
 * Pure logic (no side effects). State in → state out.
 */

export type MatchOutcome = 'ongoing' | 'player-win' | 'keeper-win';

export interface MatchState {
  round: number; // 1–5
  playerGoals: number;
  stops: number; // shots saved, missed, or hit woodwork (preventions)
  outcome: MatchOutcome;
}

/** Initialize a new match. */
export function createMatchState(): MatchState {
  return {
    round: 1,
    playerGoals: 0,
    stops: 0,
    outcome: 'ongoing',
  };
}

/** Record a player goal and update match state. */
export function recordGoal(state: MatchState): MatchState {
  let newState = {
    ...state,
    playerGoals: state.playerGoals + 1,
  };

  newState = evaluateMatchEnd(newState);
  return newState;
}

/**
 * Record a keeper stop (save, miss, or woodwork contact).
 * Represents a shot that did not result in a goal.
 */
export function recordStop(state: MatchState): MatchState {
  let newState = {
    ...state,
    stops: state.stops + 1,
  };

  newState = evaluateMatchEnd(newState);
  return newState;
}

/** Advance to next round. */
export function nextRound(state: MatchState): MatchState {
  if (state.outcome !== 'ongoing') return state;

  return {
    ...state,
    round: state.round + 1,
  };
}

/**
 * Evaluate match end condition:
 * - Win: playerGoals >= 3
 * - Loss: stops >= 3 (player cannot reach 3 goals in remaining shots)
 * Early decision occurs as soon as either condition is met.
 */
function evaluateMatchEnd(state: MatchState): MatchState {
  const { playerGoals, stops } = state;

  // Player wins with 3+ goals
  if (playerGoals >= 3) {
    return { ...state, outcome: 'player-win' };
  }

  // Keeper wins with 3+ stops (player cannot catch up)
  if (stops >= 3) {
    return { ...state, outcome: 'keeper-win' };
  }

  return state;
}

/**
 * Check if the match is finished.
 */
export function isMatchFinished(state: MatchState): boolean {
  return state.outcome !== 'ongoing';
}

/**
 * Get match summary (for results screen).
 */
export function getMatchSummary(state: MatchState): {
  playerGoals: number;
  stops: number;
  outcome: MatchOutcome;
  round: number;
} {
  return {
    playerGoals: state.playerGoals,
    stops: state.stops,
    outcome: state.outcome,
    round: state.round,
  };
}
