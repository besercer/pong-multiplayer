// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { GameState, GamePhase, MapTheme } from "@/types/game";

// ─── Mock audio dependencies ─────────────────────────────────
// vi.hoisted ensures these are available when vi.mock factories run (hoisted above imports)

const {
  mockPlaySound,
  mockPlayFn,
  mockRegisterAllSounds,
  mockStartMusic,
  mockStopMusic,
} = vi.hoisted(() => ({
  mockPlaySound: vi.fn(),
  mockPlayFn: vi.fn(),
  mockRegisterAllSounds: vi.fn(),
  mockStartMusic: vi.fn(),
  mockStopMusic: vi.fn(),
}));

vi.mock("./use-audio", () => ({
  useAudio: () => ({
    playSound: mockPlaySound,
    playFn: mockPlayFn,
    setVolume: vi.fn(),
    setMusicVolume: vi.fn(),
    toggleMute: vi.fn(),
    muted: false,
    volume: 0.7,
    musicVolume: 0.4,
  }),
}));

vi.mock("./sfx", () => ({
  registerAllSounds: mockRegisterAllSounds,
  createPaddleHitFn: vi.fn(() => vi.fn()),
  createWallBounceFn: vi.fn(() => vi.fn()),
}));

vi.mock("./music", () => ({
  startMusic: mockStartMusic,
  stopMusic: mockStopMusic,
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import { useGameSfx } from "./use-game-sfx";

// ─── Helpers ─────────────────────────────────────────────────

function makeGameState(overrides: Partial<GameState> = {}): GameState {
  return {
    phase: "playing" as GamePhase,
    tick: 0,
    ball: { x: 0.5, y: 0.5, vx: 0.01, vy: 0.01, speed: 0.01 },
    paddles: {
      left: { y: 0.5, height: 0.15 },
      right: { y: 0.5, height: 0.15 },
    },
    score: { left: 0, right: 0, limit: 5 },
    countdown: 0,
    rallies: 0,
    powerUps: [],
    activeEffects: [],
    extraBalls: [],
    shields: [],
    ...overrides,
  };
}

// ─── Tests ───────────────────────────────────────────────────

describe("useGameSfx", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers sounds on mount and stops music on unmount", () => {
    const initialState = makeGameState({ phase: "countdown" });
    const { unmount } = renderHook(() =>
      useGameSfx({ gameState: initialState, mySide: "left" })
    );

    expect(mockRegisterAllSounds).toHaveBeenCalledOnce();

    unmount();
    expect(mockStopMusic).toHaveBeenCalled();
  });

  it("does not play any sound on first frame (initial state capture)", () => {
    const initialState = makeGameState({ phase: "countdown" });
    renderHook(() =>
      useGameSfx({ gameState: initialState, mySide: "left" })
    );

    expect(mockPlaySound).not.toHaveBeenCalled();
    expect(mockStartMusic).not.toHaveBeenCalled();
  });

  // ─── Phase transitions ──────────────────────────────────

  it("plays matchStart and starts music on countdown->playing transition", () => {
    const initialState = makeGameState({ phase: "countdown" });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left", mapTheme: "classic" }),
      { initialProps: { gameState: initialState } }
    );

    const playingState = makeGameState({ phase: "playing" });
    act(() => {
      rerender({ gameState: playingState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("matchStart");
    expect(mockStartMusic).toHaveBeenCalledWith("classic");
  });

  it("plays matchEnd and stops music on playing->finished transition", () => {
    const initialState = makeGameState({ phase: "playing" });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const finishedState = makeGameState({ phase: "finished" });
    act(() => {
      rerender({ gameState: finishedState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("matchEnd");
    expect(mockStopMusic).toHaveBeenCalled();
  });

  it("stops music on playing->paused transition", () => {
    const initialState = makeGameState({ phase: "playing" });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const pausedState = makeGameState({ phase: "paused" });
    act(() => {
      rerender({ gameState: pausedState });
    });

    expect(mockStopMusic).toHaveBeenCalled();
  });

  it("resumes music on paused->playing transition", () => {
    const initialState = makeGameState({ phase: "paused" });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left", mapTheme: "tennis" }),
      { initialProps: { gameState: initialState } }
    );

    const playingState = makeGameState({ phase: "playing" });
    act(() => {
      rerender({ gameState: playingState });
    });

    expect(mockStartMusic).toHaveBeenCalledWith("tennis");
  });

  // ─── Score changes ──────────────────────────────────────

  it("plays 'score' when mySide (left) scores", () => {
    const initialState = makeGameState({
      phase: "playing",
      score: { left: 0, right: 0, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const scoredState = makeGameState({
      phase: "playing",
      score: { left: 1, right: 0, limit: 5 },
    });
    act(() => {
      rerender({ gameState: scoredState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("score");
  });

  it("plays 'scoredOn' when opponent (right) scores and mySide is left", () => {
    const initialState = makeGameState({
      phase: "playing",
      score: { left: 0, right: 0, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const opponentScoredState = makeGameState({
      phase: "playing",
      score: { left: 0, right: 1, limit: 5 },
    });
    act(() => {
      rerender({ gameState: opponentScoredState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("scoredOn");
  });

  it("plays 'score' when mySide (right) scores", () => {
    const initialState = makeGameState({
      phase: "playing",
      score: { left: 0, right: 0, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "right" }),
      { initialProps: { gameState: initialState } }
    );

    const scoredState = makeGameState({
      phase: "playing",
      score: { left: 0, right: 1, limit: 5 },
    });
    act(() => {
      rerender({ gameState: scoredState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("score");
  });

  it("plays 'scoredOn' when opponent (left) scores and mySide is right", () => {
    const initialState = makeGameState({
      phase: "playing",
      score: { left: 0, right: 0, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "right" }),
      { initialProps: { gameState: initialState } }
    );

    const opponentScoredState = makeGameState({
      phase: "playing",
      score: { left: 1, right: 0, limit: 5 },
    });
    act(() => {
      rerender({ gameState: opponentScoredState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("scoredOn");
  });

  // ─── Rally / paddle hit ─────────────────────────────────

  it("plays 'paddleHit' when rally count increases", () => {
    const initialState = makeGameState({
      phase: "playing",
      rallies: 0,
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const rallyState = makeGameState({
      phase: "playing",
      rallies: 1,
    });
    act(() => {
      rerender({ gameState: rallyState });
    });

    expect(mockPlayFn).toHaveBeenCalled(); // playFn(createPaddleHitFn(speedFrac))
  });

  // ─── Wall bounce ────────────────────────────────────────

  it("plays 'wallBounce' when ball vy sign flips without score/rally change", () => {
    const initialState = makeGameState({
      phase: "playing",
      ball: { x: 0.5, y: 0.1, vx: 0.01, vy: 0.02, speed: 0.01 },
      rallies: 3,
      score: { left: 2, right: 1, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const bouncedState = makeGameState({
      phase: "playing",
      ball: { x: 0.5, y: 0.1, vx: 0.01, vy: -0.02, speed: 0.01 },
      rallies: 3,
      score: { left: 2, right: 1, limit: 5 },
    });
    act(() => {
      rerender({ gameState: bouncedState });
    });

    expect(mockPlayFn).toHaveBeenCalled(); // playFn(createWallBounceFn(speedFrac))
  });

  it("does not play 'wallBounce' when previous ballVy is 0", () => {
    const initialState = makeGameState({
      phase: "playing",
      ball: { x: 0.5, y: 0.1, vx: 0.01, vy: 0, speed: 0.01 },
      rallies: 3,
      score: { left: 2, right: 1, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const state2 = makeGameState({
      phase: "playing",
      ball: { x: 0.5, y: 0.1, vx: 0.01, vy: -0.02, speed: 0.01 },
      rallies: 3,
      score: { left: 2, right: 1, limit: 5 },
    });
    act(() => {
      rerender({ gameState: state2 });
    });

    expect(mockPlayFn).not.toHaveBeenCalled(); // no wallBounce
  });

  it("does not play 'wallBounce' when score also changed (reset bounce)", () => {
    const initialState = makeGameState({
      phase: "playing",
      ball: { x: 0.5, y: 0.5, vx: 0.01, vy: 0.02, speed: 0.01 },
      rallies: 3,
      score: { left: 2, right: 1, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    // Score changed + vy flipped (ball reset after score)
    const resetState = makeGameState({
      phase: "playing",
      ball: { x: 0.5, y: 0.5, vx: -0.01, vy: -0.02, speed: 0.01 },
      rallies: 0,
      score: { left: 3, right: 1, limit: 5 },
    });
    act(() => {
      rerender({ gameState: resetState });
    });

    expect(mockPlayFn).not.toHaveBeenCalled(); // no wallBounce
  });

  // ─── Power-ups ──────────────────────────────────────────

  it("plays 'powerUpSpawn' when power-up count increases", () => {
    const initialState = makeGameState({
      phase: "playing",
      powerUps: [],
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const spawnedState = makeGameState({
      phase: "playing",
      powerUps: [{ id: "pu1", type: "wide-paddle", x: 0.5, y: 0.5, spawnedAt: 100 }],
    });
    act(() => {
      rerender({ gameState: spawnedState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("powerUpSpawn");
  });

  it("plays 'powerUpCollect' when power-up count decreases without score change", () => {
    const initialState = makeGameState({
      phase: "playing",
      powerUps: [{ id: "pu1", type: "wide-paddle", x: 0.5, y: 0.5, spawnedAt: 100 }],
      score: { left: 1, right: 0, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const collectedState = makeGameState({
      phase: "playing",
      powerUps: [],
      score: { left: 1, right: 0, limit: 5 },
    });
    act(() => {
      rerender({ gameState: collectedState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("powerUpCollect");
  });

  it("does not play 'powerUpCollect' when power-up disappears due to score change", () => {
    const initialState = makeGameState({
      phase: "playing",
      powerUps: [{ id: "pu1", type: "wide-paddle", x: 0.5, y: 0.5, spawnedAt: 100 }],
      score: { left: 1, right: 0, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    // Score changed, power-ups cleared
    const scoreResetState = makeGameState({
      phase: "playing",
      powerUps: [],
      score: { left: 2, right: 0, limit: 5 },
    });
    act(() => {
      rerender({ gameState: scoreResetState });
    });

    expect(mockPlaySound).not.toHaveBeenCalledWith("powerUpCollect");
  });

  // ─── Shields ────────────────────────────────────────────

  it("plays 'shieldBlock' when shield count decreases", () => {
    const initialState = makeGameState({
      phase: "playing",
      shields: [
        { side: "left", active: true },
        { side: "right", active: true },
      ],
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const shieldBrokenState = makeGameState({
      phase: "playing",
      shields: [{ side: "right", active: true }],
    });
    act(() => {
      rerender({ gameState: shieldBrokenState });
    });

    expect(mockPlaySound).toHaveBeenCalledWith("shieldBlock");
  });

  // ─── Edge cases ─────────────────────────────────────────

  it("uses correct mapTheme when starting music", () => {
    const initialState = makeGameState({ phase: "countdown" });
    const { rerender } = renderHook(
      ({ gameState, mapTheme }) => useGameSfx({ gameState, mySide: "left", mapTheme }),
      { initialProps: { gameState: initialState, mapTheme: "hockey" as MapTheme } }
    );

    const playingState = makeGameState({ phase: "playing" });
    act(() => {
      rerender({ gameState: playingState, mapTheme: "hockey" as MapTheme });
    });

    expect(mockStartMusic).toHaveBeenCalledWith("hockey");
  });

  it("defaults mapTheme to 'classic' when not provided", () => {
    const initialState = makeGameState({ phase: "countdown" });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    const playingState = makeGameState({ phase: "playing" });
    act(() => {
      rerender({ gameState: playingState });
    });

    expect(mockStartMusic).toHaveBeenCalledWith("classic");
  });

  it("handles undefined powerUps and shields gracefully (counts as 0)", () => {
    const initialState: GameState = {
      phase: "playing",
      tick: 0,
      ball: { x: 0.5, y: 0.5, vx: 0.01, vy: 0.01, speed: 0.01 },
      paddles: {
        left: { y: 0.5, height: 0.15 },
        right: { y: 0.5, height: 0.15 },
      },
      score: { left: 0, right: 0, limit: 5 },
      countdown: 0,
      rallies: 0,
      // powerUps and shields intentionally omitted (undefined)
    };

    // Should not throw
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    // Second render also with undefined
    const nextState: GameState = {
      ...initialState,
      tick: 1,
    };
    act(() => {
      rerender({ gameState: nextState });
    });

    // No power-up or shield sounds should fire
    expect(mockPlaySound).not.toHaveBeenCalledWith("powerUpSpawn");
    expect(mockPlaySound).not.toHaveBeenCalledWith("powerUpCollect");
    expect(mockPlaySound).not.toHaveBeenCalledWith("shieldBlock");
  });

  it("handles mySide=null (spectator) — plays 'scoredOn' for any score", () => {
    const initialState = makeGameState({
      phase: "playing",
      score: { left: 0, right: 0, limit: 5 },
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: null }),
      { initialProps: { gameState: initialState } }
    );

    const scoredState = makeGameState({
      phase: "playing",
      score: { left: 1, right: 0, limit: 5 },
    });
    act(() => {
      rerender({ gameState: scoredState });
    });

    // mySide=null, so left check: null === "left" is false, meaning myScored = false
    // right check: null === "right" is false, so myScored = false
    // Thus, it plays "scoredOn"
    expect(mockPlaySound).toHaveBeenCalledWith("scoredOn");
  });

  it("detects multiple events in a single state update", () => {
    const initialState = makeGameState({
      phase: "playing",
      rallies: 5,
      powerUps: [],
      shields: [{ side: "left", active: true }],
    });
    const { rerender } = renderHook(
      ({ gameState }) => useGameSfx({ gameState, mySide: "left" }),
      { initialProps: { gameState: initialState } }
    );

    // Rally increased + power-up spawned + shield broken
    const multiEventState = makeGameState({
      phase: "playing",
      rallies: 6,
      powerUps: [{ id: "pu1", type: "speed-ball", x: 0.3, y: 0.4, spawnedAt: 200 }],
      shields: [],
    });
    act(() => {
      rerender({ gameState: multiEventState });
    });

    expect(mockPlayFn).toHaveBeenCalled(); // paddle hit via playFn
    expect(mockPlaySound).toHaveBeenCalledWith("powerUpSpawn");
    expect(mockPlaySound).toHaveBeenCalledWith("shieldBlock");
  });
});
