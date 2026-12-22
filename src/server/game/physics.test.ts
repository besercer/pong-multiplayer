import { describe, it, expect } from "vitest";
import type { Ball, Paddle } from "../../types/game";
import {
  BALL_RADIUS,
  BALL_SPEED_INCREMENT,
  DELTA_TIME,
  LEFT_BACK_X,
  LEFT_FRONT_X,
  LEFT_PADDLE_X,
  PADDLE_HEIGHT,
  PADDLE_WIDTH,
  RIGHT_BACK_X,
  RIGHT_FRONT_X,
  RIGHT_PADDLE_X,
} from "./constants";
import {
  moveBall,
  checkWallCollision,
  checkPaddleCollision,
  checkPaddleCollision2v2,
  checkScoring,
  movePaddle,
  movePaddleToTarget,
  movePaddleInZone,
  resetBall,
  createInitialBall,
  createInitialPaddle,
} from "./physics";

// ─── Helpers ─────────────────────────────────────────────────

function makeBall(overrides: Partial<Ball> = {}): Ball {
  return { x: 0.5, y: 0.5, vx: 1, vy: 0, speed: 0.5, ...overrides };
}

function makePaddle(overrides: Partial<Paddle> = {}): Paddle {
  return { y: 0.5, height: PADDLE_HEIGHT, ...overrides };
}

// ─── moveBall ────────────────────────────────────────────────

describe("moveBall", () => {
  it("moves ball by velocity * speed * deltaTime", () => {
    const ball = makeBall({ vx: 1, vy: 0.5, speed: 1 });
    const moved = moveBall(ball);

    expect(moved.x).toBeCloseTo(ball.x + 1 * 1 * DELTA_TIME);
    expect(moved.y).toBeCloseTo(ball.y + 0.5 * 1 * DELTA_TIME);
  });

  it("does not move ball when speed is 0", () => {
    const ball = makeBall({ speed: 0 });
    const moved = moveBall(ball);

    expect(moved.x).toBe(ball.x);
    expect(moved.y).toBe(ball.y);
  });

  it("preserves other ball properties", () => {
    const ball = makeBall({ vx: 1, speed: 0.5 });
    const moved = moveBall(ball);

    expect(moved.vx).toBe(ball.vx);
    expect(moved.vy).toBe(ball.vy);
    expect(moved.speed).toBe(ball.speed);
  });
});

// ─── checkWallCollision ──────────────────────────────────────

describe("checkWallCollision", () => {
  it("bounces ball off top wall", () => {
    const ball = makeBall({ y: BALL_RADIUS - 0.001, vy: -1 });
    const bounced = checkWallCollision(ball);

    expect(bounced.y).toBe(BALL_RADIUS);
    expect(bounced.vy).toBeGreaterThan(0);
  });

  it("bounces ball off bottom wall", () => {
    const ball = makeBall({ y: 1 - BALL_RADIUS + 0.001, vy: 1 });
    const bounced = checkWallCollision(ball);

    expect(bounced.y).toBe(1 - BALL_RADIUS);
    expect(bounced.vy).toBeLessThan(0);
  });

  it("does not modify ball in the middle of the field", () => {
    const ball = makeBall({ y: 0.5, vy: 0.3 });
    const result = checkWallCollision(ball);

    expect(result).toBe(ball); // same reference = no change
  });
});

// ─── checkPaddleCollision ────────────────────────────────────

describe("checkPaddleCollision", () => {
  it("deflects ball off left paddle", () => {
    const ball = makeBall({
      x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS - 0.001,
      y: 0.5,
      vx: -1,
      speed: 0.5,
    });
    const paddles = { left: makePaddle(), right: makePaddle() };
    const result = checkPaddleCollision(ball, paddles);

    expect(result.vx).toBeGreaterThan(0); // reversed direction
    expect(result.speed).toBeCloseTo(ball.speed + BALL_SPEED_INCREMENT);
  });

  it("deflects ball off right paddle", () => {
    const ball = makeBall({
      x: RIGHT_PADDLE_X - PADDLE_WIDTH / 2 - BALL_RADIUS + 0.001,
      y: 0.5,
      vx: 1,
      speed: 0.5,
    });
    const paddles = { left: makePaddle(), right: makePaddle() };
    const result = checkPaddleCollision(ball, paddles);

    expect(result.vx).toBeLessThan(0); // reversed direction
    expect(result.speed).toBeCloseTo(ball.speed + BALL_SPEED_INCREMENT);
  });

  it("does not deflect when ball moves away from paddle", () => {
    const ball = makeBall({
      x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS - 0.001,
      y: 0.5,
      vx: 1, // moving right, away from left paddle
    });
    const paddles = { left: makePaddle(), right: makePaddle() };
    const result = checkPaddleCollision(ball, paddles);

    expect(result).toBe(ball); // no change
  });

  it("does not deflect when ball misses paddle vertically", () => {
    const ball = makeBall({
      x: LEFT_PADDLE_X,
      y: 0.1, // far from paddle center at 0.5
      vx: -1,
    });
    const paddles = { left: makePaddle(), right: makePaddle() };
    const result = checkPaddleCollision(ball, paddles);

    expect(result).toBe(ball); // no collision
  });

  it("steeper angle when hitting paddle edge", () => {
    const paddles = { left: makePaddle(), right: makePaddle() };

    // Center hit
    const centerBall = makeBall({
      x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS - 0.001,
      y: 0.5,
      vx: -1,
      speed: 0.5,
    });
    const centerResult = checkPaddleCollision(centerBall, paddles);

    // Edge hit
    const edgeBall = makeBall({
      x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS - 0.001,
      y: 0.5 + PADDLE_HEIGHT / 2 - 0.01,
      vx: -1,
      speed: 0.5,
    });
    const edgeResult = checkPaddleCollision(edgeBall, paddles);

    expect(Math.abs(edgeResult.vy)).toBeGreaterThan(Math.abs(centerResult.vy));
  });
});

// ─── Power-up paddle heights (#273) ──────────────────────────

describe("checkPaddleCollision honours modified paddle height (#273)", () => {
  const WIDE_HEIGHT = PADDLE_HEIGHT * 1.5; // wide-paddle power-up
  const SHRUNK_HEIGHT = PADDLE_HEIGHT * 0.6; // shrink-opponent power-up

  it("wide paddle: ball at the extended edge is deflected", () => {
    const ball = makeBall({
      x: LEFT_PADDLE_X + PADDLE_WIDTH / 2 + BALL_RADIUS - 0.001,
      // inside the wide paddle's reach, outside the base-height hitbox
      y: 0.5 + WIDE_HEIGHT / 2 - 0.005,
      vx: -1,
      speed: 0.5,
    });
    const paddles = { left: makePaddle({ height: WIDE_HEIGHT }), right: makePaddle() };
    const result = checkPaddleCollision(ball, paddles);

    expect(result.vx).toBeGreaterThan(0);
  });

  it("shrunk paddle: ball outside the shrunk paddle passes even inside the base hitbox", () => {
    const ball = makeBall({
      x: LEFT_PADDLE_X,
      // outside the shrunk paddle (half 0.045 + radius) but inside base half-height
      y: 0.5 + SHRUNK_HEIGHT / 2 + BALL_RADIUS + 0.005,
      vx: -1,
    });
    const paddles = { left: makePaddle({ height: SHRUNK_HEIGHT }), right: makePaddle() };
    const result = checkPaddleCollision(ball, paddles);

    expect(result).toBe(ball); // no collision
  });

  it("wide paddle edge hit deflects at the maximum angle for the actual height", () => {
    const edgeBall = makeBall({
      x: RIGHT_PADDLE_X - PADDLE_WIDTH / 2 - BALL_RADIUS + 0.001,
      y: 0.5 + WIDE_HEIGHT / 2 - 0.005,
      vx: 1,
      speed: 0.5,
    });
    const paddles = { left: makePaddle(), right: makePaddle({ height: WIDE_HEIGHT }) };
    const result = checkPaddleCollision(edgeBall, paddles);

    expect(result.vx).toBeLessThan(0);
    // relativeHit must be scaled by the wide height: near-edge hit ≈ max angle (45°),
    // with constant-height scaling it would overshoot the clamp — vy ≈ sin(45°)
    expect(Math.abs(result.vy)).toBeLessThanOrEqual(Math.sin(Math.PI / 4) + 1e-9);
    expect(Math.abs(result.vy)).toBeGreaterThan(0.5);
  });

  it("2v2: wide front paddle deflects at its extended edge", () => {
    const ball = makeBall({
      x: LEFT_FRONT_X + PADDLE_WIDTH / 2 + BALL_RADIUS - 0.001,
      y: 0.5 + WIDE_HEIGHT / 2 - 0.005,
      vx: -1,
      speed: 0.5,
    });
    const paddles = {
      leftBack: makePaddle(),
      leftFront: makePaddle({ height: WIDE_HEIGHT }),
      rightFront: makePaddle(),
      rightBack: makePaddle(),
    };
    const result = checkPaddleCollision2v2(ball, paddles);

    expect(result.vx).toBeGreaterThan(0);
  });
});

// ─── checkScoring ────────────────────────────────────────────

describe("checkScoring", () => {
  it("returns 'right' when ball passes left edge", () => {
    const ball = makeBall({ x: BALL_RADIUS - 0.001 });
    expect(checkScoring(ball)).toBe("right");
  });

  it("returns 'left' when ball passes right edge", () => {
    const ball = makeBall({ x: 1 - BALL_RADIUS + 0.001 });
    expect(checkScoring(ball)).toBe("left");
  });

  it("returns null when ball is in play", () => {
    const ball = makeBall({ x: 0.5 });
    expect(checkScoring(ball)).toBeNull();
  });
});

// ─── movePaddle ──────────────────────────────────────────────

describe("movePaddle", () => {
  it("does not move paddle on 'none' input", () => {
    const paddle = makePaddle();
    const result = movePaddle(paddle, "none");

    expect(result).toBe(paddle); // same reference
  });

  it("moves paddle up (decreases y)", () => {
    const paddle = makePaddle({ y: 0.5 });
    const result = movePaddle(paddle, "up");

    expect(result.y).toBeLessThan(0.5);
  });

  it("moves paddle down (increases y)", () => {
    const paddle = makePaddle({ y: 0.5 });
    const result = movePaddle(paddle, "down");

    expect(result.y).toBeGreaterThan(0.5);
  });

  it("clamps paddle at top boundary", () => {
    const paddle = makePaddle({ y: PADDLE_HEIGHT / 2 + 0.001 });
    const result = movePaddle(paddle, "up");

    expect(result.y).toBeGreaterThanOrEqual(PADDLE_HEIGHT / 2);
  });

  it("clamps paddle at bottom boundary", () => {
    const paddle = makePaddle({ y: 1 - PADDLE_HEIGHT / 2 - 0.001 });
    const result = movePaddle(paddle, "down");

    expect(result.y).toBeLessThanOrEqual(1 - PADDLE_HEIGHT / 2);
  });
});

// ─── resetBall ───────────────────────────────────────────────

describe("resetBall", () => {
  it("places ball at center", () => {
    const ball = resetBall("left");
    expect(ball.x).toBe(0.5);
    expect(ball.y).toBe(0.5);
  });

  it("aims left when aimAt is left", () => {
    const ball = resetBall("left");
    expect(ball.vx).toBeLessThan(0);
  });

  it("aims right when aimAt is right", () => {
    const ball = resetBall("right");
    expect(ball.vx).toBeGreaterThan(0);
  });
});

// ─── createInitialBall / createInitialPaddle ─────────────────

describe("createInitialBall", () => {
  it("creates a ball at center", () => {
    const ball = createInitialBall();
    expect(ball.x).toBe(0.5);
    expect(ball.y).toBe(0.5);
    expect(ball.speed).toBeGreaterThan(0);
  });
});

describe("createInitialPaddle", () => {
  it("creates a paddle at center with correct height", () => {
    const paddle = createInitialPaddle();
    expect(paddle.y).toBe(0.5);
    expect(paddle.height).toBe(PADDLE_HEIGHT);
  });
});

// ─── Split-Zone Clamping ────────────────────────────────────

describe("movePaddleToTarget — split-zone clamping", () => {
  const paddle: Paddle = { y: 0.25, height: PADDLE_HEIGHT };
  const halfH = PADDLE_HEIGHT / 2;

  it("keeps back paddle edge at zone boundary (top zone)", () => {
    // Back paddle: zone [0, 0.5]
    const result = movePaddleToTarget(paddle, 0.5, 0, 0.5);
    // Center should be at 0.5 - halfH so bottom edge is exactly at 0.5
    expect(result.y).toBeCloseTo(0.5 - halfH);
  });

  it("keeps front paddle edge at zone boundary (bottom zone)", () => {
    const frontPaddle: Paddle = { y: 0.75, height: PADDLE_HEIGHT };
    // Front paddle: zone [0.5, 1]
    const result = movePaddleToTarget(frontPaddle, 0.5, 0.5, 1);
    // Center should be at 0.5 + halfH so top edge is exactly at 0.5
    expect(result.y).toBeCloseTo(0.5 + halfH);
  });

  it("prevents split-zone paddles from overlapping", () => {
    // Back paddle at max (target far down)
    const back = movePaddleToTarget(paddle, 1.0, 0, 0.5);
    // Front paddle at min (target far up)
    const front = movePaddleToTarget({ y: 0.75, height: PADDLE_HEIGHT }, 0.0, 0.5, 1);

    const backBottomEdge = back.y + halfH;
    const frontTopEdge = front.y - halfH;

    // Edges should touch (equal) but never overlap
    expect(backBottomEdge).toBeCloseTo(0.5);
    expect(frontTopEdge).toBeCloseTo(0.5);
    expect(backBottomEdge).toBeLessThanOrEqual(frontTopEdge + 0.001);
  });

  it("clamps to top of canvas in full range", () => {
    const result = movePaddleToTarget(paddle, 0, 0, 1);
    expect(result.y).toBeCloseTo(halfH);
  });

  it("clamps to bottom of canvas in full range", () => {
    const result = movePaddleToTarget(paddle, 1, 0, 1);
    expect(result.y).toBeCloseTo(1 - halfH);
  });
});

describe("movePaddleInZone — split-zone clamping", () => {
  const halfH = PADDLE_HEIGHT / 2;

  it("prevents back paddle from crossing zone boundary downward", () => {
    // Paddle at zone edge, moving down
    const paddle: Paddle = { y: 0.5 - halfH, height: PADDLE_HEIGHT };
    const result = movePaddleInZone(paddle, "down", false, 0, 0.5);
    // Should not exceed zoneMax - halfH
    expect(result.y).toBeLessThanOrEqual(0.5 - halfH + 0.001);
  });

  it("prevents front paddle from crossing zone boundary upward", () => {
    // Paddle at zone edge, moving up
    const paddle: Paddle = { y: 0.5 + halfH, height: PADDLE_HEIGHT };
    const result = movePaddleInZone(paddle, "up", false, 0.5, 1);
    // Should not go below zoneMin + halfH
    expect(result.y).toBeGreaterThanOrEqual(0.5 + halfH - 0.001);
  });
});

// ─── checkPaddleCollision2v2 ─────────────────────────────────

describe("checkPaddleCollision2v2", () => {
  const paddles2v2 = {
    leftBack: makePaddle(),
    leftFront: makePaddle(),
    rightFront: makePaddle(),
    rightBack: makePaddle(),
  };

  it("deflects ball off left front paddle (ball moving left)", () => {
    // Place ball slightly inside the paddle AABB
    const ball = makeBall({
      x: LEFT_FRONT_X,
      y: 0.5,
      vx: -1,
    });
    const result = checkPaddleCollision2v2(ball, paddles2v2);
    expect(result.vx).toBeGreaterThan(0); // deflected right
  });

  it("deflects ball off left back paddle when front is missed", () => {
    const ball = makeBall({
      x: LEFT_BACK_X,
      y: 0.5,
      vx: -1,
    });
    // Move front paddle out of the way
    const paddles = { ...paddles2v2, leftFront: makePaddle({ y: 0.1 }) };
    const result = checkPaddleCollision2v2(ball, paddles);
    expect(result.vx).toBeGreaterThan(0);
  });

  it("deflects ball off right front paddle (ball moving right)", () => {
    const ball = makeBall({
      x: RIGHT_FRONT_X,
      y: 0.5,
      vx: 1,
    });
    const result = checkPaddleCollision2v2(ball, paddles2v2);
    expect(result.vx).toBeLessThan(0); // deflected left
  });

  it("deflects ball off right back paddle when front is missed", () => {
    const ball = makeBall({
      x: RIGHT_BACK_X,
      y: 0.5,
      vx: 1,
    });
    const paddles = { ...paddles2v2, rightFront: makePaddle({ y: 0.1 }) };
    const result = checkPaddleCollision2v2(ball, paddles);
    expect(result.vx).toBeLessThan(0);
  });

  it("does not deflect when ball moves away from paddles", () => {
    // Ball at left paddle but moving right — no collision
    const ball = makeBall({
      x: LEFT_FRONT_X + PADDLE_WIDTH / 2 + BALL_RADIUS,
      y: 0.5,
      vx: 1,
    });
    const result = checkPaddleCollision2v2(ball, paddles2v2);
    expect(result.vx).toBe(1); // unchanged
  });

  it("does not deflect when ball is far from paddles", () => {
    const ball = makeBall({ x: 0.5, y: 0.5, vx: -1 });
    const result = checkPaddleCollision2v2(ball, paddles2v2);
    expect(result.vx).toBe(-1); // unchanged
  });

  it("increases ball speed on paddle hit", () => {
    const ball = makeBall({
      x: LEFT_FRONT_X,
      y: 0.5,
      vx: -1,
      speed: 0.5,
    });
    const result = checkPaddleCollision2v2(ball, paddles2v2);
    expect(result.speed).toBeCloseTo(0.5 + BALL_SPEED_INCREMENT);
  });

  it("prioritizes front paddle over back paddle", () => {
    // Ball at front paddle position, both paddles aligned at y=0.5
    const ball = makeBall({
      x: LEFT_FRONT_X,
      y: 0.5,
      vx: -1,
    });
    const result = checkPaddleCollision2v2(ball, paddles2v2);
    // Ball should bounce off front paddle — x set to right of front paddle
    expect(result.x).toBeCloseTo(LEFT_FRONT_X + PADDLE_WIDTH / 2 + BALL_RADIUS);
  });
});
