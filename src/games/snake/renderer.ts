import { COLS, ROWS, type SnakeState } from './logic';

/** Thin renderer (PLAN.md §2.6): draws state, holds no game logic. */

export interface RenderInfo {
  best: number;
  paused: boolean;
}

export function render(
  c2d: CanvasRenderingContext2D,
  state: SnakeState,
  info: RenderInfo,
): void {
  const { width, height } = c2d.canvas;
  const cell = Math.min(width / COLS, height / ROWS);
  const boardW = cell * COLS;
  const boardH = cell * ROWS;
  const ox = (width - boardW) / 2;
  const oy = (height - boardH) / 2;

  c2d.fillStyle = '#101014';
  c2d.fillRect(0, 0, width, height);
  c2d.fillStyle = '#16161c';
  c2d.fillRect(ox, oy, boardW, boardH);

  // Food
  c2d.fillStyle = '#ff5e5e';
  const fx = ox + state.food.x * cell;
  const fy = oy + state.food.y * cell;
  c2d.beginPath();
  c2d.arc(fx + cell / 2, fy + cell / 2, cell * 0.35, 0, Math.PI * 2);
  c2d.fill();

  // Snake (head brighter)
  const pad = Math.max(1, cell * 0.08);
  state.snake.forEach((p, i) => {
    c2d.fillStyle = i === 0 ? '#7ee787' : '#3fb950';
    c2d.fillRect(ox + p.x * cell + pad, oy + p.y * cell + pad, cell - pad * 2, cell - pad * 2);
  });

  // HUD
  c2d.fillStyle = '#e8e8ea';
  c2d.font = `${Math.max(12, Math.floor(cell * 0.6))}px system-ui, sans-serif`;
  c2d.textBaseline = 'top';
  c2d.textAlign = 'left';
  c2d.fillText(`Score: ${state.score}`, ox + 8, oy + 6);
  c2d.textAlign = 'right';
  c2d.fillText(`Best: ${info.best}`, ox + boardW - 8, oy + 6);

  if (state.status === 'ready') {
    drawOverlay(c2d, ox, oy, boardW, boardH, 'SNAKE', 'Arrows or WASD to start');
  } else if (state.status === 'game-over') {
    drawOverlay(
      c2d,
      ox,
      oy,
      boardW,
      boardH,
      'GAME OVER',
      `Score ${state.score} · Best ${info.best} — Space to restart, Esc to exit`,
    );
  } else if (info.paused) {
    drawOverlay(c2d, ox, oy, boardW, boardH, 'PAUSED', '');
  }
}

function drawOverlay(
  c2d: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  w: number,
  h: number,
  title: string,
  subtitle: string,
): void {
  c2d.fillStyle = 'rgba(10, 10, 14, 0.72)';
  c2d.fillRect(ox, oy, w, h);
  c2d.fillStyle = '#e8e8ea';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.font = `bold ${Math.max(20, Math.floor(h * 0.09))}px system-ui, sans-serif`;
  c2d.fillText(title, ox + w / 2, oy + h / 2 - (subtitle ? h * 0.05 : 0));
  if (subtitle) {
    c2d.font = `${Math.max(12, Math.floor(h * 0.035))}px system-ui, sans-serif`;
    c2d.fillText(subtitle, ox + w / 2, oy + h / 2 + h * 0.06);
  }
}
