import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildNet } from '../../src/games/striker/render/models';
import { PENALTY_DISTANCE } from '../../src/games/striker/logic/constants';

describe('net ripple', () => {
  it('leaves the net at rest until triggered', () => {
    const { net, update } = buildNet();
    const position = (net as THREE.LineSegments).geometry.attributes.position as THREE.BufferAttribute;
    const restSnapshot = Array.from(position.array);

    // update() with no prior trigger() must never touch the buffer.
    update(0.1);
    update(1);

    expect(Array.from(position.array)).toEqual(restSnapshot);
  });

  it('displaces a vertex near the trigger point more than one far away, then restores exactly', () => {
    const { net, trigger, update } = buildNet();
    const geometry = (net as THREE.LineSegments).geometry;
    const position = geometry.attributes.position as THREE.BufferAttribute;
    const restZ = Float32Array.from(position.array as Float32Array);

    // A vertex at the centre of the goal mouth (x=0, y mid-height) sits on the front layer —
    // trigger the ripple right there.
    trigger(0, 1.2);
    update(0.1);

    let nearDelta = 0;
    let farDelta = 0;
    for (let i = 0; i < restZ.length; i += 3) {
      const x = restZ[i];
      const y = restZ[i + 1];
      const dz = Math.abs(position.array[i + 2] - restZ[i + 2]);
      const distFromTrigger = Math.hypot(x - 0, y - 1.2);
      if (distFromTrigger < 0.5) nearDelta = Math.max(nearDelta, dz);
      if (distFromTrigger > 3) farDelta = Math.max(farDelta, dz);
    }

    expect(nearDelta).toBeGreaterThan(0);
    expect(nearDelta).toBeGreaterThan(farDelta);

    // Drive well past the ripple's duration (0.5s) — must land exactly back at rest.
    for (let i = 0; i < 20; i++) update(0.1);
    expect(Array.from(position.array)).toEqual(Array.from(restZ));
  });

  it('places net vertices behind the goal line', () => {
    const { net } = buildNet();
    const position = (net as THREE.LineSegments).geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      expect(position.getZ(i)).toBeLessThanOrEqual(-PENALTY_DISTANCE);
    }
  });
});
