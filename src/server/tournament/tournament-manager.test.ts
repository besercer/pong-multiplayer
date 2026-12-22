import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { RoomManager } from "../game/room-manager";
import { TournamentManager } from "./tournament-manager";
import type { TournamentDto } from "../../types/tournament";
import type { GameRoom } from "../game/game-room";

vi.mock("../../lib/db", () => ({
  prisma: {
    tournament: {
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    tournamentParticipant: {
      create: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({}),
    },
    tournamentMatch: {
      updateMany: vi.fn().mockResolvedValue({}),
    },
  },
}));

vi.mock("../game/match-persistence", () => ({
  saveMatchResult: vi.fn().mockResolvedValue({ matchId: "mock-match-id", ratings: null, achievements: [] }),
}));

vi.mock("../../lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

interface Notification {
  playerIds: string[];
  event: string;
  payload: unknown;
}

let roomManager: RoomManager;
let manager: TournamentManager;
let notifications: Notification[];

function player(id: string) {
  return { playerId: id, userId: null, displayName: `Player ${id}` };
}

function createFullTournament(size: 4 | 8 = 4): TournamentDto {
  const created = manager.create(player("p1"), "Test Cup", size) as TournamentDto;
  for (let i = 2; i <= size; i++) {
    manager.join(created.id, player(`p${i}`));
  }
  return manager.get(created.id)!;
}

/** Let both players join the live room of a bracket match and play it out. */
function playMatch(tournamentId: string, round: number, slot: number): void {
  const dto = manager.get(tournamentId)!;
  const match = dto.matches.find((m) => m.round === round && m.slot === slot)!;
  const room = roomManager.getRoom(match.roomId!) as GameRoom;
  room.addPlayer(match.p1!, match.p1!, false, vi.fn());
  room.addPlayer(match.p2!, match.p2!, false, vi.fn());
  vi.advanceTimersByTime(3100); // countdown
  // Advance in small steps and stop at finish — a blanket advance would
  // also burn the next round's readiness timeout
  let elapsed = 0;
  while (room.getStatus() !== "finished" && elapsed < 120_000) {
    vi.advanceTimersByTime(500);
    elapsed += 500;
  }
  expect(room.getStatus()).toBe("finished");
}

beforeEach(() => {
  vi.useFakeTimers();
  notifications = [];
  roomManager = new RoomManager(vi.fn());
  manager = new TournamentManager(roomManager, (playerIds, event, payload) => {
    notifications.push({ playerIds, event, payload });
  });
});

afterEach(() => {
  manager.destroy();
  vi.useRealTimers();
});

describe("TournamentManager lifecycle (#270)", () => {
  it("creates a tournament with the creator as seed 1", () => {
    const dto = manager.create(player("p1"), "My Cup", 4) as TournamentDto;
    expect(dto.status).toBe("open");
    expect(dto.participants).toEqual([{ playerId: "p1", displayName: "Player p1", seed: 1 }]);
  });

  it("rejects invalid sizes and double participation", () => {
    expect(manager.create(player("p1"), "x", 6)).toEqual({ error: "INVALID_SIZE" });
    manager.create(player("p1"), "x", 4);
    expect(manager.create(player("p1"), "y", 4)).toEqual({ error: "ALREADY_IN_TOURNAMENT" });
  });

  it("rejects joins beyond capacity", () => {
    const dto = createFullTournament(4);
    expect(manager.join(dto.id, player("p9"))).toEqual({ error: "TOURNAMENT_FULL" });
  });

  it("only the creator can start, and only when full", () => {
    const created = manager.create(player("p1"), "x", 4) as TournamentDto;
    expect(manager.start(created.id, "p1")).toEqual({ error: "NOT_FULL" });
    manager.join(created.id, player("p2"));
    manager.join(created.id, player("p3"));
    manager.join(created.id, player("p4"));
    expect(manager.start(created.id, "p2")).toEqual({ error: "NOT_CREATOR" });
    const started = manager.start(created.id, "p1") as TournamentDto;
    expect(started.status).toBe("running");
  });

  it("creator leaving an open tournament cancels it", () => {
    const created = manager.create(player("p1"), "x", 4) as TournamentDto;
    manager.join(created.id, player("p2"));
    manager.leave(created.id, "p1");
    expect(manager.get(created.id)).toBeNull();
  });

  it("participant leaving re-seeds the rest", () => {
    const created = manager.create(player("p1"), "x", 4) as TournamentDto;
    manager.join(created.id, player("p2"));
    manager.join(created.id, player("p3"));
    manager.leave(created.id, "p2");
    const dto = manager.get(created.id)!;
    expect(dto.participants.map((p) => [p.playerId, p.seed])).toEqual([
      ["p1", 1],
      ["p3", 2],
    ]);
  });
});

describe("TournamentManager match orchestration (#270)", () => {
  it("start creates rooms for round 1 and notifies both players", () => {
    const dto = createFullTournament(4);
    manager.start(dto.id, "p1");

    const ready = notifications.filter((n) => n.event === "tournament:matchReady");
    expect(ready).toHaveLength(2);
    expect(ready[0].playerIds.sort()).toEqual(["p1", "p2"]);
    expect(ready[1].playerIds.sort()).toEqual(["p3", "p4"]);

    const state = manager.get(dto.id)!;
    for (const match of state.matches.filter((m) => m.round === 1)) {
      expect(match.roomId).toBeTruthy();
      expect(roomManager.getRoom(match.roomId!)).toBeDefined();
      expect((roomManager.getRoom(match.roomId!) as GameRoom).suppressRematch).toBe(true);
    }
  });

  it("plays a full 4-player tournament to a champion", () => {
    const dto = createFullTournament(4);
    manager.start(dto.id, "p1");

    playMatch(dto.id, 1, 0);
    playMatch(dto.id, 1, 1);

    // Final must be ready with a live room
    const afterR1 = manager.get(dto.id)!;
    const final = afterR1.matches.find((m) => m.round === 2 && m.slot === 0)!;
    expect(final.p1).toBeTruthy();
    expect(final.p2).toBeTruthy();
    expect(final.roomId).toBeTruthy();

    playMatch(dto.id, 2, 0);

    const finished = manager.get(dto.id)!;
    expect(finished.status).toBe("finished");
    expect(finished.winnerName).toBeTruthy();
    expect(notifications.some((n) => n.event === "tournament:finished")).toBe(true);
  });

  it("awards a walkover when nobody shows up within the readiness timeout", () => {
    const dto = createFullTournament(4);
    manager.start(dto.id, "p1");

    // Nobody joins any room — 60s readiness timeout fires per match
    vi.advanceTimersByTime(61_000);

    const state = manager.get(dto.id)!;
    const round1 = state.matches.filter((m) => m.round === 1);
    expect(round1.every((m) => m.status === "walkover")).toBe(true);
    // Lower seed advances on double no-show
    expect(round1[0].winnerId).toBe("p1");
    expect(round1[1].winnerId).toBe("p3");
  });

  it("awards the walkover to the lone attendee", () => {
    const dto = createFullTournament(4);
    manager.start(dto.id, "p1");

    const state = manager.get(dto.id)!;
    const match = state.matches.find((m) => m.round === 1 && m.slot === 0)!;
    const room = roomManager.getRoom(match.roomId!) as GameRoom;
    room.addPlayer("p2", "p2", false, vi.fn()); // only p2 shows up

    vi.advanceTimersByTime(61_000);

    const after = manager.get(dto.id)!;
    expect(after.matches.find((m) => m.round === 1 && m.slot === 0)!.winnerId).toBe("p2");
  });
});
