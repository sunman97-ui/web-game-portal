import type { GameManifest } from '../../platform/game-api';

export default {
  id: 'pac-man',
  title: 'Pac-Man',
  description: 'Clear the maze of dots while four ghosts hunt you down.',
  tags: ['arcade', 'classic', 'maze'],
  controls: 'Arrows/WASD to move · Space to restart · Esc to exit',
  aspectRatio: 28 / 35, // 28 maze columns × (31 maze rows + 4 HUD rows)
  version: '0.1.0',
} satisfies GameManifest;
