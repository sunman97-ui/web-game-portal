import { COLS, ROWS, minesRemaining, type MinesweeperState } from './logic';

/**
 * Thin renderer (PLAN.md §2.6) — here the "renderer" is DOM manipulation:
 * it builds a grid of buttons once and syncs them to state on update.
 * It makes no game decisions; input handling lives in index.ts.
 */

const NUMBER_COLORS = [
  '',
  '#4f8cff',
  '#3fb950',
  '#ff5e5e',
  '#b180f0',
  '#d29922',
  '#39c5cf',
  '#e8e8ea',
  '#8b949e',
];

export interface BoardDom {
  root: HTMLElement;
  statusEl: HTMLElement;
  timerEl: HTMLElement;
  update(state: MinesweeperState, statusText: string): void;
  setTimer(text: string): void;
}

export function createBoard(container: HTMLElement): BoardDom {
  const root = document.createElement('div');
  root.style.cssText =
    'display:flex;flex-direction:column;align-items:center;justify-content:center;' +
    'height:100%;gap:8px;background:#101014;color:#e8e8ea;font-family:system-ui,sans-serif;' +
    'user-select:none;';

  const hud = document.createElement('div');
  hud.style.cssText = 'display:flex;gap:16px;font-size:14px;';
  const statusEl = document.createElement('span');
  const timerEl = document.createElement('span');
  const minesEl = document.createElement('span');
  hud.append(minesEl, statusEl, timerEl);

  const grid = document.createElement('div');
  grid.style.cssText = `display:grid;grid-template-columns:repeat(${COLS},minmax(24px,6vmin));gap:2px;`;
  grid.dataset.role = 'grid';

  const cells: HTMLButtonElement[] = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.index = String(i);
    btn.style.cssText =
      'aspect-ratio:1;border:none;border-radius:3px;font-weight:bold;' +
      'font-size:max(12px,2.4vmin);cursor:pointer;background:#2d2d38;color:#e8e8ea;';
    cells.push(btn);
    grid.append(btn);
  }

  root.append(hud, grid);
  container.append(root);

  const update = (state: MinesweeperState, statusText: string): void => {
    minesEl.textContent = `Mines: ${minesRemaining(state)}`;
    statusEl.textContent = statusText;
    state.cells.forEach((cell, i) => {
      const btn = cells[i];
      if (cell.revealed) {
        if (cell.mine) {
          btn.textContent = '✱';
          btn.style.background = '#7a2b2b';
          btn.style.color = '#ffd7d7';
        } else {
          btn.textContent = cell.adjacent > 0 ? String(cell.adjacent) : '';
          btn.style.background = '#16161c';
          btn.style.color = NUMBER_COLORS[cell.adjacent];
        }
        btn.style.cursor = 'default';
      } else {
        btn.textContent = cell.flagged ? '⚑' : '';
        btn.style.background = '#2d2d38';
        btn.style.color = cell.flagged ? '#ffa657' : '#e8e8ea';
        btn.style.cursor = 'pointer';
      }
    });
  };

  return {
    root,
    statusEl,
    timerEl,
    update,
    setTimer: (text) => {
      timerEl.textContent = text;
    },
  };
}
