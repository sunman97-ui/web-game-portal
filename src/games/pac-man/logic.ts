/**
 * Pure logic module (PLAN.md §2.6): state in → state out.
 * No DOM, no canvas, no timers — unit-testable with zero mocking.
 *
 * All time is counted in fixed 60 Hz ticks; all distances in tile units.
 * Movement is tile-based: an actor occupies a tile and advances `progress`
 * (0..1) toward the next tile in `dir`; turns resolve only at tile centers
 * (progress === 0), which makes cornering exact and float drift impossible.
 */

import {
  BLINKY_SPAWN,
  DOOR_ENTRY,
  PACMAN_SPAWN,
  PEN_DOOR_COL,
  PEN_HOME_COL,
  PEN_ROW,
  collectDots,
  isTunnel,
  isWalkable,
  tileIndex,
  wrapCol,
} from './maze';

export type Dir = 'up' | 'down' | 'left' | 'right';
/** Injectable RNG: returns [0, 1). Defaults to Math.random. */
export type Rng = () => number;
export type GhostId = 'blinky' | 'pinky' | 'inky' | 'clyde';
export type PenState = 'in' | 'exiting' | 'out' | 'entering';
export type Mode = 'scatter' | 'chase';
export type Status = 'ready' | 'playing' | 'dying' | 'level-clear' | 'game-over';
export type GameEvent = 'dot' | 'pellet' | 'ghost-eaten' | 'death' | 'extra-life' | 'level-clear';

// ── Timing & scoring constants (exported for tests) ────────────────────────

export const TICKS_PER_SECOND = 60;
/** "READY!" freeze before play starts / after losing a life. */
export const READY_TICKS = 2 * TICKS_PER_SECOND;
/** Death animation length. */
export const DYING_TICKS = 1.5 * TICKS_PER_SECOND;
/** Maze flash after clearing a level. */
export const LEVEL_CLEAR_TICKS = 2 * TICKS_PER_SECOND;

export const DOT_SCORE = 10;
export const PELLET_SCORE = 50;
export const GHOST_BASE_SCORE = 200; // doubles per ghost within one fright: 200/400/800/1600
export const EXTRA_LIFE_SCORE = 10000; // one extra life, once
export const INITIAL_LIVES = 3;

// Speeds in tiles per tick (tiles/second ÷ 60).
export const PACMAN_SPEED = 7.5 / TICKS_PER_SECOND;
export const GHOST_SPEED = 7.0 / TICKS_PER_SECOND;
export const FRIGHT_SPEED = 4.5 / TICKS_PER_SECOND;
export const TUNNEL_SPEED = 3.5 / TICKS_PER_SECOND;
export const EYES_SPEED = 12 / TICKS_PER_SECOND;
export const PEN_SPEED = 3 / TICKS_PER_SECOND;

/** Per-level speed ramp for Pac-Man and hunting ghosts (not eyes/pen). */
export function speedMultiplier(level: number): number {
  return Math.min(1 + 0.04 * (level - 1), 1.28);
}

/** Frightened duration shrinks by a second per level, hitting 0 at level 7. */
export function frightTicksFor(level: number): number {
  return Math.max(0, 7 - level) * TICKS_PER_SECOND;
}

/** Scatter/chase alternation (arcade level-1 style; last chase is forever). */
export const WAVES: readonly { mode: Mode; ticks: number }[] = [
  { mode: 'scatter', ticks: 7 * TICKS_PER_SECOND },
  { mode: 'chase', ticks: 20 * TICKS_PER_SECOND },
  { mode: 'scatter', ticks: 7 * TICKS_PER_SECOND },
  { mode: 'chase', ticks: 20 * TICKS_PER_SECOND },
  { mode: 'scatter', ticks: 5 * TICKS_PER_SECOND },
  { mode: 'chase', ticks: 20 * TICKS_PER_SECOND },
  { mode: 'scatter', ticks: 5 * TICKS_PER_SECOND },
  { mode: 'chase', ticks: Number.POSITIVE_INFINITY },
];

/** Pen release delays (simple timers — the core-authentic simplification). */
export const RELEASE_TICKS: Record<GhostId, number> = {
  blinky: 0, // spawns outside
  pinky: 1 * TICKS_PER_SECOND,
  inky: 3 * TICKS_PER_SECOND,
  clyde: 6 * TICKS_PER_SECOND,
};

export const SCATTER_TARGETS: Record<GhostId, { col: number; row: number }> = {
  blinky: { col: 25, row: 0 },
  pinky: { col: 2, row: 0 },
  inky: { col: 27, row: 30 },
  clyde: { col: 0, row: 30 },
};

/** Two actors closer than this (Manhattan, in tiles) collide. */
export const COLLISION_DISTANCE = 0.8;

// ── Directions ──────────────────────────────────────────────────────────────

export const OPPOSITE: Record<Dir, Dir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const DELTA: Record<Dir, { dc: number; dr: number }> = {
  up: { dc: 0, dr: -1 },
  down: { dc: 0, dr: 1 },
  left: { dc: -1, dr: 0 },
  right: { dc: 1, dr: 0 },
};

/** Arcade tie-break order for ghost decisions. */
const DIR_PRIORITY: readonly Dir[] = ['up', 'left', 'down', 'right'];

function nextTile(col: number, row: number, dir: Dir): { col: number; row: number } {
  const d = DELTA[dir];
  return { col: wrapCol(col + d.dc), row: row + d.dr };
}

function canMove(col: number, row: number, dir: Dir): boolean {
  const n = nextTile(col, row, dir);
  return isWalkable(n.col, n.row);
}

// ── State ───────────────────────────────────────────────────────────────────

export interface PacmanActor {
  col: number;
  row: number;
  dir: Dir;
  /** Buffered turn from input; applied at the next tile center where legal. */
  nextDir: Dir;
  progress: number;
}

export interface Ghost {
  id: GhostId;
  // Tile movement — meaningful while pen === 'out'.
  col: number;
  row: number;
  dir: Dir;
  progress: number;
  // Free-float position — meaningful while pen !== 'out' (scripted pen paths).
  x: number;
  y: number;
  pen: PenState;
  releaseTicks: number;
  frightened: boolean;
  eyes: boolean;
  bounceDir: 1 | -1;
}

export interface PacManState {
  status: Status;
  /** Countdown for ready/dying/level-clear freezes. */
  statusTicks: number;
  /** Monotonic tick counter (drives render animations deterministically). */
  tickCount: number;
  level: number;
  score: number;
  lives: number;
  extraLifeAwarded: boolean;
  /** Remaining dot / power-pellet tile indices (row * COLS + col). */
  dots: ReadonlySet<number>;
  pellets: ReadonlySet<number>;
  pacman: PacmanActor;
  /** Fixed order: blinky, pinky, inky, clyde (Inky's targeting relies on [0]). */
  ghosts: Ghost[];
  mode: Mode;
  waveIndex: number;
  waveTicks: number;
  /** Frightened time remaining; while > 0 the wave timer is paused. */
  frightTicks: number;
  /** Ghosts eaten during the current fright (score doubling exponent). */
  ghostChain: number;
  /** Events emitted by the most recent tick (for sounds). Replaced each tick. */
  events: readonly GameEvent[];
}

/** Continuous position of a tile-moving actor, in tile units. */
export function actorPos(a: { col: number; row: number; dir: Dir; progress: number }): {
  x: number;
  y: number;
} {
  const d = DELTA[a.dir];
  return { x: a.col + d.dc * a.progress, y: a.row + d.dr * a.progress };
}

/** Continuous position of a ghost regardless of pen state. */
export function ghostPos(g: Ghost): { x: number; y: number } {
  return g.pen === 'out' ? actorPos(g) : { x: g.x, y: g.y };
}

function spawnPacman(): PacmanActor {
  return { col: PACMAN_SPAWN.col, row: PACMAN_SPAWN.row, dir: 'left', nextDir: 'left', progress: 0 };
}

function spawnGhost(id: GhostId): Ghost {
  const out = id === 'blinky';
  return {
    id,
    col: BLINKY_SPAWN.col,
    row: BLINKY_SPAWN.row,
    dir: out ? 'left' : 'up',
    progress: 0,
    x: PEN_HOME_COL[id],
    y: PEN_ROW,
    pen: out ? 'out' : 'in',
    releaseTicks: RELEASE_TICKS[id],
    frightened: false,
    eyes: false,
    bounceDir: -1,
  };
}

function spawnGhosts(): Ghost[] {
  return [spawnGhost('blinky'), spawnGhost('pinky'), spawnGhost('inky'), spawnGhost('clyde')];
}

export function createState(): PacManState {
  const { dots, pellets } = collectDots();
  return {
    status: 'ready',
    statusTicks: READY_TICKS,
    tickCount: 0,
    level: 1,
    score: 0,
    lives: INITIAL_LIVES,
    extraLifeAwarded: false,
    dots,
    pellets,
    pacman: spawnPacman(),
    ghosts: spawnGhosts(),
    mode: WAVES[0].mode,
    waveIndex: 0,
    waveTicks: WAVES[0].ticks,
    frightTicks: 0,
    ghostChain: 0,
    events: [],
  };
}

// ── Input ───────────────────────────────────────────────────────────────────

/**
 * Buffer a turn (applied at the next tile center where legal). A 180° reversal
 * mid-tile applies immediately by swapping the origin/destination tiles.
 * Accepted while 'ready' (buffered for the first move) and 'playing' only.
 */
export function setDirection(state: PacManState, dir: Dir): PacManState {
  if (state.status !== 'playing' && state.status !== 'ready') return state;
  const p = state.pacman;
  if (p.nextDir === dir && p.dir === dir) return state;
  if (state.status === 'playing' && dir === OPPOSITE[p.dir] && p.progress > 0) {
    const n = nextTile(p.col, p.row, p.dir);
    return {
      ...state,
      pacman: { ...p, col: n.col, row: n.row, dir, nextDir: dir, progress: 1 - p.progress },
    };
  }
  return { ...state, pacman: { ...p, nextDir: dir } };
}

// ── Ghost AI ────────────────────────────────────────────────────────────────

/** The tile a ghost is steering toward (exported for targeting tests). */
export function ghostTarget(state: PacManState, ghost: Ghost): { col: number; row: number } {
  if (ghost.eyes) return DOOR_ENTRY;
  if (state.mode === 'scatter') return SCATTER_TARGETS[ghost.id];
  const pac = state.pacman;
  const d = DELTA[pac.dir];
  switch (ghost.id) {
    case 'blinky':
      return { col: pac.col, row: pac.row };
    case 'pinky':
      return { col: pac.col + 4 * d.dc, row: pac.row + 4 * d.dr };
    case 'inky': {
      const blinky = state.ghosts[0];
      const mid = { col: pac.col + 2 * d.dc, row: pac.row + 2 * d.dr };
      return { col: 2 * mid.col - blinky.col, row: 2 * mid.row - blinky.row };
    }
    case 'clyde': {
      const dc = ghost.col - pac.col;
      const dr = ghost.row - pac.row;
      return dc * dc + dr * dr > 64 ? { col: pac.col, row: pac.row } : SCATTER_TARGETS.clyde;
    }
  }
}

/** Decision on entering a tile: never reverse; frightened turns are random. */
function chooseGhostDir(state: PacManState, ghost: Ghost, rng: Rng): Dir {
  const banned = OPPOSITE[ghost.dir];
  const options = DIR_PRIORITY.filter((d) => d !== banned && canMove(ghost.col, ghost.row, d));
  if (options.length === 0) return canMove(ghost.col, ghost.row, banned) ? banned : ghost.dir;
  if (options.length === 1) return options[0];
  if (ghost.frightened && !ghost.eyes) {
    return options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
  }
  const target = ghostTarget(state, ghost);
  let best = options[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const dir of options) {
    const d = DELTA[dir];
    const nc = ghost.col + d.dc; // unwrapped on purpose: distance, not walkability
    const nr = ghost.row + d.dr;
    const dist = (nc - target.col) ** 2 + (nr - target.row) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = dir;
    }
  }
  return best;
}

/** Forced about-face (mode switch / pellet). Mid-tile: swap origin and goal. */
function reverseGhost(g: Ghost): void {
  if (g.pen !== 'out') return;
  if (g.progress > 0) {
    const n = nextTile(g.col, g.row, g.dir);
    g.col = n.col;
    g.row = n.row;
    g.progress = 1 - g.progress;
  }
  g.dir = OPPOSITE[g.dir];
}

function ghostSpeed(state: PacManState, g: Ghost): number {
  if (g.eyes) return EYES_SPEED;
  if (isTunnel(g.col, g.row)) return TUNNEL_SPEED;
  if (g.frightened) return FRIGHT_SPEED;
  return GHOST_SPEED * speedMultiplier(state.level);
}

function approach(current: number, target: number, step: number): number {
  if (current < target) return Math.min(target, current + step);
  if (current > target) return Math.max(target, current - step);
  return current;
}

function moveGhost(state: PacManState, g: Ghost, rng: Rng): void {
  if (g.pen === 'in') {
    if (g.releaseTicks > 0) {
      g.releaseTicks--;
      g.y += g.bounceDir * PEN_SPEED;
      if (g.y <= PEN_ROW - 0.4) {
        g.y = PEN_ROW - 0.4;
        g.bounceDir = 1;
      } else if (g.y >= PEN_ROW + 0.4) {
        g.y = PEN_ROW + 0.4;
        g.bounceDir = -1;
      }
    } else {
      g.pen = 'exiting';
    }
    return;
  }

  if (g.pen === 'exiting') {
    if (g.x !== PEN_DOOR_COL) {
      g.x = approach(g.x, PEN_DOOR_COL, PEN_SPEED);
    } else if (g.y !== DOOR_ENTRY.row) {
      g.y = approach(g.y, DOOR_ENTRY.row, PEN_SPEED);
    }
    if (g.x === PEN_DOOR_COL && g.y === DOOR_ENTRY.row) {
      g.pen = 'out';
      g.col = PEN_DOOR_COL;
      g.row = DOOR_ENTRY.row;
      g.dir = 'left';
      g.progress = 0;
    }
    return;
  }

  if (g.pen === 'entering') {
    if (g.y !== PEN_ROW) {
      g.y = approach(g.y, PEN_ROW, PEN_SPEED);
    } else if (g.x !== PEN_HOME_COL[g.id]) {
      g.x = approach(g.x, PEN_HOME_COL[g.id], PEN_SPEED);
    }
    if (g.y === PEN_ROW && g.x === PEN_HOME_COL[g.id]) {
      g.eyes = false;
      g.frightened = false;
      g.pen = 'exiting'; // revive and head straight back out
    }
    return;
  }

  // pen === 'out': tile-graph movement.
  let budget = ghostSpeed(state, g);
  while (budget > 0) {
    if (g.progress === 0) {
      g.dir = chooseGhostDir(state, g, rng);
      if (!canMove(g.col, g.row, g.dir)) return; // fully boxed in (can't happen in this maze)
    }
    const step = Math.min(budget, 1 - g.progress);
    g.progress += step;
    budget -= step;
    if (g.progress >= 1 - 1e-9) {
      const n = nextTile(g.col, g.row, g.dir);
      g.col = n.col;
      g.row = n.row;
      g.progress = 0;
      if (g.eyes && g.col === DOOR_ENTRY.col && g.row === DOOR_ENTRY.row) {
        g.pen = 'entering';
        g.x = PEN_DOOR_COL;
        g.y = DOOR_ENTRY.row;
        return;
      }
    }
  }
}

// ── Pac-Man movement & eating ───────────────────────────────────────────────

type Mutable = {
  -readonly [K in keyof PacManState]: PacManState[K];
};

function addScore(s: Mutable, points: number, events: GameEvent[]): void {
  s.score += points;
  if (!s.extraLifeAwarded && s.score >= EXTRA_LIFE_SCORE) {
    s.extraLifeAwarded = true;
    s.lives++;
    events.push('extra-life');
  }
}

function eatAt(s: Mutable, col: number, row: number, events: GameEvent[]): void {
  const idx = tileIndex(col, row);
  if (s.dots.has(idx)) {
    const dots = new Set(s.dots);
    dots.delete(idx);
    s.dots = dots;
    addScore(s, DOT_SCORE, events);
    events.push('dot');
  } else if (s.pellets.has(idx)) {
    const pellets = new Set(s.pellets);
    pellets.delete(idx);
    s.pellets = pellets;
    addScore(s, PELLET_SCORE, events);
    events.push('pellet');
    const duration = frightTicksFor(s.level);
    if (duration > 0) {
      s.frightTicks = duration;
      s.ghostChain = 0;
      for (const g of s.ghosts) {
        if (g.eyes) continue;
        g.frightened = true;
        reverseGhost(g);
      }
    }
  }
}

function movePacman(s: Mutable, events: GameEvent[]): void {
  const p = s.pacman;
  let budget = PACMAN_SPEED * speedMultiplier(s.level);
  while (budget > 0) {
    if (p.progress === 0) {
      if (p.nextDir !== p.dir && canMove(p.col, p.row, p.nextDir)) p.dir = p.nextDir;
      if (!canMove(p.col, p.row, p.dir)) return; // stopped flush at a wall
    }
    const step = Math.min(budget, 1 - p.progress);
    p.progress += step;
    budget -= step;
    if (p.progress >= 1 - 1e-9) {
      const n = nextTile(p.col, p.row, p.dir);
      p.col = n.col;
      p.row = n.row;
      p.progress = 0;
      eatAt(s, p.col, p.row, events);
    }
  }
}

// ── Collisions, resets ──────────────────────────────────────────────────────

function checkCollisions(s: Mutable, events: GameEvent[]): void {
  const pp = actorPos(s.pacman);
  for (const g of s.ghosts) {
    if (g.pen !== 'out' || g.eyes) continue;
    const gp = actorPos(g);
    if (Math.abs(pp.x - gp.x) + Math.abs(pp.y - gp.y) >= COLLISION_DISTANCE) continue;
    if (g.frightened) {
      addScore(s, GHOST_BASE_SCORE << s.ghostChain, events);
      s.ghostChain = Math.min(s.ghostChain + 1, 3);
      g.frightened = false;
      g.eyes = true;
      events.push('ghost-eaten');
    } else {
      s.status = 'dying';
      s.statusTicks = DYING_TICKS;
      events.push('death');
      return; // one life per tick
    }
  }
}

/** After a life is lost or a level starts: positions and waves reset; dots don't. */
function resetPositions(s: Mutable): void {
  s.pacman = spawnPacman();
  s.ghosts = spawnGhosts();
  s.mode = WAVES[0].mode;
  s.waveIndex = 0;
  s.waveTicks = WAVES[0].ticks;
  s.frightTicks = 0;
  s.ghostChain = 0;
}

function startLevel(s: Mutable, level: number): void {
  const { dots, pellets } = collectDots();
  s.level = level;
  s.dots = dots;
  s.pellets = pellets;
  resetPositions(s);
}

// ── The tick ────────────────────────────────────────────────────────────────

/** Advance one fixed 60 Hz tick. Pure: the input state is never mutated. */
export function tick(state: PacManState, rng: Rng = Math.random): PacManState {
  if (state.status === 'game-over') {
    return state.events.length === 0 ? state : { ...state, events: [] };
  }

  const events: GameEvent[] = [];
  const s: Mutable = {
    ...state,
    pacman: { ...state.pacman },
    ghosts: state.ghosts.map((g) => ({ ...g })),
    tickCount: state.tickCount + 1,
    events,
  };

  if (s.status === 'ready') {
    if (--s.statusTicks <= 0) s.status = 'playing';
    return s;
  }

  if (s.status === 'dying') {
    if (--s.statusTicks <= 0) {
      s.lives--;
      if (s.lives <= 0) {
        s.status = 'game-over';
      } else {
        resetPositions(s);
        s.status = 'ready';
        s.statusTicks = READY_TICKS;
      }
    }
    return s;
  }

  if (s.status === 'level-clear') {
    if (--s.statusTicks <= 0) {
      startLevel(s, s.level + 1);
      s.status = 'ready';
      s.statusTicks = READY_TICKS;
    }
    return s;
  }

  // status === 'playing' ─────────────────────────────────────────────────────

  // 1. Timers. The scatter/chase clock pauses while frightened (arcade rule).
  if (s.frightTicks > 0) {
    s.frightTicks--;
    if (s.frightTicks === 0) {
      for (const g of s.ghosts) g.frightened = false;
      s.ghostChain = 0;
    }
  } else if (Number.isFinite(s.waveTicks)) {
    s.waveTicks--;
    if (s.waveTicks <= 0) {
      s.waveIndex = Math.min(s.waveIndex + 1, WAVES.length - 1);
      s.mode = WAVES[s.waveIndex].mode;
      s.waveTicks = WAVES[s.waveIndex].ticks;
      for (const g of s.ghosts) {
        if (!g.eyes) reverseGhost(g); // mode switches force an about-face
      }
    }
  }

  // 2. Pac-Man moves and eats.
  movePacman(s, events);

  // 3. Win check — before ghosts move, the level ends the instant it's clear.
  if (s.dots.size === 0 && s.pellets.size === 0) {
    s.status = 'level-clear';
    s.statusTicks = LEVEL_CLEAR_TICKS;
    events.push('level-clear');
    return s;
  }

  // 4. Ghosts move.
  for (const g of s.ghosts) moveGhost(s, g, rng);

  // 5. Contact.
  checkCollisions(s, events);

  return s;
}
