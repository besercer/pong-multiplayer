import { describe, it, expect } from "vitest";
import { initState, tick, type GameState } from "./hero-pong-canvas";

describe("initState", () => {
  it("places ball at center", () => {
    const s = initState(800, 400);
    expect(s.ballX).toBe(400);
    expect(s.ballY).toBe(200);
  });

  it("places paddles at vertical center", () => {
    const s = initState(800, 400);
    expect(s.leftY).toBe(200);
    expect(s.rightY).toBe(200);
  });

  it("gives ball non-zero velocity", () => {
    const s = initState(800, 400);
    expect(s.ballDx).not.toBe(0);
  });
});

describe("tick", () => {
  function makeState(overrides: Partial<GameState> = {}): GameState {
    return {
      ballX: 400,
      ballY: 200,
      ballDx: 3,
      ballDy: 0,
      leftY: 200,
      rightY: 200,
      ...overrides,
    };
  }

  it("moves ball by velocity", () => {
    const s = makeState({ ballDx: 3, ballDy: 2 });
    tick(s, 800, 400);
    expect(s.ballX).toBe(403);
    expect(s.ballY).toBe(202);
  });

  it("bounces ball off top wall", () => {
    const s = makeState({ ballY: 3, ballDy: -5 });
    tick(s, 800, 400);
    expect(s.ballDy).toBeGreaterThan(0);
  });

  it("bounces ball off bottom wall", () => {
    const s = makeState({ ballY: 397, ballDy: 5 });
    tick(s, 800, 400);
    expect(s.ballDy).toBeLessThan(0);
  });

  it("clamps paddles within bounds", () => {
    const s = makeState({ leftY: -10, rightY: 500 });
    tick(s, 800, 400);
    expect(s.leftY).toBeGreaterThanOrEqual(30); // PADDLE_HEIGHT / 2
    expect(s.rightY).toBeLessThanOrEqual(370); // h - PADDLE_HEIGHT / 2
  });

  it("resets ball when it goes offscreen left", () => {
    const s = makeState({ ballX: -25 });
    tick(s, 800, 400);
    expect(s.ballX).toBe(400); // reset to center
  });

  it("resets ball when it goes offscreen right", () => {
    const s = makeState({ ballX: 825 });
    tick(s, 800, 400);
    expect(s.ballX).toBe(400);
  });

  it("reverses ball on left paddle collision", () => {
    // Ball hitting the left paddle zone
    const s = makeState({
      ballX: 28 + 6, // PADDLE_MARGIN + PADDLE_WIDTH + BALL_RADIUS
      ballDx: -3,
      ballY: 200,
      leftY: 200,
    });
    tick(s, 800, 400);
    expect(s.ballDx).toBeGreaterThan(0);
  });
});
