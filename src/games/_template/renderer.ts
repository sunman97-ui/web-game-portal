import type { TemplateState } from './logic';

/** Thin renderer (PLAN.md §2.6): draws state, holds no game logic. */
export function render(ctx: CanvasRenderingContext2D, state: TemplateState): void {
  ctx.clearRect(0, 0, state.width, state.height);

  ctx.fillStyle = '#4f8cff';
  ctx.fillRect(state.x, state.y, state.size, state.size);

  ctx.fillStyle = '#e8e8ea';
  ctx.font = '16px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(`Score: ${state.score}`, 8, 8);
}
