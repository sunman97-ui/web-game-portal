/**
 * Camera shake for Striker: a brief additive offset around the camera's constant base pose,
 * triggered on goals. Recomputed fresh from CAMERA_POSITION/CAMERA_TARGET every tick (never
 * integrated), so it cannot drift. Respects prefers-reduced-motion.
 */

import * as THREE from 'three';
import { CAMERA_POSITION, CAMERA_TARGET } from '../logic/constants';

const SHAKE_DURATION_SEC = 0.15;
const SHAKE_AMPLITUDE = 0.03; // metres

export interface CameraShake {
  /** Call on a goal. No-ops entirely if prefers-reduced-motion is set. */
  trigger(): void;
  /** Call every frame — a no-op (and zero camera writes) when not shaking. */
  update(deltaSeconds: number, camera: THREE.PerspectiveCamera): void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function createCameraShake(): CameraShake {
  let elapsed: number | null = null;

  function trigger(): void {
    if (prefersReducedMotion()) return;
    elapsed = 0;
  }

  function update(deltaSeconds: number, camera: THREE.PerspectiveCamera): void {
    if (elapsed === null) return;

    elapsed += deltaSeconds;
    if (elapsed >= SHAKE_DURATION_SEC) {
      elapsed = null;
      camera.position.set(CAMERA_POSITION.x, CAMERA_POSITION.y, CAMERA_POSITION.z);
      camera.lookAt(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
      return;
    }

    const decay = 1 - elapsed / SHAKE_DURATION_SEC;
    const offsetX = (Math.random() * 2 - 1) * SHAKE_AMPLITUDE * decay;
    const offsetY = (Math.random() * 2 - 1) * SHAKE_AMPLITUDE * decay;
    camera.position.set(CAMERA_POSITION.x + offsetX, CAMERA_POSITION.y + offsetY, CAMERA_POSITION.z);
    camera.lookAt(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
  }

  return { trigger, update };
}
