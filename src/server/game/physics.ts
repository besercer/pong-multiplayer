import type { Ball, InputDirection, Paddle, Paddles2v2, PlayerSide } from "../../types/game";
import {
  BALL_INITIAL_SPEED,
  BALL_MAX_ANGLE,
  BALL_MAX_SPEED,
  BALL_RADIUS,
  BALL_SPEED_INCREMENT,
  DELTA_TIME,
  LEFT_BACK_X,
  LEFT_FRONT_X,
  LEFT_PADDLE_X,
  PADDLE_HEIGHT,
  PADDLE_SPEED,
  PADDLE_SPRINT_MULTIPLIER,
  PADDLE_WIDTH,
  RIGHT_BACK_X,
  RIGHT_FRONT_X,
  RIGHT_PADDLE_X,
} from "./constants";

// ─── Ball Movement ───────────────────────────────────────────

export function moveBall(ball: Ball): Ball {
  return {
    ...ball,
    x: ball.x + ball.vx * ball.speed * DELTA_TIME,
    y: ball.y + ball.vy * ball.speed * DELTA_TIME,
  };
}

// ─── Wall Collision (Top / Bottom) ───────────────────────────

export function checkWallCollision(ball: Ball): Ball {
  if (ball.y - BALL_RADIUS <= 0) {
    return { ...ball, y: BALL_RADIUS, vy: Math.abs(ball.vy) };
  }
  if (ball.y + BALL_RADIUS >= 1) {
    return { ...ball, y: 1 - BALL_RADIUS, vy: -Math.abs(ball.vy) };
  }
  return ball;
}

// ─── Paddle Collision ────────────────────────────────────────

function ballIntersectsPaddle(
  ball: Ball,
  paddleX: number,
  paddle: Paddle,
): boolean {
  const halfPW = PADDLE_WIDTH / 2;
  // Power-ups (wide paddle, shrink opponent) modify paddle.height — the
  // hitbox must match what the renderer draws (#273)
  const halfPH = paddle.height / 2;

  // AABB collision: ball center vs paddle rect expanded by ball radius
  return (
    ball.x + BALL_RADIUS > paddleX - halfPW &&
    ball.x - BALL_RADIUS < paddleX + halfPW &&
    ball.y + BALL_RADIUS > paddle.y - halfPH &&
    ball.y - BALL_RADIUS < paddle.y + halfPH
  );
}

/**
 * Deflects the ball off a paddle. The angle depends on where the ball
 * hits relative to the paddle center: center → flat, edge → steep.
 */
function deflectBall(ball: Ball, paddle: Paddle, side: PlayerSide): Ball {
  const relativeHit = (ball.y - paddle.y) / (paddle.height / 2);
  const clampedHit = Math.max(-1, Math.min(1, relativeHit));
  const angle = clampedHit * BALL_MAX_ANGLE;

  const direction = side === "left" ? 1 : -1;
  const speed = Math.min(ball.speed + BALL_SPEED_INCREMENT, BALL_MAX_SPEED);

  return {
    ...ball,
    vx: Math.cos(angle) * direction,
    vy: Math.sin(angle),
    speed,
  };
}

export function checkPaddleCollision(
  ball: Ball,
  paddles: { left: Paddle; right: Paddle },
): Ball {
  // Left paddle
  if (ball.vx < 0 && ballIntersectsPaddle(ball, LEFT_PADDLE_X, paddles.left)) {
    return deflectBall(
      { ...ball, x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS },
      paddles.left,
      "left",
    );
  }

  // Right paddle
  if (ball.vx > 0 && ballIntersectsPaddle(ball, RIGHT_PADDLE_X, paddles.right)) {
    return deflectBall(
      { ...ball, x: RIGHT_PADDLE_X - PADDLE_WIDTH / 2 - BALL_RADIUS },
      paddles.right,
      "right",
    );
  }

  return ball;
}

// ─── 2v2 Paddle Collision ─────────────────────────────────────

export function checkPaddleCollision2v2(ball: Ball, paddles: Paddles2v2, splitZone = false): Ball {
  if (splitZone) {
    return checkPaddleCollisionSplitZone(ball, paddles);
  }

  // Full-range mode: two paddle columns per side
  // Left team paddles (ball moving left, vx < 0)
  if (ball.vx < 0) {
    // Check front paddle first (closer to center)
    if (ballIntersectsPaddle(ball, LEFT_FRONT_X, paddles.leftFront)) {
      return deflectBall(
        { ...ball, x: LEFT_FRONT_X + PADDLE_WIDTH / 2 + BALL_RADIUS },
        paddles.leftFront,
        "left",
      );
    }
    // Then back paddle
    if (ballIntersectsPaddle(ball, LEFT_BACK_X, paddles.leftBack)) {
      return deflectBall(
        { ...ball, x: LEFT_BACK_X + PADDLE_WIDTH / 2 + BALL_RADIUS },
        paddles.leftBack,
        "left",
      );
    }
  }

  // Right team paddles (ball moving right, vx > 0)
  if (ball.vx > 0) {
    // Check front paddle first (closer to center)
    if (ballIntersectsPaddle(ball, RIGHT_FRONT_X, paddles.rightFront)) {
      return deflectBall(
        { ...ball, x: RIGHT_FRONT_X - PADDLE_WIDTH / 2 - BALL_RADIUS },
        paddles.rightFront,
        "right",
      );
    }
    // Then back paddle
    if (ballIntersectsPaddle(ball, RIGHT_BACK_X, paddles.rightBack)) {
      return deflectBall(
        { ...ball, x: RIGHT_BACK_X - PADDLE_WIDTH / 2 - BALL_RADIUS },
        paddles.rightBack,
        "right",
      );
    }
  }

  return ball;
}

/** Split-zone: both team paddles share the same X, stacked vertically. */
function checkPaddleCollisionSplitZone(ball: Ball, paddles: Paddles2v2): Ball {
  // Left team paddles (ball moving left, both at LEFT_PADDLE_X)
  if (ball.vx < 0) {
    // Check both stacked paddles (back=top, front=bottom)
    if (ballIntersectsPaddle(ball, LEFT_PADDLE_X, paddles.leftBack)) {
      return deflectBall(
        { ...ball, x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS },
        paddles.leftBack,
        "left",
      );
    }
    if (ballIntersectsPaddle(ball, LEFT_PADDLE_X, paddles.leftFront)) {
      return deflectBall(
        { ...ball, x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS },
        paddles.leftFront,
        "left",
      );
    }
  }

  // Right team paddles (ball moving right, both at RIGHT_PADDLE_X)
  if (ball.vx > 0) {
    if (ballIntersectsPaddle(ball, RIGHT_PADDLE_X, paddles.rightBack)) {
      return deflectBall(
        { ...ball, x: RIGHT_PADDLE_X - PADDLE_WIDTH / 2 - BALL_RADIUS },
        paddles.rightBack,
        "right",
      );
    }
    if (ballIntersectsPaddle(ball, RIGHT_PADDLE_X, paddles.rightFront)) {
      return deflectBall(
        { ...ball, x: RIGHT_PADDLE_X - PADDLE_WIDTH / 2 - BALL_RADIUS },
        paddles.rightFront,
        "right",
      );
    }
  }

  return ball;
}

// ─── Scoring Detection ───────────────────────────────────────

/** Returns the side that scored, or null if no score. */
export function checkScoring(ball: Ball): PlayerSide | null {
  if (ball.x - BALL_RADIUS <= 0) return "right";
  if (ball.x + BALL_RADIUS >= 1) return "left";
  return null;
}

// ─── Paddle Movement ─────────────────────────────────────────

export function movePaddle(paddle: Paddle, direction: InputDirection, sprint: boolean = false): Paddle {
  if (direction === "none") return paddle;

  const speed = sprint ? PADDLE_SPEED * PADDLE_SPRINT_MULTIPLIER : PADDLE_SPEED;
  const delta = direction === "up" ? -speed * DELTA_TIME : speed * DELTA_TIME;
  const halfHeight = paddle.height / 2;
  const newY = Math.max(halfHeight, Math.min(1 - halfHeight, paddle.y + delta));

  return { ...paddle, y: newY };
}

/** Moves paddle directly to a target Y position (mouse control). */
export function movePaddleToTarget(paddle: Paddle, targetY: number, zoneMin = 0, zoneMax = 1): Paddle {
  const halfHeight = paddle.height / 2;
  // Keep paddle edges within zone: center at [zoneMin+half, zoneMax-half]
  const minY = zoneMin + halfHeight;
  const maxY = zoneMax - halfHeight;
  const clampedY = Math.max(minY, Math.min(maxY, targetY));
  return { ...paddle, y: clampedY };
}

/** Moves paddle with zone constraints (for split-zone 2v2). */
export function movePaddleInZone(
  paddle: Paddle,
  direction: InputDirection,
  sprint: boolean,
  zoneMin: number,
  zoneMax: number,
): Paddle {
  if (direction === "none") return paddle;

  const speed = sprint ? PADDLE_SPEED * PADDLE_SPRINT_MULTIPLIER : PADDLE_SPEED;
  const delta = direction === "up" ? -speed * DELTA_TIME : speed * DELTA_TIME;
  const halfHeight = paddle.height / 2;
  // Keep paddle edges within zone: center at [zoneMin+half, zoneMax-half]
  const minY = zoneMin + halfHeight;
  const maxY = zoneMax - halfHeight;
  const newY = Math.max(minY, Math.min(maxY, paddle.y + delta));

  return { ...paddle, y: newY };
}

// ─── Ball Reset ──────────────────────────────────────────────

/** Creates a new ball at center, aimed at the given side. */
export function resetBall(aimAt: PlayerSide): Ball {
  const direction = aimAt === "left" ? -1 : 1;
  // Random slight vertical angle to avoid boring flat serves
  const angle = (Math.random() - 0.5) * BALL_MAX_ANGLE * 0.5;

  return {
    x: 0.5,
    y: 0.5,
    vx: Math.cos(angle) * direction,
    vy: Math.sin(angle),
    speed: BALL_INITIAL_SPEED,
  };
}

export function createInitialBall(): Ball {
  const side: PlayerSide = Math.random() > 0.5 ? "left" : "right";
  return resetBall(side);
}

export function createInitialPaddle(): Paddle {
  return { y: 0.5, height: PADDLE_HEIGHT };
}
