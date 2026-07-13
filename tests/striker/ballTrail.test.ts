import { describe, expect, it } from 'vitest';
import { createBallTrail } from '../../src/games/striker/render/ballTrail';

describe('ballTrail', () => {
  it('is inactive and empty before start()', () => {
    const trail = createBallTrail();
    expect(trail.mesh.geometry.drawRange.count).toBe(0);
  });

  it('grows the draw range on each update() after start(), capping at the pool size', () => {
    const trail = createBallTrail();
    trail.start();

    for (let i = 0; i < 5; i++) {
      trail.update({ x: i, y: 0, z: 0 });
    }
    expect(trail.mesh.geometry.drawRange.count).toBe(5);

    for (let i = 0; i < 20; i++) {
      trail.update({ x: i, y: 0, z: 0 });
    }
    expect(trail.mesh.geometry.drawRange.count).toBe(10); // MAX_SAMPLES
  });

  it('writes the most recent sample to the front of the buffer', () => {
    const trail = createBallTrail();
    trail.start();
    trail.update({ x: 1, y: 2, z: 3 });
    trail.update({ x: 4, y: 5, z: 6 });

    const positions = trail.mesh.geometry.attributes.position.array;
    expect(positions[0]).toBe(4);
    expect(positions[1]).toBe(5);
    expect(positions[2]).toBe(6);
    expect(positions[3]).toBe(1);
    expect(positions[4]).toBe(2);
    expect(positions[5]).toBe(3);
  });

  it('update() before start() (or after clear()) is a no-op', () => {
    const trail = createBallTrail();
    trail.update({ x: 9, y: 9, z: 9 });
    expect(trail.mesh.geometry.drawRange.count).toBe(0);

    trail.start();
    trail.update({ x: 1, y: 1, z: 1 });
    trail.clear();
    trail.update({ x: 9, y: 9, z: 9 });
    expect(trail.mesh.geometry.drawRange.count).toBe(0);
  });

  it('clear() zeroes the draw range immediately', () => {
    const trail = createBallTrail();
    trail.start();
    trail.update({ x: 1, y: 1, z: 1 });
    trail.clear();
    expect(trail.mesh.geometry.drawRange.count).toBe(0);
  });

  it('registers geometry and material as disposables, inert until dispose()', () => {
    const trail = createBallTrail();
    expect(trail.disposables).toHaveLength(2);
    for (const d of trail.disposables) expect(d.disposed).toBe(false);
    for (const d of trail.disposables) d.dispose();
    for (const d of trail.disposables) expect(d.disposed).toBe(true);
  });

  it('is not frustum-culled and casts/receives no shadow (budget)', () => {
    const trail = createBallTrail();
    expect(trail.mesh.frustumCulled).toBe(false);
    expect(trail.mesh.castShadow).toBe(false);
    expect(trail.mesh.receiveShadow).toBe(false);
  });
});
