import { describe, it, expect, vi } from "vitest";
import {
  getAvailableSideIndex,
  buildPolygonFinishData,
  applyRedistribution,
  buildPolygonRoomDto,
} from "./polygon-game-room-helpers";
import type { ConnectedPolygonPlayer } from "./polygon-game-room-types";
import type { PolygonGameState, PolygonPlayerState } from "../../../types/game";
import type { PolygonAiPlayer } from "./polygon-ai";

// ─── Helpers ────────────────────────────────────────────────

function makePolygonPlayer(overrides: Partial<ConnectedPolygonPlayer> = {}): ConnectedPolygonPlayer {
  return {
    id: "p1",
    userId: null,
    displayName: "Player 1",
    sideIndex: 0,
    isAnonymous: false,
    paddleColor: null,
    input: "none",
    sprint: false,
    targetPos: null,
    send: () => {},
    ...overrides,
  };
}

function makeGameStatePlayer(overrides: Partial<PolygonPlayerState> = {}): PolygonPlayerState {
  return {
    playerId: "p1",
    displayName: "Player 1",
    sideIndex: 0,
    paddlePos: 0.5,
    paddleLength: 0.3,
    goalsConceded: 0,
    eliminated: false,
    paddleColor: "#22d3ee",
    ...overrides,
  };
}

// ─── getAvailableSideIndex ──────────────────────────────────

describe("getAvailableSideIndex", () => {
  it("returns 0 for empty players map", () => {
    expect(getAvailableSideIndex(new Map(), 4)).toBe(0);
  });

  it("returns first unused side", () => {
    const players = new Map([
      ["p1", makePolygonPlayer({ sideIndex: 0 })],
      ["p2", makePolygonPlayer({ id: "p2", sideIndex: 1 })],
    ]);
    expect(getAvailableSideIndex(players, 4)).toBe(2);
  });

  it("returns null when all sides taken", () => {
    const players = new Map([
      ["p1", makePolygonPlayer({ sideIndex: 0 })],
      ["p2", makePolygonPlayer({ id: "p2", sideIndex: 1 })],
      ["p3", makePolygonPlayer({ id: "p3", sideIndex: 2 })],
    ]);
    expect(getAvailableSideIndex(players, 3)).toBeNull();
  });

  it("fills gaps in side indices", () => {
    const players = new Map([
      ["p1", makePolygonPlayer({ sideIndex: 0 })],
      ["p3", makePolygonPlayer({ id: "p3", sideIndex: 2 })],
    ]);
    expect(getAvailableSideIndex(players, 4)).toBe(1);
  });
});

// ─── buildPolygonFinishData ─────────────────────────────────

describe("buildPolygonFinishData", () => {
  it("builds placements with winner first", () => {
    const players = new Map([
      ["p1", makePolygonPlayer()],
      ["p2", makePolygonPlayer({ id: "p2", displayName: "Player 2" })],
      ["p3", makePolygonPlayer({ id: "p3", displayName: "Player 3" })],
    ]);

    const result = buildPolygonFinishData(
      "match-1", "p1", "Player 1",
      [
        { playerId: "p3", displayName: "Player 3" },
        { playerId: "p2", displayName: "Player 2" },
      ],
      25, new Date(), players,
    );

    expect(result.payload.winnerId).toBe("p1");
    expect(result.payload.eliminationOrder[0].placement).toBe(1);
    expect(result.payload.eliminationOrder[0].playerId).toBe("p1");
    expect(result.payload.totalRallies).toBe(25);
  });

  it("marks winner in match players", () => {
    const players = new Map([
      ["p1", makePolygonPlayer()],
      ["p2", makePolygonPlayer({ id: "p2" })],
    ]);

    const result = buildPolygonFinishData(
      "match-1", "p1", "Player 1", [], 10, new Date(), players,
    );

    expect(result.matchPlayers.find((p) => p.playerId === "p1")?.isWinner).toBe(true);
    expect(result.matchPlayers.find((p) => p.playerId === "p2")?.isWinner).toBe(false);
  });
});

// ─── applyRedistribution ────────────────────────────────────

describe("applyRedistribution", () => {
  it("updates game state, connected players, and AI with new side indices", () => {
    const activePlayers: PolygonPlayerState[] = [
      makeGameStatePlayer({ playerId: "p1", sideIndex: 0 }),
      makeGameStatePlayer({ playerId: "p2", sideIndex: 2 }),
    ];

    const gameState = {
      players: [
        makeGameStatePlayer({ playerId: "p1", sideIndex: 0 }),
        makeGameStatePlayer({ playerId: "elim", sideIndex: 1, eliminated: true }),
        makeGameStatePlayer({ playerId: "p2", sideIndex: 2 }),
      ],
    } as PolygonGameState;

    const cp1 = makePolygonPlayer({ sideIndex: 0 });
    const cp2 = makePolygonPlayer({ id: "p2", sideIndex: 2 });
    const connectedPlayers = new Map([["p1", cp1], ["p2", cp2]]);

    const mockAi = { updateSideIndex: vi.fn() } as unknown as PolygonAiPlayer;
    const aiPlayers = new Map<string, PolygonAiPlayer>();
    aiPlayers.set("p2", mockAi);

    applyRedistribution(activePlayers, 2, gameState, connectedPlayers, aiPlayers);

    // Eliminated player gets sideIndex -1
    expect(gameState.players.find((p) => p.playerId === "elim")?.sideIndex).toBe(-1);

    // Active players get redistributed (0 and 1 for 2-sided polygon)
    const p1State = gameState.players.find((p) => p.playerId === "p1");
    const p2State = gameState.players.find((p) => p.playerId === "p2");
    expect(p1State?.sideIndex).toBeGreaterThanOrEqual(0);
    expect(p2State?.sideIndex).toBeGreaterThanOrEqual(0);
    expect(p1State?.paddlePos).toBe(0.5); // Reset to center
  });
});

// ─── buildPolygonRoomDto ────────────────────────────────────

describe("buildPolygonRoomDto", () => {
  it("builds Room DTO with polygon-specific fields", () => {
    const players = new Map([
      ["p1", makePolygonPlayer()],
      ["p2", makePolygonPlayer({ id: "p2", sideIndex: 1 })],
    ]);

    const room = buildPolygonRoomDto({
      id: "room-1",
      name: "Polygon Room",
      creatorId: "p1",
      creatorName: "Player 1",
      scoreLimit: 3,
      mapTheme: "classic",
      advancedMode: false,
      status: "waiting",
      createdAt: 1000,
      maxPlayers: 4,
      players,
      spectatorCount: 1,
    });

    expect(room.gameMode).toBe("polygon");
    expect(room.maxPlayers).toBe(4);
    expect(room.polygonPlayers).toHaveLength(2);
    expect(room.spectatorCount).toBe(1);
    expect(room.players.left).toBeUndefined();
    expect(room.players.right).toBeUndefined();
  });
});
