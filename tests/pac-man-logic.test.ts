import { describe, expect, it } from 'vitest';
import {
  COLS,
  DOOR_ENTRY,
  LAYOUT,
  PACMAN_SPAWN,
  ROWS,
  collectDots,
  isWalkable,
  tileIndex,
  wrapCol,
} from '../src/games/pac-man/maze';
import {
  DYING_TICKS,
  EXTRA_LIFE_SCORE,
  GHOST_SPEED,
  INITIAL_LIVES,
  LEVEL_CLEAR_TICKS,
  OPPOSITE,
  READY_TICKS,
  RELEASE_TICKS,
  SCATTER_TARGETS,
  TUNNEL_SPEED,
  WAVES,
  createState,
  frightTicksFor,
  ghostTarget,
  setDirection,
  speedMultiplier,
  tick,
  type Ghost,
  type PacManState,
  type PacmanActor,
  type Rng,
} from '../src/games/pac-man/logic';

/** Deterministic RNG for frightened-ghost turns. */
const rng: Rng = () => 0.5;

/** A fresh state with the READY freeze skipped. */
function playing(): PacManState {
  return { ...createState(), status: 'playing', statusTicks: 0 };
}

function runTicks(state: PacManState, n: number): PacManState {
  let s = state;
  for (let i = 0; i < n; i++) s = tick(s, rng);
  return s;
}

function pacmanAt(col: number, row: number, dir: PacmanActor['dir']): PacmanActor {
  return { col, row, dir, nextDir: dir, progress: 0 };
}

function ghostOut(base: Ghost, patch: Partial<Ghost>): Ghost {
  return { ...base, pen: 'out', progress: 0, ...patch };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

describe('maze layout invariants', () => {
  it('is 28×31 with equal row lengths and only known characters', () => {
    expect(LAYOUT.length).toBe(ROWS);
    for (const row of LAYOUT) {
      expect(row.length).toBe(COLS);
      expect(row).toMatch(/^[#.o =X]+$/);
    }
  });

  it('has the arcade dot economy: 240 dots and 4 power pellets', () => {
    const { dots, pellets } = collectDots();
    expect(dots.size).toBe(240);
    expect(pellets.size).toBe(4);
  });

  it('is mirror-symmetric around the vertical axis', () => {
    for (const row of LAYOUT) {
      expect(row).toBe([...row].reverse().join(''));
    }
  });

  it('every dot and pellet is reachable from the spawn; the pen is not', () => {
    const deltas = [
      { dc: 0, dr: -1 },
      { dc: 0, dr: 1 },
      { dc: -1, dr: 0 },
      { dc: 1, dr: 0 },
    ];
    const seen = new Set<number>([tileIndex(PACMAN_SPAWN.col, PACMAN_SPAWN.row)]);
    const queue: { col: number; row: number }[] = [
      { col: PACMAN_SPAWN.col, row: PACMAN_SPAWN.row },
    ];
    while (queue.length > 0) {
      const { col, row } = queue.pop()!;
      for (const { dc, dr } of deltas) {
        const nc = wrapCol(col + dc);
        const nr = row + dr;
        const idx = tileIndex(nc, nr);
        if (isWalkable(nc, nr) && !seen.has(idx)) {
          seen.add(idx);
          queue.push({ col: nc, row: nr });
        }
      }
    }
    const { dots, pellets } = collectDots();
    for (const idx of dots) expect(seen.has(idx)).toBe(true);
    for (const idx of pellets) expect(seen.has(idx)).toBe(true);
    // The pen interior is only enterable via the scripted door paths.
    expect(seen.has(tileIndex(13, 14))).toBe(false);
  });
});

describe('game start', () => {
  it('creates a READY state with full lives and only Blinky outside', () => {
    const s = createState();
    expect(s.status).toBe('ready');
    expect(s.lives).toBe(INITIAL_LIVES);
    expect(s.score).toBe(0);
    expect(s.level).toBe(1);
    expect(s.ghosts.map((g) => g.pen)).toEqual(['out', 'in', 'in', 'in']);
    expect(s.mode).toBe('scatter');
  });

  it('unfreezes to PLAYING after READY_TICKS without anyone moving', () => {
    const s = runTicks(createState(), READY_TICKS);
    expect(s.status).toBe('playing');
    expect(s.pacman.col).toBe(PACMAN_SPAWN.col);
    expect(s.pacman.progress).toBe(0);
  });
});

describe('Pac-Man movement', () => {
  it('moves left from spawn, eats dots, and stops flush at the first wall', () => {
    const s = runTicks(playing(), 80); // 7 tiles at 8 ticks/tile, plus slack
    expect(s.pacman.col).toBe(6); // (5,23) is wall
    expect(s.pacman.row).toBe(23);
    expect(s.pacman.progress).toBe(0);
    expect(s.score).toBe(70); // dots at cols 12..6
    expect(s.dots.size).toBe(240 - 7);
  });

  it('buffers a turn during READY and applies it at the first legal center', () => {
    let s = setDirection(createState(), 'up');
    expect(s.pacman.nextDir).toBe('up');
    s = { ...s, status: 'playing', statusTicks: 0 };
    // Up is walled at spawn col 13; first legal up-turn is col 12.
    s = runTicks(s, 30);
    expect(s.pacman.dir).toBe('up');
    expect(s.pacman.col).toBe(12);
    expect(s.pacman.row).toBeLessThan(23);
  });

  it('applies a 180° reversal immediately mid-tile by swapping tiles', () => {
    let s = runTicks(playing(), 4); // progress 0.5 toward (12,23)
    expect(s.pacman.progress).toBeCloseTo(0.5);
    s = setDirection(s, 'right');
    expect(s.pacman.dir).toBe('right');
    expect(s.pacman.col).toBe(12);
    expect(s.pacman.progress).toBeCloseTo(0.5);
  });

  it('wraps through the tunnel', () => {
    const s = runTicks({ ...playing(), pacman: pacmanAt(0, 14, 'left') }, 10);
    expect(s.pacman.col).toBe(27);
    expect(s.pacman.row).toBe(14);
  });

  it('ignores direction input outside ready/playing', () => {
    const dying: PacManState = { ...playing(), status: 'dying' };
    expect(setDirection(dying, 'up')).toBe(dying);
    const over: PacManState = { ...playing(), status: 'game-over' };
    expect(setDirection(over, 'up')).toBe(over);
  });
});

describe('ghost movement', () => {
  it('slows ghosts in the tunnel legs', () => {
    const base = playing();
    const inTunnel = tick(
      { ...base, ghosts: [ghostOut(base.ghosts[0], { col: 3, row: 14, dir: 'left' }), ...base.ghosts.slice(1)] },
      rng,
    );
    const inCorridor = tick(
      { ...base, ghosts: [ghostOut(base.ghosts[0], { col: 3, row: 29, dir: 'left' }), ...base.ghosts.slice(1)] },
      rng,
    );
    expect(inTunnel.ghosts[0].progress).toBeCloseTo(TUNNEL_SPEED);
    expect(inCorridor.ghosts[0].progress).toBeCloseTo(GHOST_SPEED * speedMultiplier(1));
    expect(inTunnel.ghosts[0].progress).toBeLessThan(inCorridor.ghosts[0].progress);
  });

  it('releases Pinky from the pen on its timer while Clyde waits', () => {
    // Ready freeze doesn't tick release timers; then release + scripted exit.
    const s = runTicks(createState(), READY_TICKS + RELEASE_TICKS.pinky + 90);
    const [, pinky, , clyde] = s.ghosts;
    expect(pinky.pen).toBe('out');
    expect(clyde.pen).toBe('in');
  });
});

describe('ghost targeting', () => {
  const base = playing();
  const chase: PacManState = {
    ...base,
    mode: 'chase',
    pacman: pacmanAt(10, 20, 'up'),
    ghosts: [
      ghostOut(base.ghosts[0], { col: 5, row: 5 }),
      ghostOut(base.ghosts[1], { col: 20, row: 5 }),
      ghostOut(base.ghosts[2], { col: 20, row: 8 }),
      ghostOut(base.ghosts[3], { col: 26, row: 4 }),
    ],
  };

  it('Blinky targets Pac-Man directly', () => {
    expect(ghostTarget(chase, chase.ghosts[0])).toEqual({ col: 10, row: 20 });
  });

  it('Pinky targets four tiles ahead of Pac-Man', () => {
    expect(ghostTarget(chase, chase.ghosts[1])).toEqual({ col: 10, row: 16 });
  });

  it("Inky mirrors Blinky through the point two tiles ahead of Pac-Man", () => {
    // mid = pac(10,20) + 2·up = (10,18); target = 2*mid - blinky(5,5) = (15,31)
    expect(ghostTarget(chase, chase.ghosts[2])).toEqual({ col: 15, row: 31 });
  });

  it('Clyde chases when far and retreats to his corner when close', () => {
    expect(ghostTarget(chase, chase.ghosts[3])).toEqual({ col: 10, row: 20 }); // dist > 8
    const near = { ...chase.ghosts[3], col: 11, row: 20 };
    expect(ghostTarget(chase, near)).toEqual(SCATTER_TARGETS.clyde);
  });

  it('all ghosts head to their corners in scatter mode, eyes head to the door', () => {
    const scatter = { ...chase, mode: 'scatter' as const };
    for (const g of scatter.ghosts) {
      expect(ghostTarget(scatter, g)).toEqual(SCATTER_TARGETS[g.id]);
    }
    const eyes = { ...chase.ghosts[0], eyes: true };
    expect(ghostTarget(chase, eyes)).toEqual(DOOR_ENTRY);
  });
});

describe('scatter/chase waves', () => {
  it('switches mode when the wave expires and force-reverses out-ghosts', () => {
    const base = playing();
    const s = tick(
      {
        ...base,
        waveTicks: 1,
        ghosts: [ghostOut(base.ghosts[0], { col: 1, row: 5, dir: 'right', progress: 0.5 }), ...base.ghosts.slice(1)],
      },
      rng,
    );
    expect(s.mode).toBe(WAVES[1].mode);
    expect(s.waveIndex).toBe(1);
    expect(s.ghosts[0].dir).toBe('left'); // reversed
    expect(s.ghosts[0].col).toBe(2); // origin/destination swapped
  });

  it('pauses the wave clock while frightened', () => {
    const s = tick({ ...playing(), waveTicks: 100, frightTicks: 50 }, rng);
    expect(s.waveTicks).toBe(100);
    expect(s.frightTicks).toBe(49);
  });
});

describe('power pellets and frightened ghosts', () => {
  it('eating a pellet scores 50, frightens ghosts, and reverses out-ghosts', () => {
    // Approach the pellet at (1,3) from below.
    const s = runTicks({ ...playing(), pacman: pacmanAt(1, 4, 'up') }, 8);
    expect(s.pellets.size).toBe(3);
    expect(s.score).toBe(50);
    expect(s.frightTicks).toBeGreaterThan(0);
    expect(s.ghosts.every((g) => g.frightened)).toBe(true);
    expect(s.ghosts[0].dir).toBe(OPPOSITE.left); // blinky was heading left
  });

  it('gives no frightened time at level 7+', () => {
    expect(frightTicksFor(1)).toBeGreaterThan(frightTicksFor(2));
    expect(frightTicksFor(7)).toBe(0);
  });

  it('clears frightened state when the timer expires', () => {
    const base = playing();
    const frightened = base.ghosts.map((g, i) =>
      i === 0 ? ghostOut(g, { col: 1, row: 5, dir: 'right', frightened: true }) : g,
    );
    const s = runTicks({ ...base, frightTicks: 2, ghosts: frightened, ghostChain: 2 }, 2);
    expect(s.frightTicks).toBe(0);
    expect(s.ghosts.every((g) => !g.frightened)).toBe(true);
    expect(s.ghostChain).toBe(0);
  });

  it('eats frightened ghosts for 200/400 with a doubling chain', () => {
    const base = playing();
    const onPacman = { col: 13, row: 23, dir: 'left' as const, frightened: true };
    const s = tick(
      {
        ...base,
        frightTicks: 300,
        ghosts: [
          ghostOut(base.ghosts[0], onPacman),
          ghostOut(base.ghosts[1], onPacman),
          base.ghosts[2],
          base.ghosts[3],
        ],
      },
      rng,
    );
    expect(s.score).toBe(600); // 200 + 400
    expect(s.events.filter((e) => e === 'ghost-eaten')).toHaveLength(2);
    expect(s.ghosts[0].eyes).toBe(true);
    expect(s.ghosts[1].eyes).toBe(true);
    expect(s.status).toBe('playing');
  });

  it('eaten ghosts return to the pen and revive', () => {
    const base = playing();
    let s: PacManState = {
      ...base,
      frightTicks: 300,
      ghosts: [
        ghostOut(base.ghosts[0], { col: 13, row: 23, dir: 'left', frightened: true }),
        ...base.ghosts.slice(1),
      ],
    };
    s = tick(s, rng);
    expect(s.ghosts[0].eyes).toBe(true);
    let sawEntering = false;
    for (let i = 0; i < 600; i++) {
      s = tick(s, rng);
      if (s.ghosts[0].pen === 'entering') sawEntering = true;
    }
    expect(sawEntering).toBe(true);
    expect(s.ghosts[0].eyes).toBe(false);
  });
});

describe('death and game over', () => {
  function collide(lives: number): PacManState {
    const base = playing();
    return {
      ...base,
      lives,
      score: 500,
      ghosts: [ghostOut(base.ghosts[0], { col: 13, row: 23, dir: 'left' }), ...base.ghosts.slice(1)],
    };
  }

  it('losing a life resets positions but keeps score and eaten dots', () => {
    let s = tick(collide(3), rng);
    expect(s.status).toBe('dying');
    expect(s.events).toContain('death');
    s = runTicks(s, DYING_TICKS);
    expect(s.status).toBe('ready');
    expect(s.lives).toBe(2);
    expect(s.score).toBe(500); // preserved
    expect(s.dots.size).toBe(240); // NOT replenished
    expect(s.pacman.col).toBe(PACMAN_SPAWN.col);
    expect(s.ghosts.map((g) => g.pen)).toEqual(['out', 'in', 'in', 'in']);
  });

  it('reaches game over on the last life and then ignores ticks', () => {
    let s = tick(collide(1), rng);
    s = runTicks(s, DYING_TICKS);
    expect(s.status).toBe('game-over');
    expect(s.lives).toBe(0);
    const after = tick(s, rng);
    expect(after.status).toBe('game-over');
    expect(after.events).toHaveLength(0);
    expect(after.score).toBe(s.score);
  });
});

describe('level progression', () => {
  it('clears the level when the last dot is eaten, then ramps difficulty', () => {
    let s: PacManState = {
      ...playing(),
      dots: new Set([tileIndex(12, 23)]), // one dot left, just left of spawn
      pellets: new Set(),
    };
    s = runTicks(s, 8);
    expect(s.status).toBe('level-clear');
    expect(s.events).toContain('level-clear');
    s = runTicks(s, LEVEL_CLEAR_TICKS);
    expect(s.status).toBe('ready');
    expect(s.level).toBe(2);
    expect(s.dots.size).toBe(240); // maze refilled
    expect(s.pellets.size).toBe(4);
    expect(s.pacman.col).toBe(PACMAN_SPAWN.col);
    expect(speedMultiplier(2)).toBeGreaterThan(speedMultiplier(1));
  });

  it('awards one extra life at 10,000, exactly once', () => {
    let s: PacManState = { ...playing(), score: EXTRA_LIFE_SCORE - 10 };
    s = runTicks(s, 8); // eats the (12,23) dot
    expect(s.score).toBe(EXTRA_LIFE_SCORE);
    expect(s.lives).toBe(INITIAL_LIVES + 1);
    expect(s.events).toContain('extra-life');
    s = runTicks(s, 8); // next dot
    expect(s.lives).toBe(INITIAL_LIVES + 1);
  });
});

describe('purity', () => {
  it('tick never mutates its input state, including while eating', () => {
    let s = deepFreeze({ ...playing(), pacman: pacmanAt(1, 4, 'up') });
    for (let i = 0; i < 20; i++) {
      const next = tick(s, rng); // throws in strict mode if anything mutates
      expect(next).not.toBe(s);
      s = deepFreeze(next);
    }
    expect(s.score).toBeGreaterThan(0); // the pellet path was exercised
  });
});
