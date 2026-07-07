import { describe, expect, it } from 'vitest';

import {
  createMatchState,
  getMatchSummary,
  isMatchFinished,
  nextRound,
  recordGoal,
  recordStop,
} from '../../src/games/striker/logic/match';

describe('match rules', () => {
  it('creates initial match state', () => {
    const state = createMatchState();
    expect(state.round).toBe(1);
    expect(state.playerGoals).toBe(0);
    expect(state.stops).toBe(0);
    expect(state.outcome).toBe('ongoing');
  });

  it('recordGoal increments player goals', () => {
    let state = createMatchState();
    state = recordGoal(state);
    expect(state.playerGoals).toBe(1);

    state = recordGoal(state);
    expect(state.playerGoals).toBe(2);
  });

  it('recordStop increments stops (saves/misses)', () => {
    let state = createMatchState();
    state = recordStop(state);
    expect(state.stops).toBe(1);

    state = recordStop(state);
    expect(state.stops).toBe(2);
  });

  it('nextRound increments round number', () => {
    let state = createMatchState();
    state = nextRound(state);
    expect(state.round).toBe(2);

    state = nextRound(state);
    expect(state.round).toBe(3);
  });

  it('player wins immediately at 3 goals (3-0)', () => {
    let state = createMatchState();

    state = recordGoal(state); // p1-s0
    expect(state.outcome).toBe('ongoing');

    state = nextRound(state);
    state = recordGoal(state); // p2-s0
    expect(state.outcome).toBe('ongoing');

    state = nextRound(state);
    state = recordGoal(state); // p3-s0
    expect(state.outcome).toBe('player-win');
  });

  it('keeper wins immediately at 3 stops (0-3)', () => {
    let state = createMatchState();

    state = recordStop(state); // p0-s1
    expect(state.outcome).toBe('ongoing');

    state = nextRound(state);
    state = recordStop(state); // p0-s2
    expect(state.outcome).toBe('ongoing');

    state = nextRound(state);
    state = recordStop(state); // p0-s3
    expect(state.outcome).toBe('keeper-win');
  });

  it('player wins 3-1 (mixed outcomes)', () => {
    let state = createMatchState();

    state = recordGoal(state); // p1-s0
    state = nextRound(state);

    state = recordStop(state); // p1-s1
    state = nextRound(state);

    state = recordGoal(state); // p2-s1
    state = nextRound(state);

    state = recordStop(state); // p2-s2
    state = nextRound(state);

    state = recordGoal(state); // p3-s2, player wins

    expect(state.playerGoals).toBe(3);
    expect(state.stops).toBe(2);
    expect(state.outcome).toBe('player-win');
  });

  it('keeper wins 1-3 (mixed outcomes)', () => {
    let state = createMatchState();

    state = recordGoal(state); // p1-s0
    state = nextRound(state);

    state = recordStop(state); // p1-s1
    state = nextRound(state);

    state = recordGoal(state); // p2-s1
    state = nextRound(state);

    state = recordStop(state); // p2-s2
    state = nextRound(state);

    state = recordStop(state); // p2-s3, keeper wins

    expect(state.playerGoals).toBe(2);
    expect(state.stops).toBe(3);
    expect(state.outcome).toBe('keeper-win');
  });

  it('isMatchFinished returns true only when outcome is not ongoing', () => {
    const state1 = createMatchState();
    expect(isMatchFinished(state1)).toBe(false);

    let state2 = createMatchState();
    state2 = recordGoal(state2);
    state2 = nextRound(state2);
    state2 = recordGoal(state2);
    state2 = nextRound(state2);
    state2 = recordGoal(state2);
    expect(isMatchFinished(state2)).toBe(true);
    expect(state2.outcome).toBe('player-win');
  });

  it('finished match rejects further records', () => {
    let state = createMatchState();

    // Player wins 3-0
    state = recordGoal(state); // p1
    state = nextRound(state);
    state = recordGoal(state); // p2
    state = nextRound(state);
    state = recordGoal(state); // p3 → player-win

    expect(state.outcome).toBe('player-win');

    // Try to record more: outcome should not change
    const beforeStop = state.playerGoals;
    state = recordStop(state);
    expect(state.playerGoals).toBe(beforeStop);
    expect(state.outcome).toBe('player-win');
  });

  it('getMatchSummary returns current state snapshot', () => {
    let state = createMatchState();
    state = recordGoal(state);
    state = recordStop(state);
    state = nextRound(state);
    state = recordGoal(state);

    const summary = getMatchSummary(state);
    expect(summary.playerGoals).toBe(2);
    expect(summary.stops).toBe(1);
    expect(summary.round).toBe(2);
    expect(summary.outcome).toBe('ongoing');
  });

  it('5-shot match can end at any point with 3-0 or 0-3', () => {
    let state = createMatchState();

    // Simulate a full 5-shot match (rare, but possible)
    // Player 3, Keeper 0 at round 3: player-win
    state = recordGoal(state);
    state = nextRound(state);
    state = recordGoal(state);
    state = nextRound(state);
    state = recordGoal(state);

    expect(state.round).toBe(3);
    expect(state.playerGoals).toBe(3);
    expect(state.stops).toBe(0);
    expect(state.outcome).toBe('player-win');
  });

  it('nextRound is a no-op on finished match (regression: round should not advance past decision)', () => {
    // Player wins 3-0
    let state = createMatchState();
    state = recordGoal(state);
    state = nextRound(state);
    state = recordGoal(state);
    state = nextRound(state);
    state = recordGoal(state); // p3-s0 → player-win

    expect(state.outcome).toBe('player-win');
    expect(state.round).toBe(3);

    // Try to advance round: should not change
    const beforeAdvance = state.round;
    state = nextRound(state);
    expect(state.round).toBe(beforeAdvance); // round should remain 3
    expect(state.outcome).toBe('player-win'); // outcome unchanged
  });
});
