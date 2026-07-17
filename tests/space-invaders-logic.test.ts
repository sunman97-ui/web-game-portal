import { describe, expect, it } from 'vitest';

import {
  BUNKER_BLOCK,
  BUNKER_COLS,
  BUNKER_ROWS,
  ENEMY_GAP_X,
  ENEMY_GAP_Y,
  ENEMY_H,
  ENEMY_W,
  EXTRA_LIFE_STEP,
  FORMATION_DROP_Y,
  FORMATION_ROWS,
  FORMATION_START_X,
  FORMATION_STEP_X,
  FORMATION_X_MAX,
  INVASION_LINE_Y,
  PLAYER_W,
  PLAYER_Y,
  ROW_POINTS,
  START_LIVES,
  STEP_MAX_FLOOR,
  STEP_MAX_WAVE1,
  STEP_MIN,
  TOTAL_ALIENS,
  UFO_BONUS_SET,
  UFO_Y,
  WORLD_H,
  WORLD_W,
  buildBunkers,
  computeStepInterval,
  createState,
  fire,
  movePlayer,
  tick,
  waveStartY,
  type Rng,
  type SpaceInvadersState,
} from '../src/games/space-invaders/logic';

/** RNG that always returns 0 — deterministic column/bonus/spawn choices. */
const fixedRng: Rng = () => 0;

function running(): SpaceInvadersState {
  return { ...createState(fixedRng), status: 'running' };
}

/** A running state with enemy fire / UFO spawn timers parked far in the future,
 * for tests that drive many/large ticks and only care about one mechanic. */
function cleanRunning(): SpaceInvadersState {
  return { ...running(), enemyFireTimer: 1e9, ufoSpawnTimer: 1e9 };
}

function alienTopLeft(s: SpaceInvadersState, index: number): { x: number; y: number } {
  const alien = s.formation.aliens[index];
  return {
    x: s.formation.offsetX + alien.col * (ENEMY_W + ENEMY_GAP_X),
    y: s.formation.offsetY + alien.row * (ENEMY_H + ENEMY_GAP_Y),
  };
}

describe('space-invaders logic', () => {
  describe('createState', () => {
    it('starts ready with full lives, wave 1, 55 alive aliens, no bullets/ufo', () => {
      const s = createState(fixedRng);
      expect(s.status).toBe('ready');
      expect(s.lives).toBe(START_LIVES);
      expect(s.wave).toBe(1);
      expect(s.formation.aliveCount).toBe(TOTAL_ALIENS);
      expect(s.formation.aliens.every((a) => a.alive)).toBe(true);
      expect(s.playerBullet).toBeNull();
      expect(s.enemyBullets).toEqual([]);
      expect(s.ufo).toBeNull();
      expect(s.score).toBe(0);
    });

    it('formation offsetX is centered and offsetY equals waveStartY(1)', () => {
      const s = createState(fixedRng);
      expect(s.formation.offsetX).toBe(FORMATION_START_X);
      expect(s.formation.offsetY).toBe(waveStartY(1));
    });

    it('builds 4 bunkers matching the arch template alive-block count', () => {
      const s = createState(fixedRng);
      expect(s.bunkers).toHaveLength(4);
      const aliveBlocks = buildBunkers()[0].blocks.filter(Boolean).length;
      expect(aliveBlocks).toBeGreaterThan(0);
      expect(aliveBlocks).toBeLessThan(BUNKER_COLS * BUNKER_ROWS);
      for (const b of s.bunkers) expect(b.blocks.filter(Boolean).length).toBe(aliveBlocks);
    });
  });

  describe('movePlayer', () => {
    it('clamps to [PLAYER_W/2, WORLD_W - PLAYER_W/2]', () => {
      let s = movePlayer(createState(fixedRng), -1000);
      expect(s.player.x).toBe(PLAYER_W / 2);
      s = movePlayer(s, 10000);
      expect(s.player.x).toBe(WORLD_W - PLAYER_W / 2);
    });

    it('transitions ready -> running on first move', () => {
      const s = movePlayer(createState(fixedRng), 1);
      expect(s.status).toBe('running');
    });

    it('is a no-op on game-over', () => {
      const dead: SpaceInvadersState = { ...running(), status: 'game-over' };
      expect(movePlayer(dead, 5)).toBe(dead);
    });
  });

  describe('fire', () => {
    it('spawns exactly one bullet and transitions ready -> running', () => {
      const s = fire(createState(fixedRng));
      expect(s.playerBullet).not.toBeNull();
      expect(s.status).toBe('running');
    });

    it('is a no-op while a bullet is already in flight', () => {
      const s0 = fire(createState(fixedRng));
      expect(fire(s0)).toBe(s0);
    });

    it('is a no-op on game-over', () => {
      const dead: SpaceInvadersState = { ...running(), status: 'game-over' };
      expect(fire(dead)).toBe(dead);
    });
  });

  describe('computeStepInterval', () => {
    it('returns STEP_MAX_WAVE1 at full aliveCount on wave 1', () => {
      expect(computeStepInterval(TOTAL_ALIENS, 1)).toBeCloseTo(STEP_MAX_WAVE1, 6);
    });

    it('approaches STEP_MIN as aliveCount shrinks', () => {
      const full = computeStepInterval(TOTAL_ALIENS, 1);
      const half = computeStepInterval(Math.round(TOTAL_ALIENS / 2), 1);
      const one = computeStepInterval(1, 1);
      expect(one).toBeGreaterThan(STEP_MIN);
      expect(one).toBeLessThan(half);
      expect(half).toBeLessThan(full);
    });

    it('starting max shrinks with wave number, floored at STEP_MAX_FLOOR', () => {
      expect(computeStepInterval(TOTAL_ALIENS, 2)).toBeLessThan(computeStepInterval(TOTAL_ALIENS, 1));
      expect(computeStepInterval(TOTAL_ALIENS, 100)).toBeCloseTo(STEP_MAX_FLOOR, 6);
    });
  });

  describe('formation stepping', () => {
    it('sweeps offsetX by FORMATION_STEP_X per consumed step, no offsetY change', () => {
      const s0 = cleanRunning();
      const s1 = tick(s0, s0.formation.stepIntervalMs, fixedRng);
      expect(s1.formation.offsetX).toBe(s0.formation.offsetX + FORMATION_STEP_X);
      expect(s1.formation.offsetY).toBe(s0.formation.offsetY);
    });

    it('reversal tick: flips dir and drops with zero offsetX change', () => {
      let s = cleanRunning();
      // Bounded, and checks the same boundary condition advanceFormationStep uses —
      // FORMATION_STEP_X need not divide the margin evenly, so offsetX may never land
      // exactly on FORMATION_X_MAX (it can approach and bounce back below it instead).
      const maxSteps = Math.ceil((FORMATION_X_MAX - FORMATION_START_X) / FORMATION_STEP_X) + 1;
      for (
        let i = 0;
        i < maxSteps && s.formation.offsetX + s.formation.dir * FORMATION_STEP_X <= FORMATION_X_MAX;
        i++
      ) {
        s = tick(s, s.formation.stepIntervalMs, fixedRng);
      }
      const beforeX = s.formation.offsetX;
      const beforeY = s.formation.offsetY;
      const s1 = tick(s, s.formation.stepIntervalMs, fixedRng);
      expect(s1.formation.offsetX).toBe(beforeX);
      expect(s1.formation.offsetY).toBe(beforeY + FORMATION_DROP_Y);
      expect(s1.formation.dir).toBe(-1);
    });

    it('animFrame toggles every consumed step', () => {
      const s0 = cleanRunning();
      const s1 = tick(s0, s0.formation.stepIntervalMs, fixedRng);
      expect(s1.formation.animFrame).not.toBe(s0.formation.animFrame);
    });

    it('step interval shortens as aliveCount drops', () => {
      const full = cleanRunning();
      const thinned: SpaceInvadersState = {
        ...full,
        formation: {
          ...full.formation,
          aliens: full.formation.aliens.map((a, i) => (i < 50 ? { ...a, alive: false } : a)),
          aliveCount: 5,
        },
      };
      const s1 = tick(thinned, thinned.formation.stepIntervalMs, fixedRng);
      expect(s1.formation.stepIntervalMs).toBeLessThan(thinned.formation.stepIntervalMs);
    });
  });

  describe('delta-independence (player bullet)', () => {
    it('two 8ms ticks equal one 16ms tick', () => {
      const s = fire(cleanRunning());
      const a = tick(tick(s, 8, fixedRng), 8, fixedRng);
      const b = tick(s, 16, fixedRng);
      expect(a.playerBullet).not.toBeNull();
      expect(b.playerBullet).not.toBeNull();
      expect(a.playerBullet!.y).toBeCloseTo(b.playerBullet!.y, 9);
    });
  });

  describe('collisions', () => {
    it('player bullet destroys an alien, scores ROW_POINTS[row], clears the bullet', () => {
      const base = running();
      const { x, y } = alienTopLeft(base, 0);
      const s: SpaceInvadersState = {
        ...base,
        playerBullet: { x: x + ENEMY_W / 2, y: y + ENEMY_H / 2 },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.formation.aliens[0].alive).toBe(false);
      expect(s1.formation.aliveCount).toBe(TOTAL_ALIENS - 1);
      expect(s1.score).toBe(ROW_POINTS[0]);
      expect(s1.playerBullet).toBeNull();
    });

    it('player bullet destroys exactly one alive bunker block and is consumed', () => {
      const base = running();
      const bunker = base.bunkers[0];
      const blockIndex = bunker.blocks.findIndex(Boolean);
      const row = Math.floor(blockIndex / BUNKER_COLS);
      const col = blockIndex % BUNKER_COLS;
      const s: SpaceInvadersState = {
        ...base,
        playerBullet: { x: bunker.x + col * BUNKER_BLOCK, y: bunker.y + row * BUNKER_BLOCK },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.bunkers[0].blocks.filter(Boolean).length).toBe(
        bunker.blocks.filter(Boolean).length - 1,
      );
      expect(s1.playerBullet).toBeNull();
    });

    it('player bullet passing the top edge is removed unscored', () => {
      const base = running();
      const s: SpaceInvadersState = { ...base, playerBullet: { x: 4, y: 0.5 } };
      const s1 = tick(s, 8, fixedRng);
      expect(s1.playerBullet).toBeNull();
      expect(s1.score).toBe(0);
    });

    it('player bullet hitting the UFO awards a bonus and removes both', () => {
      const base = running();
      const s: SpaceInvadersState = {
        ...base,
        ufo: { x: 100, y: UFO_Y, dir: 1 },
        playerBullet: { x: 100, y: UFO_Y },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.ufo).toBeNull();
      expect(s1.playerBullet).toBeNull();
      expect(UFO_BONUS_SET).toContain(s1.score);
    });

    it('UFO bonus value is deterministic given a fixed rng', () => {
      const base = running();
      const s: SpaceInvadersState = {
        ...base,
        ufo: { x: 100, y: UFO_Y, dir: 1 },
        playerBullet: { x: 100, y: UFO_Y },
      };
      const s1 = tick(s, 1, () => 0);
      expect(s1.score).toBe(UFO_BONUS_SET[0]);
    });

    it('enemy bullet destroys a bunker block and is consumed', () => {
      const base = running();
      const bunker = base.bunkers[0];
      const blockIndex = bunker.blocks.findIndex(Boolean);
      const row = Math.floor(blockIndex / BUNKER_COLS);
      const col = blockIndex % BUNKER_COLS;
      const s: SpaceInvadersState = {
        ...base,
        enemyBullets: [{ x: bunker.x + col * BUNKER_BLOCK, y: bunker.y + row * BUNKER_BLOCK }],
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.enemyBullets).toHaveLength(0);
      expect(s1.bunkers[0].blocks.filter(Boolean).length).toBe(
        bunker.blocks.filter(Boolean).length - 1,
      );
    });

    it('enemy bullet hitting the player decrements lives and is consumed', () => {
      const base = running();
      const s: SpaceInvadersState = { ...base, enemyBullets: [{ x: base.player.x, y: PLAYER_Y }] };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.lives).toBe(START_LIVES - 1);
      expect(s1.enemyBullets).toHaveLength(0);
    });

    it('enemy bullet reaching the bottom edge is removed with no life lost', () => {
      const base = running();
      const s: SpaceInvadersState = { ...base, enemyBullets: [{ x: 5, y: WORLD_H - 0.5 }] };
      const s1 = tick(s, 8, fixedRng);
      expect(s1.enemyBullets).toHaveLength(0);
      expect(s1.lives).toBe(START_LIVES);
    });
  });

  describe('game over', () => {
    it('lives reaching 0 sets status game-over', () => {
      const base: SpaceInvadersState = { ...running(), lives: 1 };
      const s: SpaceInvadersState = { ...base, enemyBullets: [{ x: base.player.x, y: PLAYER_Y }] };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.lives).toBe(0);
      expect(s1.status).toBe('game-over');
    });

    it('formation reaching the invasion line triggers instant game-over regardless of lives', () => {
      const base = running();
      const bottomRowOffset = (FORMATION_ROWS - 1) * (ENEMY_H + ENEMY_GAP_Y) + ENEMY_H;
      const s: SpaceInvadersState = {
        ...base,
        lives: 3,
        formation: { ...base.formation, offsetY: INVASION_LINE_Y - bottomRowOffset },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.status).toBe('game-over');
      expect(s1.lives).toBe(3);
    });
  });

  describe('wave clear', () => {
    function oneAlienLeft(base: SpaceInvadersState): SpaceInvadersState {
      const aliens = base.formation.aliens.map((a, i) => (i === 0 ? a : { ...a, alive: false }));
      return { ...base, formation: { ...base.formation, aliens, aliveCount: 1 } };
    }

    it('killing the last alien starts a new wave with a fresh formation at the correct Y', () => {
      const base = oneAlienLeft(running());
      const { x, y } = alienTopLeft(base, 0);
      const s: SpaceInvadersState = {
        ...base,
        playerBullet: { x: x + ENEMY_W / 2, y: y + ENEMY_H / 2 },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.wave).toBe(2);
      expect(s1.formation.aliveCount).toBe(TOTAL_ALIENS);
      expect(s1.formation.offsetY).toBe(waveStartY(2));
      expect(s1.playerBullet).toBeNull();
    });

    it('bunker damage persists across the wave transition', () => {
      const base = oneAlienLeft(running());
      const bunker = base.bunkers[0];
      const blockIndex = bunker.blocks.findIndex(Boolean);
      const damagedBlocks = bunker.blocks.slice();
      damagedBlocks[blockIndex] = false;
      const { x, y } = alienTopLeft(base, 0);
      const s: SpaceInvadersState = {
        ...base,
        bunkers: [{ ...bunker, blocks: damagedBlocks }, ...base.bunkers.slice(1)],
        playerBullet: { x: x + ENEMY_W / 2, y: y + ENEMY_H / 2 },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.wave).toBe(2);
      expect(s1.bunkers[0].blocks[blockIndex]).toBe(false);
    });

    it('bullets and UFO are cleared on wave transition', () => {
      const base = oneAlienLeft(running());
      const { x, y } = alienTopLeft(base, 0);
      const s: SpaceInvadersState = {
        ...base,
        playerBullet: { x: x + ENEMY_W / 2, y: y + ENEMY_H / 2 },
        enemyBullets: [{ x: 10, y: 10 }],
        ufo: { x: 50, y: UFO_Y, dir: 1 },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.enemyBullets).toEqual([]);
      expect(s1.ufo).toBeNull();
    });
  });

  describe('extra life', () => {
    it('grants +1 life exactly once when crossing a 1500-point threshold', () => {
      const base = running();
      const { x, y } = alienTopLeft(base, 0);
      const s: SpaceInvadersState = {
        ...base,
        score: EXTRA_LIFE_STEP - 1,
        livesAwardedFor: 0,
        playerBullet: { x: x + ENEMY_W / 2, y: y + ENEMY_H / 2 },
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.score).toBe(EXTRA_LIFE_STEP - 1 + ROW_POINTS[0]);
      expect(s1.lives).toBe(START_LIVES + 1);
      expect(s1.livesAwardedFor).toBe(1);
    });

    it('does not double-grant on repeated ticks at the same score', () => {
      const base = running();
      const s: SpaceInvadersState = {
        ...base,
        score: EXTRA_LIFE_STEP,
        livesAwardedFor: 1,
        lives: START_LIVES + 1,
      };
      const s1 = tick(s, 1, fixedRng);
      expect(s1.lives).toBe(START_LIVES + 1);
      expect(s1.livesAwardedFor).toBe(1);
    });

    it('grants 2 lives if a single tick crosses two thresholds', () => {
      const base = running();
      const jumped: SpaceInvadersState = {
        ...base,
        score: EXTRA_LIFE_STEP * 3 + 100,
        livesAwardedFor: 1,
      };
      const s1 = tick(jumped, 1, fixedRng);
      expect(s1.livesAwardedFor).toBe(3);
      expect(s1.lives).toBe(base.lives + 2);
    });
  });

  describe('UFO', () => {
    it('spawns after ufoSpawnTimer elapses, at an edge/direction chosen via rng', () => {
      const base = running();
      const s: SpaceInvadersState = { ...base, ufoSpawnTimer: 5 };
      const s1 = tick(s, 10, () => 0);
      expect(s1.ufo).not.toBeNull();
      expect(s1.ufo!.dir).toBe(1);
      expect(s1.ufo!.x).toBeLessThan(0);
    });

    it('despawns unscored when it exits the far edge', () => {
      const base = running();
      const s: SpaceInvadersState = {
        ...base,
        enemyFireTimer: 1e9,
        ufo: { x: WORLD_W - 1, y: UFO_Y, dir: 1 },
      };
      const s1 = tick(s, 1000, fixedRng);
      expect(s1.ufo).toBeNull();
      expect(s1.score).toBe(0);
    });
  });
});
