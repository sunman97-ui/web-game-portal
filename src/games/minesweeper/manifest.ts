import type { GameManifest } from '../../platform/game-api';

export default {
  id: 'minesweeper',
  title: 'Minesweeper',
  description: 'Clear the board without setting off a mine. First click is always safe.',
  tags: ['puzzle', 'classic'],
  controls: 'Click to reveal · Right-click to flag · Space to restart · Esc to exit',
  aspectRatio: 4 / 3,
  version: '0.1.0',
} satisfies GameManifest;
