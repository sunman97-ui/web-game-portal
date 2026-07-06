import type { GameManifest } from '../../platform/game-api';

export default {
  id: 'snake',
  title: 'Snake',
  description: 'Eat, grow, don’t bite yourself. The classic.',
  tags: ['arcade', 'classic'],
  controls: 'Arrows / WASD to steer · Space to restart · Esc to exit',
  aspectRatio: 4 / 3,
  version: '0.1.0',
} satisfies GameManifest;
