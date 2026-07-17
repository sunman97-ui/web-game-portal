/**
 * Pure logic module (PLAN.md §2.6): state in → state out.
 * No DOM, no canvas, no timers — unit-testable with zero mocking.
 * World coordinates are fixed (WORLD_W × WORLD_H); the renderer scales to
 * pixels, matching Breakout's convention.
 */

export const WORLD_W = 320;
export const WORLD_H = 400;

export const FORMATION_COLS = 11;
export const FORMATION_ROWS = 5;
export const TOTAL_ALIENS = FORMATION_COLS * FORMATION_ROWS;
export const ENEMY_W = 16;
export const ENEMY_H = 12;
export const ENEMY_GAP_X = 8;
export const ENEMY_GAP_Y = 10;
export const FORMATION_WIDTH = FORMATION_COLS * ENEMY_W + (FORMATION_COLS - 1) * ENEMY_GAP_X;
export const FORMATION_HEIGHT = FORMATION_ROWS * ENEMY_H + (FORMATION_ROWS - 1) * ENEMY_GAP_Y;
export const FORMATION_X_MIN = 8;
export const FORMATION_X_MAX = WORLD_W - FORMATION_WIDTH - 8;
export const FORMATION_START_X = (WORLD_W - FORMATION_WIDTH) / 2;
export const FORMATION_STEP_X = 6;
export const FORMATION_DROP_Y = 8;

export const PLAYER_W = 20;
export const PLAYER_H = 10;
export const PLAYER_Y = WORLD_H - 30;
/** World units per ms. */
export const PLAYER_SPEED = 0.2;

export const BUNKER_BLOCK = 4;
const BUNKER_TEMPLATE = [
  '..XXXXXX..',
  '.XXXXXXXX.',
  'XXXXXXXXXX',
  'XXXXXXXXXX',
  'XXX....XXX',
  'XXX....XXX',
];
export const BUNKER_COLS = BUNKER_TEMPLATE[0].length;
export const BUNKER_ROWS = BUNKER_TEMPLATE.length;
export const BUNKER_Y = 310;
export const BUNKER_XS = [20, 100, 180, 260];

/** Instant game-over if the lowest alive alien row's bottom edge reaches this Y. */
export const INVASION_LINE_Y = 300;

export const WAVE1_START_Y = 40;
export const WAVE_Y_STEP = 20;
export const WAVE_Y_CAP = INVASION_LINE_Y - FORMATION_HEIGHT - 20;

export const STEP_MIN = 80;
export const STEP_MAX_WAVE1 = 800;
export const STEP_MAX_FLOOR = 250;
export const WAVE_STEP_SPEEDUP = 40;

export const PLAYER_BULLET_SPEED = 0.35;
export const PLAYER_BULLET_W = 2;
export const PLAYER_BULLET_H = 8;
export const ENEMY_BULLET_SPEED = 0.15;
export const ENEMY_BULLET_W = 2;
export const ENEMY_BULLET_H = 8;
export const ENEMY_BULLET_MAX = 3;
export const ENEMY_FIRE_INTERVAL_MIN = 400;
export const ENEMY_FIRE_INTERVAL_MAX = 1200;
/** Continuous-motion substep ceiling (ms) so a large clamped delta can't tunnel through a bunker block. */
export const SUBSTEP_MS = 8;

export const UFO_W = 24;
export const UFO_H = 10;
export const UFO_Y = 22;
export const UFO_SPEED = 0.08;
export const UFO_SPAWN_MIN_MS = 8000;
export const UFO_SPAWN_MAX_MS = 20000;
export const UFO_BONUS_SET = [50, 100, 150, 300];

export const START_LIVES = 3;
export const EXTRA_LIFE_STEP = 1500;
/** Points per alien row, indexed 0 (top) to FORMATION_ROWS - 1 (bottom). */
export const ROW_POINTS = [30, 20, 20, 10, 10];

export type Status = 'ready' | 'running' | 'game-over';

/** Injectable RNG: returns [0, 1). Defaults to Math.random. */
export type Rng = () => number;

export interface Alien {
  col: number;
  row: number;
  alive: boolean;
}

export interface Formation {
  aliens: Alien[];
  /** Left edge of column 0. */
  offsetX: number;
  /** Top edge of row 0. */
  offsetY: number;
  dir: 1 | -1;
  stepAccumulator: number;
  stepIntervalMs: number;
  /** Toggles each consumed step; the renderer uses it for a 2-frame march animation. */
  animFrame: 0 | 1;
  aliveCount: number;
}

export interface Bunker {
  /** Left edge. */
  x: number;
  /** Top edge. */
  y: number;
  /** Row-major, length BUNKER_COLS * BUNKER_ROWS. */
  blocks: boolean[];
}

/** Top-left corner of the bullet's rect. */
export interface Bullet {
  x: number;
  y: number;
}

/** Top-left corner of the UFO's rect. */
export interface Ufo {
  x: number;
  y: number;
  dir: 1 | -1;
}

export interface SpaceInvadersState {
  /** Center-x of the player cannon. */
  player: { x: number };
  playerBullet: Bullet | null;
  enemyBullets: Bullet[];
  enemyFireTimer: number;
  formation: Formation;
  /** Persists (with accumulated damage) across waves. */
  bunkers: Bunker[];
  ufo: Ufo | null;
  ufoSpawnTimer: number;
  score: number;
  lives: number;
  wave: number;
  /** Count of EXTRA_LIFE_STEP thresholds already granted — idempotency guard. */
  livesAwardedFor: number;
  status: Status;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectFrom(p: { x: number; y: number }, w: number, h: number): Rect {
  return { x: p.x, y: p.y, w, h };
}

function aabbOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function randRange(min: number, max: number, rng: Rng): number {
  return min + rng() * (max - min);
}

export function waveStartY(wave: number): number {
  return Math.min(WAVE_Y_CAP, WAVE1_START_Y + (wave - 1) * WAVE_Y_STEP);
}

/** March speed: shortens as aliens die, and later waves start faster. */
export function computeStepInterval(aliveCount: number, wave: number): number {
  const startMax = Math.max(STEP_MAX_FLOOR, STEP_MAX_WAVE1 - (wave - 1) * WAVE_STEP_SPEEDUP);
  const ratio = Math.min(1, Math.max(0, aliveCount / TOTAL_ALIENS));
  return STEP_MIN + (startMax - STEP_MIN) * ratio;
}

export function buildFormation(wave: number): Formation {
  const aliens: Alien[] = [];
  for (let row = 0; row < FORMATION_ROWS; row++) {
    for (let col = 0; col < FORMATION_COLS; col++) {
      aliens.push({ col, row, alive: true });
    }
  }
  return {
    aliens,
    offsetX: FORMATION_START_X,
    offsetY: waveStartY(wave),
    dir: 1,
    stepAccumulator: 0,
    stepIntervalMs: computeStepInterval(TOTAL_ALIENS, wave),
    animFrame: 0,
    aliveCount: TOTAL_ALIENS,
  };
}

export function buildBunkers(): Bunker[] {
  return BUNKER_XS.map((x) => {
    const blocks: boolean[] = [];
    for (let row = 0; row < BUNKER_ROWS; row++) {
      for (let col = 0; col < BUNKER_COLS; col++) {
        blocks.push(BUNKER_TEMPLATE[row][col] === 'X');
      }
    }
    return { x, y: BUNKER_Y, blocks };
  });
}

export function createState(rng: Rng = Math.random): SpaceInvadersState {
  return {
    player: { x: WORLD_W / 2 },
    playerBullet: null,
    enemyBullets: [],
    enemyFireTimer: randRange(ENEMY_FIRE_INTERVAL_MIN, ENEMY_FIRE_INTERVAL_MAX, rng),
    formation: buildFormation(1),
    bunkers: buildBunkers(),
    ufo: null,
    ufoSpawnTimer: randRange(UFO_SPAWN_MIN_MS, UFO_SPAWN_MAX_MS, rng),
    score: 0,
    lives: START_LIVES,
    wave: 1,
    livesAwardedFor: 0,
    status: 'ready',
  };
}

/** Move the player by deltaX (clamped). Starts the game from 'ready'. */
export function movePlayer(state: SpaceInvadersState, deltaX: number): SpaceInvadersState {
  if (state.status === 'game-over') return state;
  const half = PLAYER_W / 2;
  const x = Math.min(WORLD_W - half, Math.max(half, state.player.x + deltaX));
  const status = state.status === 'ready' ? 'running' : state.status;
  return { ...state, player: { x }, status };
}

/**
 * Fire the player's bullet. No-op while one is already in flight — this
 * doubles as the classic single-shot constraint. Starts the game from 'ready'.
 */
export function fire(state: SpaceInvadersState): SpaceInvadersState {
  if (state.status === 'game-over' || state.playerBullet !== null) return state;
  const status = state.status === 'ready' ? 'running' : state.status;
  return {
    ...state,
    status,
    playerBullet: { x: state.player.x - PLAYER_BULLET_W / 2, y: PLAYER_Y - PLAYER_BULLET_H },
  };
}

function alienRect(formation: Formation, alien: Alien): Rect {
  return {
    x: formation.offsetX + alien.col * (ENEMY_W + ENEMY_GAP_X),
    y: formation.offsetY + alien.row * (ENEMY_H + ENEMY_GAP_Y),
    w: ENEMY_W,
    h: ENEMY_H,
  };
}

function bunkerBlockRect(bunker: Bunker, col: number, row: number): Rect {
  return { x: bunker.x + col * BUNKER_BLOCK, y: bunker.y + row * BUNKER_BLOCK, w: BUNKER_BLOCK, h: BUNKER_BLOCK };
}

function playerRect(centerX: number): Rect {
  return { x: centerX - PLAYER_W / 2, y: PLAYER_Y, w: PLAYER_W, h: PLAYER_H };
}

/**
 * Advance formation by one discrete step: sweep, or at a wall, flip
 * direction and drop a row with zero horizontal move that step.
 */
function advanceFormationStep(formation: Formation, wave: number): Formation {
  const nextX = formation.offsetX + formation.dir * FORMATION_STEP_X;
  const outOfBounds = nextX < FORMATION_X_MIN || nextX > FORMATION_X_MAX;
  const offsetX = outOfBounds ? formation.offsetX : nextX;
  const offsetY = outOfBounds ? formation.offsetY + FORMATION_DROP_Y : formation.offsetY;
  const dir: 1 | -1 = outOfBounds ? (formation.dir === 1 ? -1 : 1) : formation.dir;
  const animFrame: 0 | 1 = formation.animFrame === 0 ? 1 : 0;
  return {
    ...formation,
    offsetX,
    offsetY,
    dir,
    animFrame,
    stepIntervalMs: computeStepInterval(formation.aliveCount, wave),
  };
}

/** Bottom Y of the lowest alive alien row, or undefined if the formation is empty. */
function lowestAliveRowBottom(formation: Formation): number | undefined {
  let maxRow = -1;
  for (const alien of formation.aliens) {
    if (alien.alive && alien.row > maxRow) maxRow = alien.row;
  }
  if (maxRow === -1) return undefined;
  return formation.offsetY + maxRow * (ENEMY_H + ENEMY_GAP_Y) + ENEMY_H;
}

/** Bottom-most alive alien in a random alive column, or undefined if none remain. */
function pickFireTarget(formation: Formation, rng: Rng): Alien | undefined {
  const aliveCols = new Set<number>();
  for (const alien of formation.aliens) if (alien.alive) aliveCols.add(alien.col);
  if (aliveCols.size === 0) return undefined;
  const cols = Array.from(aliveCols);
  const col = cols[Math.min(cols.length - 1, Math.floor(rng() * cols.length))];
  let target: Alien | undefined;
  for (const alien of formation.aliens) {
    if (alien.col === col && alien.alive && (!target || alien.row > target.row)) target = alien;
  }
  return target;
}

/** Destroys the first alive block overlapping rect, if any. Returns undefined on a miss. */
function hitBunker(bunkers: Bunker[], rect: Rect): Bunker[] | undefined {
  for (let bi = 0; bi < bunkers.length; bi++) {
    const bunker = bunkers[bi];
    const bw = BUNKER_COLS * BUNKER_BLOCK;
    const bh = BUNKER_ROWS * BUNKER_BLOCK;
    if (!aabbOverlap(rect, { x: bunker.x, y: bunker.y, w: bw, h: bh })) continue;
    for (let row = 0; row < BUNKER_ROWS; row++) {
      for (let col = 0; col < BUNKER_COLS; col++) {
        const index = row * BUNKER_COLS + col;
        if (!bunker.blocks[index]) continue;
        if (aabbOverlap(rect, bunkerBlockRect(bunker, col, row))) {
          const blocks = bunker.blocks.slice();
          blocks[index] = false;
          const next = bunkers.slice();
          next[bi] = { ...bunker, blocks };
          return next;
        }
      }
    }
  }
  return undefined;
}

/** Advance by deltaMs. No-op unless status === 'running'. */
export function tick(
  state: SpaceInvadersState,
  deltaMs: number,
  rng: Rng = Math.random,
): SpaceInvadersState {
  if (state.status !== 'running') return state;

  const player = state.player;
  let formation = state.formation;
  let bunkers = state.bunkers;
  let playerBullet = state.playerBullet;
  let enemyBullets = state.enemyBullets;
  let ufo = state.ufo;
  let score = state.score;
  let lives = state.lives;
  let wave = state.wave;
  let livesAwardedFor = state.livesAwardedFor;
  let enemyFireTimer = state.enemyFireTimer;
  let ufoSpawnTimer = state.ufoSpawnTimer;
  let status: Status = state.status;

  // 1. Formation stepping (discrete) — bounded iterations: deltaMs is
  // clamped by the caller and stepIntervalMs has a floor, so this can't run away.
  let stepAccumulator = formation.stepAccumulator + deltaMs;
  while (stepAccumulator >= formation.stepIntervalMs) {
    stepAccumulator -= formation.stepIntervalMs;
    formation = advanceFormationStep(formation, wave);
  }
  formation = { ...formation, stepAccumulator };

  // 2. Continuous motion + collisions, chunked so a bullet can't tunnel through a bunker block.
  let remaining = deltaMs;
  while (remaining > 0) {
    const dt = Math.min(remaining, SUBSTEP_MS);
    remaining -= dt;

    if (playerBullet) {
      const bullet = { x: playerBullet.x, y: playerBullet.y - PLAYER_BULLET_SPEED * dt };
      const bRect = rectFrom(bullet, PLAYER_BULLET_W, PLAYER_BULLET_H);
      let consumed = false;

      if (ufo && aabbOverlap(bRect, rectFrom(ufo, UFO_W, UFO_H))) {
        score += UFO_BONUS_SET[Math.min(UFO_BONUS_SET.length - 1, Math.floor(rng() * UFO_BONUS_SET.length))];
        ufo = null;
        consumed = true;
      }
      if (!consumed) {
        const hitIndex = formation.aliens.findIndex(
          (a) => a.alive && aabbOverlap(bRect, alienRect(formation, a)),
        );
        if (hitIndex !== -1) {
          const alien = formation.aliens[hitIndex];
          const aliens = formation.aliens.map((a, i) => (i === hitIndex ? { ...a, alive: false } : a));
          formation = { ...formation, aliens, aliveCount: formation.aliveCount - 1 };
          score += ROW_POINTS[alien.row];
          consumed = true;
        }
      }
      if (!consumed) {
        const next = hitBunker(bunkers, bRect);
        if (next) {
          bunkers = next;
          consumed = true;
        }
      }
      if (!consumed && bullet.y <= 0) consumed = true;
      playerBullet = consumed ? null : bullet;
    }

    if (enemyBullets.length > 0) {
      const next: Bullet[] = [];
      for (const eb of enemyBullets) {
        const bullet = { x: eb.x, y: eb.y + ENEMY_BULLET_SPEED * dt };
        const bRect = rectFrom(bullet, ENEMY_BULLET_W, ENEMY_BULLET_H);
        let consumed = false;

        const hitBunkers = hitBunker(bunkers, bRect);
        if (hitBunkers) {
          bunkers = hitBunkers;
          consumed = true;
        }
        if (!consumed && aabbOverlap(bRect, playerRect(player.x))) {
          lives -= 1;
          if (lives <= 0) status = 'game-over';
          consumed = true;
        }
        if (!consumed && bullet.y >= WORLD_H) consumed = true;
        if (!consumed) next.push(bullet);
      }
      enemyBullets = next;
    }

    if (ufo) {
      const x = ufo.x + ufo.dir * UFO_SPEED * dt;
      const exited = (ufo.dir === 1 && x > WORLD_W) || (ufo.dir === -1 && x + UFO_W < 0);
      ufo = exited ? null : { ...ufo, x };
    }

    if (status === 'game-over') break;
  }

  if (status !== 'game-over') {
    // 3. Enemy fire timer.
    enemyFireTimer -= deltaMs;
    if (enemyFireTimer <= 0) {
      if (enemyBullets.length < ENEMY_BULLET_MAX) {
        const target = pickFireTarget(formation, rng);
        if (target) {
          const rect = alienRect(formation, target);
          enemyBullets = [
            ...enemyBullets,
            { x: rect.x + rect.w / 2 - ENEMY_BULLET_W / 2, y: rect.y + rect.h },
          ];
        }
      }
      enemyFireTimer = randRange(ENEMY_FIRE_INTERVAL_MIN, ENEMY_FIRE_INTERVAL_MAX, rng);
    }

    // 4. UFO spawn timer.
    ufoSpawnTimer -= deltaMs;
    if (ufoSpawnTimer <= 0) {
      if (!ufo) {
        const fromLeft = rng() < 0.5;
        ufo = fromLeft ? { x: -UFO_W, y: UFO_Y, dir: 1 } : { x: WORLD_W, y: UFO_Y, dir: -1 };
      }
      ufoSpawnTimer = randRange(UFO_SPAWN_MIN_MS, UFO_SPAWN_MAX_MS, rng);
    }

    // 5. Invasion check — instant game-over regardless of remaining lives.
    const bottom = lowestAliveRowBottom(formation);
    if (bottom !== undefined && bottom >= INVASION_LINE_Y) {
      status = 'game-over';
    }

    // 6. Wave clear — bunkers persist with accumulated damage; everything else resets.
    if (status !== 'game-over' && formation.aliveCount === 0) {
      wave += 1;
      formation = buildFormation(wave);
      playerBullet = null;
      enemyBullets = [];
      ufo = null;
      enemyFireTimer = randRange(ENEMY_FIRE_INTERVAL_MIN, ENEMY_FIRE_INTERVAL_MAX, rng);
      ufoSpawnTimer = randRange(UFO_SPAWN_MIN_MS, UFO_SPAWN_MAX_MS, rng);
    }

    // 7. Extra life — idempotent: only grants for thresholds not yet awarded.
    const crossed = Math.floor(score / EXTRA_LIFE_STEP);
    if (crossed > livesAwardedFor) {
      lives += crossed - livesAwardedFor;
      livesAwardedFor = crossed;
    }
  }

  return {
    player,
    playerBullet,
    enemyBullets,
    enemyFireTimer,
    formation,
    bunkers,
    ufo,
    score,
    lives,
    wave,
    livesAwardedFor,
    status,
    ufoSpawnTimer,
  };
}
