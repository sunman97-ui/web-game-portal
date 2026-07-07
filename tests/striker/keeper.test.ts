import { describe, expect, it } from 'vitest';

import { GOAL_HEIGHT, GOAL_WIDTH, KEEPER_DIVE_Y_LOW, KEEPER_DIVE_Y_HIGH } from '../../src/games/striker/logic/constants';
import {
  createKeeperState,
  getKeeperTargetPosition,
  getShotZone,
  recordShot,
  selectDiveZone,
  type KeeperZone,
} from '../../src/games/striker/logic/keeper';

describe('keeper AI', () => {
  it('creates initial keeper state with zero history', () => {
    const state = createKeeperState();
    expect(state.diveZone).toBeNull();
    expect(state.shotHistory['left-low']).toBe(0);
    expect(state.shotHistory['centre-high']).toBe(0);
    expect(state.shotHistory['right-low']).toBe(0);
  });

  it('recordShot increments history for a zone', () => {
    let state = createKeeperState();

    state = recordShot(state, 'left-low');
    expect(state.shotHistory['left-low']).toBe(1);
    expect(state.shotHistory['centre-high']).toBe(0);

    state = recordShot(state, 'left-low');
    expect(state.shotHistory['left-low']).toBe(2);

    state = recordShot(state, 'centre-high');
    expect(state.shotHistory['centre-high']).toBe(1);
  });

  it('selectDiveZone chooses a zone', () => {
    const state = createKeeperState();
    const result = selectDiveZone(state, 0);

    expect(result.diveZone).not.toBeNull();
    const zone = result.diveZone;
    expect(['left-low', 'left-high', 'centre-low', 'centre-high', 'right-low', 'right-high']).toContain(
      zone
    );
  });

  it('selectDiveZone respects history: frequent zones are chosen more often', () => {
    // Create a state with biased history toward left-low
    let state = createKeeperState();
    for (let i = 0; i < 10; i++) {
      state = recordShot(state, 'left-low');
    }

    // Run selection many times with a controlled RNG
    const counts: Record<KeeperZone, number> = {
      'left-low': 0,
      'left-high': 0,
      'centre-low': 0,
      'centre-high': 0,
      'right-low': 0,
      'right-high': 0,
    };

    let counter = 0;
    const deterministicRng = () => {
      const val = (counter * 0.618033988749) % 1; // golden ratio for pseudo-randomness
      counter++;
      return val;
    };

    for (let i = 0; i < 100; i++) {
      const result = selectDiveZone(state, 0, deterministicRng);
      if (result.diveZone) counts[result.diveZone]++;
    }

    // left-low should be most frequent (player shoots there often)
    expect(counts['left-low']).toBeGreaterThanOrEqual(counts['centre-high']);
    expect(counts['left-low']).toBeGreaterThanOrEqual(counts['right-high']);
  });

  it('selectDiveZone weights increase with difficulty', () => {
    // Create a state with balanced history
    let state = createKeeperState();
    for (let i = 0; i < 6; i++) {
      state = recordShot(state, 'left-low');
      state = recordShot(state, 'right-high');
    }

    let val = 0;
    const deterministicRng = () => (val = (val + 0.618033988749) % 1);

    const counts0: Record<KeeperZone, number> = {
      'left-low': 0,
      'left-high': 0,
      'centre-low': 0,
      'centre-high': 0,
      'right-low': 0,
      'right-high': 0,
    };

    const counts9: Record<KeeperZone, number> = { ...counts0 };

    // Low difficulty (0)
    for (let i = 0; i < 50; i++) {
      const result = selectDiveZone(state, 0, deterministicRng);
      if (result.diveZone) counts0[result.diveZone]++;
    }

    // High difficulty (9)
    for (let i = 0; i < 50; i++) {
      const result = selectDiveZone(state, 9, deterministicRng);
      if (result.diveZone) counts9[result.diveZone]++;
    }

    // At higher difficulty, keeper should pick shots the player frequently uses more often
    expect(counts9['left-low'] + counts9['right-high']).toBeGreaterThan(
      counts0['left-low'] + counts0['right-high']
    );
  });

  it('getShotZone correctly categorizes shot positions', () => {
    // Centre zones (within ±GOAL_WIDTH/6 horizontally)
    const centreLow = getShotZone(0, -GOAL_HEIGHT / 2 - 0.5);
    expect(centreLow).toMatch(/^centre-/);

    const centreHigh = getShotZone(0, GOAL_HEIGHT / 2 + 0.5);
    expect(centreHigh).toMatch(/^centre-/);

    // Left zones (< -GOAL_WIDTH/6)
    const leftLow = getShotZone(-GOAL_WIDTH / 4, -GOAL_HEIGHT / 2 - 0.5);
    expect(leftLow).toMatch(/^left-/);

    // Right zones (> GOAL_WIDTH/6)
    const rightHigh = getShotZone(GOAL_WIDTH / 4, GOAL_HEIGHT / 2 + 0.5);
    expect(rightHigh).toMatch(/^right-/);
  });

  it('getKeeperTargetPosition returns correct dive position for each zone', () => {
    const leftLow = getKeeperTargetPosition('left-low');
    expect(leftLow.x).toBeLessThan(0); // left
    expect(leftLow.y).toBe(KEEPER_DIVE_Y_LOW); // low dive

    const centreHigh = getKeeperTargetPosition('centre-high');
    expect(centreHigh.x).toBeCloseTo(0, 0.5); // centre
    expect(centreHigh.y).toBe(KEEPER_DIVE_Y_HIGH); // high dive

    const rightLow = getKeeperTargetPosition('right-low');
    expect(rightLow.x).toBeGreaterThan(0); // right
    expect(rightLow.y).toBe(KEEPER_DIVE_Y_LOW); // low dive
  });

  it('keeper dive zones are symmetrical left-right', () => {
    const leftLow = getKeeperTargetPosition('left-low');
    const rightLow = getKeeperTargetPosition('right-low');

    expect(leftLow.x).toBeCloseTo(-rightLow.x, 1);
    expect(leftLow.y).toBeCloseTo(rightLow.y, 1);

    const leftHigh = getKeeperTargetPosition('left-high');
    const rightHigh = getKeeperTargetPosition('right-high');

    expect(leftHigh.x).toBeCloseTo(-rightHigh.x, 1);
    expect(leftHigh.y).toBeCloseTo(rightHigh.y, 1);
  });
});
