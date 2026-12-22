// ─── Polygon Physics Engine ────────────────────────────────────
// Ball movement, collision detection, deflection, and scoring
// for the polygon game mode.

import type { Ball, PolygonGeometry, PolygonPlayerState, PolygonVertex } from "../../../types/game";
import {
  type Edge,
  distanceToEdge,
  edgeInwardNormal,
  getEdge,
  pointOnEdge,
  signedDistanceToEdgeLine,
  vec2Dot,
  vec2Normalize,
  vec2Reflect,
} from "./geometry";
import {
  POLY_BALL_INITIAL_SPEED,
  POLY_BALL_MAX_DEFLECTION,
  POLY_BALL_MAX_SPEED,
  POLY_BALL_RADIUS,
  POLY_BALL_SPEED_INCREMENT,
  POLY_DELTA_TIME,
  POLY_PADDLE_SPEED,
  POLY_PADDLE_SPRINT_MULTIPLIER,
  POLY_PADDLE_THICKNESS,
} from "./constants";

// ─── Ball Movement ──────────────────────────────────────────────

export function moveBall(ball: Ball): Ball {
  return {
    ...ball,
    x: ball.x + ball.vx * ball.speed * POLY_DELTA_TIME,
    y: ball.y + ball.vy * ball.speed * POLY_DELTA_TIME,
  };
}

// ─── Collision Result Types ─────────────────────────────────────

export interface PaddleHitResult {
  type: "paddle";
  ball: Ball;
  sideIndex: number;
}

export interface WallBounceResult {
  type: "wall";
  ball: Ball;
  sideIndex: number;
}

export interface GoalResult {
  type: "goal";
  sideIndex: number; // the side where the ball passed through (player concedes)
}

export interface NoCollisionResult {
  type: "none";
}

export type CollisionResult = PaddleHitResult | WallBounceResult | GoalResult | NoCollisionResult;

// ─── Edge Collision Detection ───────────────────────────────────

/**
 * Check if the ball is crossing or close to a polygon edge.
 * Returns the edge index and crossing parameter, or null.
 */
function findClosestCrossingEdge(
  ball: Ball,
  polygon: PolygonGeometry,
  wallSides: Set<number>,
): { edge: Edge; sideIndex: number; isWall: boolean; distInfo: { distance: number; t: number } } | null {
  let closestEdgeResult: {
    edge: Edge;
    sideIndex: number;
    isWall: boolean;
    distInfo: { distance: number; t: number };
  } | null = null;
  let minDistance = Infinity;

  for (let i = 0; i < polygon.sides; i++) {
    const edge = getEdge(polygon, i);
    const distInfo = distanceToEdge({ x: ball.x, y: ball.y }, edge);

    // Check if ball is within collision distance of this edge
    if (distInfo.distance < POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS) {
      // Verify ball is moving toward this edge (not away)
      const normal = edgeInwardNormal(edge, polygon.center);
      const velDotNormal = vec2Dot({ x: ball.vx, y: ball.vy }, normal);

      // Ball must be moving outward (against the inward normal)
      if (velDotNormal < 0 && distInfo.distance < minDistance) {
        const isWall = wallSides.has(i);
        minDistance = distInfo.distance;
        closestEdgeResult = { edge, sideIndex: i, isWall, distInfo };
      }
    }
  }

  return closestEdgeResult;
}

// ─── Paddle Collision Check ─────────────────────────────────────

/**
 * Check if the ball hits a paddle on the given edge.
 * Returns true if the ball's position on the edge is within the paddle range.
 */
function isPaddleHit(
  edgeT: number,
  player: PolygonPlayerState,
): boolean {
  const halfPaddle = player.paddleLength / 2;
  const paddleStart = player.paddlePos - halfPaddle;
  const paddleEnd = player.paddlePos + halfPaddle;

  return edgeT >= paddleStart && edgeT <= paddleEnd;
}

// ─── Ball Deflection ────────────────────────────────────────────

/**
 * Deflect the ball off a paddle.
 * The deflection angle depends on where the ball hits relative to paddle center.
 */
function deflectOffPaddle(
  ball: Ball,
  edge: Edge,
  center: PolygonVertex,
  player: PolygonPlayerState,
  edgeT: number,
): Ball {
  const normal = edgeInwardNormal(edge, center);

  // Calculate hit offset from paddle center (-1 to 1)
  const halfPaddle = player.paddleLength / 2;
  const relativeHit = (edgeT - player.paddlePos) / halfPaddle;
  const clampedHit = Math.max(-1, Math.min(1, relativeHit));

  // Base reflection
  const reflected = vec2Reflect({ x: ball.vx, y: ball.vy }, normal);

  // Apply angular deflection based on hit position
  const deflectionAngle = clampedHit * POLY_BALL_MAX_DEFLECTION;

  // Rotate the reflected velocity by the deflection angle
  const cos = Math.cos(deflectionAngle);
  const sin = Math.sin(deflectionAngle);
  const rotated = {
    x: reflected.x * cos - reflected.y * sin,
    y: reflected.x * sin + reflected.y * cos,
  };

  // Normalize to unit vector
  const normalized = vec2Normalize(rotated);

  // Increase speed
  const newSpeed = Math.min(ball.speed + POLY_BALL_SPEED_INCREMENT, POLY_BALL_MAX_SPEED);

  // Push ball away from edge to prevent re-collision
  const pushDistance = POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS + 0.002;
  const signedDist = signedDistanceToEdgeLine({ x: ball.x, y: ball.y }, edge, center);

  return {
    x: ball.x + normal.x * (pushDistance - Math.abs(signedDist)),
    y: ball.y + normal.y * (pushDistance - Math.abs(signedDist)),
    vx: normalized.x,
    vy: normalized.y,
    speed: newSpeed,
  };
}

/**
 * Bounce the ball off a wall (eliminated player's side).
 */
function bounceOffWall(ball: Ball, edge: Edge, center: PolygonVertex): Ball {
  const normal = edgeInwardNormal(edge, center);
  const reflected = vec2Reflect({ x: ball.vx, y: ball.vy }, normal);
  const normalized = vec2Normalize(reflected);

  // Push ball away from wall
  const pushDistance = POLY_BALL_RADIUS + 0.005;
  const signedDist = signedDistanceToEdgeLine({ x: ball.x, y: ball.y }, edge, center);

  return {
    ...ball,
    x: ball.x + normal.x * (pushDistance - Math.abs(signedDist)),
    y: ball.y + normal.y * (pushDistance - Math.abs(signedDist)),
    vx: normalized.x,
    vy: normalized.y,
    // Wall bounces don't increase speed
  };
}

// ─── Main Collision Check ───────────────────────────────────────

/**
 * Check for ball collision with polygon edges.
 * Handles paddle hits, wall bounces, and goals.
 *
 * @param ball - Current ball state
 * @param polygon - Current polygon geometry
 * @param players - Active (non-eliminated) player states
 * @param wallSides - Set of side indices that are walls (eliminated players)
 * @returns Collision result
 */
export function checkPolygonCollision(
  ball: Ball,
  polygon: PolygonGeometry,
  players: PolygonPlayerState[],
  wallSides: Set<number>,
): CollisionResult {
  const crossing = findClosestCrossingEdge(ball, polygon, wallSides);

  if (!crossing) {
    return { type: "none" };
  }

  const { edge, sideIndex, isWall, distInfo } = crossing;

  // Wall bounce (eliminated player's side)
  if (isWall) {
    const bouncedBall = bounceOffWall(ball, edge, polygon.center);
    return { type: "wall", ball: bouncedBall, sideIndex };
  }

  // Player side — check if paddle blocks
  const player = players.find((p) => p.sideIndex === sideIndex && !p.eliminated);
  if (!player) {
    // No player on this side (shouldn't happen, but treat as wall)
    const bouncedBall = bounceOffWall(ball, edge, polygon.center);
    return { type: "wall", ball: bouncedBall, sideIndex };
  }

  if (isPaddleHit(distInfo.t, player)) {
    // Paddle hit — deflect
    const deflectedBall = deflectOffPaddle(ball, edge, polygon.center, player, distInfo.t);
    return { type: "paddle", ball: deflectedBall, sideIndex };
  }

  // Ball passed the paddle — goal!
  return { type: "goal", sideIndex };
}

// ─── Ball Reset ─────────────────────────────────────────────────

/**
 * Create a ball at the center with a random direction.
 */
export function createInitialBall(center: PolygonVertex = { x: 0.5, y: 0.5 }): Ball {
  const angle = Math.random() * 2 * Math.PI;
  return {
    x: center.x,
    y: center.y,
    vx: Math.cos(angle),
    vy: Math.sin(angle),
    speed: POLY_BALL_INITIAL_SPEED,
  };
}

/**
 * Reset ball to center, aimed at a specific side index.
 */
export function resetBallTowardSide(
  polygon: PolygonGeometry,
  targetSideIndex: number,
): Ball {
  const edge = getEdge(polygon, targetSideIndex);
  const mid = pointOnEdge(edge, 0.5);

  // Direction from center to midpoint of target side
  const dx = mid.x - polygon.center.x;
  const dy = mid.y - polygon.center.y;
  const len = Math.sqrt(dx * dx + dy * dy);

  // Add slight random offset to avoid boring straight shots
  const angleOffset = (Math.random() - 0.5) * 0.3;
  const cos = Math.cos(angleOffset);
  const sin = Math.sin(angleOffset);

  const vx = (dx / len) * cos - (dy / len) * sin;
  const vy = (dx / len) * sin + (dy / len) * cos;

  return {
    x: polygon.center.x,
    y: polygon.center.y,
    vx,
    vy,
    speed: POLY_BALL_INITIAL_SPEED,
  };
}

// ─── Paddle Movement ────────────────────────────────────────────

/**
 * Move a paddle along its edge based on input direction.
 * "up" = move toward t=0 (start of edge), "down" = move toward t=1 (end of edge).
 */
export function movePolygonPaddle(
  player: PolygonPlayerState,
  direction: "up" | "down" | "none",
  sprint: boolean,
): PolygonPlayerState {
  if (direction === "none") return player;

  const speed = sprint ? POLY_PADDLE_SPEED * POLY_PADDLE_SPRINT_MULTIPLIER : POLY_PADDLE_SPEED;
  const delta = direction === "up" ? -speed * POLY_DELTA_TIME : speed * POLY_DELTA_TIME;
  const halfPaddle = player.paddleLength / 2;
  const newPos = Math.max(halfPaddle, Math.min(1 - halfPaddle, player.paddlePos + delta));

  return { ...player, paddlePos: newPos };
}

/**
 * Move paddle directly to a target position (mouse control).
 */
export function movePolygonPaddleToTarget(
  player: PolygonPlayerState,
  targetPos: number,
): PolygonPlayerState {
  const halfPaddle = player.paddleLength / 2;
  const clampedPos = Math.max(halfPaddle, Math.min(1 - halfPaddle, targetPos));
  return { ...player, paddlePos: clampedPos };
}

// ─── Scoring Helpers ────────────────────────────────────────────

/**
 * Check if the ball has escaped the polygon entirely (failsafe).
 * This shouldn't happen with proper collision detection but serves as a safety net.
 */
export function isBallOutOfBounds(ball: Ball, polygon: PolygonGeometry): boolean {
  const dx = ball.x - polygon.center.x;
  const dy = ball.y - polygon.center.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  // If ball is significantly outside the polygon's circumscribed circle
  return dist > polygon.radius + POLY_BALL_RADIUS * 3;
}

/**
 * Find which side the ball is closest to (for out-of-bounds scoring).
 */
export function findClosestSide(ball: Ball, polygon: PolygonGeometry): number {
  let minDist = Infinity;
  let closestIndex = 0;

  for (let i = 0; i < polygon.sides; i++) {
    const edge = getEdge(polygon, i);
    const { distance } = distanceToEdge({ x: ball.x, y: ball.y }, edge);
    if (distance < minDist) {
      minDist = distance;
      closestIndex = i;
    }
  }

  return closestIndex;
}

