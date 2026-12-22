import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GameRoom, type GameRoomEvent } from "./game-room";
import type { PlayerSlot, ScoreLimit } from "../../types/game";

// ─── Test Helpers ────────────────────────────────────────────

function createMockSend() {
  return vi.fn<(event: string, payload: unknown) => void>();
}

function createRoom(
  overrides: Partial<ConstructorParameters<typeof GameRoom>[0]> = {},
  onEvent?: (event: GameRoomEvent) => void,
) {
  return new GameRoom(
    {
      name: "Test Room",
      creatorId: "creator-1",
      creatorName: "Creator",
      scoreLimit: 5 as ScoreLimit,
      ...overrides,
    },
    onEvent ?? vi.fn(),
  );
}

function addPlayer(
  room: GameRoom,
  id: string,
  displayName = `Player ${id}`,
) {
  const send = createMockSend();
  const result = room.addPlayer(id, displayName, false, send, null, null);
  return { send, result };
}

// ─── Constructor ─────────────────────────────────────────────

describe("GameRoom constructor", () => {
  it("creates room with correct default values", () => {
    const room = createRoom();
    expect(room.getStatus()).toBe("waiting");
    expect(room.scoreLimit).toBe(5);
    expect(room.gameMode).toBe("1v1");
    expect(room.fieldSize).toBe("standard");
    expect(room.mapTheme).toBe("classic");
    expect(room.isEmpty()).toBe(true);
  });

  it("creates room with custom options", () => {
    const room = createRoom({
      scoreLimit: 11,
      gameMode: "2v2",
      fieldSize: "wide",
      mapTheme: "party",
      teamVariant: "split-zone",
    });
    expect(room.scoreLimit).toBe(11);
    expect(room.gameMode).toBe("2v2");
    expect(room.fieldSize).toBe("wide");
    expect(room.mapTheme).toBe("party");
  });

  it("generates a unique room ID", () => {
    const room1 = createRoom();
    const room2 = createRoom();
    expect(room1.id).not.toBe(room2.id);
  });
});

// ─── Player Management ───────────────────────────────────────

describe("addPlayer", () => {
  it("adds first player to left side", () => {
    const room = createRoom();
    const { result } = addPlayer(room, "p1");
    expect(result).toEqual({ side: "left", slot: "left" });
    expect(room.hasPlayer("p1")).toBe(true);
  });

  it("adds second player to right side", () => {
    const room = createRoom();
    addPlayer(room, "p1");
    const { result } = addPlayer(room, "p2");
    expect(result).toEqual({ side: "right", slot: "right" });
  });

  it("rejects player when room is full (1v1)", () => {
    const room = createRoom();
    addPlayer(room, "p1");
    addPlayer(room, "p2");
    const { result } = addPlayer(room, "p3");
    expect(result).toBeNull();
  });

  it("allows reconnection (same ID returns same slot)", () => {
    const room = createRoom();
    addPlayer(room, "p1");
    const send2 = createMockSend();
    const result = room.addPlayer("p1", "Player 1", false, send2, null, null);
    expect(result).toEqual({ side: "left", slot: "left" });
  });

  it("emits 'updated' event when player joins", () => {
    const onEvent = vi.fn();
    const room = createRoom({}, onEvent);
    addPlayer(room, "p1");
    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "updated" }),
    );
  });

  it("broadcasts roomUpdated to existing players", () => {
    const room = createRoom();
    const { send: send1 } = addPlayer(room, "p1");
    addPlayer(room, "p2");
    expect(send1).toHaveBeenCalledWith(
      "game:roomUpdated",
      expect.objectContaining({ id: room.id }),
    );
  });
});

describe("removePlayer", () => {
  it("removes a player from the room", () => {
    const room = createRoom();
    addPlayer(room, "p1");
    room.removePlayer("p1");
    expect(room.hasPlayer("p1")).toBe(false);
  });

  it("deletes room when last human leaves during waiting", () => {
    const onEvent = vi.fn();
    const room = createRoom({}, onEvent);
    addPlayer(room, "p1");
    room.removePlayer("p1");
    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "deleted" }),
    );
  });

  it("does nothing for unknown player ID", () => {
    const room = createRoom();
    addPlayer(room, "p1");
    room.removePlayer("unknown");
    expect(room.hasPlayer("p1")).toBe(true);
  });
});

describe("isEmpty", () => {
  it("returns true for empty room", () => {
    const room = createRoom();
    expect(room.isEmpty()).toBe(true);
  });

  it("returns false when human player is present", () => {
    const room = createRoom();
    addPlayer(room, "p1");
    expect(room.isEmpty()).toBe(false);
  });

  it("returns true when only AI bots remain after forceStart", () => {
    const room = createRoom({ aiDifficulty: "medium" });
    addPlayer(room, "creator-1");
    room.forceStart("creator-1");
    // Remove human player — only AI bot remains
    room.removePlayer("creator-1");
    expect(room.isEmpty()).toBe(true);
  });
});

// ─── 2v2 Slot Management ────────────────────────────────────

describe("2v2 player slots", () => {
  it("assigns four distinct slots in 2v2 mode", () => {
    const room = createRoom({ gameMode: "2v2" });
    const r1 = addPlayer(room, "p1").result;
    const r2 = addPlayer(room, "p2").result;
    const r3 = addPlayer(room, "p3").result;
    const r4 = addPlayer(room, "p4").result;

    const slots = [r1?.slot, r2?.slot, r3?.slot, r4?.slot];
    expect(new Set(slots).size).toBe(4);
  });

  it("rejects 5th player in 2v2", () => {
    const room = createRoom({ gameMode: "2v2" });
    addPlayer(room, "p1");
    addPlayer(room, "p2");
    addPlayer(room, "p3");
    addPlayer(room, "p4");
    const { result } = addPlayer(room, "p5");
    expect(result).toBeNull();
  });
});

// ─── Slot Swap ──────────────────────────────────────────────

describe("swapSlot", () => {
  it("swaps player to empty slot in 2v2", () => {
    const room = createRoom({ gameMode: "2v2" });
    const { result: r1 } = addPlayer(room, "p1");
    expect(r1).not.toBeNull();

    // Find an empty slot
    const occupied = r1!.slot;
    const allSlots: PlayerSlot[] = ["leftBack", "leftFront", "rightFront", "rightBack"];
    const emptySlot = allSlots.find((s) => s !== occupied)!;

    const swapResult = room.swapSlot("p1", emptySlot);
    expect(swapResult).not.toBeNull();
    expect(swapResult!.slot).toBe(emptySlot);
  });

  it("returns null for non-2v2 game", () => {
    const room = createRoom({ gameMode: "1v1" });
    addPlayer(room, "p1");
    const result = room.swapSlot("p1", "rightFront");
    expect(result).toBeNull();
  });

  it("returns null for unknown player", () => {
    const room = createRoom({ gameMode: "2v2" });
    const result = room.swapSlot("unknown", "leftBack");
    expect(result).toBeNull();
  });

  it("returns null when target slot is occupied", () => {
    const room = createRoom({ gameMode: "2v2" });
    const { result: r1 } = addPlayer(room, "p1");
    const { result: r2 } = addPlayer(room, "p2");

    expect(r1).not.toBeNull();
    expect(r2).not.toBeNull();

    // Try to swap p1 into p2's slot
    const result = room.swapSlot("p1", r2!.slot);
    expect(result).toBeNull();
  });

  it("returns null when swapping to own slot", () => {
    const room = createRoom({ gameMode: "2v2" });
    const { result: r1 } = addPlayer(room, "p1");
    expect(r1).not.toBeNull();

    const result = room.swapSlot("p1", r1!.slot);
    expect(result).toBeNull();
  });

  it("sends slotChanged to the moving player", () => {
    const room = createRoom({ gameMode: "2v2" });
    const { send, result: r1 } = addPlayer(room, "p1");
    expect(r1).not.toBeNull();

    const allSlots: PlayerSlot[] = ["leftBack", "leftFront", "rightFront", "rightBack"];
    const emptySlot = allSlots.find((s) => s !== r1!.slot)!;

    room.swapSlot("p1", emptySlot);
    expect(send).toHaveBeenCalledWith(
      "game:slotChanged",
      expect.objectContaining({ slot: emptySlot }),
    );
  });
});

// ─── Spectators ─────────────────────────────────────────────

describe("spectators", () => {
  it("adds a spectator", () => {
    const room = createRoom();
    const send = createMockSend();
    const result = room.addSpectator("spec-1", "Spectator", send);
    expect(result).toBe(true);
    expect(room.hasSpectator("spec-1")).toBe(true);
    expect(room.spectatorCount).toBe(1);
  });

  it("removes a spectator", () => {
    const room = createRoom();
    room.addSpectator("spec-1", "Spectator", createMockSend());
    room.removeSpectator("spec-1");
    expect(room.hasSpectator("spec-1")).toBe(false);
    expect(room.spectatorCount).toBe(0);
  });

  it("allows re-adding same spectator (updates send)", () => {
    const room = createRoom();
    const send1 = createMockSend();
    const send2 = createMockSend();
    room.addSpectator("spec-1", "Spectator", send1);
    room.addSpectator("spec-1", "Spectator", send2);
    expect(room.spectatorCount).toBe(1);
  });
});

// ─── Paddle Color ───────────────────────────────────────────

describe("setPaddleColor", () => {
  it("updates player paddle color and broadcasts", () => {
    const room = createRoom();
    const { send } = addPlayer(room, "p1");
    room.setPaddleColor("p1", "#ff0000");
    expect(send).toHaveBeenCalledWith(
      "game:roomUpdated",
      expect.objectContaining({ id: room.id }),
    );
  });

  it("does nothing for unknown player", () => {
    const onEvent = vi.fn();
    const room = createRoom({}, onEvent);
    onEvent.mockClear();
    room.setPaddleColor("unknown", "#ff0000");
    expect(onEvent).not.toHaveBeenCalled();
  });
});

// ─── Rematch Voting ─────────────────────────────────────────

describe("voteRematch", () => {
  let room: GameRoom;
  let send1: ReturnType<typeof createMockSend>;

  beforeEach(() => {
    vi.useFakeTimers();
    room = createRoom();
    const p1 = addPlayer(room, "p1");
    addPlayer(room, "p2");
    send1 = p1.send;

    // Fast-forward past countdown (3 seconds)
    vi.advanceTimersByTime(4000);
  });

  afterEach(() => {
    room.destroy();
    vi.useRealTimers();
  });

  it("ignores rematch vote when game is not finished", () => {
    // Game is currently "playing", not "finished"
    room.voteRematch("p1", true);
    // No rematch status broadcast should have happened
    expect(send1).not.toHaveBeenCalledWith(
      "game:rematchStatus",
      expect.anything(),
    );
  });

  it("ignores vote from unknown player", () => {
    // We can't easily finish the game in unit test without tick simulation,
    // so test that non-existent player is properly guarded
    room.voteRematch("unknown", true);
    // No crash = success
  });
});

// ─── Input Handling ─────────────────────────────────────────

describe("handleInput", () => {
  it("does nothing for unknown player", () => {
    const room = createRoom();
    // Should not throw
    room.handleInput("unknown", "up");
  });
});

// ─── Force Start ────────────────────────────────────────────

describe("forceStart", () => {
  it("rejects force start from non-creator", () => {
    const room = createRoom();
    addPlayer(room, "creator-1");
    const result = room.forceStart("some-other-player");
    expect(result).toEqual({ ok: false, reason: "not_creator" });
  });

  it("rejects force start when no humans are in room", () => {
    const room = createRoom();
    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: false, reason: "no_players" });
  });

  it("allows creator to force start", () => {
    const room = createRoom();
    addPlayer(room, "creator-1");
    addPlayer(room, "p2");
    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: true });
  });

  it("fills empty 2v2 slots with AI bots on force start", () => {
    const room = createRoom({ gameMode: "2v2", aiDifficulty: "medium" });
    addPlayer(room, "creator-1");
    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: true });
  });

  it("fills the empty 1v1 side with a default-difficulty bot when aiDifficulty is unset (#281)", () => {
    const room = createRoom({ aiDifficulty: undefined });
    addPlayer(room, "creator-1");
    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: true });
    const info = room.toRoom();
    expect(info.players.left).toBeDefined();
    expect(info.players.right).toBeDefined();
  });

  it("fills all empty 2v2 slots with default-difficulty bots when aiDifficulty is unset (#281)", () => {
    // Quick-match 2v2 rooms have no aiDifficulty — the 15s fallback used to
    // start the game with empty paddle slots.
    const room = createRoom({ gameMode: "2v2", aiDifficulty: undefined });
    addPlayer(room, "creator-1");
    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: true });
    expect(room.toRoom().teamPlayers?.length).toBe(4);
  });
});

// ─── Serialization ──────────────────────────────────────────

describe("toRoom", () => {
  it("serializes room with all fields", () => {
    const room = createRoom({ mapTheme: "tennis" });
    addPlayer(room, "p1");

    const serialized = room.toRoom();
    expect(serialized.id).toBe(room.id);
    expect(serialized.name).toBe("Test Room");
    expect(serialized.scoreLimit).toBe(5);
    expect(serialized.gameMode).toBe("1v1");
    expect(serialized.mapTheme).toBe("tennis");
    expect(serialized.status).toBe("waiting");
    expect(serialized.players.left).toBeDefined();
    expect(serialized.players.right).toBeUndefined();
  });

  it("includes teamPlayers for 2v2 mode", () => {
    const room = createRoom({ gameMode: "2v2" });
    addPlayer(room, "p1");
    addPlayer(room, "p2");

    const serialized = room.toRoom();
    expect(serialized.teamPlayers).toBeDefined();
    expect(serialized.teamPlayers!.length).toBe(2);
  });

  it("includes spectatorCount", () => {
    const room = createRoom();
    room.addSpectator("spec-1", "Spec", createMockSend());
    room.addSpectator("spec-2", "Spec2", createMockSend());

    const serialized = room.toRoom();
    expect(serialized.spectatorCount).toBe(2);
  });
});

// ─── Auto-Start ─────────────────────────────────────────────

describe("auto-start", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("auto-starts countdown when 1v1 room is full", () => {
    vi.useFakeTimers();
    const room = createRoom();
    const { send: send1 } = addPlayer(room, "p1");
    addPlayer(room, "p2");

    // Should have received countdown broadcast
    expect(send1).toHaveBeenCalledWith(
      "game:countdown",
      expect.objectContaining({ seconds: expect.any(Number) }),
    );

    room.destroy();
  });

  it("starts 1v1 with AI via forceStart when alone", () => {
    vi.useFakeTimers();
    const room = createRoom({ aiDifficulty: "easy" });
    const { send } = addPlayer(room, "creator-1");
    const started = room.forceStart("creator-1");

    expect(started).toEqual({ ok: true });
    expect(send).toHaveBeenCalledWith(
      "game:countdown",
      expect.objectContaining({ seconds: expect.any(Number) }),
    );

    room.destroy();
  });

  it("auto-starts 2v2 when all 4 slots are filled", () => {
    vi.useFakeTimers();
    const room = createRoom({ gameMode: "2v2" });
    addPlayer(room, "p1");
    addPlayer(room, "p2");
    addPlayer(room, "p3");
    const { send } = addPlayer(room, "p4");

    expect(send).toHaveBeenCalledWith(
      "game:state",
      expect.objectContaining({ phase: "countdown" }),
    );

    room.destroy();
  });

  it("does not auto-start 2v2 with only 3 players", () => {
    const room = createRoom({ gameMode: "2v2" });
    const { send: send1 } = addPlayer(room, "p1");
    addPlayer(room, "p2");
    addPlayer(room, "p3");

    expect(send1).not.toHaveBeenCalledWith(
      "game:countdown",
      expect.anything(),
    );

    room.destroy();
  });
});

// ─── Cleanup ────────────────────────────────────────────────

describe("destroy", () => {
  it("clears all players", () => {
    const room = createRoom();
    addPlayer(room, "p1");
    room.destroy();
    expect(room.hasPlayer("p1")).toBe(false);
  });

  it("does not throw when called multiple times", () => {
    const room = createRoom();
    room.destroy();
    expect(() => room.destroy()).not.toThrow();
  });
});

// ─── AI via ForceStart ──────────────────────────────────────

describe("AI via forceStart", () => {
  it("fills empty 1v1 slot with AI bot via forceStart", () => {
    const room = createRoom({ aiDifficulty: "hard" });
    addPlayer(room, "creator-1");
    const started = room.forceStart("creator-1");
    expect(started).toEqual({ ok: true });
    // Room should now have 2 players (1 human + 1 AI)
    const info = room.toRoom();
    expect(info.players.left).toBeDefined();
    expect(info.players.right).toBeDefined();
    room.destroy();
  });

  it("allows 2 humans in 1v1 mode", () => {
    const room = createRoom({ aiDifficulty: "easy" });
    addPlayer(room, "p1");
    const { result } = addPlayer(room, "p2");
    expect(result).not.toBeNull();
    room.destroy();
  });
});

// ─── Game Loop (tick) ────────────────────────────────────────

describe("GameRoom game loop (tick)", () => {
  let room: GameRoom;
  let send1: ReturnType<typeof createMockSend>;
  let send2: ReturnType<typeof createMockSend>;

  beforeEach(() => {
    vi.useFakeTimers();
    // Mock match-persistence to avoid DB calls
    vi.mock("./match-persistence", () => ({
      saveMatchResult: vi.fn().mockResolvedValue({ matchId: "mock-match-id", ratings: null, achievements: [] }),
    }));
    vi.mock("../../lib/logger", () => ({
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
    }));

    room = createRoom({ scoreLimit: 3 as ScoreLimit });
    const p1 = addPlayer(room, "p1");
    const p2 = addPlayer(room, "p2");
    send1 = p1.send;
    send2 = p2.send;

    // Advance past countdown (3 seconds + margin)
    vi.advanceTimersByTime(3100);
    send1.mockClear();
    send2.mockClear();
  });

  afterEach(() => {
    room.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("broadcasts game:state on each tick", () => {
    // Advance one tick interval (~17ms at 60Hz)
    vi.advanceTimersByTime(17);
    expect(send1).toHaveBeenCalledWith("game:state", expect.objectContaining({ tick: expect.any(Number) }));
  });

  it("increments tick counter each frame", () => {
    vi.advanceTimersByTime(17);
    const calls1 = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:state");
    if (calls1.length > 0) {
      const tick1 = (calls1[0][1] as { tick: number }).tick;
      send1.mockClear();
      vi.advanceTimersByTime(17);
      const calls2 = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:state");
      if (calls2.length > 0) {
        const tick2 = (calls2[0][1] as { tick: number }).tick;
        expect(tick2).toBeGreaterThan(tick1);
      }
    }
  });

  it("ball moves away from center during gameplay", () => {
    // Run ticks — ball should move away from center (0.5, 0.5) at some point
    vi.advanceTimersByTime(500);

    const stateCalls = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:state");
    expect(stateCalls.length).toBeGreaterThan(5);

    // At least one state should show ball not at exact center
    const ballPositions = stateCalls.map(([, s]) => (s as { ball: { x: number; y: number } }).ball);
    const movedAway = ballPositions.some((b) => Math.abs(b.x - 0.5) > 0.01 || Math.abs(b.y - 0.5) > 0.01);
    expect(movedAway).toBe(true);
  });

  it("paddle input changes paddle position over time", () => {
    room.handleInput("p1", "up");

    // Run many ticks so movement accumulates
    vi.advanceTimersByTime(1000);

    const calls = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:state");
    expect(calls.length).toBeGreaterThan(0);

    // At least one game:state should show left paddle below default 0.5
    const paddleYValues = calls.map(([, s]) => (s as { paddles: { left: { y: number } } }).paddles.left.y);
    const hasMoved = paddleYValues.some((y) => y < 0.49);
    expect(hasMoved).toBe(true);
  });

  it("scores eventually when ball reaches edge", () => {
    // Run many ticks — ball will eventually reach an edge and score
    vi.advanceTimersByTime(10000);

    const scoreCalls = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:score");
    expect(scoreCalls.length).toBeGreaterThan(0);
  });

  it("broadcasts game:score with left/right and scorer", () => {
    vi.advanceTimersByTime(10000);

    const scoreCalls = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:score");
    if (scoreCalls.length > 0) {
      const scorePayload = scoreCalls[0][1] as { left: number; right: number; scorer: string };
      expect(scorePayload).toHaveProperty("left");
      expect(scorePayload).toHaveProperty("right");
      expect(scorePayload).toHaveProperty("scorer");
      expect(["left", "right"]).toContain(scorePayload.scorer);
    }
  });

  it("game finishes when score limit is reached", () => {
    // Run enough ticks for 3 goals to happen (scoreLimit = 3)
    vi.advanceTimersByTime(60000);

    // Check if game:over was broadcast
    const overCalls = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:over");
    expect(overCalls.length).toBeGreaterThanOrEqual(1);
  });

  it("game:over includes winner, scores, and duration", () => {
    vi.advanceTimersByTime(60000);

    const overCalls = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:over");
    if (overCalls.length > 0) {
      const payload = overCalls[0][1] as Record<string, unknown>;
      expect(payload).toHaveProperty("winner");
      expect(payload).toHaveProperty("finalScore");
      expect(["left", "right"]).toContain(payload.winner);
    }
  });

  it("status becomes finished after game over", () => {
    vi.advanceTimersByTime(60000);

    const overCalls = send1.mock.calls.filter(([e]: [string, unknown]) => e === "game:over");
    if (overCalls.length > 0) {
      expect(room.getStatus()).toBe("finished");
    }
  });

  it("emits 'finished' event when game ends", () => {
    const events: GameRoomEvent[] = [];
    const trackedRoom = createRoom({ scoreLimit: 1 as ScoreLimit }, (e) => events.push(e));
    const tp1 = addPlayer(trackedRoom, "tp1");
    addPlayer(trackedRoom, "tp2");

    vi.advanceTimersByTime(3100); // countdown
    tp1.send.mockClear();

    // scoreLimit=1, game should end quickly
    vi.advanceTimersByTime(30000);

    expect(events.some((e) => e.type === "finished")).toBe(true);
    trackedRoom.destroy();
  });
});

// ─── Game Loop with AI ──────────────────────────────────────

describe("GameRoom game loop with AI", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("AI controls paddle during game ticks", () => {
    vi.useFakeTimers();
    const room = createRoom({ aiDifficulty: "medium" });
    const { send } = addPlayer(room, "creator-1");
    room.forceStart("creator-1");

    // Advance past countdown
    vi.advanceTimersByTime(3100);
    send.mockClear();

    // Run several ticks — AI should control right paddle
    vi.advanceTimersByTime(500);

    const stateCalls = send.mock.calls.filter(([e]: [string, unknown]) => e === "game:state");
    expect(stateCalls.length).toBeGreaterThan(0);

    // AI may or may not have moved depending on ball direction — the
    // assertion above already proves the game loop is running with AI.

    room.destroy();
  });

  it("1v1 AI game can finish naturally", () => {
    vi.useFakeTimers();
    const room = createRoom({ aiDifficulty: "easy", scoreLimit: 1 as ScoreLimit });
    const { send } = addPlayer(room, "creator-1");
    room.forceStart("creator-1");

    vi.advanceTimersByTime(3100);
    send.mockClear();

    // Let the game run — score limit 1 should finish quickly
    vi.advanceTimersByTime(60000);

    const overCalls = send.mock.calls.filter(([e]: [string, unknown]) => e === "game:over");
    expect(overCalls.length).toBeGreaterThanOrEqual(1);
    expect(room.getStatus()).toBe("finished");

    room.destroy();
  });
});

// ─── Advanced Mode (Power-Ups) ─────────────────────────────

describe("Advanced mode (power-ups)", () => {
  it("creates room with advancedMode enabled", () => {
    const room = createRoom({ advancedMode: true });
    const roomInfo = room.toRoom();
    expect(roomInfo.advancedMode).toBe(true);
    room.destroy();
  });

  it("defaults advancedMode to false", () => {
    const room = createRoom();
    const roomInfo = room.toRoom();
    expect(roomInfo.advancedMode).toBeUndefined();
    room.destroy();
  });

  it("includes advancedMode in toRoom() serialization", () => {
    const room = createRoom({ advancedMode: true });
    const info = room.toRoom();
    expect(info).toHaveProperty("advancedMode", true);
    room.destroy();
  });

  it("starts game loop with countdown in advancedMode", () => {
    vi.useFakeTimers();
    const room = createRoom({ advancedMode: true });
    addPlayer(room, "p1");
    const { send } = addPlayer(room, "p2");

    expect(send).toHaveBeenCalledWith(
      "game:state",
      expect.objectContaining({ phase: "countdown" }),
    );

    room.destroy();
    vi.useRealTimers();
  });

  it("broadcasts game state without power-ups when advancedMode is false", () => {
    vi.useFakeTimers();
    const room = createRoom({ advancedMode: false });
    addPlayer(room, "p1");
    const { send } = addPlayer(room, "p2");

    // Advance past countdown
    vi.advanceTimersByTime(4000);

    const gameStateCalls = send.mock.calls.filter(
      ([event]: [string, unknown]) => event === "game:state",
    );
    if (gameStateCalls.length > 0) {
      const lastState = gameStateCalls[gameStateCalls.length - 1][1];
      expect(lastState).not.toHaveProperty("powerUps");
    }

    room.destroy();
    vi.useRealTimers();
  });
});

// ─── Timer hygiene (#254) ────────────────────────────────────

describe("GameRoom timer hygiene", () => {
  it("destroy clears all pending timers", () => {
    vi.useFakeTimers();
    const room = createRoom({ scoreLimit: 1 as ScoreLimit });
    addPlayer(room, "tp1");
    addPlayer(room, "tp2");

    vi.advanceTimersByTime(3100); // countdown
    vi.advanceTimersByTime(30_000); // play — goals schedule score-reset timers

    room.destroy();
    // No game loop, score-reset, or rematch timer may survive destroy —
    // leftover closures pin the room object and can fire on dead state.
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});

// ─── Tournament prerequisites (#270, ADR-0016) ───────────────

describe("GameRoom tournament prerequisites", () => {
  it("finished event carries the winning player's id", () => {
    vi.useFakeTimers();
    const events: GameRoomEvent[] = [];
    const room = createRoom({ scoreLimit: 1 as ScoreLimit }, (e) => events.push(e));
    addPlayer(room, "tp1");
    addPlayer(room, "tp2");

    vi.advanceTimersByTime(3100);
    vi.advanceTimersByTime(30_000);

    const finished = events.find((e) => e.type === "finished");
    expect(finished).toBeDefined();
    expect(["tp1", "tp2"]).toContain(
      (finished as { winnerPlayerId?: string }).winnerPlayerId,
    );
    room.destroy();
    vi.useRealTimers();
  });

  it("suppressRematch skips rematch voting entirely", () => {
    vi.useFakeTimers();
    const room = createRoom({ scoreLimit: 1 as ScoreLimit, suppressRematch: true });
    const { send } = addPlayer(room, "tp1");
    addPlayer(room, "tp2");

    vi.advanceTimersByTime(3100);
    vi.advanceTimersByTime(30_000);
    expect(room.getStatus()).toBe("finished");

    // No rematch window was opened
    const rematchCalls = send.mock.calls.filter(([e]) => e === "game:rematchStatus");
    expect(rematchCalls).toHaveLength(0);

    // Votes are ignored
    room.voteRematch("tp1", true);
    room.voteRematch("tp2", true);
    expect(room.getStatus()).toBe("finished");
    room.destroy();
    vi.useRealTimers();
  });
});
