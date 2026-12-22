import { describe, it, expect } from "vitest";
import type { Ball, PolygonPlayerState } from "../../../types/game";
import { createPolygon, getEdge, edgeMidpoint, edgeInwardNormal, edgeOutwardNormal, vec2Length } from "./geometry";
import {
  moveBall,
  checkPolygonCollision,
  createInitialBall,
  resetBallTowardSide,
  movePolygonPaddle,
  movePolygonPaddleToTarget,
  isBallOutOfBounds,
  findClosestSide,
} from "./physics";
import { POLY_BALL_INITIAL_SPEED, POLY_BALL_RADIUS, POLY_PADDLE_LENGTH, POLY_PADDLE_THICKNESS, POLY_DELTA_TIME } from "./constants";

// ─── Helpers ────────────────────────────────────────────────────

function createTestPlayer(sideIndex: number, paddlePos = 0.5, paddleLength = POLY_PADDLE_LENGTH): PolygonPlayerState {
  return {
    playerId: `player-${sideIndex}`,
    displayName: `Player ${sideIndex}`,
    sideIndex,
    paddlePos,
    paddleLength,
    goalsConceded: 0,
    eliminated: false,
    paddleColor: "#ffffff",
  };
}

function createPlayersForPolygon(sides: number): PolygonPlayerState[] {
  return Array.from({ length: sides }, (_, i) => createTestPlayer(i));
}

// ─── Ball Movement ──────────────────────────────────────────────

describe("moveBall", () => {
  it("moves ball by velocity * speed * deltaTime", () => {
    const ball: Ball = { x: 0.5, y: 0.5, vx: 1, vy: 0, speed: 0.4 };
    const moved = moveBall(ball);
    expect(moved.x).toBeCloseTo(0.5 + 1 * 0.4 * POLY_DELTA_TIME, 5);
    expect(moved.y).toBeCloseTo(0.5, 5);
  });

  it("moves diagonally", () => {
    const ball: Ball = { x: 0.5, y: 0.5, vx: 0.707, vy: 0.707, speed: 0.4 };
    const moved = moveBall(ball);
    expect(moved.x).toBeGreaterThan(0.5);
    expect(moved.y).toBeGreaterThan(0.5);
  });

  it("does not move if speed is zero", () => {
    const ball: Ball = { x: 0.5, y: 0.5, vx: 1, vy: 1, speed: 0 };
    const moved = moveBall(ball);
    expect(moved.x).toBe(0.5);
    expect(moved.y).toBe(0.5);
  });
});

// ─── Collision Detection ────────────────────────────────────────

describe("checkPolygonCollision", () => {
  it("returns no collision for ball at center", () => {
    const poly = createPolygon(6);
    const players = createPlayersForPolygon(6);
    const ball: Ball = { x: 0.5, y: 0.5, vx: 1, vy: 0, speed: 0.4 };

    const result = checkPolygonCollision(ball, poly, players, new Set());
    expect(result.type).toBe("none");
  });

  it("detects paddle hit when ball is near edge within paddle range", () => {
    const poly = createPolygon(4); // square
    const players = createPlayersForPolygon(4);

    // Move ball very close to edge 1 (right side of square), heading toward it
    const edge = getEdge(poly, 1);
    const mid = edgeMidpoint(edge);
    const outNormal = edgeOutwardNormal(edge, poly.center);

    // Position ball just inside the edge, very close
    const ball: Ball = {
      x: mid.x - outNormal.x * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      y: mid.y - outNormal.y * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      vx: outNormal.x, // moving toward the edge
      vy: outNormal.y,
      speed: 0.4,
    };

    const result = checkPolygonCollision(ball, poly, players, new Set());
    expect(result.type).toBe("paddle");
    if (result.type === "paddle") {
      expect(result.sideIndex).toBe(1);
    }
  });

  it("detects goal when ball passes edge outside paddle range", () => {
    const poly = createPolygon(4);
    // Player with very small paddle at one end of the edge
    const players = createPlayersForPolygon(4);
    players[1].paddlePos = 0.1; // paddle far from center
    players[1].paddleLength = 0.1; // tiny paddle

    const edge = getEdge(poly, 1);
    const mid = edgeMidpoint(edge);
    const outNormal = edgeOutwardNormal(edge, poly.center);

    // Ball near the middle of the edge (where paddle is NOT)
    const ball: Ball = {
      x: mid.x - outNormal.x * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      y: mid.y - outNormal.y * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      vx: outNormal.x,
      vy: outNormal.y,
      speed: 0.4,
    };

    const result = checkPolygonCollision(ball, poly, players, new Set());
    expect(result.type).toBe("goal");
    if (result.type === "goal") {
      expect(result.sideIndex).toBe(1);
    }
  });

  it("bounces off wall (eliminated player side)", () => {
    const poly = createPolygon(4);
    const players = createPlayersForPolygon(4);
    const wallSides = new Set([1]); // side 1 is a wall

    const edge = getEdge(poly, 1);
    const mid = edgeMidpoint(edge);
    const outNormal = edgeOutwardNormal(edge, poly.center);

    const ball: Ball = {
      x: mid.x - outNormal.x * (POLY_BALL_RADIUS + 0.005),
      y: mid.y - outNormal.y * (POLY_BALL_RADIUS + 0.005),
      vx: outNormal.x,
      vy: outNormal.y,
      speed: 0.4,
    };

    const result = checkPolygonCollision(ball, poly, players, wallSides);
    expect(result.type).toBe("wall");
    if (result.type === "wall") {
      expect(result.sideIndex).toBe(1);
      // Ball should be heading back inward
      const inNormal = edgeInwardNormal(edge, poly.center);
      const dot = result.ball.vx * inNormal.x + result.ball.vy * inNormal.y;
      expect(dot).toBeGreaterThan(0);
    }
  });

  it("does not detect collision when ball moves away from edge", () => {
    const poly = createPolygon(4);
    const players = createPlayersForPolygon(4);

    const edge = getEdge(poly, 1);
    const mid = edgeMidpoint(edge);
    const inNormal = edgeInwardNormal(edge, poly.center);

    // Ball near edge but moving INWARD (away from edge)
    const outNormal = edgeOutwardNormal(edge, poly.center);
    const ball: Ball = {
      x: mid.x - outNormal.x * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      y: mid.y - outNormal.y * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      vx: inNormal.x, // moving inward
      vy: inNormal.y,
      speed: 0.4,
    };

    const result = checkPolygonCollision(ball, poly, players, new Set());
    expect(result.type).toBe("none");
  });
});

// ─── Ball Deflection ────────────────────────────────────────────

describe("paddle deflection", () => {
  it("deflected ball moves away from the edge", () => {
    const poly = createPolygon(6);
    const players = createPlayersForPolygon(6);

    // Place ball near edge 0
    const edge = getEdge(poly, 0);
    const mid = edgeMidpoint(edge);
    const outNormal = edgeOutwardNormal(edge, poly.center);

    const ball: Ball = {
      x: mid.x - outNormal.x * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      y: mid.y - outNormal.y * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      vx: outNormal.x,
      vy: outNormal.y,
      speed: 0.4,
    };

    const result = checkPolygonCollision(ball, poly, players, new Set());
    if (result.type === "paddle") {
      const inNormal = edgeInwardNormal(edge, poly.center);
      const dot = result.ball.vx * inNormal.x + result.ball.vy * inNormal.y;
      expect(dot).toBeGreaterThan(0); // moving inward
    }
  });

  it("deflected ball speed is normalized", () => {
    const poly = createPolygon(6);
    const players = createPlayersForPolygon(6);

    const edge = getEdge(poly, 0);
    const mid = edgeMidpoint(edge);
    const outNormal = edgeOutwardNormal(edge, poly.center);

    const ball: Ball = {
      x: mid.x - outNormal.x * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      y: mid.y - outNormal.y * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      vx: outNormal.x,
      vy: outNormal.y,
      speed: 0.4,
    };

    const result = checkPolygonCollision(ball, poly, players, new Set());
    if (result.type === "paddle") {
      const velMag = vec2Length({ x: result.ball.vx, y: result.ball.vy });
      expect(velMag).toBeCloseTo(1, 1); // direction vector should be ~unit length
    }
  });
});

// ─── Ball Reset ─────────────────────────────────────────────────

describe("createInitialBall", () => {
  it("creates ball at center with initial speed", () => {
    const ball = createInitialBall();
    expect(ball.x).toBe(0.5);
    expect(ball.y).toBe(0.5);
    expect(ball.speed).toBe(POLY_BALL_INITIAL_SPEED);
  });

  it("creates ball with unit direction vector", () => {
    const ball = createInitialBall();
    const mag = vec2Length({ x: ball.vx, y: ball.vy });
    expect(mag).toBeCloseTo(1, 5);
  });

  it("accepts custom center", () => {
    const ball = createInitialBall({ x: 0.3, y: 0.7 });
    expect(ball.x).toBe(0.3);
    expect(ball.y).toBe(0.7);
  });
});

describe("resetBallTowardSide", () => {
  it("creates ball aimed toward specified side", () => {
    const poly = createPolygon(6);

    for (let i = 0; i < 6; i++) {
      const ball = resetBallTowardSide(poly, i);
      expect(ball.x).toBe(poly.center.x);
      expect(ball.y).toBe(poly.center.y);
      expect(ball.speed).toBe(POLY_BALL_INITIAL_SPEED);

      // Direction should roughly point toward the edge midpoint
      const edge = getEdge(poly, i);
      const mid = edgeMidpoint(edge);
      const dirToMid = { x: mid.x - poly.center.x, y: mid.y - poly.center.y };
      const dot = ball.vx * dirToMid.x + ball.vy * dirToMid.y;
      expect(dot).toBeGreaterThan(0); // ball moves toward the target side
    }
  });
});

// ─── Paddle Movement ────────────────────────────────────────────

describe("movePolygonPaddle", () => {
  it("moves paddle in 'up' direction (toward t=0)", () => {
    const player = createTestPlayer(0, 0.5);
    const moved = movePolygonPaddle(player, "up", false);
    expect(moved.paddlePos).toBeLessThan(0.5);
  });

  it("moves paddle in 'down' direction (toward t=1)", () => {
    const player = createTestPlayer(0, 0.5);
    const moved = movePolygonPaddle(player, "down", false);
    expect(moved.paddlePos).toBeGreaterThan(0.5);
  });

  it("does not move paddle on 'none' direction", () => {
    const player = createTestPlayer(0, 0.5);
    const moved = movePolygonPaddle(player, "none", false);
    expect(moved.paddlePos).toBe(0.5);
  });

  it("sprint moves paddle faster", () => {
    const player = createTestPlayer(0, 0.5);
    const normal = movePolygonPaddle(player, "down", false);
    const sprint = movePolygonPaddle(player, "down", true);
    expect(sprint.paddlePos).toBeGreaterThan(normal.paddlePos);
  });

  it("clamps paddle to edge bounds", () => {
    const player = createTestPlayer(0, 0.01, 0.2);
    const moved = movePolygonPaddle(player, "up", false);
    expect(moved.paddlePos).toBeGreaterThanOrEqual(player.paddleLength / 2);

    const playerAtEnd = createTestPlayer(0, 0.99, 0.2);
    const movedEnd = movePolygonPaddle(playerAtEnd, "down", false);
    expect(movedEnd.paddlePos).toBeLessThanOrEqual(1 - playerAtEnd.paddleLength / 2);
  });
});

describe("movePolygonPaddleToTarget", () => {
  it("moves paddle to target position", () => {
    const player = createTestPlayer(0, 0.5);
    const moved = movePolygonPaddleToTarget(player, 0.7);
    expect(moved.paddlePos).toBeCloseTo(0.7, 5);
  });

  it("clamps to valid range", () => {
    const player = createTestPlayer(0, 0.5, 0.25);
    const movedLow = movePolygonPaddleToTarget(player, 0);
    expect(movedLow.paddlePos).toBeGreaterThanOrEqual(0.125);

    const movedHigh = movePolygonPaddleToTarget(player, 1);
    expect(movedHigh.paddlePos).toBeLessThanOrEqual(0.875);
  });
});

// ─── Out-of-Bounds & Closest Side ───────────────────────────────

describe("isBallOutOfBounds", () => {
  it("ball at center is not out of bounds", () => {
    const poly = createPolygon(6);
    const ball: Ball = { x: 0.5, y: 0.5, vx: 0, vy: 0, speed: 0 };
    expect(isBallOutOfBounds(ball, poly)).toBe(false);
  });

  it("ball far outside is out of bounds", () => {
    const poly = createPolygon(6);
    const ball: Ball = { x: 0, y: 0, vx: 0, vy: 0, speed: 0 };
    expect(isBallOutOfBounds(ball, poly)).toBe(true);
  });
});

describe("findClosestSide", () => {
  it("finds the correct closest side", () => {
    const poly = createPolygon(4); // square

    // Ball near top edge (side 0)
    const edge0 = getEdge(poly, 0);
    const mid0 = edgeMidpoint(edge0);
    const ball: Ball = { x: mid0.x, y: mid0.y, vx: 0, vy: 0, speed: 0 };
    expect(findClosestSide(ball, poly)).toBe(0);
  });
});

// ─── wallSides Regression Tests (AC3 for #133) ──────────────────

describe("wallSides derived from eliminated players", () => {
  function makeBallNearEdge(poly: ReturnType<typeof createPolygon>, sideIndex: number): Ball {
    const edge = getEdge(poly, sideIndex);
    const mid = edgeMidpoint(edge);
    const outNormal = edgeOutwardNormal(edge, poly.center);
    return {
      x: mid.x - outNormal.x * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      y: mid.y - outNormal.y * (POLY_BALL_RADIUS + POLY_PADDLE_THICKNESS * 0.5),
      vx: outNormal.x,
      vy: outNormal.y,
      speed: 0.4,
    };
  }

  it("ball bounces off eliminated player side (sideIndex used as wall)", () => {
    const poly = createPolygon(5);
    const players = createPlayersForPolygon(5);
    players[2].eliminated = true;

    // wallSides derived: side 2 is a wall
    const wallSides = new Set(players.filter((p) => p.eliminated).map((p) => p.sideIndex));

    const ball = makeBallNearEdge(poly, 2);
    const result = checkPolygonCollision(ball, poly, players, wallSides);
    expect(result.type).toBe("wall");
  });

  it("ball scores goal on active side with no paddle coverage", () => {
    const poly = createPolygon(5);
    const players = createPlayersForPolygon(5);
    // Only side 2 is eliminated
    players[2].eliminated = true;
    // Side 3 is active but paddle is out of the way
    players[3].paddlePos = 0.05;
    players[3].paddleLength = 0.05;

    const wallSides = new Set(players.filter((p) => p.eliminated).map((p) => p.sideIndex));

    const ball = makeBallNearEdge(poly, 3);
    const result = checkPolygonCollision(ball, poly, players, wallSides);
    expect(result.type).toBe("goal");
    if (result.type === "goal") expect(result.sideIndex).toBe(3);
  });

  it("after polygon reshape, eliminated players with sideIndex -1 produce no walls", () => {
    // Simulate post-reshape state: eliminated player has sideIndex -1
    const poly = createPolygon(3); // new polygon after reshape
    const players = createPlayersForPolygon(3);
    // Add an eliminated player with sideIndex -1 (post-reshape)
    players.push({
      playerId: "eliminated",
      displayName: "Eliminated",
      sideIndex: -1, // invalid after reshape
      paddlePos: 0.5,
      paddleLength: POLY_PADDLE_LENGTH,
      goalsConceded: 5,
      eliminated: true,
      paddleColor: "#ff0000",
    });

    const wallSides = new Set(
      players.filter((p) => p.eliminated && p.sideIndex >= 0).map((p) => p.sideIndex),
    );

    // wallSides should be empty (no valid wall sides)
    expect(wallSides.size).toBe(0);

    // Ball on any active side should NOT bounce as wall
    const ball = makeBallNearEdge(poly, 0);
    const result = checkPolygonCollision(ball, poly, players.filter((p) => !p.eliminated), wallSides);
    expect(result.type).toBe("paddle"); // active player, should be paddle hit
  });
});
