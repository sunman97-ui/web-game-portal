import type { GameManifest } from '../../platform/game-api';

export default {
  id: 'striker',
  title: 'Striker',
  description: 'Penalty shootout football game — aim, power, and strike against AI keeper.',
  tags: ['sports', '3d'],
  controls: '←/→ aim · Space to confirm aim · Space again to lock power',
  aspectRatio: 16 / 9,
  version: '0.1.0',
} satisfies GameManifest;
