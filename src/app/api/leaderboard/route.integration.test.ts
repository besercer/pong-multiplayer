import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { GET } from "./route";

const DB_AVAILABLE = !!process.env.DATABASE_URL;

function createRequest(params?: Record<string, string>): NextRequest {
  const url = new URL("http://localhost:3000/api/leaderboard");
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
  }
  return new NextRequest(url);
}

describe.skipIf(!DB_AVAILABLE)("GET /api/leaderboard — integration", () => {
  let userId1: string;
  let userId2: string;
  let matchId: string;

  beforeAll(async () => {
    // Seed: 2 users, 1 finished match, user1 wins
    const user1 = await prisma.user.create({
      data: {
        email: "leaderboard-test1@test.example",
        passwordHash: "$2b$12$fakehash1234567890",
        displayName: "LeaderOne",
      },
    });
    const user2 = await prisma.user.create({
      data: {
        email: "leaderboard-test2@test.example",
        passwordHash: "$2b$12$fakehash1234567890",
        displayName: "LeaderTwo",
      },
    });
    userId1 = user1.id;
    userId2 = user2.id;

    const match = await prisma.match.create({
      data: {
        status: "FINISHED",
        scoreLimit: 5,
        gameMode: "1v1",
        startedAt: new Date(),
        endedAt: new Date(),
        totalRallies: 10,
        durationMs: 60000,
        players: {
          create: [
            { userId: userId1, displayName: "LeaderOne", score: 5, isWinner: true },
            { userId: userId2, displayName: "LeaderTwo", score: 3, isWinner: false },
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
    await prisma.playerRating.deleteMany({ where: { userId: { in: [userId1, userId2] } } });
    await prisma.user.deleteMany({
      where: { email: { in: ["leaderboard-test1@test.example", "leaderboard-test2@test.example"] } },
    });
  });

  it("sorts by rating with NULLS LAST and includes the rating field (#263)", async () => {
    // user2 gets a rating, user1 has none — rating sort must put user2 first
    await prisma.playerRating.create({
      data: { userId: userId2, mode: "1v1", rating: 1250, peak: 1250, gamesPlayed: 3 },
    });

    const res = await GET(createRequest({ sort: "rating", limit: "100" }));
    expect(res.status).toBe(200);
    const json = await res.json();

    // Robust against other rows in the dev DB: assert relative order + fields
    const entries: Array<{ id: string; rating: number | null }> = json.data;
    const ratedIdx = entries.findIndex((e) => e.id === userId2);
    const unratedIdx = entries.findIndex((e) => e.id === userId1);
    expect(ratedIdx).toBeGreaterThanOrEqual(0);
    expect(unratedIdx).toBeGreaterThanOrEqual(0);
    expect(entries[ratedIdx].rating).toBe(1250);
    expect(entries[unratedIdx].rating).toBeNull();
    // Rated players sort before unrated (NULLS LAST)
    expect(ratedIdx).toBeLessThan(unratedIdx);
  });

  it("returns ranked leaderboard with default sort (wins)", async () => {
    const res = await GET(createRequest());
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.data).toBeInstanceOf(Array);
    expect(json.meta.sort).toBe("wins");
    expect(json.meta.mode).toBe("all");

    // user1 should appear with 1 win
    const player1 = json.data.find((p: { id: string }) => p.id === userId1);
    expect(player1).toBeDefined();
    expect(player1.wins).toBe(1);
    expect(player1.totalMatches).toBe(1);
    expect(player1.rank).toBeGreaterThan(0);
  });

  it("sorts by winRate", async () => {
    const res = await GET(createRequest({ sort: "winRate" }));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.meta.sort).toBe("winRate");
  });

  it("sorts by totalScore", async () => {
    const res = await GET(createRequest({ sort: "totalScore" }));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.meta.sort).toBe("totalScore");

    const player1 = json.data.find((p: { id: string }) => p.id === userId1);
    expect(player1).toBeDefined();
    expect(player1.totalScore).toBe(5);
  });

  it("filters by game mode", async () => {
    const res = await GET(createRequest({ mode: "1v1" }));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.meta.mode).toBe("1v1");
    expect(json.data.length).toBeGreaterThan(0);
  });

  it("returns empty data for mode with no matches", async () => {
    const res = await GET(createRequest({ mode: "2v2" }));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.meta.mode).toBe("2v2");
    // Our test match is 1v1, so 2v2 might be empty (depends on other data in DB)
    expect(json.data).toBeInstanceOf(Array);
  });

  it("respects limit parameter", async () => {
    const res = await GET(createRequest({ limit: "1" }));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.meta.limit).toBe(1);
    expect(json.data.length).toBeLessThanOrEqual(1);
  });

  it("falls back to defaults for invalid sort", async () => {
    const res = await GET(createRequest({ sort: "invalid" }));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.meta.sort).toBe("wins");
  });

  it("includes correct player stats", async () => {
    const res = await GET(createRequest());
    expect(res.status).toBe(200);

    const json = await res.json();

    // User 2 should have 0 wins, 1 loss
    const player2 = json.data.find((p: { id: string }) => p.id === userId2);
    expect(player2).toBeDefined();
    expect(player2.wins).toBe(0);
    expect(player2.losses).toBe(1);
    expect(player2.totalScore).toBe(3);
  });
});
