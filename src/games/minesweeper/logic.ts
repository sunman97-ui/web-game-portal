/**
 * Pure logic module (PLAN.md §2.6): state in → state out.
 * No DOM, no timers, injectable RNG. Minesweeper is the contract's
 * event-driven stress test: there is no loop anywhere — every state
 * change is a reducer responding to a click.
 */

export const COLS = 9;
export const ROWS = 9;
export const MINES = 10;

export type Status = 'ready' | 'running' | 'won' | 'lost';

export interface Cell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  /** Adjacent mine count; 0 for mines (never shown). */
  adjacent: number;
}

export interface MinesweeperState {
  cells: Cell[]; // row-major, index = x + y * COLS
  status: Status;
  /** Mines are placed on the first reveal, never before ('ready'). */
  flags: number;
  revealed: number;
}

/** Injectable RNG: returns [0, 1). */
export type Rng = () => number;

export function createState(): MinesweeperState {
  return {
    cells: Array.from({ length: COLS * ROWS }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
    })),
    status: 'ready',
    flags: 0,
    revealed: 0,
  };
}

export function neighbors(index: number): number[] {
  const x = index % COLS;
  const y = Math.floor(index / COLS);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS) out.push(nx + ny * COLS);
    }
  }
  return out;
}

/**
 * Place mines everywhere except the first-clicked cell and its neighbors —
 * the classic first-click-safe rule, which guarantees the opening reveal is
 * a flood fill rather than an instant loss.
 */
export function placeMines(
  state: MinesweeperState,
  safeIndex: number,
  rng: Rng,
): MinesweeperState {
  const forbidden = new Set([safeIndex, ...neighbors(safeIndex)]);
  const candidates: number[] = [];
  for (let i = 0; i < COLS * ROWS; i++) if (!forbidden.has(i)) candidates.push(i);

  // Partial Fisher–Yates: the first MINES entries become the mine cells.
  for (let i = 0; i < MINES; i++) {
    const j = i + Math.min(candidates.length - 1 - i, Math.floor(rng() * (candidates.length - i)));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const mines = new Set(candidates.slice(0, MINES));

  const cells = state.cells.map((cell, i) => ({ ...cell, mine: mines.has(i) }));
  for (let i = 0; i < cells.length; i++) {
    cells[i].adjacent = cells[i].mine
      ? 0
      : neighbors(i).filter((n) => cells[n].mine).length;
  }
  return { ...state, cells };
}

/**
 * Reveal a cell. First reveal places mines (first-click safe) and starts the
 * game. Revealing a mine loses (all mines shown). Revealing a zero flood-fills
 * its region. Winning = every non-mine cell revealed.
 */
export function reveal(state: MinesweeperState, index: number, rng: Rng): MinesweeperState {
  if (state.status === 'won' || state.status === 'lost') return state;
  let s = state;
  if (s.status === 'ready') {
    s = { ...placeMines(s, index, rng), status: 'running' };
  }
  const cell = s.cells[index];
  if (cell.revealed || cell.flagged) return s;

  if (cell.mine) {
    // Lost: show every mine so the player sees what got them.
    const cells = s.cells.map((c) => (c.mine ? { ...c, revealed: true } : c));
    return { ...s, cells, status: 'lost' };
  }

  // Flood fill from the clicked cell across connected zero-adjacency cells.
  const cells = s.cells.map((c) => ({ ...c }));
  const stack = [index];
  let revealed = s.revealed;
  while (stack.length > 0) {
    const i = stack.pop() as number;
    const c = cells[i];
    if (c.revealed || c.flagged || c.mine) continue;
    c.revealed = true;
    revealed++;
    if (c.adjacent === 0) stack.push(...neighbors(i).filter((n) => !cells[n].revealed));
  }

  const status = revealed === COLS * ROWS - MINES ? 'won' : 'running';
  return { ...s, cells, revealed, status };
}

/** Toggle a flag on an unrevealed cell. No-op once the game has ended. */
export function toggleFlag(state: MinesweeperState, index: number): MinesweeperState {
  if (state.status === 'won' || state.status === 'lost') return state;
  const cell = state.cells[index];
  if (cell.revealed) return state;
  const cells = state.cells.map((c, i) => (i === index ? { ...c, flagged: !c.flagged } : c));
  return { ...state, cells, flags: state.flags + (cell.flagged ? -1 : 1) };
}

/** Mines left to flag by the player's own accounting (can go negative). */
export function minesRemaining(state: MinesweeperState): number {
  return MINES - state.flags;
}
