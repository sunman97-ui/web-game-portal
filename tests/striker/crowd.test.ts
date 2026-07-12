import { describe, expect, it } from 'vitest';
import { createCrowd } from '../../src/games/striker/render/crowd';
import { buildStadium } from '../../src/games/striker/render/stadium';

describe('crowd', () => {
  it('instances exactly one figure per seat anchor', () => {
    const { seatAnchors } = buildStadium();
    const crowd = createCrowd(seatAnchors);
    expect(crowd.mesh.count).toBe(seatAnchors.length);
  });

  it('merges the figure into a single low-poly geometry (< 50 triangles)', () => {
    const crowd = createCrowd(buildStadium().seatAnchors);
    const geometry = crowd.mesh.geometry;
    const triangleCount = geometry.index
      ? geometry.index.count / 3
      : geometry.attributes.position.count / 3;
    expect(triangleCount).toBeLessThan(50);
  });

  it('assigns a per-instance colour', () => {
    const crowd = createCrowd(buildStadium().seatAnchors);
    expect(crowd.mesh.instanceColor).not.toBeNull();
    // needsUpdate is a write-only setter (no getter) in three.js — version incrementing is the
    // observable proof that `needsUpdate = true` actually ran.
    expect(crowd.mesh.instanceColor?.version).toBeGreaterThan(0);
  });

  it('disables shadows and raycasting for the crowd mesh (budget)', () => {
    const crowd = createCrowd(buildStadium().seatAnchors);
    expect(crowd.mesh.castShadow).toBe(false);
    expect(crowd.mesh.receiveShadow).toBe(false);
    expect(() => crowd.mesh.raycast({} as never, [])).not.toThrow();
  });

  it('computes a bounding sphere covering the seat anchors at setup', () => {
    const crowd = createCrowd(buildStadium().seatAnchors);
    expect(crowd.mesh.boundingSphere).not.toBeNull();
    expect(crowd.mesh.boundingSphere?.radius).toBeGreaterThan(10);
  });

  it('reaction amplitude starts flat, spikes on goal, and decays back to 1', () => {
    const crowd = createCrowd(buildStadium().seatAnchors);
    expect(crowd.getReactionAmplitude()).toBe(1);

    crowd.triggerGoalReaction();
    crowd.update(0.01);
    expect(crowd.getReactionAmplitude()).toBeGreaterThan(2.9);

    // Advance well past the 2s reaction window.
    for (let i = 0; i < 250; i++) crowd.update(0.01);
    expect(crowd.getReactionAmplitude()).toBe(1);
  });

  it('registers exactly the geometry, material, and mesh as disposables, all inert until dispose()', () => {
    const crowd = createCrowd(buildStadium().seatAnchors);
    expect(crowd.disposables).toHaveLength(3);
    for (const d of crowd.disposables) expect(d.disposed).toBe(false);
    for (const d of crowd.disposables) d.dispose();
    for (const d of crowd.disposables) expect(d.disposed).toBe(true);
  });
});
