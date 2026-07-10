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

// buildPlayer and buildKeeper deleted in M2 — replaced by rigged characters loaded from player.glb
