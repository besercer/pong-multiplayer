import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Session } from "next-auth";
import { prisma } from "@/lib/db";

const DB_AVAILABLE = !!process.env.DATABASE_URL;

// Mock auth() to return a controlled session
const mockAuthFn = vi.fn<() => Promise<Session | null>>();

vi.mock("@/lib/auth", () => ({
  auth: (...args: unknown[]) => {
    // When called without arguments (from API routes), use our mock
    if (args.length === 0) return mockAuthFn();
    // Otherwise pass through (middleware usage)
    return mockAuthFn();
  },
}));

// Import route handlers after mock is set up
const { GET, DELETE } = await import("./route");

describe.skipIf(!DB_AVAILABLE)("GET /api/profile — integration", () => {
  let userId: string;
  let matchId: string;

  beforeAll(async () => {
    // Create test user with a finished match
    const user = await prisma.user.create({
      data: {
        email: "profile-test@test.example",
        passwordHash: "$2b$12$fakehash1234567890",
        displayName: "ProfileTester",
      },
    });
    userId = user.id;

    const match = await prisma.match.create({
      data: {
        status: "FINISHED",
        scoreLimit: 5,
        gameMode: "1v1",
        startedAt: new Date(),
        endedAt: new Date(),
        totalRallies: 8,
        durationMs: 45000,
        players: {
          create: [
            { userId, displayName: "ProfileTester", score: 5, isWinner: true },
            { guestId: "guest-123", displayName: "Guest", score: 2, isWinner: false },
          ],
        },
      },
    });
    matchId = match.id;
  });

  afterAll(async () => {
    // Without an id Prisma would drop the filter and wipe the whole table.
    if (!matchId) return;
    await prisma.matchRound.deleteMany({ where: { matchId } });
    await prisma.matchPlayer.deleteMany({ where: { matchId } });
    await prisma.match.delete({ where: { id: matchId } });
    await prisma.user.deleteMany({ where: { email: "profile-test@test.example" } });
  });

  it("returns 401 when not authenticated", async () => {
    mockAuthFn.mockResolvedValueOnce(null);

    const res = await GET();
    expect(res.status).toBe(401);

    const json = await res.json();
    expect(json.error).toBe("Authentication required");
  });

  it("returns profile with stats for authenticated user", async () => {
    mockAuthFn.mockResolvedValueOnce({
      user: { id: userId, email: "profile-test@test.example" },
      expires: new Date(Date.now() + 86400000).toISOString(),
    });

    const res = await GET();
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.data).toMatchObject({
      id: userId,
      displayName: "ProfileTester",
      email: "profile-test@test.example",
      stats: {
        totalMatches: 1,
        wins: 1,
        losses: 0,
        totalScore: 5,
      },
    });
    expect(json.data.stats.winRate).toBe(100);
    expect(json.data.createdAt).toBeDefined();
  });

  it("returns 404 for non-existent user ID in session", async () => {
    mockAuthFn.mockResolvedValueOnce({
      user: { id: "nonexistent-id", email: "nope@test.example" },
      expires: new Date(Date.now() + 86400000).toISOString(),
    });

    const res = await GET();
    expect(res.status).toBe(404);
  });
});

describe.skipIf(!DB_AVAILABLE)("DELETE /api/profile — integration", () => {
  let userId: string;
  let matchId: string;

  beforeAll(async () => {
    // Create user with match data
    const user = await prisma.user.create({
      data: {
        email: "delete-test@test.example",
        passwordHash: "$2b$12$fakehash1234567890",
        displayName: "DeleteMe",
      },
    });
    userId = user.id;

    const match = await prisma.match.create({
      data: {
        status: "FINISHED",
        scoreLimit: 5,
        gameMode: "1v1",
        players: {
          create: [
            { userId, displayName: "DeleteMe", score: 5, isWinner: true },
            { guestId: "guest-del", displayName: "Guest", score: 1, isWinner: false },
          ],
        },
      },
    });
    matchId = match.id;
  });

  afterAll(async () => {
    // Clean up match data (user may already be deleted)
    await prisma.matchRound.deleteMany({ where: { matchId } });
    await prisma.matchPlayer.deleteMany({ where: { matchId } });
    await prisma.match.delete({ where: { id: matchId } });
    // User may already be deleted; ignore errors
    await prisma.user.deleteMany({ where: { email: "delete-test@test.example" } });
  });

  it("returns 401 when not authenticated", async () => {
    mockAuthFn.mockResolvedValueOnce(null);

    const res = await DELETE();
    expect(res.status).toBe(401);
  });

  it("deletes user and anonymizes match history", async () => {
    mockAuthFn.mockResolvedValueOnce({
      user: { id: userId, email: "delete-test@test.example" },
      expires: new Date(Date.now() + 86400000).toISOString(),
    });

    const res = await DELETE();
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.data.deleted).toBe(true);

    // User should be gone
    const user = await prisma.user.findUnique({ where: { id: userId } });
    expect(user).toBeNull();

    // Match data should still exist but userId should be null (SetNull)
    const matchPlayers = await prisma.matchPlayer.findMany({ where: { matchId } });
    const deletedPlayer = matchPlayers.find((p) => p.displayName === "DeleteMe");
    expect(deletedPlayer).toBeDefined();
    expect(deletedPlayer!.userId).toBeNull();
  });
});
