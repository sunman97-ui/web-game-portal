import type { GameManifest } from '../../platform/game-api';

export default {
  id: 'breakout',
  title: 'Breakout',
  description: 'Smash every brick — angle your bounces off the paddle.',
  tags: ['arcade', 'classic'],
  controls: 'Pointer or ←/→ to move · Space to launch/restart · Esc to exit',
  aspectRatio: 4 / 3,
  version: '0.1.0',
} satisfies GameManifest;
