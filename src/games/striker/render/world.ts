/**
 * Scene graph construction for Striker.
 * Builds the 3D world with pitch, goal, stadium, net, sky, figures, lights, and camera.
 * Manages disposal of all resources including textures and merged geometries.
 */

import * as THREE from 'three';
import { CAMERA_FOV, CAMERA_POSITION, CAMERA_TARGET, PITCH_HALF_X, PITCH_HALF_Z } from '../logic/constants';
import { buildBall, buildGoal, buildPitch, buildPitchTexture, buildNet, buildSkyDome } from './models';
import { buildStadium } from './stadium';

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
export function createWorld(width: number, height: number, maxAnisotropy = 1): {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pitch: THREE.Object3D;
  goal: THREE.Object3D;
  player: THREE.Object3D;
  keeper: THREE.Object3D;
  ball: THREE.Object3D;
  disposables: DisposableResource[];
  seatAnchors: THREE.Matrix4[];
} {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb8d0e0); // horizon colour fallback, matches sky dome + fog
  scene.fog = new THREE.Fog(0xb8d0e0, 60, 180); // hides the enlarged pitch plane's far edge

  // === Lighting ===
  // Hemisphere light (ambient-ish)
  const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.8);
  scene.add(hemisphereLight);

  // Directional light (sun) with soft shadows
  // Tightened shadow camera to pitch + stands footprint
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
  directionalLight.position.set(10, 15, 5);
  directionalLight.castShadow = true;
  directionalLight.shadow.camera.left = -PITCH_HALF_X - 5;
  directionalLight.shadow.camera.right = PITCH_HALF_X + 5;
  directionalLight.shadow.camera.top = PITCH_HALF_Z + 5;
  directionalLight.shadow.camera.bottom = -PITCH_HALF_Z - 5;
  directionalLight.shadow.mapSize.width = 2048;
  directionalLight.shadow.mapSize.height = 2048;
  scene.add(directionalLight);

  // === Build pitch with texture ===
  const pitchTexture = buildPitchTexture();
  pitchTexture.anisotropy = Math.min(8, maxAnisotropy);
  const pitch = buildPitch(pitchTexture);
  scene.add(pitch);

  // === Stadium ===
  const { stands, seatAnchors } = buildStadium();
  scene.add(stands);

  // === Goal ===
  const goal = buildGoal();
  scene.add(goal);

  // === Net ===
  const net = buildNet();
  scene.add(net);

  // === Sky ===
  const sky = buildSkyDome();
  scene.add(sky);

  // === Player and keeper placeholders ===
  const player = new THREE.Object3D(); // placeholder — replaced by rigged char in index.ts
  player.position.set(0, 0, 0);
  scene.add(player);

  const keeper = new THREE.Object3D(); // placeholder — replaced by rigged char in index.ts
  keeper.position.set(0, 1, -11);
  scene.add(keeper);

  // === Ball ===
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

  // Collect all geometries and materials from the scene for disposal (Mesh-only traverse)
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

  // Explicit disposal for resources the generic Mesh-only traverse misses:
  // 1. Pitch CanvasTexture
  disposables.push({
    disposed: false,
    dispose() {
      pitchTexture.dispose();
      this.disposed = true;
    },
  });

  // 2. Net LineSegments (not caught by Mesh-only traverse)
  const netGeometry = (net as THREE.LineSegments).geometry as THREE.BufferGeometry;
  const netMaterial = (net as THREE.LineSegments).material as THREE.LineBasicMaterial;
  disposables.push({
    disposed: false,
    dispose() {
      netGeometry.dispose();
      this.disposed = true;
    },
  });
  disposables.push({
    disposed: false,
    dispose() {
      netMaterial.dispose();
      this.disposed = true;
    },
  });

  // 3. Stadium merged geometries and materials (explicit to avoid double-dispose edge cases)
  stands.traverse((obj: THREE.Object3D) => {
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

  // 4. Sky geometry and material (explicit)
  const skyGeometry = (sky as THREE.Mesh).geometry as THREE.BufferGeometry;
  const skyMaterial = (sky as THREE.Mesh).material as THREE.MeshBasicMaterial;
  disposables.push({
    disposed: false,
    dispose() {
      skyGeometry.dispose();
      this.disposed = true;
    },
  });
  disposables.push({
    disposed: false,
    dispose() {
      skyMaterial.dispose();
      this.disposed = true;
    },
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
    seatAnchors,
  };
}

/**
 * Update camera aspect ratio for responsive rendering.
 */
export function updateCameraAspect(camera: THREE.PerspectiveCamera, width: number, height: number): void {
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
