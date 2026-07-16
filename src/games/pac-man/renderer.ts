/** Thin renderer (PLAN.md §2.6): draws state, holds no game logic. */

import { COLS, DOOR, LAYOUT, ROWS, WALL } from './maze';
import type { Dir, PacManState } from './logic';
import { DYING_TICKS, TICKS_PER_SECOND, actorPos, ghostPos } from './logic';

export interface RenderOptions {
  best: number;
  paused: boolean;
}

const HUD_TOP_ROWS = 2;
const HUD_BOTTOM_ROWS = 2;
const TOTAL_ROWS = ROWS + HUD_TOP_ROWS + HUD_BOTTOM_ROWS;

const WALL_COLOR = '#1c1cae';
const WALL_FLASH_COLOR = '#e8e8ea';
const DOOR_COLOR = '#ffb8de';
const DOT_COLOR = '#ffb897';
const PACMAN_COLOR = '#ffe600';
const FRIGHT_COLOR = '#2121de';
const FRIGHT_FLASH_COLOR = '#e8e8ea';
const TEXT_COLOR = '#e8e8ea';
const GHOST_COLORS: Record<string, string> = {
  blinky: '#ff2121',
  pinky: '#ffb8de',
  inky: '#21d5de',
  clyde: '#ffb347',
};

const DIR_ANGLE: Record<Dir, number> = {
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
  up: -Math.PI / 2,
};

export function render(
  c2d: CanvasRenderingContext2D,
  state: PacManState,
  opts: RenderOptions,
): void {
  const { width, height } = c2d.canvas;
  c2d.clearRect(0, 0, width, height);
  c2d.fillStyle = '#000';
  c2d.fillRect(0, 0, width, height);

  const scale = Math.min(width / COLS, height / TOTAL_ROWS);
  const offX = (width - COLS * scale) / 2;
  const offY = (height - TOTAL_ROWS * scale) / 2 + HUD_TOP_ROWS * scale;
  /** Center of a tile in pixels. */
  const px = (col: number): number => offX + (col + 0.5) * scale;
  const py = (row: number): number => offY + (row + 0.5) * scale;

  drawMaze(c2d, state, scale, offX, offY);
  drawDots(c2d, state, scale, px, py);

  if (state.status !== 'dying') {
    for (const g of state.ghosts) drawGhost(c2d, state, g, scale, px, py);
  }
  drawPacman(c2d, state, scale, px, py);
  drawHud(c2d, state, opts, scale, width, offY);
  drawOverlayText(c2d, state, opts, scale, px, py);
}

function drawMaze(
  c2d: CanvasRenderingContext2D,
  state: PacManState,
  scale: number,
  offX: number,
  offY: number,
): void {
  const flash =
    state.status === 'level-clear' && Math.floor(state.statusTicks / 15) % 2 === 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = LAYOUT[r][c];
      if (ch === WALL) {
        c2d.fillStyle = flash ? WALL_FLASH_COLOR : WALL_COLOR;
        // Slight inset gives corridors visible seams without a stroke pass.
        c2d.fillRect(offX + c * scale + scale * 0.08, offY + r * scale + scale * 0.08, scale * 0.84, scale * 0.84);
      } else if (ch === DOOR) {
        c2d.fillStyle = DOOR_COLOR;
        c2d.fillRect(offX + c * scale, offY + r * scale + scale * 0.35, scale, scale * 0.3);
      }
    }
  }
}

function drawDots(
  c2d: CanvasRenderingContext2D,
  state: PacManState,
  scale: number,
  px: (col: number) => number,
  py: (row: number) => number,
): void {
  c2d.fillStyle = DOT_COLOR;
  for (const idx of state.dots) {
    c2d.beginPath();
    c2d.arc(px(idx % COLS), py(Math.floor(idx / COLS)), scale * 0.12, 0, Math.PI * 2);
    c2d.fill();
  }
  // Power pellets blink.
  if (Math.floor(state.tickCount / 12) % 2 === 0) {
    for (const idx of state.pellets) {
      c2d.beginPath();
      c2d.arc(px(idx % COLS), py(Math.floor(idx / COLS)), scale * 0.35, 0, Math.PI * 2);
      c2d.fill();
    }
  }
}

function drawPacman(
  c2d: CanvasRenderingContext2D,
  state: PacManState,
  scale: number,
  px: (col: number) => number,
  py: (row: number) => number,
): void {
  if (state.status === 'game-over') return;
  const pos = actorPos(state.pacman);
  const radius = scale * 0.55;

  // Mouth angle: chomping while alive, widening to swallow itself while dying.
  let mouth = (Math.abs(Math.sin(state.tickCount * 0.25)) * Math.PI) / 4 + 0.05;
  if (state.status === 'dying') {
    mouth = (1 - state.statusTicks / DYING_TICKS) * Math.PI;
  }

  const facing = DIR_ANGLE[state.pacman.dir];
  c2d.fillStyle = PACMAN_COLOR;
  c2d.beginPath();
  c2d.moveTo(px(pos.x), py(pos.y));
  c2d.arc(px(pos.x), py(pos.y), radius, facing + mouth, facing - mouth + Math.PI * 2);
  c2d.closePath();
  c2d.fill();
}

function drawGhost(
  c2d: CanvasRenderingContext2D,
  state: PacManState,
  ghost: PacManState['ghosts'][number],
  scale: number,
  px: (col: number) => number,
  py: (row: number) => number,
): void {
  const pos = ghostPos(ghost);
  const cx = px(pos.x);
  const cy = py(pos.y);
  const r = scale * 0.55;

  if (!ghost.eyes) {
    let body = GHOST_COLORS[ghost.id];
    if (ghost.frightened) {
      const ending =
        state.frightTicks > 0 && state.frightTicks < 2 * TICKS_PER_SECOND;
      const flash = ending && Math.floor(state.tickCount / 10) % 2 === 0;
      body = flash ? FRIGHT_FLASH_COLOR : FRIGHT_COLOR;
    }
    c2d.fillStyle = body;
    c2d.beginPath();
    c2d.arc(cx, cy - r * 0.1, r, Math.PI, 0);
    // Skirt: three scallops along the bottom.
    const hem = cy + r * 0.9;
    c2d.lineTo(cx + r, hem);
    for (let i = 0; i < 3; i++) {
      const x0 = cx + r - ((i * 2 + 1) * r) / 3;
      c2d.quadraticCurveTo(x0 + r / 6, hem - r * 0.35, x0 - r / 6, hem);
    }
    c2d.closePath();
    c2d.fill();
  }

  // Eyes (always drawn — they're all that remains of an eaten ghost).
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[ghost.dir];
  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.35;
    const ey = cy - r * 0.25;
    c2d.fillStyle = '#fff';
    c2d.beginPath();
    c2d.arc(ex, ey, r * 0.28, 0, Math.PI * 2);
    c2d.fill();
    c2d.fillStyle = '#2121de';
    c2d.beginPath();
    c2d.arc(ex + d[0] * r * 0.12, ey + d[1] * r * 0.12, r * 0.14, 0, Math.PI * 2);
    c2d.fill();
  }
}

function drawHud(
  c2d: CanvasRenderingContext2D,
  state: PacManState,
  opts: RenderOptions,
  scale: number,
  width: number,
  offY: number,
): void {
  const fontPx = Math.max(8, Math.floor(scale * 0.9));
  c2d.font = `${fontPx}px monospace`;
  c2d.fillStyle = TEXT_COLOR;
  c2d.textBaseline = 'middle';

  const topY = offY - scale;
  c2d.textAlign = 'left';
  c2d.fillText(`SCORE ${state.score}`, scale, topY);
  c2d.textAlign = 'right';
  c2d.fillText(`BEST ${Math.max(opts.best, state.score)}`, width - scale, topY);

  const bottomY = offY + (ROWS + 1) * scale;
  c2d.textAlign = 'right';
  c2d.fillText(`LEVEL ${state.level}`, width - scale, bottomY);

  // Lives as little Pac-Men (remaining spares, not counting the one in play).
  c2d.fillStyle = PACMAN_COLOR;
  for (let i = 0; i < Math.max(0, state.lives - 1); i++) {
    const cx = scale * (1.5 + i * 1.4);
    c2d.beginPath();
    c2d.moveTo(cx, bottomY);
    c2d.arc(cx, bottomY, scale * 0.45, Math.PI / 5, -Math.PI / 5 + Math.PI * 2);
    c2d.closePath();
    c2d.fill();
  }
}

function drawOverlayText(
  c2d: CanvasRenderingContext2D,
  state: PacManState,
  opts: RenderOptions,
  scale: number,
  px: (col: number) => number,
  py: (row: number) => number,
): void {
  // Classic spot: the empty row between the pen and Pac-Man's spawn.
  const cx = px(13.5);
  const cy = py(17);
  const fontPx = Math.max(10, Math.floor(scale * 1.1));
  c2d.font = `bold ${fontPx}px monospace`;
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';

  if (opts.paused) {
    c2d.fillStyle = TEXT_COLOR;
    c2d.fillText('PAUSED', cx, cy);
  } else if (state.status === 'ready') {
    c2d.fillStyle = PACMAN_COLOR;
    c2d.fillText('READY!', cx, cy);
  } else if (state.status === 'game-over') {
    c2d.fillStyle = GHOST_COLORS.blinky;
    c2d.fillText('GAME OVER', cx, cy);
    c2d.font = `${Math.floor(fontPx * 0.7)}px monospace`;
    c2d.fillStyle = TEXT_COLOR;
    c2d.fillText('SPACE TO RESTART', cx, cy + scale * 1.6);
  }
}
