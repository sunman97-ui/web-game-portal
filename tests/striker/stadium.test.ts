import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildStadium } from '../../src/games/striker/render/stadium';

function forwardOf(matrix: THREE.Matrix4): THREE.Vector3 {
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  matrix.decompose(pos, quat, scale);
  return new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
}

describe('stadium', () => {
  it('merges each stand into a single mesh (≤ 3 draw calls total)', () => {
    const { stands } = buildStadium();
    let meshCount = 0;
    stands.traverse((obj) => {
      if (obj instanceof THREE.Mesh) meshCount++;
    });
    expect(meshCount).toBeLessThanOrEqual(3);
  });

  it('produces a seat count within the 2,000-4,000 target range', () => {
    const { seatAnchors } = buildStadium();
    expect(seatAnchors.length).toBeGreaterThanOrEqual(2000);
    expect(seatAnchors.length).toBeLessThanOrEqual(4000);
  });

  it('bakes identity scale into every anchor', () => {
    const { seatAnchors } = buildStadium();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (const anchor of [seatAnchors[0], seatAnchors[seatAnchors.length - 1]]) {
      anchor.decompose(pos, quat, scale);
      expect(scale.x).toBeCloseTo(1);
      expect(scale.y).toBeCloseTo(1);
      expect(scale.z).toBeCloseTo(1);
    }
  });

  it('main stand: the first anchor sits behind the goal line and faces +z, toward the pitch', () => {
    const { seatAnchors } = buildStadium();
    const anchor = seatAnchors[0];
    const pos = new THREE.Vector3().setFromMatrixPosition(anchor);
    expect(pos.z).toBeLessThan(-12); // behind the goal line at z = -11
    expect(pos.y).toBeGreaterThan(0); // raised off the ground

    const forward = forwardOf(anchor);
    expect(forward.z).toBeGreaterThan(0.9); // dominant +z component
  });

  it('left stand: an anchor west of the touchline faces +x, toward the pitch', () => {
    const { seatAnchors } = buildStadium();
    const leftAnchor = seatAnchors.find((m) => forwardOf(m).x > 0.9);
    expect(leftAnchor).toBeDefined();
    const pos = new THREE.Vector3().setFromMatrixPosition(leftAnchor as THREE.Matrix4);
    expect(pos.x).toBeLessThan(-20); // west of the touchline
    expect(pos.y).toBeGreaterThan(0);
  });

  it('right stand: an anchor east of the touchline faces -x, toward the pitch', () => {
    const { seatAnchors } = buildStadium();
    const rightAnchor = seatAnchors.find((m) => forwardOf(m).x < -0.9);
    expect(rightAnchor).toBeDefined();
    const pos = new THREE.Vector3().setFromMatrixPosition(rightAnchor as THREE.Matrix4);
    expect(pos.x).toBeGreaterThan(20); // east of the touchline
    expect(pos.y).toBeGreaterThan(0);
  });
});
