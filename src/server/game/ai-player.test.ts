import { describe, it, expect } from "vitest";
import type { GameState } from "@/types/game";
import { PADDLE_HEIGHT } from "./constants";
import { AiPlayer } from "./ai-player";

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
    rallies: 0,
    ...overrides,
  };
}

// ─── Tests ──────────────────────────────────────────────────

describe("AiPlayer", () => {
  it("returns a valid direction for each difficulty", () => {
    const validDirections = ["up", "down", "none"];
    for (const difficulty of ["easy", "medium", "hard"] as const) {
      const ai = new AiPlayer(difficulty, "right", "right");
      const state = createGameState();
      const dir = ai.getInput(state);
      expect(validDirections).toContain(dir);
    }
  });

  it("tracks ball moving toward it", () => {
    const ai = new AiPlayer("hard", "right", "right");
    // Ball at top, moving right toward AI
    const state = createGameState({
      ball: { x: 0.5, y: 0.2, vx: 0.5, vy: 0, speed: 0.5 },
      paddles: {
        left: { y: 0.5, height: PADDLE_HEIGHT },
        right: { y: 0.5, height: PADDLE_HEIGHT },
      },
    });

    // Run multiple ticks to get past reaction delay
    let upCount = 0;
    for (let i = 0; i < 30; i++) {
      const dir = ai.getInput(state);
      if (dir === "up") upCount++;
    }
    // Hard AI should mostly move up toward ball at y=0.2 (paddle at y=0.5)
    expect(upCount).toBeGreaterThan(15);
  });

  it("produces non-uniform movement pattern (not all identical)", () => {
    const ai = new AiPlayer("easy", "right", "right");
    const state = createGameState({
      ball: { x: 0.5, y: 0.3, vx: 0.5, vy: 0, speed: 0.5 },
    });

    const directions: string[] = [];
    for (let i = 0; i < 100; i++) {
      directions.push(ai.getInput(state));
    }

    // Easy AI should have micro-pauses (some "none" mixed in with movement)
    const uniqueDirections = new Set(directions);
    expect(uniqueDirections.size).toBeGreaterThan(1);
  });

  it("multiple AI instances do not move in perfect sync", () => {
    const ai1 = new AiPlayer("medium", "right", "right");
    const ai2 = new AiPlayer("medium", "left", "left");
    const state = createGameState({
      ball: { x: 0.5, y: 0.7, vx: 0.5, vy: 0.3, speed: 0.5 },
    });

    let matchCount = 0;
    const totalTicks = 60;
    for (let i = 0; i < totalTicks; i++) {
      const dir1 = ai1.getInput(state);
      const dir2 = ai2.getInput(state);
      if (dir1 === dir2) matchCount++;
    }

    // They should NOT be perfectly synchronized
    expect(matchCount).toBeLessThan(totalTicks);
  });

  it("getTargetY returns null during reaction delay", () => {
    const ai = new AiPlayer("easy", "right", "right");
    // First call with ball going left
    const state1 = createGameState({
      ball: { x: 0.5, y: 0.5, vx: -0.5, vy: 0, speed: 0.5 },
    });
    ai.getTargetY(state1);

    // Now ball changes direction — triggers reaction delay
    const state2 = createGameState({
      ball: { x: 0.5, y: 0.5, vx: 0.5, vy: 0, speed: 0.5 },
    });
    const target = ai.getTargetY(state2);
    expect(target).toBeNull();
  });

  it("easy AI has more micro-pauses than hard AI", () => {
    const easyAi = new AiPlayer("easy", "right", "right");
    const hardAi = new AiPlayer("hard", "right", "right");
    const state = createGameState({
      ball: { x: 0.5, y: 0.3, vx: 0.5, vy: 0, speed: 0.5 },
    });

    let easyPauses = 0;
    let hardPauses = 0;
    const ticks = 500;

    for (let i = 0; i < ticks; i++) {
      if (easyAi.getInput(state) === "none") easyPauses++;
      if (hardAi.getInput(state) === "none") hardPauses++;
    }

    // Easy AI should have more pauses than hard AI on average
    // With 500 ticks: easy ~8% = ~40, hard ~1% = ~5
    // Allow generous bounds since it's random
    expect(easyPauses).toBeGreaterThan(hardPauses);
  });
});
