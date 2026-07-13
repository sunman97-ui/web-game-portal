/**
 * Procedural model builders for Striker.
 * Pitch uses a runtime-generated CanvasTexture; other models are Three.js primitives.
 */

import * as THREE from 'three';
import { BALL_RADIUS, GOAL_HEIGHT, GOAL_WIDTH, PENALTY_DISTANCE, POST_RADIUS } from '../logic/constants';

/**
 * Visual pitch plane dimensions — larger than the physics pitch (PLAN §4.3c) so the
 * ground extends under the stands. Visual-only; physics colliders are unaffected.
 */
export const VISUAL_W = 80; // x-extent, world units (metres)
export const VISUAL_D = 60; // z-extent
export const VISUAL_Z_NEAR = 10; // near (camera-side) edge of the plane, in world z
export const VISUAL_Z_FAR = VISUAL_Z_NEAR - VISUAL_D; // far edge, -50

export const PITCH_TEXTURE_SIZE = 1024;

/**
 * Map a world x coordinate to a pixel column on the pitch CanvasTexture.
 */
export function xToCanvas(x: number, size: number = PITCH_TEXTURE_SIZE): number {
  return (size * (x + VISUAL_W / 2)) / VISUAL_W;
}

/**
 * Map a world z coordinate to a pixel row on the pitch CanvasTexture.
 * Canvas row 0 (top) is the far edge (z = VISUAL_Z_FAR); canvas row `size` (bottom) is the near edge (z = VISUAL_Z_NEAR).
 * Verified against PlaneGeometry's UV generation (v = 1 - iy/gridY) combined with Texture's default flipY = true.
 */
export function zToCanvas(z: number, size: number = PITCH_TEXTURE_SIZE): number {
  return (size * (z - VISUAL_Z_FAR)) / VISUAL_D;
}

/**
 * Build a CanvasTexture for the pitch with green base, mowing stripes, and world-mapped white markings.
 * Texture ≤ 1024²; settings: SRGBColorSpace, mipmaps on, trilinear, anisotropy up to 8.
 * Falls back to solid color if canvas context is unavailable (e.g., in tests).
 */
export function buildPitchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const size = PITCH_TEXTURE_SIZE;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // If canvas context is unavailable (e.g., in test environment), create a solid-color texture
  if (!ctx) {
    const fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.width = 2;
    fallbackCanvas.height = 2;
    const fallbackCtx = fallbackCanvas.getContext('2d');
    if (fallbackCtx) {
      fallbackCtx.fillStyle = '#2d8a3d';
      fallbackCtx.fillRect(0, 0, 2, 2);
    }
    const texture = new THREE.CanvasTexture(fallbackCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  const mX = size / VISUAL_W; // px per metre in x
  const mZ = size / VISUAL_D; // px per metre in z

  // Base green + mowing stripes: 16 bands of 3.75 m each, spanning the full 60 m depth
  const bandCount = 16;
  const bandHeightPx = size / bandCount;
  for (let b = 0; b < bandCount; b++) {
    ctx.fillStyle = b % 2 === 0 ? '#2d8a3d' : '#256e33';
    ctx.fillRect(0, b * bandHeightPx, size, bandHeightPx);
  }

  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 0.12 * mZ;

  // Goal line: z = -11, x from -20 to +20
  ctx.beginPath();
  ctx.moveTo(xToCanvas(-20), zToCanvas(-PENALTY_DISTANCE));
  ctx.lineTo(xToCanvas(20), zToCanvas(-PENALTY_DISTANCE));
  ctx.stroke();

  // Touchlines: x = ±20, from the goal line (z=-11) to the near edge (z=+10)
  for (const x of [-20, 20]) {
    ctx.beginPath();
    ctx.moveTo(xToCanvas(x), zToCanvas(-PENALTY_DISTANCE));
    ctx.lineTo(xToCanvas(x), zToCanvas(10));
    ctx.stroke();
  }

  // Penalty area: regulation ±20.16 clamped to ±19.85 (inside the touchlines), z -11 to +5.5
  ctx.strokeRect(
    xToCanvas(-19.85),
    zToCanvas(-PENALTY_DISTANCE),
    xToCanvas(19.85) - xToCanvas(-19.85),
    zToCanvas(5.5) - zToCanvas(-PENALTY_DISTANCE)
  );

  // Goal area: ±9.16, z -11 to -5.5
  ctx.strokeRect(
    xToCanvas(-9.16),
    zToCanvas(-PENALTY_DISTANCE),
    xToCanvas(9.16) - xToCanvas(-9.16),
    zToCanvas(-5.5) - zToCanvas(-PENALTY_DISTANCE)
  );

  // Penalty spot: 11 m from the goal line, i.e. z = 0
  ctx.beginPath();
  ctx.ellipse(xToCanvas(0), zToCanvas(0), 0.15 * mX, 0.15 * mZ, 0, 0, Math.PI * 2);
  ctx.fill();

  // Penalty arc: radius 9.15 m centred on the spot, only the portion outside the box (z > 5.5).
  // ctx.ellipse's angle parameter is the standard parametric angle (x=r*cos, z=r*sin from centre),
  // so the z > 5.5 condition on the world circle translates directly to an angle range here.
  const arcStartAngle = Math.asin(5.5 / 9.15);
  const arcEndAngle = Math.PI - arcStartAngle;
  ctx.beginPath();
  ctx.ellipse(xToCanvas(0), zToCanvas(0), 9.15 * mX, 9.15 * mZ, 0, arcStartAngle, arcEndAngle);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // anisotropy is set by the caller to Math.min(8, renderer.capabilities.getMaxAnisotropy())
  return texture;
}

/**
 * Build the pitch plane using the CanvasTexture. Spans world x [-40, 40], z [+10, -50].
 */
export function buildPitch(texture: THREE.CanvasTexture): THREE.Object3D {
  const pitchGeometry = new THREE.PlaneGeometry(VISUAL_W, VISUAL_D);
  const pitchMaterial = new THREE.MeshLambertMaterial({ map: texture });
  const pitch = new THREE.Mesh(pitchGeometry, pitchMaterial);
  pitch.rotateX(-Math.PI / 2); // rotate to lie flat
  pitch.position.z = VISUAL_Z_NEAR - VISUAL_D / 2; // -20, centres the plane over [+10, -50]
  pitch.receiveShadow = true;
  return pitch;
}

/**
 * Build the goal frame (white cylinders for posts and crossbar).
 */
export function buildGoal(): THREE.Object3D {
  const group = new THREE.Object3D();
  const frameMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });

  // Left post
  const postGeometry = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HEIGHT, 16);
  const leftPost = new THREE.Mesh(postGeometry, frameMaterial);
  leftPost.position.set(-GOAL_WIDTH / 2, GOAL_HEIGHT / 2, -PENALTY_DISTANCE);
  group.add(leftPost);

  // Right post
  const rightPost = new THREE.Mesh(postGeometry, frameMaterial);
  rightPost.position.set(GOAL_WIDTH / 2, GOAL_HEIGHT / 2, -PENALTY_DISTANCE);
  group.add(rightPost);

  // Crossbar (horizontal cylinder)
  const crossbarGeometry = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_WIDTH, 16);
  const crossbar = new THREE.Mesh(crossbarGeometry, frameMaterial);
  crossbar.rotateZ(Math.PI / 2); // rotate to horizontal
  crossbar.position.set(0, GOAL_HEIGHT, -PENALTY_DISTANCE);
  group.add(crossbar);

  return group;
}

/**
 * Build a procedural ball (icosahedron).
 */
export function buildBall(): THREE.Object3D {
  const ballGeometry = new THREE.IcosahedronGeometry(BALL_RADIUS, 4);
  const ballMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const ball = new THREE.Mesh(ballGeometry, ballMaterial);
  ball.position.set(0, BALL_RADIUS, 0); // start on ground
  return ball;
}

const NET_RIPPLE_DURATION_SEC = 0.5;
const NET_RIPPLE_DEPTH = 0.13; // metres of max inward (further from pitch) displacement
const NET_RIPPLE_CYCLES = 3; // damped-sine oscillations over the ripple's lifetime
const NET_RIPPLE_FALLOFF = 2.5; // larger = displacement stays localized closer to the trigger point

export interface NetRipple {
  net: THREE.Object3D;
  /** Trigger a ripple centred on a world (x, y) point — e.g. the ball's position on a goal. */
  trigger(worldX: number, worldY: number): void;
  /** Advance the ripple; cheap no-op when not rippling. */
  update(deltaSeconds: number): void;
}

/**
 * Build a goal net using LineSegments with addressable vertices.
 * Static cloth-look grid mesh attached behind the goal frame, with a vertex-displacement ripple
 * hook (M5) triggered on goals.
 * castShadow = false.
 */
export function buildNet(): NetRipple {
  const netWidth = GOAL_WIDTH;
  const netHeight = GOAL_HEIGHT;
  const netDepth = 1.5; // depth behind the goal

  // Create a grid of vertices (denser than the original 10x8 for a better weave look — M5/P1)
  const gridX = 14; // columns
  const gridY = 10; // rows
  const gridZ = 3; // depth divisions

  const vertices: number[] = [];
  const indices: number[] = [];

  // Generate vertices
  for (let z = 0; z <= gridZ; z++) {
    for (let y = 0; y <= gridY; y++) {
      for (let x = 0; x <= gridX; x++) {
        vertices.push(
          (x / gridX - 0.5) * netWidth,
          (y / gridY) * netHeight,
          -PENALTY_DISTANCE - (z / gridZ) * netDepth
        );
      }
    }
  }

  // Create edges (horizontal and vertical lines)
  // Horizontal lines
  for (let z = 0; z <= gridZ; z++) {
    for (let y = 0; y <= gridY; y++) {
      for (let x = 0; x < gridX; x++) {
        const v0 = z * (gridY + 1) * (gridX + 1) + y * (gridX + 1) + x;
        const v1 = v0 + 1;
        indices.push(v0, v1);
      }
    }
  }

  // Vertical lines (x-direction)
  for (let z = 0; z <= gridZ; z++) {
    for (let x = 0; x <= gridX; x++) {
      for (let y = 0; y < gridY; y++) {
        const v0 = z * (gridY + 1) * (gridX + 1) + y * (gridX + 1) + x;
        const v1 = v0 + (gridX + 1);
        indices.push(v0, v1);
      }
    }
  }

  // Depth lines (z-direction)
  for (let y = 0; y <= gridY; y++) {
    for (let x = 0; x <= gridX; x++) {
      for (let z = 0; z < gridZ; z++) {
        const v0 = z * (gridY + 1) * (gridX + 1) + y * (gridX + 1) + x;
        const v1 = v0 + (gridY + 1) * (gridX + 1);
        indices.push(v0, v1);
      }
    }
  }

  const positions = new Float32Array(vertices);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));

  const material = new THREE.LineBasicMaterial({ color: 0xffffff, linewidth: 1, transparent: true, opacity: 0.55 });
  const net = new THREE.LineSegments(geometry, material);
  net.castShadow = false;

  // Rest-state snapshot to displace from and restore to; positions is mutated in place by update().
  const restPositions = positions.slice();
  const positionAttr = geometry.attributes.position as THREE.BufferAttribute;

  let rippleOrigin: { x: number; y: number } | null = null;
  let rippleElapsed = 0;

  function trigger(worldX: number, worldY: number): void {
    rippleOrigin = { x: worldX, y: worldY };
    rippleElapsed = 0;
  }

  function update(deltaSeconds: number): void {
    if (!rippleOrigin) return;

    rippleElapsed += deltaSeconds;
    if (rippleElapsed >= NET_RIPPLE_DURATION_SEC) {
      positions.set(restPositions);
      positionAttr.needsUpdate = true;
      rippleOrigin = null;
      return;
    }

    const t = rippleElapsed / NET_RIPPLE_DURATION_SEC;
    const damped = Math.sin(t * Math.PI * NET_RIPPLE_CYCLES) * (1 - t);
    for (let i = 0; i < restPositions.length; i += 3) {
      const rx = restPositions[i];
      const ry = restPositions[i + 1];
      const rz = restPositions[i + 2];
      const dx = rx - rippleOrigin.x;
      const dy = ry - rippleOrigin.y;
      const falloff = Math.exp(-(dx * dx + dy * dy) * NET_RIPPLE_FALLOFF);
      positions[i + 2] = rz - NET_RIPPLE_DEPTH * damped * falloff;
    }
    positionAttr.needsUpdate = true;
  }

  return { net, trigger, update };
}

/**
 * Build a sky dome with vertical gradient (inverted sphere, BackSide).
 * Radius ~200 to enclose scene but stay well inside far plane (1000).
 * Below the horizon (y < 0) the colour is clamped flat to avoid darkening under the ground plane.
 */
export function buildSkyDome(): THREE.Object3D {
  const radius = 200;
  const geometry = new THREE.SphereGeometry(radius, 32, 32);

  const horizon = new THREE.Color(0xb8d0e0);
  const zenith = new THREE.Color(0x4a7fc0);

  const colors: number[] = [];
  const color = new THREE.Color();

  const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < positionAttr.count; i++) {
    const y = positionAttr.getY(i);
    if (y < 0) {
      color.copy(horizon);
    } else {
      const t = Math.min(1, y / radius); // 0 at horizon, 1 at zenith
      color.copy(horizon).lerpHSL(zenith, t);
    }
    colors.push(color.r, color.g, color.b);
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));

  const material = new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    vertexColors: true,
    depthWrite: false,
    fog: false,
  });

  const sky = new THREE.Mesh(geometry, material);
  return sky;
}

// buildPlayer and buildKeeper deleted in M2 — replaced by rigged characters loaded from player.glb
