/**
 * Scene graph construction for Striker.
 * Builds the 3D world with pitch, goal, figures, lights, and camera.
 */

import * as THREE from 'three';
import { CAMERA_FOV, CAMERA_POSITION, CAMERA_TARGET, PITCH_HALF_X, PITCH_HALF_Z } from '../logic/constants';
import { buildBall, buildGoal, buildPitch } from './models';

/**
 * Track disposable resources so they can be cleaned up in destroy().
 */
export interface DisposableResource {
  disposed: boolean;
  dispose(): void;
}

/**
 * Create the Three.js scene with all world elements.
 */
export function createWorld(width: number, height: number): {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pitch: THREE.Object3D;
  goal: THREE.Object3D;
  player: THREE.Object3D;
  keeper: THREE.Object3D;
  ball: THREE.Object3D;
  disposables: DisposableResource[];
} {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb); // sky blue

  // === Lighting ===
  // Hemisphere light (ambient-ish)
  const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.8);
  scene.add(hemisphereLight);

  // Directional light (sun) with soft shadows
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
  directionalLight.position.set(10, 15, 5);
  directionalLight.castShadow = true;
  directionalLight.shadow.camera.left = -PITCH_HALF_X;
  directionalLight.shadow.camera.right = PITCH_HALF_X;
  directionalLight.shadow.camera.top = PITCH_HALF_Z;
  directionalLight.shadow.camera.bottom = -5; // don't need shadow behind penalty spot
  directionalLight.shadow.mapSize.width = 2048;
  directionalLight.shadow.mapSize.height = 2048;
  scene.add(directionalLight);

  // === Models ===
  const pitch = buildPitch();
  scene.add(pitch);

  const goal = buildGoal();
  scene.add(goal);

  const player = new THREE.Object3D(); // placeholder — replaced by rigged char in index.ts
  player.position.set(0, 0, 0);
  scene.add(player);

  const keeper = new THREE.Object3D(); // placeholder — replaced by rigged char in index.ts
  keeper.position.set(0, 1, -11);
  scene.add(keeper);

  const ball = buildBall();
  scene.add(ball);

  // === Camera ===
  const camera = new THREE.PerspectiveCamera(
    CAMERA_FOV,
    width / height,
    0.1,
    1000
  );
  camera.position.set(CAMERA_POSITION.x, CAMERA_POSITION.y, CAMERA_POSITION.z);
  camera.lookAt(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);

  // === Collect disposables ===
  const disposables: DisposableResource[] = [];

  // Collect all geometries and materials from the scene for disposal
  scene.traverse((obj: THREE.Object3D) => {
    if (obj instanceof THREE.Mesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        disposables.push({
          disposed: false,
          dispose() {
            mesh.geometry.dispose();
            this.disposed = true;
          },
        });
      }
      if (mesh.material) {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) {
          disposables.push({
            disposed: false,
            dispose() {
              material.dispose();
              this.disposed = true;
            },
          });
        }
      }
    }
  });

  return {
    scene,
    camera,
    pitch,
    goal,
    player,
    keeper,
    ball,
    disposables,
  };
}

/**
 * Update camera aspect ratio for responsive rendering.
 */
export function updateCameraAspect(camera: THREE.PerspectiveCamera, width: number, height: number): void {
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
