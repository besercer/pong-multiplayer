import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock ioredis before importing the module
const mockRedisInstance = {
  set: vi.fn().mockResolvedValue("OK"),
  get: vi.fn(),
  del: vi.fn().mockResolvedValue(1),
  expire: vi.fn().mockResolvedValue(1),
  quit: vi.fn().mockResolvedValue("OK"),
  on: vi.fn(),
  connect: vi.fn().mockResolvedValue(undefined),
};

// ioredis default export is a class — mock as constructor function
function MockRedis() {
  return mockRedisInstance;
}

vi.mock("ioredis", () => {
  return { default: MockRedis };
});

describe("Redis Anonymous Session Helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createAnonymousSession stores session in Redis with TTL", async () => {
    const { createAnonymousSession } = await import("./redis");

    const session = await createAnonymousSession("test-id-123", "SwiftFalcon42");

    expect(session).toEqual({
      sessionId: "test-id-123",
      playerId: expect.any(String),
      displayName: "SwiftFalcon42",
      createdAt: expect.any(Number),
    });

    expect(mockRedisInstance.set).toHaveBeenCalledWith(
      "anon:session:test-id-123",
      expect.stringContaining('"sessionId":"test-id-123"'),
      "EX",
      86400,
    );
  });

  it("gives guests a public playerId that does not reveal the secret sessionId", async () => {
    const { createAnonymousSession } = await import("./redis");

    const session = await createAnonymousSession("secret-session", "SwiftFalcon42");

    expect(session.playerId).toBeTruthy();
    expect(session.playerId).not.toBe(session.sessionId);
  });

  it("rejects sessions stored before playerId existed", async () => {
    const { getAnonymousSession } = await import("./redis");
    mockRedisInstance.get.mockResolvedValue(
      JSON.stringify({ sessionId: "old", displayName: "Old", createdAt: 1 }),
    );

    expect(await getAnonymousSession("old")).toBeNull();
  });

  it("getAnonymousSession returns session from Redis", async () => {
    const { getAnonymousSession } = await import("./redis");

    const storedSession = {
      sessionId: "test-id-456",
      playerId: "player-456",
      displayName: "DarkNinja99",
      createdAt: 1700000000000,
    };

    mockRedisInstance.get.mockResolvedValue(JSON.stringify(storedSession));

    const result = await getAnonymousSession("test-id-456");
    expect(result).toEqual(storedSession);
    expect(mockRedisInstance.get).toHaveBeenCalledWith("anon:session:test-id-456");
  });

  it("getAnonymousSession returns null for missing session", async () => {
    const { getAnonymousSession } = await import("./redis");

    mockRedisInstance.get.mockResolvedValue(null);

    const result = await getAnonymousSession("nonexistent");
    expect(result).toBeNull();
  });

  it("getAnonymousSession returns null for invalid JSON", async () => {
    const { getAnonymousSession } = await import("./redis");

    mockRedisInstance.get.mockResolvedValue("not-json");

    const result = await getAnonymousSession("bad-data");
    expect(result).toBeNull();
  });

  it("deleteAnonymousSession removes session from Redis", async () => {
    const { deleteAnonymousSession } = await import("./redis");

    await deleteAnonymousSession("test-id-789");
    expect(mockRedisInstance.del).toHaveBeenCalledWith("anon:session:test-id-789");
  });

  it("refreshAnonymousSession extends TTL", async () => {
    const { refreshAnonymousSession } = await import("./redis");

    mockRedisInstance.expire.mockResolvedValue(1);

    const result = await refreshAnonymousSession("test-id-abc");
    expect(result).toBe(true);
    expect(mockRedisInstance.expire).toHaveBeenCalledWith(
      "anon:session:test-id-abc",
      86400,
    );
  });

  it("refreshAnonymousSession returns false for missing session", async () => {
    const { refreshAnonymousSession } = await import("./redis");

    mockRedisInstance.expire.mockResolvedValue(0);

    const result = await refreshAnonymousSession("nonexistent");
    expect(result).toBe(false);
  });
});
