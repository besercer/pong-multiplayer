import { describe, it, expect } from "vitest";
import type { Ball, GameState, PowerUp } from "@/types/game";
import { PADDLE_HEIGHT, BALL_RADIUS, POWERUP_COLLISION_RADIUS, POWERUP_MAX_ON_FIELD, POWERUP_DURATION_MS } from "./constants";
import {
  trySpawnPowerUp,
  checkPowerUpCollision,
  getCollectorSide,
  applyPowerUp,
  tickEffects,
  checkShieldBlock,
  cleanupOnScore,
  resetSpawnTimer,
  isControlInverted,
  applyCurveBall,
} from "./powerups";

// ─── Helpers ────────────────────────────────────────────────

function createGameState(overrides: Partial<GameState> = {}): GameState {
  return {
    phase: "playing",
    tick: 100,
    ball: { x: 0.5, y: 0.5, vx: 0.5, vy: 0.3, speed: 0.5 },
    paddles: {
      left: { y: 0.5, height: PADDLE_HEIGHT },
      right: { y: 0.5, height: PADDLE_HEIGHT },
    },
    score: { left: 0, right: 0, limit: 5 },
    countdown: 0,
    rallies: 5,
    ...overrides,
  };
}

function createPowerUp(overrides: Partial<PowerUp> = {}): PowerUp {
  return {
    id: "pu-test",
    type: "wide-paddle",
    x: 0.5,
    y: 0.5,
    spawnedAt: Date.now(),
    ...overrides,
  };
}

function createBallAt(x: number, y: number, vx = 0.5, vy = 0.3): Ball {
  return { x, y, vx, vy, speed: Math.sqrt(vx * vx + vy * vy) };
}

// ─── Tests ──────────────────────────────────────────────────

describe("Power-Up Spawning", () => {
  it("spawns a power-up when timer has elapsed", () => {
    const state = createGameState();
    const result = trySpawnPowerUp(state, 20_000, 0);
    expect(result.state.powerUps).toBeDefined();
    expect(result.state.powerUps!.length).toBe(1);
  });

  it("does not spawn when already at max", () => {
    const state = createGameState({
      powerUps: [
        createPowerUp({ id: "pu-1" }),
        createPowerUp({ id: "pu-2" }),
      ],
    });
    const result = trySpawnPowerUp(state, 20_000, 0);
    expect(result.state.powerUps!.length).toBe(POWERUP_MAX_ON_FIELD);
  });

  it("spawns power-up in center 60% of field", () => {
    const state = createGameState();
    const result = trySpawnPowerUp(state, 20_000, 0);
    const pu = result.state.powerUps![0];
    expect(pu.x).toBeGreaterThanOrEqual(0.2);
    expect(pu.x).toBeLessThanOrEqual(0.8);
    expect(pu.y).toBeGreaterThanOrEqual(0.15);
    expect(pu.y).toBeLessThanOrEqual(0.85);
  });

  it("generates a valid power-up type", () => {
    const validTypes = ["wide-paddle", "shrink-opponent", "speed-ball", "slow-ball", "shield", "multi-ball", "invert-controls", "curve-ball"];
    const state = createGameState();
    const result = trySpawnPowerUp(state, 20_000, 0);
    expect(validTypes).toContain(result.state.powerUps![0].type);
  });

  it("does not spawn before timer elapses", () => {
    const state = createGameState();
    const nextSpawn = resetSpawnTimer(100_000); // Far in the future
    const result = trySpawnPowerUp(state, 50_000, nextSpawn);
    expect(result.state.powerUps ?? []).toHaveLength(0);
  });

  it("returns updated nextSpawnTime after spawning", () => {
    const state = createGameState();
    const result = trySpawnPowerUp(state, 20_000, 0);
    expect(result.nextSpawnTime).toBeGreaterThan(20_000);
  });
});

describe("Power-Up Collision Detection", () => {
  it("detects collision when ball touches power-up", () => {
    const ball = createBallAt(0.5, 0.5);
    const powerUps = [createPowerUp({ x: 0.5, y: 0.5 })];
    const result = checkPowerUpCollision(ball, powerUps);
    expect(result).not.toBeNull();
    expect(result!.id).toBe("pu-test");
  });

  it("detects collision at exact boundary distance", () => {
    const dist = BALL_RADIUS + POWERUP_COLLISION_RADIUS - 0.001;
    const ball = createBallAt(0.5, 0.5);
    const powerUps = [createPowerUp({ x: 0.5 + dist, y: 0.5 })];
    const result = checkPowerUpCollision(ball, powerUps);
    expect(result).not.toBeNull();
  });

  it("does not detect collision outside collision radius", () => {
    const dist = BALL_RADIUS + POWERUP_COLLISION_RADIUS + 0.001;
    const ball = createBallAt(0.5, 0.5);
    const powerUps = [createPowerUp({ x: 0.5 + dist, y: 0.5 })];
    const result = checkPowerUpCollision(ball, powerUps);
    expect(result).toBeNull();
  });

  it("returns null when no collision", () => {
    const ball = createBallAt(0.1, 0.1);
    const powerUps = [createPowerUp({ x: 0.9, y: 0.9 })];
    const result = checkPowerUpCollision(ball, powerUps);
    expect(result).toBeNull();
  });

  it("returns first colliding power-up", () => {
    const ball = createBallAt(0.5, 0.5);
    const powerUps = [
      createPowerUp({ id: "pu-1", x: 0.5, y: 0.5 }),
      createPowerUp({ id: "pu-2", x: 0.5, y: 0.5 }),
    ];
    const result = checkPowerUpCollision(ball, powerUps);
    expect(result!.id).toBe("pu-1");
  });
});

describe("getCollectorSide", () => {
  it("returns left when ball moves right", () => {
    expect(getCollectorSide(createBallAt(0.5, 0.5, 0.5, 0))).toBe("left");
  });

  it("returns right when ball moves left", () => {
    expect(getCollectorSide(createBallAt(0.5, 0.5, -0.5, 0))).toBe("right");
  });
});

describe("applyPowerUp", () => {
  it("wide-paddle increases collector paddle height", () => {
    const state = createGameState({ powerUps: [createPowerUp({ type: "wide-paddle" })] });
    const result = applyPowerUp(state, state.powerUps![0], "left", Date.now());
    expect(result.paddles.left.height).toBeGreaterThan(PADDLE_HEIGHT);
    expect(result.powerUps).toHaveLength(0);
  });

  it("shrink-opponent decreases opponent paddle height", () => {
    const state = createGameState({ powerUps: [createPowerUp({ type: "shrink-opponent" })] });
    const result = applyPowerUp(state, state.powerUps![0], "left", Date.now());
    expect(result.paddles.right.height).toBeLessThan(PADDLE_HEIGHT);
  });

  it("speed-ball increases ball speed", () => {
    const state = createGameState({ powerUps: [createPowerUp({ type: "speed-ball" })] });
    const originalSpeed = state.ball.speed;
    const result = applyPowerUp(state, state.powerUps![0], "left", Date.now());
    expect(result.ball.speed).toBeGreaterThan(originalSpeed);
  });

  it("slow-ball decreases ball speed", () => {
    const state = createGameState({ powerUps: [createPowerUp({ type: "slow-ball" })] });
    const originalSpeed = state.ball.speed;
    const result = applyPowerUp(state, state.powerUps![0], "left", Date.now());
    expect(result.ball.speed).toBeLessThan(originalSpeed);
  });

  it("shield adds shield on collector side", () => {
    const state = createGameState({ powerUps: [createPowerUp({ type: "shield" })] });
    const result = applyPowerUp(state, state.powerUps![0], "left", Date.now());
    expect(result.shields).toBeDefined();
    expect(result.shields!.some((s) => s.side === "left" && s.active)).toBe(true);
  });

  it("multi-ball spawns an extra ball", () => {
    const state = createGameState({ powerUps: [createPowerUp({ type: "multi-ball" })] });
    const result = applyPowerUp(state, state.powerUps![0], "left", Date.now());
    expect(result.extraBalls).toBeDefined();
    expect(result.extraBalls!.length).toBe(1);
  });

  it("multi-ball does not exceed 2 extra balls", () => {
    const state = createGameState({
      powerUps: [createPowerUp({ type: "multi-ball" })],
      extraBalls: [
        createBallAt(0.3, 0.3),
        createBallAt(0.7, 0.7),
      ],
    });
    const result = applyPowerUp(state, state.powerUps![0], "left", Date.now());
    expect(result.extraBalls!.length).toBe(2); // unchanged
  });

  it("removes collected power-up from field", () => {
    const pu = createPowerUp({ id: "pu-collect" });
    const state = createGameState({
      powerUps: [pu, createPowerUp({ id: "pu-other" })],
    });
    const result = applyPowerUp(state, pu, "left", Date.now());
    expect(result.powerUps!.length).toBe(1);
    expect(result.powerUps![0].id).toBe("pu-other");
  });
});

describe("tickEffects", () => {
  it("removes expired effects", () => {
    const now = Date.now();
    const state = createGameState({
      activeEffects: [
        { type: "wide-paddle", playerId: "", side: "left", expiresAt: now - 100 },
      ],
      paddles: {
        left: { y: 0.5, height: PADDLE_HEIGHT * 1.5 },
        right: { y: 0.5, height: PADDLE_HEIGHT },
      },
    });
    const result = tickEffects(state, now);
    expect(result.activeEffects).toBeUndefined();
    expect(result.paddles.left.height).toBe(PADDLE_HEIGHT);
  });

  it("keeps non-expired effects", () => {
    const now = Date.now();
    const state = createGameState({
      activeEffects: [
        { type: "wide-paddle", playerId: "", side: "left", expiresAt: now + POWERUP_DURATION_MS },
      ],
    });
    const result = tickEffects(state, now);
    expect(result.activeEffects).toHaveLength(1);
  });

  it("reverts speed-ball on expiration", () => {
    const now = Date.now();
    const boostedSpeed = 0.5 * 1.4;
    const state = createGameState({
      ball: { x: 0.5, y: 0.5, vx: 0.5 * 1.4, vy: 0.3 * 1.4, speed: boostedSpeed },
      activeEffects: [
        { type: "speed-ball", playerId: "", side: "left", expiresAt: now - 100 },
      ],
    });
    const result = tickEffects(state, now);
    expect(result.ball.speed).toBeCloseTo(0.5, 1);
  });

  it("returns state unchanged when no effects", () => {
    const state = createGameState();
    const result = tickEffects(state, Date.now());
    expect(result).toBe(state);
  });
});

describe("Shield", () => {
  it("blocks scoring and consumes shield", () => {
    const shields = [{ side: "left" as const, active: true }];
    const result = checkShieldBlock(shields, "right"); // right scores → left defends
    expect(result.blocked).toBe(true);
    expect(result.shields).toBeUndefined(); // consumed
  });

  it("does not block when no shield on defending side", () => {
    const shields = [{ side: "right" as const, active: true }];
    const result = checkShieldBlock(shields, "right"); // right scores → left defends
    expect(result.blocked).toBe(false);
  });

  it("returns unblocked when no shields", () => {
    const result = checkShieldBlock(undefined, "left");
    expect(result.blocked).toBe(false);
  });
});

describe("cleanupOnScore", () => {
  it("removes all power-ups and effects", () => {
    const state = createGameState({
      powerUps: [createPowerUp()],
      activeEffects: [
        { type: "wide-paddle", playerId: "", side: "left", expiresAt: Date.now() + 5000 },
      ],
      extraBalls: [createBallAt(0.3, 0.3)],
      paddles: {
        left: { y: 0.5, height: PADDLE_HEIGHT * 1.5 },
        right: { y: 0.5, height: PADDLE_HEIGHT },
      },
    });
    const result = cleanupOnScore(state);
    expect(result.powerUps).toBeUndefined();
    expect(result.activeEffects).toBeUndefined();
    expect(result.extraBalls).toBeUndefined();
    expect(result.paddles.left.height).toBe(PADDLE_HEIGHT);
  });

  it("preserves shields across score", () => {
    const state = createGameState({
      shields: [{ side: "left", active: true }],
    });
    const result = cleanupOnScore(state);
    expect(result.shields).toBeDefined();
    expect(result.shields!.length).toBe(1);
  });
});

describe("Same-type effect stacking prevention", () => {
  it("replaces existing wide-paddle effect instead of stacking", () => {
    const now = Date.now();
    const state = createGameState({
      powerUps: [createPowerUp({ type: "wide-paddle" })],
      activeEffects: [
        { type: "wide-paddle", playerId: "", side: "left", expiresAt: now + 2000 },
      ],
      paddles: {
        left: { y: 0.5, height: PADDLE_HEIGHT * 1.5 },
        right: { y: 0.5, height: PADDLE_HEIGHT },
      },
    });
    const result = applyPowerUp(state, createPowerUp({ type: "wide-paddle" }), "left", now);
    // Should have exactly 1 wide-paddle effect (replaced, not stacked)
    const wideEffects = result.activeEffects!.filter((e) => e.type === "wide-paddle");
    expect(wideEffects).toHaveLength(1);
    // New effect should have fresh expiry
    expect(wideEffects[0].expiresAt).toBe(now + POWERUP_DURATION_MS);
  });

  it("replaces existing speed-ball effect and reverts old speed before applying new", () => {
    const now = Date.now();
    const baseSpeed = 0.5;
    const boostedSpeed = baseSpeed * 1.4;
    const state = createGameState({
      powerUps: [createPowerUp({ type: "speed-ball" })],
      ball: { x: 0.5, y: 0.5, vx: boostedSpeed, vy: 0.3, speed: boostedSpeed },
      activeEffects: [
        { type: "speed-ball", playerId: "", side: "left", expiresAt: now + 2000 },
      ],
    });
    const result = applyPowerUp(state, createPowerUp({ type: "speed-ball" }), "left", now);
    // Speed should be base * 1.4 (not base * 1.4 * 1.4)
    expect(result.ball.speed).toBeCloseTo(baseSpeed * 1.4, 5);
    const speedEffects = result.activeEffects!.filter((e) => e.type === "speed-ball");
    expect(speedEffects).toHaveLength(1);
  });

  it("allows different effect types simultaneously", () => {
    const now = Date.now();
    const state = createGameState({
      powerUps: [createPowerUp({ type: "wide-paddle" })],
      activeEffects: [
        { type: "speed-ball", playerId: "", side: "left", expiresAt: now + 5000 },
      ],
    });
    const result = applyPowerUp(state, createPowerUp({ type: "wide-paddle" }), "left", now);
    expect(result.activeEffects).toHaveLength(2);
  });
});

describe("resetSpawnTimer", () => {
  it("returns a future timestamp", () => {
    const now = 10_000;
    const next = resetSpawnTimer(now);
    expect(next).toBeGreaterThan(now);
  });
});

// ─── New Power-Ups (#265) ────────────────────────────────────

describe("invert-controls power-up (#265)", () => {
  it("afflicts the opponent side", () => {
    const state = createGameState();
    const pu: PowerUp = { id: "pu-1", type: "invert-controls", x: 0.5, y: 0.5, spawnedAt: 0 };
    const result = applyPowerUp({ ...state, powerUps: [pu] }, pu, "left", 1000);

    const effect = result.activeEffects!.find((e) => e.type === "invert-controls");
    expect(effect).toBeDefined();
    expect(effect!.side).toBe("right");
    expect(isControlInverted(result, "right")).toBe(true);
    expect(isControlInverted(result, "left")).toBe(false);
  });

  it("expires without residual state", () => {
    const state = createGameState();
    const pu: PowerUp = { id: "pu-1", type: "invert-controls", x: 0.5, y: 0.5, spawnedAt: 0 };
    const applied = applyPowerUp({ ...state, powerUps: [pu] }, pu, "left", 1000);

    const after = tickEffects(applied, 1000 + POWERUP_DURATION_MS + 1);
    expect(isControlInverted(after, "right")).toBe(false);
    expect(after.activeEffects).toBeUndefined();
  });
});

describe("curve-ball power-up (#265)", () => {
  it("rotates velocity while preserving speed", () => {
    const state = createGameState();
    const pu: PowerUp = { id: "pu-1", type: "curve-ball", x: 0.5, y: 0.5, spawnedAt: 0 };
    const applied = applyPowerUp({ ...state, powerUps: [pu] }, pu, "left", 1000);

    const before = applied.ball;
    const speedBefore = Math.hypot(before.vx, before.vy);
    const curved = applyCurveBall(before, applied);

    expect(curved.vx).not.toBe(before.vx);
    expect(Math.hypot(curved.vx, curved.vy)).toBeCloseTo(speedBefore, 10);
  });

  it("curves in opposite directions per collector side", () => {
    const state = createGameState();
    const puL: PowerUp = { id: "pu-1", type: "curve-ball", x: 0.5, y: 0.5, spawnedAt: 0 };
    const leftApplied = applyPowerUp({ ...state, powerUps: [puL] }, puL, "left", 1000);
    const rightApplied = applyPowerUp({ ...state, powerUps: [puL] }, puL, "right", 1000);

    const leftCurve = applyCurveBall(leftApplied.ball, leftApplied);
    const rightCurve = applyCurveBall(rightApplied.ball, rightApplied);
    expect(Math.sign(leftCurve.vy - leftApplied.ball.vy)).toBe(
      -Math.sign(rightCurve.vy - rightApplied.ball.vy),
    );
  });

  it("does nothing without an active effect", () => {
    const state = createGameState();
    expect(applyCurveBall(state.ball, state)).toEqual(state.ball);
  });
});
