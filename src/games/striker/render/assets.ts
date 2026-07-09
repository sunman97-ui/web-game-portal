import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export interface DisposableResource {
  disposed: boolean;
  dispose(): void;
}

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  disposables: DisposableResource[];
}

export async function loadModel(url: string): Promise<LoadedModel> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const gltf = await loader.loadAsync(url);

  const disposables: DisposableResource[] = [];

  gltf.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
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
      for (const mat of materials) {
        disposables.push({
          disposed: false,
          dispose() {
            mat.dispose();
            this.disposed = true;
          },
        });

        for (const key of Object.keys(mat)) {
          const val = (mat as unknown as Record<string, unknown>)[key];
          if (val instanceof THREE.Texture) {
            disposables.push({
              disposed: false,
              dispose() {
                val.dispose();
                this.disposed = true;
              },
            });
          }
        }
      }
    }
  });

  return { scene: gltf.scene, animations: gltf.animations, disposables };
}
