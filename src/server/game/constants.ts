// ─── Game Constants (Normalized 0-1 Coordinate Space) ────────

export const TICK_RATE = 60;
export const TICK_INTERVAL_MS = Math.round(1000 / TICK_RATE);
export const DELTA_TIME = 1 / TICK_RATE;

// Paddle
export const PADDLE_WIDTH = 0.02;
export const PADDLE_HEIGHT = 0.15;
export const PADDLE_OFFSET_X = 0.03; // distance from field edge
export const PADDLE_SPEED = 0.6; // units per second (keyboard)
export const PADDLE_SPRINT_MULTIPLIER = 1.8; // spacebar sprint

// Ball
export const BALL_RADIUS = 0.01;
export const BALL_INITIAL_SPEED = 0.5; // units per second
export const BALL_SPEED_INCREMENT = 0.05; // per paddle hit
export const BALL_MAX_SPEED = 1.5;
export const BALL_MAX_ANGLE = Math.PI / 4; // 45° max deflection

// Scoring
export const COUNTDOWN_SECONDS = 3;
export const SCORE_RESET_DELAY_MS = 1000;

// Paddle x-positions (center) — 1v1
export const LEFT_PADDLE_X = PADDLE_OFFSET_X;
export const RIGHT_PADDLE_X = 1 - PADDLE_OFFSET_X;

// Paddle x-positions — 2v2 full-range (closer together for better team coordination)
export const LEFT_BACK_X = 0.04;
export const LEFT_FRONT_X = 0.08;
export const RIGHT_FRONT_X = 0.92;
export const RIGHT_BACK_X = 0.96;

// 2v2 split-zone paddle Y positions (normalized)
export const SPLIT_ZONE_BACK_Y = 0.25;
export const SPLIT_ZONE_FRONT_Y = 0.75;
export const DEFAULT_PADDLE_Y = 0.5;

// Power-Ups
export const POWERUP_SPAWN_INTERVAL_MS = 8000;
export const POWERUP_SPAWN_JITTER_MS = 2000;
export const POWERUP_DURATION_MS = 5000;
export const POWERUP_RADIUS = 0.025;
export const POWERUP_COLLISION_RADIUS = 0.035; // larger than visual radius to account for glow effect
export const POWERUP_MAX_ON_FIELD = 2;
export const WIDE_PADDLE_MULTIPLIER = 1.5;
export const SHRINK_OPPONENT_MULTIPLIER = 0.6;
export const SPEED_BALL_MULTIPLIER = 1.4;
export const SLOW_BALL_MULTIPLIER = 0.6;
// Curve ball: velocity rotation per tick (rad) — full effect curves ~34°/s at 60 Hz
export const CURVE_BALL_ROTATION_PER_TICK = 0.01;
