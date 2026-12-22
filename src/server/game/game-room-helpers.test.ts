import { describe, it, expect } from "vitest";
import {
  getAvailableSlot,
  findPlayerOnSide,
  findPlayerBySlot,
  toRoomPlayer,
  buildGameFinishData,
  buildRoomDto,
} from "./game-room-helpers";
import type { ConnectedPlayer } from "./game-room-types";

// ─── Helpers ────────────────────────────────────────────────

function makePlayer(overrides: Partial<ConnectedPlayer> = {}): ConnectedPlayer {
  return {
    id: "p1",
    userId: null,
    displayName: "Player 1",
    side: "left",
    slot: "left",
    isAnonymous: false,
    paddleColor: null,
    input: "none",
    sprint: false,
    targetY: null,
    send: () => {},
    ...overrides,
  };
}

// ─── getAvailableSlot ───────────────────────────────────────

describe("getAvailableSlot", () => {
  it("returns 'left' for empty 1v1", () => {
    expect(getAvailableSlot("1v1", new Map())).toBe("left");
  });

  it("returns 'right' when left is taken in 1v1", () => {
    const players = new Map([["p1", makePlayer({ slot: "left" })]]);
    expect(getAvailableSlot("1v1", players)).toBe("right");
  });

  it("returns null when both sides taken in 1v1", () => {
    const players = new Map([
      ["p1", makePlayer({ slot: "left" })],
      ["p2", makePlayer({ id: "p2", slot: "right", side: "right" })],
    ]);
    expect(getAvailableSlot("1v1", players)).toBeNull();
  });

  it("fills 2v2 slots in order: leftBack, rightBack, leftFront, rightFront", () => {
    const players = new Map<string, ConnectedPlayer>();
    expect(getAvailableSlot("2v2", players)).toBe("leftBack");

    players.set("p1", makePlayer({ slot: "leftBack" }));
    expect(getAvailableSlot("2v2", players)).toBe("rightBack");

    players.set("p2", makePlayer({ id: "p2", slot: "rightBack" }));
    expect(getAvailableSlot("2v2", players)).toBe("leftFront");

    players.set("p3", makePlayer({ id: "p3", slot: "leftFront" }));
    expect(getAvailableSlot("2v2", players)).toBe("rightFront");

    players.set("p4", makePlayer({ id: "p4", slot: "rightFront" }));
    expect(getAvailableSlot("2v2", players)).toBeNull();
  });
});

// ─── findPlayerOnSide / findPlayerBySlot ────────────────────

describe("findPlayerOnSide", () => {
  it("finds player on specified side", () => {
    const players = new Map([
      ["p1", makePlayer({ side: "left" })],
      ["p2", makePlayer({ id: "p2", side: "right" })],
    ]);
    expect(findPlayerOnSide(players, "right")?.id).toBe("p2");
  });

  it("returns undefined if no player on side", () => {
    const players = new Map([["p1", makePlayer({ side: "left" })]]);
    expect(findPlayerOnSide(players, "right")).toBeUndefined();
  });
});

describe("findPlayerBySlot", () => {
  it("finds player by slot", () => {
    const players = new Map([
      ["p1", makePlayer({ slot: "leftBack" })],
      ["p2", makePlayer({ id: "p2", slot: "rightFront" })],
    ]);
    expect(findPlayerBySlot(players, "rightFront")?.id).toBe("p2");
  });
});

// ─── toRoomPlayer ───────────────────────────────────────────

describe("toRoomPlayer", () => {
  it("maps ConnectedPlayer to RoomPlayer DTO", () => {
    const result = toRoomPlayer(makePlayer({ paddleColor: "#ff0000" }));
    expect(result).toEqual({
      id: "p1",
      displayName: "Player 1",
      side: "left",
      slot: "left",
      isAnonymous: false,
      paddleColor: "#ff0000",
    });
  });

  it("converts null paddleColor to undefined", () => {
    const result = toRoomPlayer(makePlayer({ paddleColor: null }));
    expect(result.paddleColor).toBeUndefined();
  });
});

// ─── buildGameFinishData ────────────────────────────────────

describe("buildGameFinishData", () => {
  it("builds payload with correct winner and scores", () => {
    const players = new Map([
      ["p1", makePlayer({ side: "left" })],
      ["p2", makePlayer({ id: "p2", side: "right" })],
    ]);

    const result = buildGameFinishData(
      "room-1", "left",
      { left: 5, right: 3, limit: 5 },
      [], new Date(), players,
    );

    expect(result.payload.winner).toBe("left");
    expect(result.payload.finalScore).toEqual({ left: 5, right: 3 });
    expect(result.matchPlayers).toHaveLength(2);
    expect(result.matchPlayers.find((p) => p.side === "left")?.isWinner).toBe(true);
    expect(result.matchPlayers.find((p) => p.side === "right")?.isWinner).toBe(false);
  });

  it("computes totalRallies from round stats", () => {
    const players = new Map([["p1", makePlayer()]]);
    const rounds = [
      { roundNumber: 1, rallies: 5, durationMs: 1000, scorerSide: "left" as const },
      { roundNumber: 2, rallies: 8, durationMs: 2000, scorerSide: "right" as const },
    ];

    const result = buildGameFinishData(
      "room-1", "left",
      { left: 1, right: 1, limit: 5 },
      rounds, new Date(), players,
    );

    expect(result.totalRallies).toBe(13);
  });
});

// ─── buildRoomDto ───────────────────────────────────────────

describe("buildRoomDto", () => {
  it("builds Room DTO with player mapping", () => {
    const players = new Map([
      ["p1", makePlayer({ side: "left" })],
      ["p2", makePlayer({ id: "p2", side: "right", displayName: "Player 2" })],
    ]);

    const room = buildRoomDto({
      id: "room-1",
      name: "Test Room",
      creatorId: "p1",
      creatorName: "Player 1",
      scoreLimit: 5,
      fieldSize: "standard",
      gameMode: "1v1",
      mapTheme: "classic",
      advancedMode: false,
      status: "waiting",
      createdAt: 1000,
      players,
      spectatorCount: 0,
    });

    expect(room.id).toBe("room-1");
    expect(room.players.left?.id).toBe("p1");
    expect(room.players.right?.id).toBe("p2");
  });

  it("includes teamPlayers for 2v2 mode", () => {
    const players = new Map([
      ["p1", makePlayer({ slot: "leftBack" })],
    ]);

    const room = buildRoomDto({
      id: "room-1",
      name: "Test Room",
      creatorId: "p1",
      creatorName: "Player 1",
      scoreLimit: 5,
      fieldSize: "standard",
      gameMode: "2v2",
      mapTheme: "classic",
      advancedMode: false,
      status: "waiting",
      createdAt: 1000,
      players,
      spectatorCount: 2,
    });

    expect(room.teamPlayers).toHaveLength(1);
    expect(room.spectatorCount).toBe(2);
  });
});
