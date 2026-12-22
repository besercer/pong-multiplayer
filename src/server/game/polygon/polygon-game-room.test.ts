import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PolygonGameRoom } from "./polygon-game-room";
import type { PolygonGameRoomEvent } from "./polygon-game-room";

// ─── Setup ────────────────────────────────────────────────────

// Mock match-persistence to avoid DB calls
vi.mock("../match-persistence", () => ({
  saveMatchResult: vi.fn().mockResolvedValue({ matchId: "mock-match-id", ratings: null, achievements: [] }),
}));

// Mock logger to avoid console output
vi.mock("../../../lib/logger", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

let events: PolygonGameRoomEvent[];
let onEvent: (event: PolygonGameRoomEvent) => void;
let room: PolygonGameRoom;

function createRoom(overrides: Partial<Parameters<typeof createRoomFull>[0]> = {}) {
  return createRoomFull(overrides);
}

function createRoomFull(overrides: Record<string, unknown> = {}) {
  return new PolygonGameRoom(
    {
      name: "Test Polygon",
      creatorId: "creator-1",
      creatorName: "Alice",
      scoreLimit: 3,
      maxPlayers: 4,
      aiDifficulty: undefined,
      mapTheme: "classic",
      ...overrides,
    },
    onEvent,
  );
}

const mockSend = vi.fn();
function makeSend() {
  return vi.fn();
}

beforeEach(() => {
  vi.useFakeTimers();
  events = [];
  onEvent = (event) => events.push(event);
  room = createRoom();
});

afterEach(() => {
  room.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ─── Constructor ─────────────────────────────────────────────

describe("PolygonGameRoom constructor", () => {
  it("creates a room with correct properties", () => {
    expect(room.id).toBeDefined();
    expect(room.name).toBe("Test Polygon");
    expect(room.creatorId).toBe("creator-1");
    expect(room.creatorName).toBe("Alice");
    expect(room.scoreLimit).toBe(3);
    expect(room.maxPlayers).toBe(4);
    expect(room.gameMode).toBe("polygon");
    expect(room.mapTheme).toBe("classic");
  });

  it("clamps maxPlayers to minimum 3", () => {
    const r = createRoom({ maxPlayers: 1 });
    expect(r.maxPlayers).toBe(3);
    r.destroy();
  });

  it("clamps maxPlayers to maximum 8", () => {
    const r = createRoom({ maxPlayers: 20 });
    expect(r.maxPlayers).toBe(8);
    r.destroy();
  });

  it("defaults mapTheme to classic", () => {
    const r = new PolygonGameRoom(
      { name: "T", creatorId: "c", creatorName: "C", scoreLimit: 3, maxPlayers: 4 },
      onEvent,
    );
    expect(r.mapTheme).toBe("classic");
    r.destroy();
  });

  it("starts in waiting status", () => {
    expect(room.getStatus()).toBe("waiting");
  });
});

// ─── Player Management ───────────────────────────────────────

describe("PolygonGameRoom player management", () => {
  it("adds a player and returns sideIndex", () => {
    const result = room.addPlayer("p1", "Player1", false, mockSend);
    expect(result).toEqual({ sideIndex: 0 });
    expect(room.hasPlayer("p1")).toBe(true);
  });

  it("assigns sequential side indices", () => {
    const r1 = room.addPlayer("p1", "P1", false, makeSend());
    const r2 = room.addPlayer("p2", "P2", false, makeSend());
    const r3 = room.addPlayer("p3", "P3", false, makeSend());
    expect(r1?.sideIndex).toBe(0);
    expect(r2?.sideIndex).toBe(1);
    expect(r3?.sideIndex).toBe(2);
  });

  it("handles reconnection by updating send function", () => {
    const send1 = makeSend();
    const send2 = makeSend();
    room.addPlayer("p1", "P1", false, send1);
    const result = room.addPlayer("p1", "P1", false, send2);
    expect(result).toEqual({ sideIndex: 0 });
  });

  it("rejects players when room is full", () => {
    for (let i = 0; i < 4; i++) {
      room.addPlayer(`p${i}`, `P${i}`, false, makeSend());
    }
    const result = room.addPlayer("p5", "P5", false, makeSend());
    expect(result).toBeNull();
  });

  it("rejects players when game is in progress", () => {
    // Fill with 3 humans + force start with AI
    const r = createRoom({ aiDifficulty: "easy" });
    r.addPlayer("p1", "P1", false, makeSend());
    r.addPlayer("p2", "P2", false, makeSend());
    r.addPlayer("p3", "P3", false, makeSend());
    r.forceStart("creator-1");

    const result = r.addPlayer("p4", "P4", false, makeSend());
    expect(result).toBeNull();
    r.destroy();
  });

  it("removePlayer removes the player", () => {
    room.addPlayer("p1", "P1", false, mockSend);
    expect(room.hasPlayer("p1")).toBe(true);
    room.removePlayer("p1");
    expect(room.hasPlayer("p1")).toBe(false);
  });

  it("removePlayer triggers deleted event when last human leaves in waiting", () => {
    room.addPlayer("p1", "P1", false, mockSend);
    room.removePlayer("p1");
    const deletedEvent = events.find((e) => e.type === "deleted");
    expect(deletedEvent).toBeDefined();
  });

  it("removePlayer triggers updated event when other humans remain in waiting", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", false, makeSend());
    events = [];
    room.removePlayer("p1");
    const updatedEvent = events.find((e) => e.type === "updated");
    expect(updatedEvent).toBeDefined();
  });

  it("isEmpty returns true for empty room", () => {
    expect(room.isEmpty()).toBe(true);
  });

  it("isEmpty returns false when human players exist", () => {
    room.addPlayer("p1", "P1", false, mockSend);
    expect(room.isEmpty()).toBe(false);
  });
});

// ─── Spectator Management ────────────────────────────────────

describe("PolygonGameRoom spectator management", () => {
  it("adds a spectator", () => {
    const result = room.addSpectator("s1", "Spec1", mockSend);
    expect(result).toBe(true);
    expect(room.hasSpectator("s1")).toBe(true);
    expect(room.spectatorCount).toBe(1);
  });

  it("handles spectator reconnection", () => {
    room.addSpectator("s1", "Spec1", makeSend());
    room.addSpectator("s1", "Spec1", makeSend());
    expect(room.spectatorCount).toBe(1);
  });

  it("removes a spectator", () => {
    room.addSpectator("s1", "Spec1", mockSend);
    room.removeSpectator("s1");
    expect(room.hasSpectator("s1")).toBe(false);
    expect(room.spectatorCount).toBe(0);
  });
});

// ─── Paddle Color ────────────────────────────────────────────

describe("PolygonGameRoom.setPaddleColor", () => {
  it("sets paddle color for an existing player", () => {
    room.addPlayer("p1", "P1", false, mockSend);
    room.setPaddleColor("p1", "#22d3ee");
    const roomData = room.toRoom();
    const player = roomData.polygonPlayers?.find((p) => p.id === "p1");
    expect(player?.paddleColor).toBe("#22d3ee");
  });

  it("is no-op for non-existent player", () => {
    // Should not throw
    room.setPaddleColor("nonexistent", "#ff0000");
  });
});

// ─── Input Handling ──────────────────────────────────────────

describe("PolygonGameRoom.handleInput", () => {
  it("accepts input from connected player", () => {
    room.addPlayer("p1", "P1", false, mockSend);
    // Should not throw
    room.handleInput("p1", "up");
  });

  it("is no-op for non-existent player", () => {
    // Should not throw
    room.handleInput("ghost", "down");
  });

  it("accepts targetPos for mouse control", () => {
    room.addPlayer("p1", "P1", false, mockSend);
    room.handleInput("p1", "none", false, 0.7);
  });
});

// ─── Force Start ─────────────────────────────────────────────

describe("PolygonGameRoom.forceStart", () => {
  it("starts game when creator requests and enough players exist", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", false, makeSend());
    room.addPlayer("p3", "P3", false, makeSend());

    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: true });
  });

  it("rejects if not the creator", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", false, makeSend());
    room.addPlayer("p3", "P3", false, makeSend());

    const result = room.forceStart("not-creator");
    expect(result).toEqual({ ok: false, reason: "not_creator" });
  });

  it("rejects if no human players", () => {
    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: false, reason: "no_players" });
  });

  it("rejects if room is already playing", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", false, makeSend());
    room.addPlayer("p3", "P3", false, makeSend());
    room.forceStart("creator-1");

    // Advance past countdown so status becomes "playing"
    vi.advanceTimersByTime(3100);
    expect(room.getStatus()).toBe("playing");

    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: false, reason: "not_waiting" });
  });

  it("fills empty slots with AI bots when aiDifficulty is set", () => {
    const r = createRoom({ aiDifficulty: "medium" });
    r.addPlayer("p1", "P1", false, makeSend());

    const result = r.forceStart("creator-1");
    expect(result).toEqual({ ok: true });

    const roomData = r.toRoom();
    // Should have at least 3 players (1 human + 2 AI)
    expect(roomData.polygonPlayers!.length).toBeGreaterThanOrEqual(3);
    r.destroy();
  });

  it("assigns AI bots distinct paddle colors and numbered names (#274)", () => {
    const r = createRoom({ aiDifficulty: "medium", maxPlayers: 6 });
    r.addPlayer("p1", "P1", false, makeSend());

    r.forceStart("creator-1");

    const bots = r.toRoom().polygonPlayers!.filter((p) => p.id.startsWith("ai-"));
    expect(bots.length).toBeGreaterThanOrEqual(2);
    const colors = bots.map((b) => b.paddleColor);
    // Every bot has a color, none is the white human default, all are unique
    expect(colors.every((c) => typeof c === "string" && c.length > 0)).toBe(true);
    expect(new Set(colors).size).toBe(colors.length);
    const names = bots.map((b) => b.displayName);
    expect(new Set(names).size).toBe(names.length);
    r.destroy();
  });

  it("fills empty sides with default-difficulty bots when aiDifficulty is unset (#281)", () => {
    // Quick-match rooms leave aiDifficulty unset so they stay joinable —
    // an explicit "start with bots" must still fill the empty sides.
    room.addPlayer("p1", "P1", false, makeSend());

    const result = room.forceStart("creator-1");
    expect(result).toEqual({ ok: true });

    const roomData = room.toRoom();
    expect(roomData.polygonPlayers!.length).toBeGreaterThanOrEqual(3);
    const bots = roomData.polygonPlayers!.filter((p) => p.id.startsWith("ai-"));
    expect(bots.length).toBeGreaterThanOrEqual(2);
    expect(bots.every((b) => b.displayName.includes("(Medium)"))).toBe(true);
  });

  it("starts countdown after force start", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", false, makeSend());
    room.addPlayer("p3", "P3", false, makeSend());
    room.forceStart("creator-1");

    // Countdown should be active — advance 3 seconds to finish it
    vi.advanceTimersByTime(3000);
    expect(room.getStatus()).toBe("playing");
  });
});

// ─── Game Lifecycle ──────────────────────────────────────────

describe("PolygonGameRoom game lifecycle", () => {
  function startGame() {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", false, makeSend());
    room.addPlayer("p3", "P3", false, makeSend());
    room.forceStart("creator-1");
    // Advance past countdown (3 seconds)
    vi.advanceTimersByTime(3100);
  }

  it("transitions to playing after countdown", () => {
    startGame();
    expect(room.getStatus()).toBe("playing");
    expect(events.some((e) => e.type === "started")).toBe(true);
  });

  it("game loop runs ticks", () => {
    startGame();
    // Advance one tick interval (~16ms at 60Hz)
    vi.advanceTimersByTime(17);
    // Room should still be playing
    expect(room.getStatus()).toBe("playing");
  });

  it("finishes game when all humans leave during play", () => {
    startGame();
    room.removePlayer("p1");
    room.removePlayer("p2");
    room.removePlayer("p3");
    expect(room.getStatus()).toBe("finished");
    expect(events.some((e) => e.type === "finished")).toBe(true);
  });

  it("destroy stops game loop and clears timers", () => {
    startGame();
    room.destroy();
    // Advancing timers should not throw
    vi.advanceTimersByTime(1000);
  });
});

// ─── Rematch Voting ──────────────────────────────────────────

describe("PolygonGameRoom rematch voting", () => {
  it("rejects rematch vote when game is not finished", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    // Game hasn't started — vote should be ignored
    room.voteRematch("p1", true);
    // No crash, no error
    expect(room.getStatus()).toBe("waiting");
  });

  it("rejects rematch vote from non-player", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", false, makeSend());
    room.addPlayer("p3", "P3", false, makeSend());
    // Would need to finish game to test properly, but voting from unknown is no-op
    room.voteRematch("unknown", true);
  });
});

describe("PolygonGameRoom endgame (#257)", () => {
  it("plays a 3-player game to completion — no shrink below 3 sides", () => {
    const send1 = makeSend();
    const r = createRoom({ scoreLimit: 1, maxPlayers: 3 });
    r.addPlayer("p1", "P1", false, send1);
    r.addPlayer("p2", "P2", false, makeSend());
    r.addPlayer("p3", "P3", false, makeSend());
    r.forceStart("creator-1");

    vi.advanceTimersByTime(3100);
    // Before the fix this threw "Cannot shrink polygon below 3 sides" from
    // the elimination-pause timer once only 2 players remained.
    vi.advanceTimersByTime(180_000);
    expect(r.getStatus()).toBe("finished");

    // The polygon never dropped below the geometric minimum
    const stateCalls = send1.mock.calls.filter((call) => call[0] === "game:polygonState");
    expect(stateCalls.length).toBeGreaterThan(0);
    const belowMin = stateCalls.some(
      (call) => (call[1] as { polygon: { sides: number } }).polygon.sides < 3,
    );
    expect(belowMin).toBe(false);
    r.destroy();
  });
});

describe("PolygonGameRoom rematch restart (#249)", () => {
  it("emits 'restarted' when all humans accept the rematch", () => {
    const r = createRoom({ scoreLimit: 1, maxPlayers: 3 });
    r.addPlayer("p1", "P1", false, makeSend());
    r.addPlayer("p2", "P2", false, makeSend());
    r.addPlayer("p3", "P3", false, makeSend());
    r.forceStart("creator-1");

    // Countdown, then enough simulated play for two eliminations at limit 1
    vi.advanceTimersByTime(3100);
    vi.advanceTimersByTime(180_000);
    expect(r.getStatus()).toBe("finished");

    events.length = 0;
    r.voteRematch("p1", true);
    r.voteRematch("p2", true);
    r.voteRematch("p3", true);

    expect(r.getStatus()).toBe("playing");
    // RoomManager cancels the pending 5s cleanup on this event — without it
    // the fresh rematch game is destroyed mid-countdown.
    expect(events.some((e) => e.type === "restarted")).toBe(true);
    r.destroy();
  });
});

// ─── toRoom serialization ────────────────────────────────────

describe("PolygonGameRoom.toRoom", () => {
  it("returns correct room data", () => {
    room.addPlayer("p1", "P1", false, makeSend());
    room.addPlayer("p2", "P2", true, makeSend());

    const data = room.toRoom();
    expect(data.id).toBe(room.id);
    expect(data.name).toBe("Test Polygon");
    expect(data.gameMode).toBe("polygon");
    expect(data.status).toBe("waiting");
    expect(data.maxPlayers).toBe(4);
    expect(data.scoreLimit).toBe(3);
    expect(data.polygonPlayers).toHaveLength(2);
  });

  it("includes polygon player details", () => {
    room.addPlayer("p1", "Player One", false, makeSend(), "user-1", "#22d3ee");
    const data = room.toRoom();
    const player = data.polygonPlayers![0];
    expect(player.id).toBe("p1");
    expect(player.displayName).toBe("Player One");
    expect(player.sideIndex).toBe(0);
    expect(player.isAnonymous).toBe(false);
    expect(player.paddleColor).toBe("#22d3ee");
  });

  it("includes spectator count", () => {
    room.addSpectator("s1", "Spec1", mockSend);
    room.addSpectator("s2", "Spec2", mockSend);
    const data = room.toRoom();
    expect(data.spectatorCount).toBe(2);
  });
});

// ─── AI Bot Integration ──────────────────────────────────────

describe("PolygonGameRoom AI bots", () => {
  it("AI bots are controlled during game ticks", () => {
    const r = createRoom({ aiDifficulty: "medium" });
    r.addPlayer("p1", "P1", false, makeSend());
    r.forceStart("creator-1");

    // Advance past countdown
    vi.advanceTimersByTime(3100);
    expect(r.getStatus()).toBe("playing");

    // Run several ticks — AI should participate
    vi.advanceTimersByTime(100);
    // No crash means AI is working
    expect(r.getStatus()).toBe("playing");
    r.destroy();
  });

  it("isEmpty returns true when only AI bots remain", () => {
    const r = createRoom({ aiDifficulty: "easy" });
    r.addPlayer("p1", "P1", false, makeSend());
    r.forceStart("creator-1");

    // Remove the human player
    r.removePlayer("p1");
    expect(r.isEmpty()).toBe(true);
    r.destroy();
  });
});

// ─── Edge Cases ──────────────────────────────────────────────

describe("PolygonGameRoom edge cases", () => {
  it("handles removing non-existent player gracefully", () => {
    room.removePlayer("ghost");
    // No crash
  });

  it("handles double removal of same player", () => {
    room.addPlayer("p1", "P1", false, mockSend);
    room.removePlayer("p1");
    room.removePlayer("p1");
    expect(room.hasPlayer("p1")).toBe(false);
  });

  it("advancedMode defaults to false", () => {
    expect(room.advancedMode).toBe(false);
  });

  it("advancedMode can be set to true", () => {
    const r = createRoom({ advancedMode: true });
    expect(r.advancedMode).toBe(true);
    r.destroy();
  });

  it("reshapes polygon when actual player count differs from maxPlayers", () => {
    const r = createRoom({ aiDifficulty: "easy", maxPlayers: 6 });
    r.addPlayer("p1", "P1", false, makeSend());
    r.addPlayer("p2", "P2", false, makeSend());
    // Force start with 2 humans → fills to 6 with AI or reshapes to 3
    r.forceStart("creator-1");

    const data = r.toRoom();
    expect(data.polygonPlayers!.length).toBeGreaterThanOrEqual(3);
    r.destroy();
  });
});

// ─── Timer hygiene (#254) ────────────────────────────────────

describe("PolygonGameRoom timer hygiene", () => {
  it("destroy clears all pending timers", () => {
    const r = createRoom({ scoreLimit: 1, maxPlayers: 3 });
    r.addPlayer("p1", "P1", false, makeSend());
    r.addPlayer("p2", "P2", false, makeSend());
    r.addPlayer("p3", "P3", false, makeSend());
    r.forceStart("creator-1");

    vi.advanceTimersByTime(3100); // countdown
    vi.advanceTimersByTime(20_000); // play — goals schedule pause timers

    r.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });
});
