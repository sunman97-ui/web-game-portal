/**
 * Three.js renderer setup and rendering.
 */

import * as THREE from 'three';

/**
 * Create a WebGLRenderer for the game.
 */
export function createRenderer(container: HTMLElement): {
  renderer: THREE.WebGLRenderer;
  resize(width: number, height: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
  forceContextLoss(): void;
} {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  container.appendChild(canvas);

  // Set initial size
  const width = Math.max(1, container.clientWidth || 640);
  const height = Math.max(1, container.clientHeight || 480);
  renderer.setSize(width, height);

  return {
    renderer,
    resize(w: number, h: number) {
      renderer.setSize(w, h);
    },
    render(scene: THREE.Scene, camera: THREE.Camera) {
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
    },
    forceContextLoss() {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) {
        ext.loseContext();
      }
    },
  };
}
