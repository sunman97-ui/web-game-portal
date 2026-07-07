/**
 * Procedural model builders for Striker.
 * All models are Three.js primitives, no assets.
 */

import * as THREE from 'three';
import { BALL_RADIUS, GOAL_HEIGHT, GOAL_WIDTH, PITCH_HALF_X, PITCH_HALF_Z, POST_RADIUS } from '../logic/constants';

/**
 * Build the pitch plane (green with white markings).
 */
export function buildPitch(): THREE.Object3D {
  const group = new THREE.Object3D();

  // Green pitch plane
  const pitchGeometry = new THREE.PlaneGeometry(PITCH_HALF_X * 2, PITCH_HALF_Z * 2);
  const pitchMaterial = new THREE.MeshLambertMaterial({ color: 0x2d8a3d }); // dark green
  const pitch = new THREE.Mesh(pitchGeometry, pitchMaterial);
  pitch.rotateX(-Math.PI / 2); // rotate to lie flat
  pitch.position.z = -PITCH_HALF_Z; // center it
  group.add(pitch);

  // White center line (thin box)
  const centerLineGeometry = new THREE.BoxGeometry(0.1, 0.01, PITCH_HALF_Z * 2);
  const whiteLineMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const centerLine = new THREE.Mesh(centerLineGeometry, whiteLineMaterial);
  centerLine.position.y = 0.005; // just above pitch
  centerLine.position.z = -PITCH_HALF_Z;
  group.add(centerLine);

  // Halfway line (another white line)
  const halfwayLineGeometry = new THREE.BoxGeometry(PITCH_HALF_X * 2, 0.01, 0.1);
  const halfwayLine = new THREE.Mesh(halfwayLineGeometry, whiteLineMaterial);
  halfwayLine.position.y = 0.005;
  halfwayLine.position.z = -PITCH_HALF_Z;
  group.add(halfwayLine);

  return group;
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
  leftPost.position.set(-GOAL_WIDTH / 2, GOAL_HEIGHT / 2, -11);
  group.add(leftPost);

  // Right post
  const rightPost = new THREE.Mesh(postGeometry, frameMaterial);
  rightPost.position.set(GOAL_WIDTH / 2, GOAL_HEIGHT / 2, -11);
  group.add(rightPost);

  // Crossbar (horizontal cylinder)
  const crossbarGeometry = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_WIDTH, 16);
  const crossbar = new THREE.Mesh(crossbarGeometry, frameMaterial);
  crossbar.rotateZ(Math.PI / 2); // rotate to horizontal
  crossbar.position.set(0, GOAL_HEIGHT, -11);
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

/**
 * Build a blocky player figure (box torso/limbs, sphere head).
 * Minecraft-proportioned.
 */
export function buildPlayer(kitColor: number = 0xff6b00): THREE.Object3D {
  const group = new THREE.Object3D();
  const torsoMaterial = new THREE.MeshLambertMaterial({ color: kitColor });
  const headMaterial = new THREE.MeshLambertMaterial({ color: 0xfdbf60 }); // skin tone

  // Torso (box)
  const torsoGeometry = new THREE.BoxGeometry(0.35, 0.6, 0.25);
  const torso = new THREE.Mesh(torsoGeometry, torsoMaterial);
  torso.position.set(0, 0.3, 0);
  group.add(torso);

  // Head (sphere)
  const headGeometry = new THREE.SphereGeometry(0.25, 16, 16);
  const head = new THREE.Mesh(headGeometry, headMaterial);
  head.position.set(0, 0.95, 0);
  group.add(head);

  // Left leg (box)
  const legGeometry = new THREE.BoxGeometry(0.15, 0.5, 0.15);
  const leftLeg = new THREE.Mesh(legGeometry, torsoMaterial);
  leftLeg.position.set(-0.15, -0.25, 0);
  group.add(leftLeg);

  // Right leg (box)
  const rightLeg = new THREE.Mesh(legGeometry, torsoMaterial);
  rightLeg.position.set(0.15, -0.25, 0);
  group.add(rightLeg);

  // Left arm (box)
  const armGeometry = new THREE.BoxGeometry(0.12, 0.5, 0.12);
  const leftArm = new THREE.Mesh(armGeometry, torsoMaterial);
  leftArm.position.set(-0.3, 0.3, 0);
  group.add(leftArm);

  // Right arm (box)
  const rightArm = new THREE.Mesh(armGeometry, torsoMaterial);
  rightArm.position.set(0.3, 0.3, 0);
  group.add(rightArm);

  // Position player at penalty spot (facing goal)
  group.position.set(0, 0, 0);

  return group;
}

/**
 * Build a blocky keeper figure.
 */
export function buildKeeper(kitColor: number = 0x0066cc): THREE.Object3D {
  const group = new THREE.Object3D();
  const keeperMaterial = new THREE.MeshLambertMaterial({ color: kitColor });
  const headMaterial = new THREE.MeshLambertMaterial({ color: 0xfdbf60 });

  // Torso (larger than player)
  const torsoGeometry = new THREE.BoxGeometry(0.4, 0.7, 0.3);
  const torso = new THREE.Mesh(torsoGeometry, keeperMaterial);
  torso.position.set(0, 0.35, 0);
  group.add(torso);

  // Head
  const headGeometry = new THREE.SphereGeometry(0.3, 16, 16);
  const head = new THREE.Mesh(headGeometry, headMaterial);
  head.position.set(0, 1.1, 0);
  group.add(head);

  // Legs
  const legGeometry = new THREE.BoxGeometry(0.18, 0.55, 0.18);
  const leftLeg = new THREE.Mesh(legGeometry, keeperMaterial);
  leftLeg.position.set(-0.2, -0.27, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeometry, keeperMaterial);
  rightLeg.position.set(0.2, -0.27, 0);
  group.add(rightLeg);

  // Arms (longer for keeper reach)
  const armGeometry = new THREE.BoxGeometry(0.14, 0.65, 0.14);
  const leftArm = new THREE.Mesh(armGeometry, keeperMaterial);
  leftArm.position.set(-0.4, 0.35, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeometry, keeperMaterial);
  rightArm.position.set(0.4, 0.35, 0);
  group.add(rightArm);

  // Position keeper at goal line
  group.position.set(0, 1, -11);

  return group;
}
