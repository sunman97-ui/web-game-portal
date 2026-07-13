/**
 * Pooled ball trail for Striker: a short THREE.Line following the ball during flight only.
 * Pre-allocated buffer — no per-frame allocation. Own module, own disposables, mirrors
 * render/crowd.ts's self-contained shape.
 */

import * as THREE from 'three';
import type { DisposableResource } from './world';

const MAX_SAMPLES = 10;

export interface BallTrail {
  mesh: THREE.Line;
  disposables: DisposableResource[];
  /** Call once at launch — resets the trail to empty and marks it active. */
  start(): void;
  /** Call every frame during flight — inactive calls (before start()/after clear()) are a no-op. */
  update(position: { x: number; y: number; z: number }): void;
  /** Call on outcome/reset — hides the trail immediately. */
  clear(): void;
}

export function createBallTrail(): BallTrail {
  const positions = new Float32Array(MAX_SAMPLES * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setDrawRange(0, 0);

  const material = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
  const mesh = new THREE.Line(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // The trail moves fast and unpredictably across the whole pitch every shot — unlike the crowd
  // (static, bounded once), a stale bounding sphere here risks a visible pop mid-flight, and
  // recomputing one every frame for a <=10-vertex line isn't worth the code.
  mesh.frustumCulled = false;

  const positionAttr = geometry.attributes.position as THREE.BufferAttribute;
  let sampleCount = 0;
  let active = false;

  function start(): void {
    active = true;
    sampleCount = 0;
    geometry.setDrawRange(0, 0);
  }

  function update(position: { x: number; y: number; z: number }): void {
    if (!active) return;

    const count = Math.min(sampleCount + 1, MAX_SAMPLES);
    for (let i = count - 1; i > 0; i--) {
      positions[i * 3] = positions[(i - 1) * 3];
      positions[i * 3 + 1] = positions[(i - 1) * 3 + 1];
      positions[i * 3 + 2] = positions[(i - 1) * 3 + 2];
    }
    positions[0] = position.x;
    positions[1] = position.y;
    positions[2] = position.z;

    sampleCount = count;
    geometry.setDrawRange(0, sampleCount);
    positionAttr.needsUpdate = true;
  }

  function clear(): void {
    active = false;
    sampleCount = 0;
    geometry.setDrawRange(0, 0);
  }

  const disposables: DisposableResource[] = [
    {
      disposed: false,
      dispose() {
        geometry.dispose();
        this.disposed = true;
      },
    },
    {
      disposed: false,
      dispose() {
        material.dispose();
        this.disposed = true;
      },
    },
  ];

  return { mesh, disposables, start, update, clear };
}
