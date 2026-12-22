import { describe, it, expect, vi, beforeEach } from "vitest";
import { handleMessage, type MessageRouterContext } from "./message-router";
import type { ClientSocket } from "./ws-types";
import type { WsMessage } from "../types/messages";

// ─── Mocks ───────────────────────────────────────────────────

vi.mock("./broadcasting", () => ({
  sendTo: vi.fn(),
  broadcastToRoom: vi.fn(),
}));

vi.mock("../lib/random-name", () => ({
  generateRoomName: vi.fn(() => "Random Room 42"),
}));

import { sendTo, broadcastToRoom } from "./broadcasting";
import { generateRoomName } from "../lib/random-name";

const sendToMock = sendTo as ReturnType<typeof vi.fn>;
const broadcastToRoomMock = broadcastToRoom as ReturnType<typeof vi.fn>;
const generateRoomNameMock = generateRoomName as ReturnType<typeof vi.fn>;

// ─── Helpers ─────────────────────────────────────────────────

const ROOM_ID = "550e8400-e29b-41d4-a716-446655440000";

function makeClient(overrides: Partial<ClientSocket> = {}): ClientSocket {
  return {
    playerId: "player-1",
    userId: "user-1",
    displayName: "TestPlayer",
    isAnonymous: false,
    isAlive: true,
    subscribedToLobby: false,
    messageTimestamps: [],
    ip: "127.0.0.1",
    ...overrides,
  } as ClientSocket;
}

function makeMsg(type: string, payload: unknown = {}): WsMessage {
  return { type, payload, timestamp: Date.now() };
}

function makeRoomManager(overrides: Record<string, unknown> = {}) {
  return {
    listWaitingRooms: vi.fn(() => []),
    findWaitingRoomByCreator: vi.fn(() => null),
    createRoom: vi.fn(() => ({ id: ROOM_ID })),
    getRoom: vi.fn(() => null),
    findPlayerRoom: vi.fn(() => null),
    removePlayerFromOtherRooms: vi.fn(),
    ...overrides,
  };
}

function makeMatchmaker() {
  return { enqueue: vi.fn(), dequeue: vi.fn() };
}

function makeTournamentManager() {
  return {
    create: vi.fn().mockReturnValue({ id: "t1" }),
    join: vi.fn().mockReturnValue({ id: "t1" }),
    leave: vi.fn(),
    start: vi.fn().mockReturnValue({ id: "t1" }),
    list: vi.fn().mockReturnValue([]),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
  };
}

function makeCtx(overrides: Partial<MessageRouterContext> = {}): MessageRouterContext {
  return {
    clients: new Map(),
    lobbySubscribers: new Set(),
    roomManager: makeRoomManager() as unknown as MessageRouterContext["roomManager"],
    matchmaker: makeMatchmaker() as unknown as MessageRouterContext["matchmaker"],
    tournamentManager: makeTournamentManager() as unknown as MessageRouterContext["tournamentManager"],
    ...overrides,
  };
}

// ─── escapeHtml (tested indirectly via chat:send) ────────────

describe("escapeHtml (via chat:send)", () => {
  let client: ClientSocket;
  let ctx: MessageRouterContext;

  beforeEach(() => {
    vi.clearAllMocks();
    const mockRoom = {
      hasPlayer: vi.fn(() => true),
      hasSpectator: vi.fn(() => false),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    client = makeClient({ displayName: "<script>alert(1)</script>" });
    ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });
  });

  it("escapes HTML in display name and message text", () => {
    handleMessage(client, makeMsg("chat:send", { roomId: ROOM_ID, text: '<img src=x onerror="hack()">' }), ctx);

    expect(broadcastToRoomMock).toHaveBeenCalledWith(
      ROOM_ID,
      "chat:message",
      expect.objectContaining({
        senderName: "&lt;script&gt;alert(1)&lt;/script&gt;",
        text: "&lt;img src=x onerror=&quot;hack()&quot;&gt;",
      }),
      ctx.clients,
      ctx.roomManager,
    );
  });

  it("escapes ampersands", () => {
    const c = makeClient({ displayName: "A&B" });
    handleMessage(c, makeMsg("chat:send", { roomId: ROOM_ID, text: "1 & 2" }), ctx);

    expect(broadcastToRoomMock).toHaveBeenCalledWith(
      ROOM_ID,
      "chat:message",
      expect.objectContaining({
        senderName: "A&amp;B",
        text: "1 &amp; 2",
      }),
      ctx.clients,
      ctx.roomManager,
    );
  });

  it("passes through safe text unchanged", () => {
    const c = makeClient({ displayName: "Player1" });
    handleMessage(c, makeMsg("chat:send", { roomId: ROOM_ID, text: "Hello world" }), ctx);

    expect(broadcastToRoomMock).toHaveBeenCalledWith(
      ROOM_ID,
      "chat:message",
      expect.objectContaining({
        senderName: "Player1",
        text: "Hello world",
      }),
      ctx.clients,
      ctx.roomManager,
    );
  });
});

// ─── lobby:subscribe ─────────────────────────────────────────

describe("lobby:subscribe", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sets subscribedToLobby and adds player to lobbySubscribers", () => {
    const client = makeClient({ subscribedToLobby: false });
    const ctx = makeCtx();

    handleMessage(client, makeMsg("lobby:subscribe"), ctx);

    expect(client.subscribedToLobby).toBe(true);
    expect(ctx.lobbySubscribers.has("player-1")).toBe(true);
  });

  it("sends current waiting rooms to the subscribing client", () => {
    const rooms = [{ id: "r1" }, { id: "r2" }];
    const roomManager = makeRoomManager({ listWaitingRooms: vi.fn(() => rooms) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("lobby:subscribe"), ctx);

    expect(sendToMock).toHaveBeenCalledTimes(2);
    expect(sendToMock).toHaveBeenCalledWith(client, "lobby:room:created", { id: "r1" });
    expect(sendToMock).toHaveBeenCalledWith(client, "lobby:room:created", { id: "r2" });
  });

  it("sends nothing when no waiting rooms exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("lobby:subscribe"), ctx);

    expect(sendToMock).not.toHaveBeenCalled();
  });
});

// ─── lobby:unsubscribe ───────────────────────────────────────

describe("lobby:unsubscribe", () => {
  beforeEach(() => vi.clearAllMocks());

  it("clears subscribedToLobby and removes player from lobbySubscribers", () => {
    const client = makeClient({ subscribedToLobby: true });
    const ctx = makeCtx({ lobbySubscribers: new Set(["player-1"]) });

    handleMessage(client, makeMsg("lobby:unsubscribe"), ctx);

    expect(client.subscribedToLobby).toBe(false);
    expect(ctx.lobbySubscribers.has("player-1")).toBe(false);
  });
});

// ─── room:create ─────────────────────────────────────────────

describe("room:create", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates a room with validated payload and sends room:created", () => {
    const client = makeClient();
    const roomManager = makeRoomManager();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("room:create", {
      name: "My Room",
      scoreLimit: 11,
      gameMode: "1v1",
    }), ctx);

    expect(roomManager.createRoom).toHaveBeenCalledWith(expect.objectContaining({
      name: "My Room",
      scoreLimit: 11,
      creatorId: "player-1",
      creatorName: "TestPlayer",
    }));
    expect(sendToMock).toHaveBeenCalledWith(client, "room:created", { roomId: ROOM_ID });
  });

  it("uses generated room name when name is empty", () => {
    const client = makeClient();
    const roomManager = makeRoomManager();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("room:create", {
      name: "",
      scoreLimit: 5,
    }), ctx);

    expect(generateRoomNameMock).toHaveBeenCalled();
    expect(roomManager.createRoom).toHaveBeenCalledWith(expect.objectContaining({
      name: "Random Room 42",
    }));
  });

  it("closes existing waiting room before creating a new one", () => {
    const client = makeClient();
    const oldRoom = { removePlayer: vi.fn() };
    const roomManager = makeRoomManager({
      findWaitingRoomByCreator: vi.fn(() => oldRoom),
    });
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("room:create", {
      name: "New Room",
      scoreLimit: 7,
    }), ctx);

    expect(oldRoom.removePlayer).toHaveBeenCalledWith("player-1");
    expect(roomManager.createRoom).toHaveBeenCalled();
  });

  it("sends error for invalid payload (missing scoreLimit)", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("room:create", { name: "Test" }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "INVALID_PAYLOAD",
    }));
  });

  it("sends error for invalid scoreLimit value", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("room:create", { name: "Test", scoreLimit: 99 }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "INVALID_PAYLOAD",
    }));
  });
});

// ─── room:forceStart ─────────────────────────────────────────

describe("room:forceStart", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls forceStart on the room when valid", () => {
    const mockRoom = { forceStart: vi.fn(() => ({ ok: true })) };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("room:forceStart", { roomId: ROOM_ID }), ctx);

    expect(mockRoom.forceStart).toHaveBeenCalledWith("player-1", undefined);
  });

  it("sends error when room does not exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("room:forceStart", { roomId: ROOM_ID }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "ROOM_NOT_FOUND",
    }));
  });

  it("sends CANNOT_START when the room cannot start", () => {
    const mockRoom = { forceStart: vi.fn(() => ({ ok: false, reason: "not_waiting" })) };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("room:forceStart", { roomId: ROOM_ID }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "CANNOT_START",
    }));
  });

  it("sends NOT_CREATOR when a non-creator tries to start (#281)", () => {
    const mockRoom = { forceStart: vi.fn(() => ({ ok: false, reason: "not_creator" })) };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("room:forceStart", { roomId: ROOM_ID }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "NOT_CREATOR",
    }));
  });

  it("sends error for invalid roomId format", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("room:forceStart", { roomId: "not-a-uuid" }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "INVALID_PAYLOAD",
    }));
  });
});

// ─── game:join ───────────────────────────────────────────────

describe("game:join", () => {
  beforeEach(() => vi.clearAllMocks());

  it("joins the room and sends game:joined on success", () => {
    const mockRoom = {
      id: ROOM_ID,
      addPlayer: vi.fn(() => ({ side: "left", slot: "leftFront" })),
      toRoom: vi.fn(() => ({ id: ROOM_ID, name: "Room" })),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:join", { roomId: ROOM_ID }), ctx);

    expect(mockRoom.addPlayer).toHaveBeenCalledWith(
      "player-1",
      "TestPlayer",
      false,
      expect.any(Function),
      "user-1",
    );
    expect(sendToMock).toHaveBeenCalledWith(client, "game:joined", expect.objectContaining({
      roomId: ROOM_ID,
      side: "left",
      slot: "leftFront",
    }));
  });

  it("sends ROOM_NOT_FOUND when room does not exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:join", { roomId: ROOM_ID }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "ROOM_NOT_FOUND",
    }));
  });

  it("sends ROOM_FULL when addPlayer returns null", () => {
    const mockRoom = {
      id: ROOM_ID,
      addPlayer: vi.fn(() => null),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:join", { roomId: ROOM_ID }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "ROOM_FULL",
    }));
  });

  it("regression #272: removes the player from other rooms after a successful join", () => {
    const mockRoom = {
      id: ROOM_ID,
      addPlayer: vi.fn(() => ({ side: "left", slot: "leftFront" })),
      toRoom: vi.fn(() => ({ id: ROOM_ID, name: "Room" })),
    };
    const removePlayerFromOtherRooms = vi.fn();
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom), removePlayerFromOtherRooms });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:join", { roomId: ROOM_ID }), ctx);

    expect(removePlayerFromOtherRooms).toHaveBeenCalledWith("player-1", ROOM_ID);
  });

  it("regression #272: keeps existing memberships when the join fails", () => {
    const mockRoom = {
      id: ROOM_ID,
      addPlayer: vi.fn(() => null),
    };
    const removePlayerFromOtherRooms = vi.fn();
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom), removePlayerFromOtherRooms });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:join", { roomId: ROOM_ID }), ctx);

    expect(removePlayerFromOtherRooms).not.toHaveBeenCalled();
  });
});

// ─── game:leave ──────────────────────────────────────────────

describe("game:leave", () => {
  beforeEach(() => vi.clearAllMocks());

  it("removes player from the room", () => {
    const mockRoom = { removePlayer: vi.fn() };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:leave", { roomId: ROOM_ID }), ctx);

    expect(mockRoom.removePlayer).toHaveBeenCalledWith("player-1");
  });

  it("does nothing when room does not exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    // Should not throw
    handleMessage(client, makeMsg("game:leave", { roomId: ROOM_ID }), ctx);
    expect(sendToMock).not.toHaveBeenCalled();
  });

  it("silently ignores invalid payload", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:leave", { roomId: "bad" }), ctx);
    expect(sendToMock).not.toHaveBeenCalled();
  });
});

// ─── game:input ──────────────────────────────────────────────

describe("game:input", () => {
  beforeEach(() => vi.clearAllMocks());

  it("forwards input to the player's room", () => {
    const mockRoom = { handleInput: vi.fn() };
    const roomManager = makeRoomManager({ findPlayerRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:input", {
      direction: "up",
      tick: 100,
      sprint: true,
      targetY: 0.5,
    }), ctx);

    expect(mockRoom.handleInput).toHaveBeenCalledWith("player-1", "up", true, 0.5);
  });

  it("does nothing when player is not in a room", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:input", { direction: "down", tick: 1 }), ctx);
    expect(sendToMock).not.toHaveBeenCalled();
  });

  it("silently ignores invalid direction", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:input", { direction: "left", tick: 1 }), ctx);
    expect(sendToMock).not.toHaveBeenCalled();
  });
});

// ─── game:paddleColor ────────────────────────────────────────

describe("game:paddleColor", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sets paddle color when player is in the room", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => true),
      setPaddleColor: vi.fn(),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:paddleColor", {
      roomId: ROOM_ID,
      color: "#ff00ff",
    }), ctx);

    expect(mockRoom.setPaddleColor).toHaveBeenCalledWith("player-1", "#ff00ff");
  });

  it("does nothing when player is not in the room", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => false),
      setPaddleColor: vi.fn(),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:paddleColor", { roomId: ROOM_ID, color: "#ff00ff" }), ctx);

    expect(mockRoom.setPaddleColor).not.toHaveBeenCalled();
  });

  it("silently ignores invalid color format", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:paddleColor", { roomId: ROOM_ID, color: "red" }), ctx);
    expect(sendToMock).not.toHaveBeenCalled();
  });
});

// ─── game:rematchVote ────────────────────────────────────────

describe("game:rematchVote", () => {
  beforeEach(() => vi.clearAllMocks());

  it("votes rematch when player is in the room", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => true),
      voteRematch: vi.fn(),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:rematchVote", { roomId: ROOM_ID, accept: true }), ctx);

    expect(mockRoom.voteRematch).toHaveBeenCalledWith("player-1", true);
  });

  it("does nothing when player is not in the room", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => false),
      voteRematch: vi.fn(),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:rematchVote", { roomId: ROOM_ID, accept: false }), ctx);

    expect(mockRoom.voteRematch).not.toHaveBeenCalled();
  });
});

// ─── game:swapSlot ───────────────────────────────────────────

describe("game:swapSlot", () => {
  beforeEach(() => vi.clearAllMocks());

  it("swaps slot when player is in the room", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => true),
      swapSlot: vi.fn(),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:swapSlot", {
      roomId: ROOM_ID,
      targetSlot: "rightBack",
    }), ctx);

    expect(mockRoom.swapSlot).toHaveBeenCalledWith("player-1", "rightBack");
  });

  it("does nothing when room does not exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:swapSlot", { roomId: ROOM_ID, targetSlot: "leftFront" }), ctx);
    expect(sendToMock).not.toHaveBeenCalled();
  });
});

// ─── game:spectate ───────────────────────────────────────────

describe("game:spectate", () => {
  beforeEach(() => vi.clearAllMocks());

  it("adds spectator and sends game:spectating", () => {
    const mockRoom = {
      id: ROOM_ID,
      addSpectator: vi.fn(),
      toRoom: vi.fn(() => ({ id: ROOM_ID, name: "Room" })),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:spectate", { roomId: ROOM_ID }), ctx);

    expect(mockRoom.addSpectator).toHaveBeenCalledWith(
      "player-1",
      "TestPlayer",
      expect.any(Function),
    );
    expect(sendToMock).toHaveBeenCalledWith(client, "game:spectating", expect.objectContaining({
      roomId: ROOM_ID,
    }));
  });

  it("sends ROOM_NOT_FOUND when room does not exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:spectate", { roomId: ROOM_ID }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "ROOM_NOT_FOUND",
    }));
  });

  it("sends INVALID_PAYLOAD for invalid roomId", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:spectate", { roomId: "bad" }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", expect.objectContaining({
      code: "INVALID_PAYLOAD",
    }));
  });
});

// ─── game:spectate:leave ─────────────────────────────────────

describe("game:spectate:leave", () => {
  beforeEach(() => vi.clearAllMocks());

  it("removes spectator from the room", () => {
    const mockRoom = { removeSpectator: vi.fn() };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("game:spectate:leave", { roomId: ROOM_ID }), ctx);

    expect(mockRoom.removeSpectator).toHaveBeenCalledWith("player-1");
  });

  it("does nothing when room does not exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("game:spectate:leave", { roomId: ROOM_ID }), ctx);
    expect(sendToMock).not.toHaveBeenCalled();
  });
});

// ─── chat:send ───────────────────────────────────────────────

describe("chat:send", () => {
  beforeEach(() => vi.clearAllMocks());

  it("broadcasts escaped message to room when player is in room", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => true),
      hasSpectator: vi.fn(() => false),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient({ displayName: "Sender" });
    const ctx = makeCtx({
      roomManager: roomManager as unknown as MessageRouterContext["roomManager"],
      clients: new Map(),
    });

    handleMessage(client, makeMsg("chat:send", { roomId: ROOM_ID, text: "Hello" }), ctx);

    expect(broadcastToRoomMock).toHaveBeenCalledWith(
      ROOM_ID,
      "chat:message",
      expect.objectContaining({
        roomId: ROOM_ID,
        senderId: "player-1",
        senderName: "Sender",
        text: "Hello",
      }),
      ctx.clients,
      ctx.roomManager,
    );
  });

  it("allows spectators to send messages", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => false),
      hasSpectator: vi.fn(() => true),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("chat:send", { roomId: ROOM_ID, text: "Spectator msg" }), ctx);

    expect(broadcastToRoomMock).toHaveBeenCalled();
  });

  it("does nothing when sender is neither player nor spectator", () => {
    const mockRoom = {
      hasPlayer: vi.fn(() => false),
      hasSpectator: vi.fn(() => false),
    };
    const roomManager = makeRoomManager({ getRoom: vi.fn(() => mockRoom) });
    const client = makeClient();
    const ctx = makeCtx({ roomManager: roomManager as unknown as MessageRouterContext["roomManager"] });

    handleMessage(client, makeMsg("chat:send", { roomId: ROOM_ID, text: "Unauthorized" }), ctx);

    expect(broadcastToRoomMock).not.toHaveBeenCalled();
  });

  it("does nothing when room does not exist", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("chat:send", { roomId: ROOM_ID, text: "Hello" }), ctx);

    expect(broadcastToRoomMock).not.toHaveBeenCalled();
  });

  it("silently ignores empty text after trim", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("chat:send", { roomId: ROOM_ID, text: "" }), ctx);

    expect(broadcastToRoomMock).not.toHaveBeenCalled();
  });
});

// ─── system:ping ─────────────────────────────────────────────

describe("system:ping", () => {
  beforeEach(() => vi.clearAllMocks());

  it("responds with system:pong containing the same timestamp", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("system:ping", { timestamp: 1709300000 }), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:pong", { timestamp: 1709300000 });
  });

  it("silently ignores non-number timestamp", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("system:ping", { timestamp: "bad" }), ctx);

    expect(sendToMock).not.toHaveBeenCalled();
  });
});

// ─── Unknown message type ────────────────────────────────────

describe("unknown message type", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends system:error with UNKNOWN_MESSAGE code", () => {
    const client = makeClient();
    const ctx = makeCtx();

    handleMessage(client, makeMsg("some:unknown:type"), ctx);

    expect(sendToMock).toHaveBeenCalledWith(client, "system:error", {
      code: "UNKNOWN_MESSAGE",
      message: "Unknown message type: some:unknown:type",
    });
  });
});
