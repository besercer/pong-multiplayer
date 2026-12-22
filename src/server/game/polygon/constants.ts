// ─── Polygon Game Constants (Normalized 0-1 Coordinate Space) ──

import { TICK_RATE } from "../constants";

export { TICK_RATE, TICK_INTERVAL_MS, DELTA_TIME, COUNTDOWN_SECONDS, SCORE_RESET_DELAY_MS } from "../constants";

// Polygon field
export const POLYGON_CENTER_X = 0.5;
export const POLYGON_CENTER_Y = 0.5;
export const POLYGON_RADIUS = 0.42; // inscribed circle radius in 0-1 space
export const POLYGON_MIN_SIDES = 3;
export const POLYGON_MAX_SIDES = 8;

// Ball
export const POLY_BALL_RADIUS = 0.012;
export const POLY_BALL_INITIAL_SPEED = 0.4;
export const POLY_BALL_SPEED_INCREMENT = 0.03;
export const POLY_BALL_MAX_SPEED = 1.2;
export const POLY_BALL_MAX_DEFLECTION = Math.PI / 4; // 45° max deflection angle

// Paddle
export const POLY_PADDLE_LENGTH = 0.25; // fraction of side length (25%)
export const POLY_PADDLE_THICKNESS = 0.02; // perpendicular thickness in normalized units
export const POLY_PADDLE_SPEED = 0.8; // units per second along edge (keyboard)
export const POLY_PADDLE_SPRINT_MULTIPLIER = 1.6;

// Timing
export const POLY_ELIMINATION_PAUSE_MS = 1500; // pause after elimination for polygon reshape
export const POLY_DELTA_TIME = 1 / TICK_RATE;

// Power-ups (reuse most from base constants, override where needed)
export { POWERUP_SPAWN_INTERVAL_MS, POWERUP_SPAWN_JITTER_MS, POWERUP_DURATION_MS, POWERUP_RADIUS, POWERUP_COLLISION_RADIUS, POWERUP_MAX_ON_FIELD, WIDE_PADDLE_MULTIPLIER, SHRINK_OPPONENT_MULTIPLIER, SPEED_BALL_MULTIPLIER, SLOW_BALL_MULTIPLIER } from "../constants";
