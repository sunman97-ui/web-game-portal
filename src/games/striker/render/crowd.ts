/**
 * Crowd renderer for Striker: a single THREE.InstancedMesh of seated stadium figures.
 * Consumes seat anchors from render/stadium.ts (world-space, identity scale, local +Z faces
 * the pitch) — see the M4 consumption contract documented at the top of stadium.ts.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DisposableResource } from './world';

const FIGURE_WIDTH = 0.45; // metres
const FIGURE_HEIGHT = 0.9; // metres, seated
const TORSO_HEIGHT = FIGURE_HEIGHT * 0.65;
const TORSO_DEPTH = FIGURE_WIDTH * 0.7;
const HEAD_RADIUS = FIGURE_WIDTH * 0.32;
const NECK_GAP = FIGURE_HEIGHT * 0.05;

// Desaturated palette (greys, dull blues/reds/browns) — reads as texture, not noise.
const PALETTE: THREE.Color[] = [
  new THREE.Color(0x5b6472), // slate grey
  new THREE.Color(0x707070), // mid grey
  new THREE.Color(0x3a3a3a), // charcoal
  new THREE.Color(0x8a3b3b), // dull red
  new THREE.Color(0x3b4f6b), // dull blue
  new THREE.Color(0x6b5a3b), // brown
  new THREE.Color(0x45524a), // dull green-grey
  new THREE.Color(0x9c8f7a), // tan
];

const SWAY_AMPLITUDE = 0.03; // metres (~3 cm)
const SWAY_FREQUENCY = 1.6; // radians/sec scalar inside the sine

const REACTION_PEAK = 5; // amplitude multiplier at the spike
const REACTION_DURATION_SEC = 2;

export interface Crowd {
  mesh: THREE.InstancedMesh;
  disposables: DisposableResource[];
  update(deltaSeconds: number): void;
  triggerGoalReaction(): void;
  /** Test-only introspection of the current sway amplitude multiplier. */
  getReactionAmplitude(): number;
}

/**
 * Torso box + head icosahedron, merged into one BufferGeometry (12 + 20 = 32 triangles).
 * Origin sits at the seat/tread surface (y=0); geometry extends upward from there. No rotation
 * needed — both primitives are symmetric about the Z axis, so the merged figure already "faces"
 * +Z the same as every other direction, matching the anchor's forward convention.
 */
function buildFigureGeometry(): THREE.BufferGeometry {
  // IcosahedronGeometry is non-indexed; mergeGeometries requires every input to match on
  // indexed-ness (silently returns null otherwise) — convert the box to match.
  const torso = new THREE.BoxGeometry(FIGURE_WIDTH, TORSO_HEIGHT, TORSO_DEPTH).toNonIndexed();
  torso.translate(0, TORSO_HEIGHT / 2 + NECK_GAP, 0);

  const head = new THREE.IcosahedronGeometry(HEAD_RADIUS, 0);
  head.translate(0, TORSO_HEIGHT + NECK_GAP + HEAD_RADIUS, 0);

  const merged = mergeGeometries([torso, head]);
  torso.dispose();
  head.dispose();
  if (!merged) {
    throw new Error('striker: crowd figure geometry merge failed (mismatched attributes)');
  }
  return merged;
}

/**
 * Build the crowd InstancedMesh from seat anchors already computed by buildStadium() (M3).
 * Matrices and colours are written once at setup and never touched again.
 */
export function createCrowd(seatAnchors: THREE.Matrix4[]): Crowd {
  const geometry = buildFigureGeometry();
  const material = new THREE.MeshLambertMaterial();

  const uTime = { value: 0 };
  const uAmplitude = { value: 1 };

  // onBeforeCompile patches the stock material's vertex shader — no custom ShaderMaterial, so
  // disposal stays the normal material.dispose() path. uTime/uAmplitude are held by reference
  // here so update() can mutate .value every frame without triggering a recompile.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uAmplitude = uAmplitude;
    shader.vertexShader = `uniform float uTime;\nuniform float uAmplitude;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float swayPhase = float(gl_InstanceID) * 12.9898;
      transformed.x += sin(uTime * ${SWAY_FREQUENCY.toFixed(3)} + swayPhase) * ${SWAY_AMPLITUDE.toFixed(3)} * uAmplitude;`
    );
  };

  const mesh = new THREE.InstancedMesh(geometry, material, seatAnchors.length);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.raycast = () => {}; // no picking on 2,368 instances — defensive, nothing raycasts today

  for (let i = 0; i < seatAnchors.length; i++) {
    mesh.setMatrixAt(i, seatAnchors[i]);
    mesh.setColorAt(i, PALETTE[Math.floor(Math.random() * PALETTE.length)]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }

  // Explicit bounding sphere covering every instance (InstancedMesh.computeBoundingSphere unions
  // per-instance transformed spheres in this three.js version — see the M4 checkpoint report /
  // sharp-edges write-back for why this, rather than frustumCulled = false, is the fix here).
  mesh.computeBoundingSphere();

  let reactionElapsed: number | null = null;

  function update(deltaSeconds: number): void {
    uTime.value += deltaSeconds;

    if (reactionElapsed !== null) {
      reactionElapsed += deltaSeconds;
      if (reactionElapsed >= REACTION_DURATION_SEC) {
        reactionElapsed = null;
        uAmplitude.value = 1;
      } else {
        const t = reactionElapsed / REACTION_DURATION_SEC;
        const decay = (1 - t) * (1 - t); // quadratic ease-out
        uAmplitude.value = 1 + (REACTION_PEAK - 1) * decay;
      }
    }
  }

  function triggerGoalReaction(): void {
    reactionElapsed = 0;
  }

  function getReactionAmplitude(): number {
    return uAmplitude.value;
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
    {
      // Frees instanceMatrix/instanceColor GPU-side buffers — not covered by the generic
      // Mesh-only traverse in world.ts/index.ts, which only ever calls geometry/material dispose.
      disposed: false,
      dispose() {
        mesh.dispose();
        this.disposed = true;
      },
    },
  ];

  return { mesh, disposables, update, triggerGoalReaction, getReactionAmplitude };
}
