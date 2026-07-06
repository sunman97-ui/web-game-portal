import {
  BALL_R,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  WORLD_H,
  WORLD_W,
  type BreakoutState,
} from './logic';

/** Thin renderer (PLAN.md §2.6): draws state, holds no game logic. */

export interface RenderInfo {
  best: number;
  paused: boolean;
}

const ROW_COLORS = ['#ff5e5e', '#ffa657', '#ffd75e', '#3fb950', '#4f8cff'];

export function render(
  c2d: CanvasRenderingContext2D,
  state: BreakoutState,
  info: RenderInfo,
): void {
  const { width, height } = c2d.canvas;
  const scale = Math.min(width / WORLD_W, height / WORLD_H);
  const ox = (width - WORLD_W * scale) / 2;
  const oy = (height - WORLD_H * scale) / 2;

  c2d.fillStyle = '#101014';
  c2d.fillRect(0, 0, width, height);

  c2d.save();
  c2d.translate(ox, oy);
  c2d.scale(scale, scale);

  c2d.fillStyle = '#16161c';
  c2d.fillRect(0, 0, WORLD_W, WORLD_H);

  // Bricks
  for (const b of state.bricks) {
    if (!b.alive) continue;
    c2d.fillStyle = ROW_COLORS[b.row % ROW_COLORS.length];
    c2d.fillRect(b.x, b.y, b.w, b.h);
  }

  // Paddle
  c2d.fillStyle = '#e8e8ea';
  c2d.fillRect(state.paddleX - PADDLE_W / 2, PADDLE_Y, PADDLE_W, PADDLE_H);

  // Ball
  c2d.fillStyle = '#7ee787';
  c2d.beginPath();
  c2d.arc(state.ballX, state.ballY, BALL_R, 0, Math.PI * 2);
  c2d.fill();

  // HUD
  c2d.fillStyle = '#e8e8ea';
  c2d.font = '12px system-ui, sans-serif';
  c2d.textBaseline = 'top';
  c2d.textAlign = 'left';
  c2d.fillText(`Score: ${state.score}  Lives: ${state.lives}  Lv ${state.level}`, 6, 6);
  c2d.textAlign = 'right';
  c2d.fillText(`Best: ${info.best}`, WORLD_W - 6, 6);

  if (state.status === 'ready') {
    drawOverlay(c2d, 'BREAKOUT', 'Move: pointer or ←/→ · Space to launch');
  } else if (state.status === 'game-over') {
    drawOverlay(
      c2d,
      'GAME OVER',
      `Score ${state.score} · Best ${info.best} — Space to restart, Esc to exit`,
    );
  } else if (info.paused) {
    drawOverlay(c2d, 'PAUSED', '');
  } else if (state.attached) {
    drawOverlay(c2d, '', 'Space to launch', true);
  }

  c2d.restore();
}

function drawOverlay(
  c2d: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  hintOnly = false,
): void {
  if (!hintOnly) {
    c2d.fillStyle = 'rgba(10, 10, 14, 0.72)';
    c2d.fillRect(0, 0, WORLD_W, WORLD_H);
  }
  c2d.fillStyle = '#e8e8ea';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  if (title) {
    c2d.font = 'bold 28px system-ui, sans-serif';
    c2d.fillText(title, WORLD_W / 2, WORLD_H / 2 - (subtitle ? 14 : 0));
  }
  if (subtitle) {
    c2d.font = '11px system-ui, sans-serif';
    c2d.fillText(subtitle, WORLD_W / 2, WORLD_H / 2 + (title ? 16 : 40));
  }
}
