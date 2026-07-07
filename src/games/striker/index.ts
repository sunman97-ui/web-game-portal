import type { GameFactory } from '../../platform/game-api';

/**
 * Striker game factory.
 * M1 (current): Implements pure logic modules only (no rendering/physics).
 * M2: Will implement 3D world rendering, physics, and index.ts wiring.
 */
const createGame: GameFactory = () => {
  throw new Error('Striker game is not yet playable. M2 will implement rendering and physics.');
};

export default createGame;
