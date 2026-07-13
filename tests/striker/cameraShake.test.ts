import { describe, expect, it, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { createCameraShake } from '../../src/games/striker/render/cameraShake';
import { CAMERA_FOV, CAMERA_POSITION, CAMERA_TARGET } from '../../src/games/striker/logic/constants';

function makeCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 16 / 9, 0.1, 1000);
  camera.position.set(CAMERA_POSITION.x, CAMERA_POSITION.y, CAMERA_POSITION.z);
  camera.lookAt(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
  return camera;
}

describe('cameraShake', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('never touches the camera before trigger()', () => {
    const shake = createCameraShake();
    const camera = makeCamera();
    const baseQuat = camera.quaternion.clone();

    shake.update(0.016, camera);

    expect(camera.position.x).toBe(CAMERA_POSITION.x);
    expect(camera.position.y).toBe(CAMERA_POSITION.y);
    expect(camera.position.z).toBe(CAMERA_POSITION.z);
    expect(camera.quaternion.equals(baseQuat)).toBe(true);
  });

  it('deviates from the base pose while shaking, then restores exactly with no drift', () => {
    const shake = createCameraShake();
    const camera = makeCamera();

    shake.trigger();
    shake.update(0.05, camera);
    const duringX = camera.position.x;
    const duringY = camera.position.y;

    // At least one axis should have moved off the base pose during the window.
    expect(duringX !== CAMERA_POSITION.x || duringY !== CAMERA_POSITION.y).toBe(true);
    expect(camera.position.z).toBe(CAMERA_POSITION.z); // shake never touches z

    // Drive well past the 150ms window — must land exactly back at the constant base pose.
    shake.update(1, camera);
    expect(camera.position.x).toBe(CAMERA_POSITION.x);
    expect(camera.position.y).toBe(CAMERA_POSITION.y);
    expect(camera.position.z).toBe(CAMERA_POSITION.z);

    // A further update() with no new trigger() must stay put (no re-arming, no drift).
    shake.update(0.05, camera);
    expect(camera.position.x).toBe(CAMERA_POSITION.x);
    expect(camera.position.y).toBe(CAMERA_POSITION.y);
  });

  it('a second trigger() mid-shake restarts cleanly without compounding the offset', () => {
    const shake = createCameraShake();
    const camera = makeCamera();

    shake.trigger();
    shake.update(0.05, camera);
    shake.trigger(); // re-trigger mid-window
    shake.update(1, camera); // past duration from the second trigger

    expect(camera.position.x).toBe(CAMERA_POSITION.x);
    expect(camera.position.y).toBe(CAMERA_POSITION.y);
    expect(camera.position.z).toBe(CAMERA_POSITION.z);
  });

  it('prefers-reduced-motion makes trigger() a confirmed no-op', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));

    const shake = createCameraShake();
    const camera = makeCamera();

    shake.trigger();
    shake.update(0.05, camera);

    expect(camera.position.x).toBe(CAMERA_POSITION.x);
    expect(camera.position.y).toBe(CAMERA_POSITION.y);
    expect(camera.position.z).toBe(CAMERA_POSITION.z);
  });
});
