import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";

vi.mock("@/lib/db", () => ({
  prisma: { $queryRaw: vi.fn() },
}));

vi.mock("@/lib/redis", () => ({
  getRedis: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { prisma } from "@/lib/db";
import { getRedis } from "@/lib/redis";

function mockRedisPing(result: Promise<string>) {
  vi.mocked(getRedis).mockReturnValue({ ping: () => result } as never);
}

describe("GET /api/health (#253)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 ok when database and redis respond", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ "?column?": 1 }] as never);
    mockRedisPing(Promise.resolve("PONG"));

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.components).toEqual({ database: "ok", redis: "ok" });
  });

  it("returns 503 degraded when the database is down", async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error("connection refused"));
    mockRedisPing(Promise.resolve("PONG"));

    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.status).toBe("degraded");
    expect(body.components.database).toBe("error");
    expect(body.components.redis).toBe("ok");
  });

  it("returns 503 degraded when redis is down", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ "?column?": 1 }] as never);
    mockRedisPing(Promise.reject(new Error("ECONNREFUSED")));

    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.components.redis).toBe("error");
  });
});
