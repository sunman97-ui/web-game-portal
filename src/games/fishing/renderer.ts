import type { FishingState } from './logic';

/** Thin renderer (PLAN.md §2.6): draws state, holds zero game logic. */

export interface RenderInfo {
  best: number;
  paused: boolean;
}

const WATERLINE = 0.4; // fraction of height where water starts

export function render(c2d: CanvasRenderingContext2D, state: FishingState, info: RenderInfo): void {
  const { width, height } = c2d.canvas;
  const waterY = height * WATERLINE;

  // Sky
  c2d.fillStyle = '#0d1b2a';
  c2d.fillRect(0, 0, width, waterY);
  // Water
  c2d.fillStyle = '#12324d';
  c2d.fillRect(0, waterY, width, height - waterY);

  // Line + hook, dangling to mid-water
  const lineX = width / 2;
  const hookY = waterY + (height - waterY) * 0.35;
  c2d.strokeStyle = '#e8e8ea';
  c2d.lineWidth = Math.max(1, width * 0.002);
  c2d.beginPath();
  c2d.moveTo(lineX, 0);
  c2d.lineTo(lineX, hookY);
  c2d.stroke();

  if (state.status === 'biting') {
    drawFish(c2d, lineX, hookY, state.fishSize, width);
  }

  // HUD: score / best
  c2d.fillStyle = '#e8e8ea';
  c2d.font = `${Math.max(12, Math.floor(width * 0.03))}px system-ui, sans-serif`;
  c2d.textBaseline = 'top';
  c2d.textAlign = 'left';
  c2d.fillText(`Caught: ${state.score}`, 8, 6);
  c2d.textAlign = 'right';
  c2d.fillText(`Best: ${info.best}`, width - 8, 6);

  if (state.status === 'waiting') {
    c2d.textAlign = 'center';
    c2d.fillText('Watching the line…', width / 2, 6);
  }

  if (state.status === 'biting') {
    drawBar(c2d, width, 'Time', state.biteMs / state.biteTotalMs, '#ff9a3c');
    drawBar(c2d, width, 'Reel', state.taps / state.tapsRequired, '#3fb950', 1);
  }

  if (state.status === 'ready') {
    drawOverlay(c2d, width, height, 'FISHING', 'Enter or Space to cast your line');
  } else if (state.status === 'game-over') {
    drawOverlay(
      c2d,
      width,
      height,
      'GAME OVER',
      `Caught ${state.score} · Best ${info.best} — Enter to restart, Esc to exit`,
    );
  } else if (info.paused) {
    drawOverlay(c2d, width, height, 'PAUSED', '');
  }
}

function drawFish(
  c2d: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  width: number,
): void {
  const r = width * (0.02 + size * 0.012);
  c2d.fillStyle = '#4f8cff';
  c2d.beginPath();
  c2d.ellipse(x, y, r * 1.4, r, 0, 0, Math.PI * 2);
  c2d.fill();
  // Tail
  c2d.beginPath();
  c2d.moveTo(x - r * 1.4, y);
  c2d.lineTo(x - r * 2.2, y - r * 0.7);
  c2d.lineTo(x - r * 2.2, y + r * 0.7);
  c2d.closePath();
  c2d.fill();
}

/** row: 0 = top bar, 1 = second bar below it. */
function drawBar(
  c2d: CanvasRenderingContext2D,
  width: number,
  label: string,
  fraction: number,
  color: string,
  row = 0,
): void {
  const barW = width * 0.6;
  const barH = Math.max(6, width * 0.018);
  const x = (width - barW) / 2;
  const y = 34 + row * (barH + 20);
  const clamped = Math.max(0, Math.min(1, fraction));

  c2d.fillStyle = '#e8e8ea';
  c2d.font = `${Math.max(10, Math.floor(width * 0.025))}px system-ui, sans-serif`;
  c2d.textAlign = 'left';
  c2d.textBaseline = 'bottom';
  c2d.fillText(label, x, y - 2);

  c2d.fillStyle = 'rgba(232, 232, 234, 0.2)';
  c2d.fillRect(x, y, barW, barH);
  c2d.fillStyle = color;
  c2d.fillRect(x, y, barW * clamped, barH);
}

function drawOverlay(
  c2d: CanvasRenderingContext2D,
  width: number,
  height: number,
  title: string,
  subtitle: string,
): void {
  c2d.fillStyle = 'rgba(10, 10, 14, 0.72)';
  c2d.fillRect(0, 0, width, height);
  c2d.fillStyle = '#e8e8ea';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.font = `bold ${Math.max(20, Math.floor(height * 0.09))}px system-ui, sans-serif`;
  c2d.fillText(title, width / 2, height / 2 - (subtitle ? height * 0.05 : 0));
  if (subtitle) {
    c2d.font = `${Math.max(12, Math.floor(height * 0.035))}px system-ui, sans-serif`;
    c2d.fillText(subtitle, width / 2, height / 2 + height * 0.06);
  }
}
