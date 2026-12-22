import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Matchmaker } from "./matchmaking";
import type { RoomManager } from "./game/room-manager";
import type { ClientSocket } from "./ws-types";

// ─── Mocks ───────────────────────────────────────────────────

function makeClient(playerId: string): ClientSocket {
  const sent: Array<{ event: string; payload: unknown }> = [];
  const client = {
    playerId,
    displayName: `Player-${playerId}`,
    userId: null,
    isAnonymous: true,
    isAlive: true,
    subscribedToLobby: false,
    messageTimestamps: [],
    ip: "127.0.0.1",
    readyState: 1, // OPEN
    send: vi.fn((raw: string) => {
      const msg = JSON.parse(raw);
      sent.push({ event: msg.type, payload: msg.payload });
    }),
    __sent: sent,
  } as unknown as ClientSocket;
  return client;
}

function sentEvents(client: ClientSocket): string[] {
  return (client as unknown as { __sent: Array<{ event: string }> }).__sent.map((m) => m.event);
}

function sentPayload(client: ClientSocket, event: string): unknown {
  return (client as unknown as { __sent: Array<{ event: string; payload: unknown }> }).__sent
    .find((m) => m.event === event)?.payload;
}

// ─── Tests ───────────────────────────────────────────────────

describe("Matchmaker", () => {
  let roomManager: ReturnType<typeof makeRoomManager>;
  let clients: Map<string, ClientSocket>;
  let matchmaker: Matchmaker;

  function makeRoomManager() {
    const rooms = new Map<string, { id: string; gameMode: string; status: string; forceStart: ReturnType<typeof vi.fn>; toRoom: () => unknown; getStatus: () => string }>();
    let roomCounter = 0;

    return {
      rooms,
      createRoom: vi.fn(() => {
        const id = `room-${++roomCounter}`;
        const room = {
          id,
          gameMode: "1v1",
          status: "waiting",
          forceStart: vi.fn(() => ({ ok: true })),
          toRoom: () => ({ id, gameMode: "1v1", status: "waiting" }),
          getStatus: () => "waiting",
        };
        rooms.set(id, room);
        return room;
      }),
      findOpenRoom: vi.fn(() => undefined as unknown),
      findPlayerRoom: vi.fn(() => undefined as unknown),
      getRoom: vi.fn(() => undefined as unknown),
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    clients = new Map();
    roomManager = makeRoomManager();
    matchmaker = new Matchmaker(
      roomManager as unknown as RoomManager,
      clients,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("AI mode", () => {
    it("creates room and sends matchmaking:matched immediately", () => {
      const client = makeClient("p1");
      clients.set("p1", client);

      matchmaker.enqueue("p1", "ai");

      expect(roomManager.createRoom).toHaveBeenCalledWith(
        expect.objectContaining({ gameMode: "1v1", aiDifficulty: "medium" }),
      );
      expect(sentEvents(client)).toContain("matchmaking:matched");
      const payload = sentPayload(client, "matchmaking:matched") as { aiStart: boolean };
      expect(payload.aiStart).toBe(true);
    });

    it("does not add AI fallback timer for AI mode", () => {
      const client = makeClient("p1");
      clients.set("p1", client);

      matchmaker.enqueue("p1", "ai");

      vi.advanceTimersByTime(16000);
      // forceStart should NOT have been called (no timer)
      const created = roomManager.createRoom.mock.results[0]?.value;
      expect(created.forceStart).not.toHaveBeenCalled();
    });
  });

  describe("1v1 mode", () => {
    it("joins existing open room when one is available", () => {
      const existingRoom = { id: "existing-room", gameMode: "1v1", status: "waiting", getStatus: () => "waiting", toRoom: () => ({}) };
      roomManager.findOpenRoom.mockReturnValue(existingRoom);

      const client = makeClient("p1");
      clients.set("p1", client);

      matchmaker.enqueue("p1", "1v1");

      expect(roomManager.createRoom).not.toHaveBeenCalled();
      const payload = sentPayload(client, "matchmaking:matched") as { roomId: string; isNewRoom: boolean };
      expect(payload.roomId).toBe("existing-room");
      expect(payload.isNewRoom).toBe(false);
    });

    it("creates new room and sends searching when no open room", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);

      matchmaker.enqueue("p1", "1v1");

      expect(roomManager.createRoom).toHaveBeenCalled();
      expect(sentEvents(client)).toContain("matchmaking:matched");
      expect(sentEvents(client)).toContain("matchmaking:searching");
    });

    it("creates the room without aiDifficulty so other quick-matchers can join it (#281)", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);

      matchmaker.enqueue("p1", "1v1");

      const options = (roomManager.createRoom.mock.calls[0] as unknown[] | undefined)?.[0] as
        | { aiDifficulty?: string }
        | undefined;
      expect(options?.aiDifficulty).toBeUndefined();
    });

    it("triggers AI fallback after 15s if player still in room", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);
      matchmaker.enqueue("p1", "1v1");

      const createdRoom = roomManager.createRoom.mock.results[0]?.value;
      roomManager.findPlayerRoom.mockReturnValue(createdRoom);

      vi.advanceTimersByTime(15000);

      expect(createdRoom.forceStart).toHaveBeenCalledWith("p1");
      expect(sentEvents(client)).toContain("matchmaking:aiStart");
    });

    it("does NOT trigger AI fallback if player left the room", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);
      matchmaker.enqueue("p1", "1v1");

      const createdRoom = roomManager.createRoom.mock.results[0]?.value;
      // Simulate player left: findPlayerRoom returns undefined
      roomManager.findPlayerRoom.mockReturnValue(undefined);
      createdRoom.getStatus = () => "waiting";

      vi.advanceTimersByTime(15000);

      expect(createdRoom.forceStart).not.toHaveBeenCalled();
    });

    it("dequeue cancels the AI fallback timer", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);
      matchmaker.enqueue("p1", "1v1");

      const createdRoom = roomManager.createRoom.mock.results[0]?.value;
      roomManager.findPlayerRoom.mockReturnValue(createdRoom);

      matchmaker.dequeue("p1");
      vi.advanceTimersByTime(15000);

      expect(createdRoom.forceStart).not.toHaveBeenCalled();
    });
  });

  describe("polygon mode (#281)", () => {
    it("creates a room with elimination limit 3, maxPlayers 5, and no aiDifficulty", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);

      matchmaker.enqueue("p1", "polygon");

      expect(roomManager.createRoom).toHaveBeenCalledWith(
        expect.objectContaining({ gameMode: "polygon", scoreLimit: 3, maxPlayers: 5 }),
      );
      const options = (roomManager.createRoom.mock.calls[0] as unknown[] | undefined)?.[0] as
        | { aiDifficulty?: string }
        | undefined;
      expect(options?.aiDifficulty).toBeUndefined();
    });

    it("starts the room with bots after the 15s fallback", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);
      matchmaker.enqueue("p1", "polygon");

      const createdRoom = roomManager.createRoom.mock.results[0]?.value;
      roomManager.findPlayerRoom.mockReturnValue(createdRoom);

      vi.advanceTimersByTime(15000);

      expect(createdRoom.forceStart).toHaveBeenCalledWith("p1");
      expect(sentEvents(client)).toContain("matchmaking:aiStart");
    });
  });

  describe("unknown player", () => {
    it("does nothing if player not in clients map", () => {
      matchmaker.enqueue("unknown", "1v1");

      expect(roomManager.createRoom).not.toHaveBeenCalled();
    });
  });

  describe("double enqueue prevention (AC4)", () => {
    it("cancels existing AI fallback timer when player enqueues again", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);

      // First enqueue
      matchmaker.enqueue("p1", "1v1");
      const firstRoom = roomManager.createRoom.mock.results[0]?.value;
      roomManager.findPlayerRoom.mockReturnValue(firstRoom);

      // Second enqueue before timer fires
      matchmaker.enqueue("p1", "1v1");

      // Advance time — first timer should have been cancelled
      vi.advanceTimersByTime(15000);

      // forceStart should only be called at most once (from the second enqueue's timer)
      // The first timer must be cancelled
      const calls = firstRoom.forceStart.mock.calls.length;
      expect(calls).toBeLessThanOrEqual(1);
    });

    it("sends matched for the new mode when re-enqueueing", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);

      matchmaker.enqueue("p1", "1v1");
      // Re-enqueue with AI mode
      matchmaker.enqueue("p1", "ai");

      const events = sentEvents(client);
      // Should contain at least two "matchmaking:matched" events (one per enqueue)
      const matchedCount = events.filter((e) => e === "matchmaking:matched").length;
      expect(matchedCount).toBeGreaterThanOrEqual(2);
    });
  });

  describe("disconnect during search (AC2)", () => {
    it("dequeue clears timer so no AI match fires after disconnect", () => {
      roomManager.findOpenRoom.mockReturnValue(undefined);

      const client = makeClient("p1");
      clients.set("p1", client);
      matchmaker.enqueue("p1", "1v1");

      const createdRoom = roomManager.createRoom.mock.results[0]?.value;
      roomManager.findPlayerRoom.mockReturnValue(createdRoom);

      // Simulate disconnect: server calls dequeue then removes client
      matchmaker.dequeue("p1");
      clients.delete("p1");

      vi.advanceTimersByTime(15000);

      expect(createdRoom.forceStart).not.toHaveBeenCalled();
    });
  });
});
