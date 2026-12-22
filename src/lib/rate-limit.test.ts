import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock ioredis before importing the module
const mockRedisInstance = {
  eval: vi.fn(),
  on: vi.fn(),
  connect: vi.fn().mockResolvedValue(undefined),
};

function MockRedis() {
  return mockRedisInstance;
}

vi.mock("ioredis", () => {
  return { default: MockRedis };
});

describe("checkRateLimit (Redis)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows requests within limit", async () => {
    const { checkRateLimit } = await import("./rate-limit");

    mockRedisInstance.eval.mockResolvedValue([1, 2, 0]);

    const result = await checkRateLimit("test:127.0.0.1", {
      windowMs: 60_000,
      maxRequests: 3,
    });

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(2);
    expect(result.retryAfterMs).toBe(0);
    expect(mockRedisInstance.eval).toHaveBeenCalledTimes(1);
  });

  it("blocks requests over limit", async () => {
    const { checkRateLimit } = await import("./rate-limit");

    mockRedisInstance.eval.mockResolvedValue([0, 0, 30000]);

    const result = await checkRateLimit("test:127.0.0.1", {
      windowMs: 60_000,
      maxRequests: 2,
    });

    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterMs).toBe(30000);
  });

  it("fails open when Redis is unavailable", async () => {
    const { checkRateLimit } = await import("./rate-limit");

    mockRedisInstance.eval.mockRejectedValue(
      new Error("Redis connection refused"),
    );

    const result = await checkRateLimit("test:127.0.0.1", {
      windowMs: 60_000,
      maxRequests: 3,
    });

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(3);
    expect(result.retryAfterMs).toBe(0);
  });

  it("exports correct preset configs", async () => {
    const { REGISTER_LIMIT, LOGIN_LIMIT } = await import("./rate-limit");

    const expectedRegisterMax = Number(process.env.RATE_LIMIT_REGISTER_MAX) || 10;
    const expectedLoginMax = Number(process.env.RATE_LIMIT_LOGIN_MAX) || 10;
    expect(REGISTER_LIMIT).toEqual({ windowMs: 3_600_000, maxRequests: expectedRegisterMax });
    expect(LOGIN_LIMIT).toEqual({ windowMs: 60_000, maxRequests: expectedLoginMax });
  });

  it("passes correct arguments to Redis eval", async () => {
    const { checkRateLimit } = await import("./rate-limit");

    mockRedisInstance.eval.mockResolvedValue([1, 4, 0]);

    await checkRateLimit("register:192.168.1.1", {
      windowMs: 3_600_000,
      maxRequests: 5,
    });

    const call = mockRedisInstance.eval.mock.calls[0];
    // Script, numkeys, key, now, windowMs, maxRequests, member
    expect(call[0]).toContain("ZREMRANGEBYSCORE");
    expect(call[1]).toBe(1);
    expect(call[2]).toBe("ratelimit:register:192.168.1.1");
    expect(call[4]).toBe("3600000");
    expect(call[5]).toBe("5");
  });
});
