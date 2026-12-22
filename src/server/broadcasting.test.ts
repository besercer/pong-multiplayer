import { describe, it, expect, vi, beforeEach } from "vitest";
import { WebSocket } from "ws";
import { sendTo, broadcastPlayerCount, broadcastToLobby, broadcastToRoom } from "./broadcasting";
import type { ClientSocket } from "./ws-types";
import type { RoomManager } from "./game/room-manager";

// ─── Helpers ─────────────────────────────────────────────────

function makeClient(
  playerId: string,
  readyState: number = WebSocket.OPEN,
): ClientSocket {
  return {
    playerId,
    readyState,
    send: vi.fn(),
  } as unknown as ClientSocket;
}

function makeClientsMap(...clients: ClientSocket[]): Map<string, ClientSocket> {
  const map = new Map<string, ClientSocket>();
  for (const c of clients) {
    map.set(c.playerId, c);
  }
  return map;
}

// ─── sendTo ──────────────────────────────────────────────────

describe("sendTo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends JSON-stringified message to an open client", () => {
    const client = makeClient("p1");

    sendTo(client, "system:connected", { playerId: "123" });

    expect(client.send).toHaveBeenCalledTimes(1);
    const sent = JSON.parse((client.send as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(sent.type).toBe("system:connected");
    expect(sent.payload).toEqual({ playerId: "123" });
    expect(sent.timestamp).toBeTypeOf("number");
  });

  it("does not send to a client with CLOSED readyState", () => {
    const client = makeClient("p1", WebSocket.CLOSED);

    sendTo(client, "system:connected", {});

    expect(client.send).not.toHaveBeenCalled();
  });

  it("does not send to a client with CLOSING readyState", () => {
    const client = makeClient("p1", WebSocket.CLOSING);

    sendTo(client, "system:connected", {});

    expect(client.send).not.toHaveBeenCalled();
  });

  it("does not send to a client with CONNECTING readyState", () => {
    const client = makeClient("p1", WebSocket.CONNECTING);

    sendTo(client, "system:connected", {});

    expect(client.send).not.toHaveBeenCalled();
  });

  it("includes a timestamp in the sent message", () => {
    const client = makeClient("p1");
    const before = Date.now();

    sendTo(client, "test:msg", { data: true });

    const sent = JSON.parse((client.send as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(sent.timestamp).toBeGreaterThanOrEqual(before);
    expect(sent.timestamp).toBeLessThanOrEqual(Date.now());
  });
});

// ─── broadcastPlayerCount ────────────────────────────────────

describe("broadcastPlayerCount", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends player count to all clients", () => {
    const c1 = makeClient("p1");
    const c2 = makeClient("p2");
    const c3 = makeClient("p3");
    const clients = makeClientsMap(c1, c2, c3);

    broadcastPlayerCount(clients);

    for (const client of [c1, c2, c3]) {
      expect(client.send).toHaveBeenCalledTimes(1);
      const sent = JSON.parse((client.send as ReturnType<typeof vi.fn>).mock.calls[0][0]);
      expect(sent.type).toBe("system:playerCount");
      expect(sent.payload).toEqual({ count: 3 });
    }
  });

  it("sends count 0 for empty clients map", () => {
    const clients = new Map<string, ClientSocket>();

    // Should not throw
    broadcastPlayerCount(clients);
  });

  it("skips closed clients", () => {
    const c1 = makeClient("p1");
    const c2 = makeClient("p2", WebSocket.CLOSED);
    const clients = makeClientsMap(c1, c2);

    broadcastPlayerCount(clients);

    expect(c1.send).toHaveBeenCalledTimes(1);
    expect(c2.send).not.toHaveBeenCalled();
  });
});

// ─── broadcastToLobby ────────────────────────────────────────

describe("broadcastToLobby", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends message only to lobby subscribers", () => {
    const c1 = makeClient("p1");
    const c2 = makeClient("p2");
    const c3 = makeClient("p3");
    const clients = makeClientsMap(c1, c2, c3);
    const subscribers = new Set(["p1", "p3"]);

    broadcastToLobby("lobby:room:created", { roomId: "r1" }, clients, subscribers);

    expect(c1.send).toHaveBeenCalledTimes(1);
    expect(c2.send).not.toHaveBeenCalled();
    expect(c3.send).toHaveBeenCalledTimes(1);

    const sent = JSON.parse((c1.send as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(sent.type).toBe("lobby:room:created");
    expect(sent.payload).toEqual({ roomId: "r1" });
  });

  it("skips subscriber that disconnected (not in clients map)", () => {
    const c1 = makeClient("p1");
    const clients = makeClientsMap(c1);
    const subscribers = new Set(["p1", "p2-disconnected"]);

    // Should not throw
    broadcastToLobby("lobby:room:updated", {}, clients, subscribers);

    expect(c1.send).toHaveBeenCalledTimes(1);
  });

  it("does nothing with empty subscribers", () => {
    const c1 = makeClient("p1");
    const clients = makeClientsMap(c1);
    const subscribers = new Set<string>();

    broadcastToLobby("lobby:room:deleted", { roomId: "r1" }, clients, subscribers);

    expect(c1.send).not.toHaveBeenCalled();
  });

  it("does nothing with empty clients map", () => {
    const clients = new Map<string, ClientSocket>();
    const subscribers = new Set(["p1"]);

    // Should not throw
    broadcastToLobby("lobby:room:deleted", { roomId: "r1" }, clients, subscribers);
  });
});

// ─── broadcastToRoom ─────────────────────────────────────────

describe("broadcastToRoom", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends message only to players in the specified room", () => {
    const c1 = makeClient("p1");
    const c2 = makeClient("p2");
    const c3 = makeClient("p3");
    const clients = makeClientsMap(c1, c2, c3);

    const room = {
      hasPlayer: vi.fn((id: string) => id === "p1" || id === "p2"),
      hasSpectator: vi.fn(() => false),
    };
    const roomManager = {
      getRoom: vi.fn(() => room),
    } as unknown as RoomManager;

    broadcastToRoom("room-A", "game:score", { left: 3, right: 2 }, clients, roomManager);

    expect(c1.send).toHaveBeenCalledTimes(1);
    expect(c2.send).toHaveBeenCalledTimes(1);
    expect(c3.send).not.toHaveBeenCalled();

    const sent = JSON.parse((c1.send as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(sent.type).toBe("game:score");
    expect(sent.payload).toEqual({ left: 3, right: 2 });
  });

  it("does not send to players in a different room", () => {
    const c1 = makeClient("p1");
    const c2 = makeClient("p2");
    const clients = makeClientsMap(c1, c2);

    const room = {
      hasPlayer: vi.fn((id: string) => id === "p1"),
      hasSpectator: vi.fn(() => false),
    };
    const roomManager = {
      getRoom: vi.fn(() => room),
    } as unknown as RoomManager;

    broadcastToRoom("room-A", "game:state", {}, clients, roomManager);

    expect(c1.send).toHaveBeenCalledTimes(1);
    expect(c2.send).not.toHaveBeenCalled();
  });

  it("does nothing when room does not exist", () => {
    const c1 = makeClient("p1");
    const clients = makeClientsMap(c1);

    const roomManager = {
      getRoom: vi.fn(() => undefined),
    } as unknown as RoomManager;

    broadcastToRoom("room-X", "game:over", {}, clients, roomManager);

    expect(c1.send).not.toHaveBeenCalled();
  });

  it("skips closed clients even if they are in the room", () => {
    const c1 = makeClient("p1", WebSocket.CLOSED);
    const clients = makeClientsMap(c1);

    const room = {
      hasPlayer: vi.fn(() => true),
      hasSpectator: vi.fn(() => false),
    };
    const roomManager = {
      getRoom: vi.fn(() => room),
    } as unknown as RoomManager;

    broadcastToRoom("room-A", "game:state", {}, clients, roomManager);

    expect(c1.send).not.toHaveBeenCalled();
  });
});
