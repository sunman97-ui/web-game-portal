import type { GameManifest } from '../../platform/game-api';

export default {
  id: 'space-invaders',
  title: 'Space Invaders',
  description: 'Defend Earth from the descending alien horde before they land.',
  tags: ['arcade', 'shooter'],
  controls: 'Arrows / A-D to move · Space to fire · Esc to exit',
  aspectRatio: 0.8,
  version: '0.1.0',
} satisfies GameManifest;
