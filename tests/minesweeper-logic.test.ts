import { describe, expect, it } from 'vitest';

import {
  COLS,
  MINES,
  ROWS,
  createState,
  minesRemaining,
  neighbors,
  placeMines,
  reveal,
  toggleFlag,
  type MinesweeperState,
  type Rng,
} from '../src/games/minesweeper/logic';

/** Deterministic RNG (LCG) so board layouts are reproducible. */
function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const CENTER = Math.floor(COLS / 2) + Math.floor(ROWS / 2) * COLS;

describe('minesweeper logic', () => {
  it('creates an empty ready board', () => {
    const s = createState();
    expect(s.cells).toHaveLength(COLS * ROWS);
    expect(s.status).toBe('ready');
    expect(s.cells.every((c) => !c.mine && !c.revealed && !c.flagged)).toBe(true);
  });

  it('neighbors handles corners, edges, and interior', () => {
    expect(neighbors(0)).toHaveLength(3);
    expect(neighbors(1)).toHaveLength(5);
    expect(neighbors(CENTER)).toHaveLength(8);
  });

  it('places exactly MINES mines, never on or next to the first click', () => {
    for (const seed of [1, 42, 999, 123456]) {
      const s = placeMines(createState(), CENTER, seeded(seed));
      expect(s.cells.filter((c) => c.mine)).toHaveLength(MINES);
      const safeZone = [CENTER, ...neighbors(CENTER)];
      expect(safeZone.some((i) => s.cells[i].mine)).toBe(false);
    }
  });

  it('adjacency counts are consistent with mine placement', () => {
    const s = placeMines(createState(), CENTER, seeded(42));
    s.cells.forEach((cell, i) => {
      if (cell.mine) return;
      const expected = neighbors(i).filter((n) => s.cells[n].mine).length;
      expect(cell.adjacent).toBe(expected);
    });
  });

  it('first reveal starts the game and flood-fills the safe opening', () => {
    const s = reveal(createState(), CENTER, seeded(42));
    expect(s.status).toBe('running');
    expect(s.cells[CENTER].revealed).toBe(true);
    // First click lands on a zero cell (safe zone) → neighbors open too.
    expect(s.revealed).toBeGreaterThan(1);
    for (const n of neighbors(CENTER)) expect(s.cells[n].revealed).toBe(true);
  });

  it('flood fill never reveals mines or flagged cells', () => {
    let s = placeMines(createState(), CENTER, seeded(7));
    s = { ...s, status: 'running' };
    const flagIndex = s.cells.findIndex((c) => !c.mine && c.adjacent === 0);
    s = toggleFlag(s, flagIndex);
    s = reveal(s, CENTER, seeded(7));
    expect(s.cells.filter((c) => c.mine && c.revealed)).toHaveLength(0);
    expect(s.cells[flagIndex].revealed).toBe(false);
  });

  it('revealing a mine loses and shows all mines', () => {
    let s = reveal(createState(), CENTER, seeded(42));
    const mineIndex = s.cells.findIndex((c) => c.mine);
    s = reveal(s, mineIndex, seeded(42));
    expect(s.status).toBe('lost');
    expect(s.cells.filter((c) => c.mine && !c.revealed)).toHaveLength(0);
  });

  it('revealing a flagged cell is a no-op', () => {
    let s = reveal(createState(), CENTER, seeded(42));
    const hidden = s.cells.findIndex((c) => !c.revealed && !c.mine);
    s = toggleFlag(s, hidden);
    const after = reveal(s, hidden, seeded(42));
    expect(after.cells[hidden].revealed).toBe(false);
  });

  it('flag toggles on/off and tracks the mines-remaining counter', () => {
    let s = reveal(createState(), CENTER, seeded(42));
    const hidden = s.cells.findIndex((c) => !c.revealed);
    expect(minesRemaining(s)).toBe(MINES);
    s = toggleFlag(s, hidden);
    expect(s.cells[hidden].flagged).toBe(true);
    expect(minesRemaining(s)).toBe(MINES - 1);
    s = toggleFlag(s, hidden);
    expect(s.cells[hidden].flagged).toBe(false);
    expect(minesRemaining(s)).toBe(MINES);
  });

  it('cannot flag a revealed cell', () => {
    const s = reveal(createState(), CENTER, seeded(42));
    const after = toggleFlag(s, CENTER);
    expect(after).toBe(s);
  });

  it('revealing every non-mine cell wins', () => {
    let s = reveal(createState(), CENTER, seeded(42));
    for (let i = 0; i < s.cells.length && s.status === 'running'; i++) {
      if (!s.cells[i].mine && !s.cells[i].revealed) s = reveal(s, i, seeded(1));
    }
    expect(s.status).toBe('won');
    expect(s.revealed).toBe(COLS * ROWS - MINES);
  });

  it('reveal and flag are no-ops after the game ends', () => {
    let s = reveal(createState(), CENTER, seeded(42));
    const mineIndex = s.cells.findIndex((c) => c.mine);
    s = reveal(s, mineIndex, seeded(42)); // lost
    const hidden = s.cells.findIndex((c) => !c.revealed);
    expect(reveal(s, hidden, seeded(42))).toBe(s);
    expect(toggleFlag(s, hidden)).toBe(s);
  });

  it('different seeds produce different boards', () => {
    const a = placeMines(createState(), CENTER, seeded(1));
    const b = placeMines(createState(), CENTER, seeded(2));
    const mineIdx = (s: MinesweeperState): string =>
      s.cells.map((c, i) => (c.mine ? i : -1)).filter((i) => i >= 0).join(',');
    expect(mineIdx(a)).not.toBe(mineIdx(b));
  });
});
