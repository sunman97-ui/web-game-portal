import type { GameManifest } from '../../platform/game-api';

// Folders starting with "_" are excluded from discovery, so the template never
// appears in the catalogue. `npm run new-game -- --id my-game` copies this
// folder and rewrites the id below. The id must be kebab-case and equal the
// folder name (test-enforced).
export default {
  id: '_template',
  title: 'Template',
  description: 'Click the bouncing square — copy this folder to start a new game.',
  tags: ['template'],
  controls: 'Click / tap the square',
  aspectRatio: 4 / 3,
  version: '0.1.0',
} satisfies GameManifest;
