/**
 * Stadium builder for Striker: one main stand behind the goal + two side stands.
 * Each stand is a stepped set of 8 tiers, merged into a single geometry (draw calls ≤ 3 total).
 *
 * Seat anchors (M4 consumption): create `new THREE.InstancedMesh(seatGeometry, seatMaterial, seatAnchors.length)`
 * and call `mesh.setMatrixAt(i, seatAnchors[i])` for each anchor. Anchors carry identity scale — no scale is
 * baked in, so the seat geometry's own size controls how it renders. Each anchor's local +Z axis (transform
 * `(0, 0, 1)` by the matrix's rotation component) points toward the pitch centre; orient the instanced seat
 * geometry so its "facing" direction is +Z before instancing.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const STEP_COUNT = 8;
const STEP_RISE = 0.6; // metres of height per step
const SEAT_SPACING = 0.55; // metres, both across a row and between the two tread rows

const MAIN_STAND_WIDTH = 30; // x-extent
const MAIN_STAND_TREAD = 1.2; // z-depth per step
const MAIN_STAND_FRONT_Z = -13; // front face of step 0 (0.5 m behind the net's back edge at -12.5)

const SIDE_STAND_LENGTH = 26; // z-extent
const SIDE_STAND_TREAD = 1.2; // depth per step in the rise direction
const SIDE_STAND_FRONT_X = 22; // front face of step 0
const SIDE_STAND_CENTER_Z = -13;

const STAND_COLOR = 0x8a8a92; // concrete grey

/**
 * Build the stadium stands and their seat anchor array.
 */
export function buildStadium(): {
  stands: THREE.Object3D;
  seatAnchors: THREE.Matrix4[];
} {
  const group = new THREE.Object3D();
  const seatAnchors: THREE.Matrix4[] = [];
  const material = new THREE.MeshLambertMaterial({ color: STAND_COLOR });

  // === Main stand (behind the goal; rises in -z) ===
  const mainGeometries: THREE.BufferGeometry[] = [];
  const mainQuat = new THREE.Quaternion(); // identity: local +Z stays +Z, toward the pitch
  const mainSeatsPerRow = Math.floor(MAIN_STAND_WIDTH / SEAT_SPACING);

  for (let i = 0; i < STEP_COUNT; i++) {
    const stepHeight = STEP_RISE * (i + 1);
    const frontZ = MAIN_STAND_FRONT_Z - MAIN_STAND_TREAD * i;
    const centerZ = frontZ - MAIN_STAND_TREAD / 2;
    const centerY = stepHeight / 2;

    const geom = new THREE.BoxGeometry(MAIN_STAND_WIDTH, stepHeight, MAIN_STAND_TREAD);
    geom.translate(0, centerY, centerZ);
    mainGeometries.push(geom);

    const topY = stepHeight;
    for (const rowOffset of [0.325, 0.875]) {
      const rowZ = frontZ - rowOffset;
      for (let col = 0; col < mainSeatsPerRow; col++) {
        const seatX = (col - (mainSeatsPerRow - 1) / 2) * SEAT_SPACING;
        const matrix = new THREE.Matrix4();
        matrix.compose(new THREE.Vector3(seatX, topY, rowZ), mainQuat, new THREE.Vector3(1, 1, 1));
        seatAnchors.push(matrix);
      }
    }
  }

  const mainMesh = new THREE.Mesh(mergeGeometries(mainGeometries), material);
  mainMesh.castShadow = false;
  group.add(mainMesh);

  // === Side stands (rise away from the pitch, along ±x) ===
  const sideSeatsPerRow = Math.floor(SIDE_STAND_LENGTH / SEAT_SPACING);

  for (const side of [-1, 1] as const) {
    const sideGeometries: THREE.BufferGeometry[] = [];
    const sideQuat = new THREE.Quaternion();
    // left stand (-x): +Z -> +x (toward pitch); right stand (+x): +Z -> -x (toward pitch)
    sideQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), side < 0 ? Math.PI / 2 : -Math.PI / 2);

    for (let i = 0; i < STEP_COUNT; i++) {
      const stepHeight = STEP_RISE * (i + 1);
      const frontX = side * (SIDE_STAND_FRONT_X + SIDE_STAND_TREAD * i);
      const centerX = frontX + side * (SIDE_STAND_TREAD / 2);
      const centerY = stepHeight / 2;

      const geom = new THREE.BoxGeometry(SIDE_STAND_TREAD, stepHeight, SIDE_STAND_LENGTH);
      geom.translate(centerX, centerY, SIDE_STAND_CENTER_Z);
      sideGeometries.push(geom);

      const topY = stepHeight;
      for (const rowOffset of [0.325, 0.875]) {
        const rowX = frontX + side * rowOffset;
        for (let col = 0; col < sideSeatsPerRow; col++) {
          const seatZ = SIDE_STAND_CENTER_Z + (col - (sideSeatsPerRow - 1) / 2) * SEAT_SPACING;
          const matrix = new THREE.Matrix4();
          matrix.compose(new THREE.Vector3(rowX, topY, seatZ), sideQuat, new THREE.Vector3(1, 1, 1));
          seatAnchors.push(matrix);
        }
      }
    }

    const sideMesh = new THREE.Mesh(mergeGeometries(sideGeometries), material);
    sideMesh.castShadow = false;
    group.add(sideMesh);
  }

  return { stands: group, seatAnchors };
}
