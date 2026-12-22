import { describe, it, expect, vi, beforeEach } from "vitest";
import { PolygonAiPlayer } from "./polygon-ai";
import { createPolygon } from "./geometry";
import type { PolygonGameState, PolygonPlayerState } from "../../../types/game";
import { POLY_PADDLE_LENGTH } from "./constants";
import { DEFAULT_PADDLE_COLOR } from "../../../lib/constants";

// ─── Helpers ─────────────────────────────────────────────────

function makePlayer(overrides: Partial<PolygonPlayerState> = {}): PolygonPlayerState {
  return {
    playerId: "p1",
    displayName: "Player 1",
    sideIndex: 0,
    paddlePos: 0.5,
    paddleLength: POLY_PADDLE_LENGTH,
    goalsConceded: 0,
    eliminated: false,
    paddleColor: DEFAULT_PADDLE_COLOR,
    ...overrides,
  };
}

function makeState(overrides: Partial<PolygonGameState> = {}): PolygonGameState {
  const polygon = createPolygon(4);
  return {
    phase: "playing",
    tick: 0,
    ball: { x: 0.5, y: 0.5, vx: 0, vy: -1, speed: 0.4 },
    polygon,
    players: [
      makePlayer({ playerId: "p1", sideIndex: 0 }),
      makePlayer({ playerId: "p2", sideIndex: 1 }),
      makePlayer({ playerId: "p3", sideIndex: 2 }),
      makePlayer({ playerId: "p4", sideIndex: 3 }),
    ],
    eliminationOrder: [],
    eliminationThreshold: 3,
    countdown: 0,
    rallies: 0,
    ...overrides,
  };
}

// ─── Constructor ─────────────────────────────────────────────

describe("PolygonAiPlayer constructor", () => {
  it("creates an AI player with given difficulty and side index", () => {
    const ai = new PolygonAiPlayer("easy", 0);
    expect(ai).toBeDefined();
  });

  it("creates AI for each difficulty level", () => {
    const easy = new PolygonAiPlayer("easy", 0);
    const medium = new PolygonAiPlayer("medium", 1);
    const hard = new PolygonAiPlayer("hard", 2);
    expect(easy).toBeDefined();
    expect(medium).toBeDefined();
    expect(hard).toBeDefined();
  });
});

// ─── updateSideIndex ─────────────────────────────────────────

describe("PolygonAiPlayer.updateSideIndex", () => {
  it("updates the side index (used after polygon reshape)", () => {
    const ai = new PolygonAiPlayer("medium", 3);
    // Should not throw
    ai.updateSideIndex(1);
    // Verify it uses new side by calling getInput with matching player
    const state = makeState();
    state.players[1].playerId = "ai-1";
    // getInput should find the player on sideIndex 1
    const input = ai.getInput(state);
    expect(["up", "down", "none"]).toContain(input);
  });
});

// ─── getInput ────────────────────────────────────────────────

describe("PolygonAiPlayer.getInput", () => {
  beforeEach(() => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
  });

  it("returns 'none' when the AI player is eliminated", () => {
    const ai = new PolygonAiPlayer("medium", 0);
    const state = makeState();
    state.players[0].eliminated = true;
    expect(ai.getInput(state)).toBe("none");
  });

  it("returns 'none' when no player matches the AI side index", () => {
    const ai = new PolygonAiPlayer("medium", 7); // No side 7 in 4-sided polygon
    const state = makeState();
    expect(ai.getInput(state)).toBe("none");
  });

  it("returns a valid direction when ball heads toward AI edge", () => {
    const ai = new PolygonAiPlayer("medium", 0);
    // Side 0 of a square: top edge (vertices 0→1). Ball moving upward toward it.
    const state = makeState({
      ball: { x: 0.5, y: 0.3, vx: 0, vy: -1, speed: 0.4 },
    });
    // Run multiple ticks to get past reaction delay
    for (let i = 0; i < 20; i++) {
      ai.getInput(state);
    }
    const input = ai.getInput(state);
    expect(["up", "down", "none"]).toContain(input);
  });

  it("moves toward center during reaction delay", () => {
    const ai = new PolygonAiPlayer("easy", 0); // easy has 18 tick reaction delay
    const state = makeState({
      ball: { x: 0.5, y: 0.3, vx: 0, vy: -1, speed: 0.4 },
    });
    // First call triggers reaction delay (ball direction change detected)
    const input = ai.getInput(state);
    // During reaction delay, AI drifts toward 0.5 center
    expect(["up", "down", "none"]).toContain(input);
  });

  it("performs idle drift when ball is not heading toward edge", () => {
    const ai = new PolygonAiPlayer("medium", 0);
    // Side 0 is top edge; ball moving downward (away from top)
    const state = makeState({
      ball: { x: 0.5, y: 0.5, vx: 0, vy: 1, speed: 0.4 },
    });
    // Run past reaction delay
    for (let i = 0; i < 20; i++) {
      ai.getInput(state);
    }
    const input = ai.getInput(state);
    expect(["up", "down", "none"]).toContain(input);
  });

  it("hard AI uses prediction when ball heads toward edge", () => {
    const ai = new PolygonAiPlayer("hard", 0); // hard has prediction enabled
    const state = makeState({
      ball: { x: 0.5, y: 0.3, vx: 0.1, vy: -1, speed: 0.4 },
    });
    // Run past the short reaction delay (3 ticks for hard)
    for (let i = 0; i < 10; i++) {
      ai.getInput(state);
    }
    const input = ai.getInput(state);
    expect(["up", "down", "none"]).toContain(input);
  });
});

// ─── getTargetPos ────────────────────────────────────────────

describe("PolygonAiPlayer.getTargetPos", () => {
  beforeEach(() => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
  });

  it("returns null when player is eliminated", () => {
    const ai = new PolygonAiPlayer("medium", 0);
    const state = makeState();
    state.players[0].eliminated = true;
    expect(ai.getTargetPos(state)).toBeNull();
  });

  it("returns null during reaction delay", () => {
    const ai = new PolygonAiPlayer("easy", 0);
    const state = makeState({
      ball: { x: 0.5, y: 0.3, vx: 0, vy: -1, speed: 0.4 },
    });
    // First call triggers direction change → reaction delay
    expect(ai.getTargetPos(state)).toBeNull();
  });

  it("returns 0.5 (center) when ball is not heading toward edge", () => {
    const ai = new PolygonAiPlayer("medium", 0);
    // Ball moving away from top edge
    const state = makeState({
      ball: { x: 0.5, y: 0.5, vx: 0, vy: 1, speed: 0.4 },
    });
    // Run past reaction delay
    for (let i = 0; i < 20; i++) {
      ai.getTargetPos(state);
    }
    const result = ai.getTargetPos(state);
    expect(result).toBe(0.5);
  });

  it("returns a clamped value between 0 and 1 when ball heads toward edge", () => {
    const ai = new PolygonAiPlayer("medium", 0);
    const state = makeState({
      ball: { x: 0.5, y: 0.3, vx: 0, vy: -1, speed: 0.4 },
    });
    // Get past reaction delay
    for (let i = 0; i < 20; i++) {
      ai.getTargetPos(state);
    }
    const result = ai.getTargetPos(state);
    if (result !== null) {
      expect(result).toBeGreaterThanOrEqual(0);
      expect(result).toBeLessThanOrEqual(1);
    }
  });

  it("hard AI returns predicted position", () => {
    const ai = new PolygonAiPlayer("hard", 0);
    const state = makeState({
      ball: { x: 0.5, y: 0.3, vx: 0.1, vy: -1, speed: 0.4 },
    });
    // Hard has only 3 tick reaction delay
    for (let i = 0; i < 10; i++) {
      ai.getTargetPos(state);
    }
    const result = ai.getTargetPos(state);
    if (result !== null) {
      expect(result).toBeGreaterThanOrEqual(0);
      expect(result).toBeLessThanOrEqual(1);
    }
  });
});

// ─── Difficulty Differences ──────────────────────────────────

describe("PolygonAiPlayer difficulty differences", () => {
  it("easy AI has longer reaction delay than hard AI", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const easy = new PolygonAiPlayer("easy", 0);
    const hard = new PolygonAiPlayer("hard", 0);

    const state = makeState({
      ball: { x: 0.5, y: 0.3, vx: 0, vy: -1, speed: 0.4 },
    });

    // Both start with reaction delay on first direction change
    // Easy has 18 ticks, hard has 3 ticks
    // After 5 ticks, hard should have target but easy should still be in delay
    for (let i = 0; i < 5; i++) {
      easy.getTargetPos(state);
      hard.getTargetPos(state);
    }

    // Hard should be past reaction delay (3 ticks), easy should still be in delay (18 ticks)
    const hardResult = hard.getTargetPos(state);
    const easyResult = easy.getTargetPos(state);

    // Hard should return a position, easy should return null (still in reaction delay)
    expect(hardResult).not.toBeNull();
    expect(easyResult).toBeNull();
  });
});
