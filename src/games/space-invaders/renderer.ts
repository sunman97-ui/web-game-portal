import {
  BUNKER_BLOCK,
  BUNKER_COLS,
  BUNKER_ROWS,
  ENEMY_GAP_X,
  ENEMY_GAP_Y,
  ENEMY_H,
  ENEMY_W,
  PLAYER_BULLET_H,
  PLAYER_BULLET_W,
  PLAYER_H,
  PLAYER_W,
  PLAYER_Y,
  ENEMY_BULLET_H,
  ENEMY_BULLET_W,
  UFO_H,
  UFO_W,
  WORLD_H,
  WORLD_W,
  type SpaceInvadersState,
} from './logic';

/** Thin renderer (PLAN.md §2.6): draws state, holds no game logic. */

export interface RenderInfo {
  best: number;
  paused: boolean;
}

const ROW_COLORS = ['#ff5e5e', '#ffa657', '#ffa657', '#ffd75e', '#ffd75e'];
const BUNKER_COLOR = '#3fb950';
const PLAYER_COLOR = '#4f8cff';
const PLAYER_BULLET_COLOR = '#e8e8ea';
const ENEMY_BULLET_COLOR = '#ff5e5e';
const UFO_COLOR = '#e685ff';

export function render(
  c2d: CanvasRenderingContext2D,
  state: SpaceInvadersState,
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

  // Bunkers
  c2d.fillStyle = BUNKER_COLOR;
  for (const bunker of state.bunkers) {
    for (let row = 0; row < BUNKER_ROWS; row++) {
      for (let col = 0; col < BUNKER_COLS; col++) {
        if (bunker.blocks[row * BUNKER_COLS + col]) {
          c2d.fillRect(
            bunker.x + col * BUNKER_BLOCK,
            bunker.y + row * BUNKER_BLOCK,
            BUNKER_BLOCK,
            BUNKER_BLOCK,
          );
        }
      }
    }
  }

  // Aliens (2-frame march animation: feet nudge sideways on animFrame)
  const footOffset = state.formation.animFrame === 1 ? 1 : -1;
  for (const alien of state.formation.aliens) {
    if (!alien.alive) continue;
    const x = state.formation.offsetX + alien.col * (ENEMY_W + ENEMY_GAP_X);
    const y = state.formation.offsetY + alien.row * (ENEMY_H + ENEMY_GAP_Y);
    c2d.fillStyle = ROW_COLORS[alien.row % ROW_COLORS.length];
    c2d.fillRect(x, y, ENEMY_W, ENEMY_H - 3);
    c2d.fillRect(x + footOffset, y + ENEMY_H - 3, 4, 3);
    c2d.fillRect(x + ENEMY_W - 4 - footOffset, y + ENEMY_H - 3, 4, 3);
  }

  // UFO
  if (state.ufo) {
    c2d.fillStyle = UFO_COLOR;
    c2d.fillRect(state.ufo.x, state.ufo.y, UFO_W, UFO_H);
  }

  // Player
  c2d.fillStyle = PLAYER_COLOR;
  c2d.fillRect(state.player.x - PLAYER_W / 2, PLAYER_Y, PLAYER_W, PLAYER_H);
  c2d.fillRect(state.player.x - 2, PLAYER_Y - 4, 4, 4);

  // Bullets
  if (state.playerBullet) {
    c2d.fillStyle = PLAYER_BULLET_COLOR;
    c2d.fillRect(state.playerBullet.x, state.playerBullet.y, PLAYER_BULLET_W, PLAYER_BULLET_H);
  }
  c2d.fillStyle = ENEMY_BULLET_COLOR;
  for (const bullet of state.enemyBullets) {
    c2d.fillRect(bullet.x, bullet.y, ENEMY_BULLET_W, ENEMY_BULLET_H);
  }

  // HUD
  c2d.fillStyle = '#e8e8ea';
  c2d.font = '12px system-ui, sans-serif';
  c2d.textBaseline = 'top';
  c2d.textAlign = 'left';
  c2d.fillText(`Score: ${state.score}  Lives: ${state.lives}  Wave ${state.wave}`, 6, 6);
  c2d.textAlign = 'right';
  c2d.fillText(`Best: ${info.best}`, WORLD_W - 6, 6);

  if (state.status === 'ready') {
    drawOverlay(c2d, 'SPACE INVADERS', 'Arrows / A-D to move · Space to fire');
  } else if (state.status === 'game-over') {
    drawOverlay(
      c2d,
      'GAME OVER',
      `Score ${state.score} · Best ${info.best} — Space to restart, Esc to exit`,
    );
  } else if (info.paused) {
    drawOverlay(c2d, 'PAUSED', '');
  }

  c2d.restore();
}

function drawOverlay(c2d: CanvasRenderingContext2D, title: string, subtitle: string): void {
  c2d.fillStyle = 'rgba(10, 10, 14, 0.72)';
  c2d.fillRect(0, 0, WORLD_W, WORLD_H);
  c2d.fillStyle = '#e8e8ea';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  if (title) {
    c2d.font = 'bold 24px system-ui, sans-serif';
    c2d.fillText(title, WORLD_W / 2, WORLD_H / 2 - (subtitle ? 14 : 0));
  }
  if (subtitle) {
    c2d.font = '11px system-ui, sans-serif';
    c2d.fillText(subtitle, WORLD_W / 2, WORLD_H / 2 + (title ? 16 : 40));
  }
}
