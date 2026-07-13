/**
 * All tuning constants for Striker — single source of truth.
 * Used by logic modules and tests. Update only this file to tune game balance.
 */

// Goal dimensions (real-world football spec in meters)
export const GOAL_WIDTH = 7.32;
export const GOAL_HEIGHT = 2.44;

// Post and crossbar geometry
export const POST_RADIUS = 0.06;

// Pitch layout
export const PENALTY_DISTANCE = 11; // ball at origin, goal-line at z = −11
export const PITCH_HALF_X = 20; // half-width of visual pitch plane
export const PITCH_HALF_Z = 15; // half-depth of visual pitch plane

// Ball physics
export const BALL_RADIUS = 0.11;
export const GRAVITY_Y = -9.81;

// Shot mechanics
export const SHOT_SPEED_MIN = 8; // m/s
export const SHOT_SPEED_MAX = 28; // m/s
export const SHOT_LOFT_FACTOR = 6; // vertical velocity = (power/100) * SHOT_LOFT_FACTOR + (aimHeight * 4)
export const HIGH_POWER_ERROR = 0.5; // max aim error in meters at power 100
export const HIGH_POWER_THRESHOLD = 85; // power > 85 triggers accuracy error

// Power meter
export const POWER_METER_PERIOD_MS = 1200; // full 0→100→0 cycle

// Aim
export const AIM_RETICLE_SPEED = 3.2; // m/s across goal mouth

// Keeper
export const KEEPER_BASE_Y = 1; // standing/base height above the pitch
export const KEEPER_DIVE_TIME_MS = 450; // time from strike to full extension
export const KEEPER_REACH = 2.0; // horizontal distance from goal centre (left/right)
export const KEEPER_DIVE_Y_LOW = 0.5; // absolute height above pitch for low dives
export const KEEPER_DIVE_Y_HIGH = 1.9; // absolute height above pitch for high dives

// DiveL/DiveR clips are authored at 30fps with the extension pose at frame 16 (~0.53s);
// scale playback so that pose lands exactly when the collider tween (KEEPER_DIVE_TIME_MS) completes.
export const DIVE_CLIP_TIMESCALE = 1.19; // ≈ 0.53 / (KEEPER_DIVE_TIME_MS / 1000)

// Ball settling (at rest detection)
export const SETTLE_SPEED = 0.05; // m/s threshold
export const SETTLE_STEPS = 30; // consecutive steps below threshold

// Shot timeout (guaranteed resolution even if ball never settles — e.g., post rebound)
export const SHOT_TIMEOUT_STEPS = 360; // 6 seconds at 60 Hz

// Career
export const RATING_START = 50;
export const RATING_MIN = 1;
export const RATING_MAX = 99;
export const RATING_WIN_BASE = 3; // +RATING_WIN_BASE + floor(difficulty/2)
export const RATING_LOSS = -2;

// Difficulty derives from rating (0–9)
// Keeper correct-zone weight = 30% + difficulty * 5%
export function getDifficulty(rating: number): number {
  return Math.floor(rating / 10);
}

export function getKeeperCorrectZoneWeight(difficulty: number): number {
  return 0.3 + difficulty * 0.05;
}

// Camera position (behind the ball, looking at goal)
export const CAMERA_POSITION = { x: 0, y: 2.2, z: 4.5 };
export const CAMERA_TARGET = { x: 0, y: 1.2, z: -PENALTY_DISTANCE };
export const CAMERA_FOV = 55; // degrees

// Player idle position (off the camera→keeper sightline). ~0.8 m travel to PLAYER_STRIKE_POS,
// sized for RunKick's single stride (a longer gap skates the feet) — tunable, J adjusts at playtest.
export const PLAYER_IDLE_POS = { x: -0.63, y: 0, z: 1.0 };

// Player strike position — root-motion end point during RunKick (just behind/beside the ball)
export const PLAYER_STRIKE_POS = { x: -0.25, y: 0, z: 0.3 };

// Character scale — measured via the real GLTFLoader + MeshoptDecoder pipeline
// (Box3 on the decoded scene, not the raw quantized accessor ints): height ≈ 3.29 m.
// Scaled down to ~1.74 m.
export const CHARACTER_SCALE = 0.53;

// Audio — SFX volume levels (gain node values, 0–1)
export const SFX_WHISTLE_GAIN = 0.12;
export const SFX_KICK_GAIN = 0.18;
export const SFX_KICK_CRACK_GAIN = 0.10;
export const SFX_GOAL_GAIN = 0.20;
export const SFX_SAVE_GAIN = 0.14;
export const SFX_SAVE_CRACK_GAIN = 0.08;
export const SFX_MISS_GAIN = 0.15;
export const SFX_WOODWORK_GAIN = 0.18;
export const SFX_WOODWORK_RING_GAIN = 0.10;
export const SFX_WOODWORK_THUD_GAIN = 0.12;

// Audio — radio
export const RADIO_VOLUME = 0.35;
export const RADIO_FETCH_TIMEOUT_MS = 5000;
export const RADIO_STATION_TAG = 'jazz';
export const RADIO_STATION_CODEC = 'mp3';
export const RADIO_STATION_LIMIT = 5;
