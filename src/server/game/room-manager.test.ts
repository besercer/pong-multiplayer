import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { RoomManager } from "./room-manager";
import { GameRoom } from "./game-room";
import type { PolygonGameRoom } from "./polygon/polygon-game-room";

// Mock match-persistence — finished games trigger saveMatchResult
vi.mock("./match-persistence", () => ({
  saveMatchResult: vi.fn().mockResolvedValue({ matchId: "mock-match-id", ratings: null, achievements: [] }),
}));

// ─── Setup ────────────────────────────────────────────────────

let lobbyBroadcast: ReturnType<typeof vi.fn<(event: string, payload: unknown) => void>>;
let manager: RoomManager;

function createDefaultRoom(overrides: Partial<Parameters<RoomManager["createRoom"]>[0]> = {}) {
  return manager.createRoom({
    name: "Test Room",
    creatorId: "creator-1",
    creatorName: "Alice",
    scoreLimit: 3,
    gameMode: "1v1",
    ...overrides,
  });
}

beforeEach(() => {
  lobbyBroadcast = vi.fn();
  manager = new RoomManager(lobbyBroadcast);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ─── Room CRUD ────────────────────────────────────────────────

describe("RoomManager room CRUD", () => {
  it("creates a 1v1 room and increments room count", () => {
    const room = createDefaultRoom();
    expect(manager.roomCount).toBe(1);
    expect(room.gameMode).toBe("1v1");
    expect(lobbyBroadcast).toHaveBeenCalledWith("lobby:room:created", expect.objectContaining({ name: "Test Room" }));
  });

  it("creates a 2v2 room", () => {
    const room = createDefaultRoom({ gameMode: "2v2" });
    expect(room.gameMode).toBe("2v2");
  });

  it("creates a polygon room", () => {
    const room = createDefaultRoom({ gameMode: "polygon", maxPlayers: 5 });
    expect(room.gameMode).toBe("polygon");
  });

  it("getRoom returns created room by ID", () => {
    const room = createDefaultRoom();
    const found = manager.getRoom(room.id);
    expect(found).toBe(room);
  });

  it("getRoom returns undefined for non-existent ID", () => {
    expect(manager.getRoom("nonexistent")).toBeUndefined();
  });

  it("removeRoom deletes room and broadcasts deletion", () => {
    const room = createDefaultRoom();
    manager.removeRoom(room.id);
    expect(manager.roomCount).toBe(0);
    expect(lobbyBroadcast).toHaveBeenCalledWith("lobby:room:deleted", { roomId: room.id });
  });

  it("removeRoom is no-op for non-existent room", () => {
    manager.removeRoom("nonexistent");
    expect(manager.roomCount).toBe(0);
  });

  it("listRooms returns all rooms", () => {
    createDefaultRoom({ creatorId: "c1" });
    createDefaultRoom({ creatorId: "c2" });
    expect(manager.listRooms()).toHaveLength(2);
  });

  it("listWaitingRooms returns only waiting/playing rooms", () => {
    createDefaultRoom();
    const rooms = manager.listWaitingRooms();
    expect(rooms).toHaveLength(1);
    expect(rooms[0].status).toBe("waiting");
  });
});

// ─── Quick Match (findOpenRoom) ──────────────────────────────

describe("RoomManager.findOpenRoom", () => {
  it("finds an open 1v1 room with one player", () => {
    const room = createDefaultRoom();
    // Add one player so there's a slot open
    const mockSend = vi.fn();
    (room as GameRoom).addPlayer("p1", "Player1", false, mockSend);

    const found = manager.findOpenRoom("1v1");
    expect(found).toBe(room);
  });

  it("returns undefined when no rooms exist", () => {
    expect(manager.findOpenRoom("1v1")).toBeUndefined();
  });

  it("returns undefined when room has no players (empty room)", () => {
    createDefaultRoom();
    // Room exists but nobody joined yet — not a valid quick match target
    expect(manager.findOpenRoom("1v1")).toBeUndefined();
  });

  it("excludes AI rooms from quick match", () => {
    const room = createDefaultRoom({ aiDifficulty: "medium" });
    const mockSend = vi.fn();
    (room as GameRoom).addPlayer("p1", "Player1", false, mockSend);

    expect(manager.findOpenRoom("1v1")).toBeUndefined();
  });

  it("excludes rooms with wrong game mode", () => {
    const room = createDefaultRoom({ gameMode: "2v2" });
    const mockSend = vi.fn();
    (room as GameRoom).addPlayer("p1", "Player1", false, mockSend);

    expect(manager.findOpenRoom("1v1")).toBeUndefined();
  });
});

// ─── Player Management ──────────────────────────────────────

describe("RoomManager player management", () => {
  it("findPlayerRoom finds the room a player is in", () => {
    const room = createDefaultRoom();
    const mockSend = vi.fn();
    (room as GameRoom).addPlayer("p1", "Player1", false, mockSend);

    expect(manager.findPlayerRoom("p1")).toBe(room);
  });

  it("findPlayerRoom returns undefined when player is not in any room", () => {
    createDefaultRoom();
    expect(manager.findPlayerRoom("unknown")).toBeUndefined();
  });

  it("removePlayerFromAll removes a player from their room", () => {
    const room = createDefaultRoom();
    const mockSend = vi.fn();
    (room as GameRoom).addPlayer("p1", "Player1", false, mockSend);

    expect(room.hasPlayer("p1")).toBe(true);
    manager.removePlayerFromAll("p1");
    expect(room.hasPlayer("p1")).toBe(false);
  });

  it("findWaitingRoomByCreator finds creator's waiting room", () => {
    const room = createDefaultRoom({ creatorId: "c1" });
    expect(manager.findWaitingRoomByCreator("c1")).toBe(room);
  });

  it("findWaitingRoomByCreator returns undefined for wrong creator", () => {
    createDefaultRoom({ creatorId: "c1" });
    expect(manager.findWaitingRoomByCreator("c2")).toBeUndefined();
  });
});

// ─── Orphan Cleanup ─────────────────────────────────────────

describe("RoomManager.removeOrphanedCreatorRooms", () => {
  it("deletes a waiting room that was created but never joined", () => {
    createDefaultRoom({ creatorId: "creator-1" });
    expect(manager.roomCount).toBe(1);
    manager.removeOrphanedCreatorRooms("creator-1");
    expect(manager.roomCount).toBe(0);
    expect(lobbyBroadcast).toHaveBeenCalledWith("lobby:room:deleted", expect.objectContaining({ roomId: expect.any(String) }));
  });

  it("does not delete a room where the creator has already joined", () => {
    const room = createDefaultRoom({ creatorId: "creator-2" });
    const mockSend = vi.fn();
    (room as GameRoom).addPlayer("creator-2", "Bob", false, mockSend);
    manager.removeOrphanedCreatorRooms("creator-2");
    expect(manager.roomCount).toBe(1);
  });

  it("does not affect rooms created by other players", () => {
    createDefaultRoom({ creatorId: "creator-other" });
    manager.removeOrphanedCreatorRooms("creator-1");
    expect(manager.roomCount).toBe(1);
  });
});

// ─── Finished-room cleanup vs. rematch (#249) ────────────────

describe("RoomManager finished-room cleanup vs. rematch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function finishPolygonGame(): PolygonGameRoom {
    const room = createDefaultRoom({
      gameMode: "polygon",
      maxPlayers: 3,
      scoreLimit: 1,
    }) as PolygonGameRoom;
    room.addPlayer("p1", "P1", false, vi.fn());
    room.addPlayer("p2", "P2", false, vi.fn());
    room.addPlayer("p3", "P3", false, vi.fn());
    room.forceStart("creator-1");
    vi.advanceTimersByTime(3100); // countdown
    // Advance in small steps and stop right when the game finishes, so the
    // rematch vote below happens inside the 5s cleanup window (the bug window)
    let elapsed = 0;
    while (room.getStatus() !== "finished" && elapsed < 300_000) {
      vi.advanceTimersByTime(500);
      elapsed += 500;
    }
    expect(room.getStatus()).toBe("finished");
    return room;
  }

  it("keeps a polygon room alive when a rematch starts during the cleanup window", () => {
    const room = finishPolygonGame();

    // All humans accept the rematch within the voting window
    room.voteRematch("p1", true);
    room.voteRematch("p2", true);
    room.voteRematch("p3", true);
    expect(room.getStatus()).toBe("playing");

    // Advance past the finished-room cleanup delay — the room must survive
    vi.advanceTimersByTime(25_000);
    expect(manager.getRoom(room.id)).toBeDefined();
  });

  it("accepts votes late in the 15s window — cleanup must not outrun voting (#267)", () => {
    const room = finishPolygonGame();

    // Players take 10s to decide — well past the old 5s cleanup delay
    vi.advanceTimersByTime(10_000);
    expect(manager.getRoom(room.id)).toBeDefined();

    room.voteRematch("p1", true);
    room.voteRematch("p2", true);
    room.voteRematch("p3", true);
    expect(room.getStatus()).toBe("playing");
  });

  it("still cleans up a finished polygon room when no rematch happens", () => {
    const room = finishPolygonGame();
    vi.advanceTimersByTime(25_000);
    expect(manager.getRoom(room.id)).toBeUndefined();
  });
});

// ─── Tournament completion callback (#270, ADR-0016) ─────────

describe("RoomManager.onRoomFinished", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fires exactly once with the winner's playerId", () => {
    const room = createDefaultRoom({ scoreLimit: 1 }) as GameRoom;
    const results: Array<string | undefined> = [];
    manager.onRoomFinished(room.id, (winnerPlayerId) => results.push(winnerPlayerId));

    room.addPlayer("p1", "P1", false, vi.fn());
    room.addPlayer("p2", "P2", false, vi.fn());
    vi.advanceTimersByTime(3100);
    vi.advanceTimersByTime(60_000);

    expect(room.getStatus()).toBe("finished");
    expect(results).toHaveLength(1);
    expect(["p1", "p2"]).toContain(results[0]);
  });

  it("drops the callback when the room is removed before finishing", () => {
    const room = createDefaultRoom({ scoreLimit: 1 });
    const callback = vi.fn();
    manager.onRoomFinished(room.id, callback);

    manager.removeRoom(room.id);
    vi.advanceTimersByTime(60_000);
    expect(callback).not.toHaveBeenCalled();
  });
});

// ─── Stale-Room Membership (#272) ────────────────────────────

describe("RoomManager.removePlayerFromOtherRooms (#272)", () => {
  it("removes the player from all rooms except the given one", () => {
    const roomA = createDefaultRoom({ creatorId: "p1" }) as GameRoom;
    roomA.addPlayer("p1", "P1", false, vi.fn());
    const roomB = createDefaultRoom({ creatorId: "p1" }) as GameRoom;
    roomB.addPlayer("p1", "P1", false, vi.fn());

    manager.removePlayerFromOtherRooms("p1", roomB.id);

    expect(roomB.hasPlayer("p1")).toBe(true);
    expect(manager.findPlayerRoom("p1")).toBe(roomB);
  });

  it("keeps other players in their rooms untouched", () => {
    const roomA = createDefaultRoom({ creatorId: "p2" }) as GameRoom;
    roomA.addPlayer("p2", "P2", false, vi.fn());
    const roomB = createDefaultRoom({ creatorId: "p1" }) as GameRoom;
    roomB.addPlayer("p1", "P1", false, vi.fn());

    manager.removePlayerFromOtherRooms("p1", roomB.id);

    expect(roomA.hasPlayer("p2")).toBe(true);
  });

  it("regression #272: input routing finds the newly joined polygon room, not the stale one", () => {
    // Player joins polygon room A, then joins room B without an explicit leave
    // (page navigation) — findPlayerRoom must resolve to room B afterwards.
    const roomA = createDefaultRoom({ gameMode: "polygon", creatorId: "p1" }) as PolygonGameRoom;
    roomA.addPlayer("p1", "P1", true, vi.fn());
    const roomB = createDefaultRoom({ gameMode: "polygon", creatorId: "p1" }) as PolygonGameRoom;
    roomB.addPlayer("p1", "P1", true, vi.fn());

    manager.removePlayerFromOtherRooms("p1", roomB.id);

    expect(manager.findPlayerRoom("p1")).toBe(roomB);
  });
});
