/**
 * Keeper AI: dive selection with weighted randomness based on player history and difficulty.
 * Pure logic (no side effects). State in → state out.
 */

import {
  GOAL_HEIGHT,
  GOAL_WIDTH,
  KEEPER_REACH,
  KEEPER_DIVE_Y_LOW,
  KEEPER_DIVE_Y_HIGH,
  getKeeperCorrectZoneWeight,
} from './constants';

export type KeeperZone = 'left-low' | 'left-high' | 'centre-low' | 'centre-high' | 'right-low' | 'right-high';

export interface KeeperState {
  diveZone: KeeperZone | null; // null before strike
  shotHistory: Record<KeeperZone, number>; // count of player shots in each zone
}

export interface KeeperPosition {
  x: number; // horizontal offset from goal centre
  y: number; // vertical offset from goal centre
}

/** Initialize keeper state. */
export function createKeeperState(): KeeperState {
  return {
    diveZone: null,
    shotHistory: {
      'left-low': 0,
      'left-high': 0,
      'centre-low': 0,
      'centre-high': 0,
      'right-low': 0,
      'right-high': 0,
    },
  };
}

/** Select a dive zone with weighted randomness. */
export function selectDiveZone(
  state: KeeperState,
  difficulty: number,
  rng: () => number = Math.random
): KeeperState {
  const weights = computeZoneWeights(state.shotHistory, difficulty);
  const selectedZone = selectWeightedZone(weights, rng);

  return { ...state, diveZone: selectedZone };
}

/** Record a shot in the history. */
export function recordShot(state: KeeperState, zone: KeeperZone): KeeperState {
  return {
    ...state,
    shotHistory: {
      ...state.shotHistory,
      [zone]: state.shotHistory[zone] + 1,
    },
  };
}

/**
 * Get keeper's target position for a given dive zone.
 * Returns x, y positions in absolute world metres.
 * Convention: y is absolute height above the pitch (y=0 at pitch surface):
 * - Low dives: y = KEEPER_DIVE_Y_LOW (at ankle height of diving keeper)
 * - High dives: y = KEEPER_DIVE_Y_HIGH (at top of keeper's reach)
 * - x is horizontal distance from goal centre (±KEEPER_REACH m).
 */
export function getKeeperTargetPosition(zone: KeeperZone): KeeperPosition {
  const isLeft = zone.includes('left');
  const isRight = zone.includes('right');
  const isHigh = zone.includes('high');

  let x = 0;
  if (isLeft) x = -KEEPER_REACH;
  else if (isRight) x = KEEPER_REACH;

  // Absolute height above pitch
  const y = isHigh ? KEEPER_DIVE_Y_HIGH : KEEPER_DIVE_Y_LOW;

  return { x, y };
}

/**
 * Determine which zone a shot falls into based on position.
 * Returns the zone name.
 */
export function getShotZone(shotX: number, shotY: number): KeeperZone {
  const isLeft = shotX < -GOAL_WIDTH / 6;
  const isRight = shotX > GOAL_WIDTH / 6;
  const isHigh = shotY > GOAL_HEIGHT / 2;

  let horizontalZone: 'left' | 'centre' | 'right' = 'centre';
  if (isLeft) horizontalZone = 'left';
  else if (isRight) horizontalZone = 'right';

  const verticalZone = isHigh ? 'high' : 'low';

  return `${horizontalZone}-${verticalZone}` as KeeperZone;
}

/**
 * Compute zone weights based on history and difficulty.
 * Higher weight = more likely to be selected.
 */
function computeZoneWeights(
  history: Record<KeeperZone, number>,
  difficulty: number
): Record<KeeperZone, number> {
  const correctZoneWeight = getKeeperCorrectZoneWeight(difficulty);
  const zones: KeeperZone[] = [
    'left-low',
    'left-high',
    'centre-low',
    'centre-high',
    'right-low',
    'right-high',
  ];

  const weights: Record<KeeperZone, number> = {
    'left-low': 0,
    'left-high': 0,
    'centre-low': 0,
    'centre-high': 0,
    'right-low': 0,
    'right-high': 0,
  };
  const totalShots = zones.reduce((sum, z) => sum + history[z], 0);

  for (const zone of zones) {
    // Base weight: uniform across all zones (equal chance initially)
    const baseWeight = 1 / zones.length;

    // Adjust based on history: if player shoots in this zone often, keeper increases weight there
    let historyFactor = 1.0;
    if (totalShots > 0) {
      const zoneShotProbability = history[zone] / totalShots;
      historyFactor = 1.0 + (zoneShotProbability * correctZoneWeight - baseWeight) * 2;
    }

    weights[zone] = baseWeight * historyFactor;
  }

  return weights;
}

/**
 * Select a zone from weights using roulette wheel selection.
 */
function selectWeightedZone(weights: Record<KeeperZone, number>, rng: () => number): KeeperZone {
  const zones: KeeperZone[] = [
    'left-low',
    'left-high',
    'centre-low',
    'centre-high',
    'right-low',
    'right-high',
  ];

  const totalWeight = zones.reduce((sum, z) => sum + Math.max(0, weights[z]), 0);
  let r = rng() * totalWeight;

  for (const zone of zones) {
    r -= Math.max(0, weights[zone]);
    if (r <= 0) return zone;
  }

  return zones[zones.length - 1]; // fallback
}
