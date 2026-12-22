import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { prisma } from "../../lib/db";
import { saveMatchResult } from "./match-persistence";
import type { ScoreLimit } from "../../types/game";

// Skip if no DATABASE_URL (unit-test-only CI job)
const DB_AVAILABLE = !!process.env.DATABASE_URL;

const EMAIL_A = "elo-int-a@test.example";
const EMAIL_B = "elo-int-b@test.example";

let userA: { id: string };
let userB: { id: string };

function baseResult(overrides: Partial<Parameters<typeof saveMatchResult>[0]> = {}) {
  return {
    scoreLimit: 5 as ScoreLimit,
    gameMode: "1v1",
    winner: "left" as const,
    finalScore: { left: 5, right: 2 },
    players: [
      {
        playerId: userA.id,
        userId: userA.id,
        displayName: "EloA",
        side: "left" as const,
        score: 5,
        isWinner: true,
      },
      {
        playerId: userB.id,
        userId: userB.id,
        displayName: "EloB",
        side: "right" as const,
        score: 2,
        isWinner: false,
      },
    ],
    startedAt: new Date(Date.now() - 60_000),
    endedAt: new Date(),
    rounds: [],
    totalRallies: 12,
    durationMs: 60_000,
    ...overrides,
  };
}

async function cleanup() {
  await prisma.match.deleteMany({
    where: { players: { some: { userId: { in: [userA?.id ?? "", userB?.id ?? ""] } } } },
  });
  await prisma.playerRating.deleteMany({ where: { userId: { in: [userA?.id ?? "", userB?.id ?? ""] } } });
  await prisma.userAchievement.deleteMany({ where: { userId: { in: [userA?.id ?? "", userB?.id ?? ""] } } });
}

describe.skipIf(!DB_AVAILABLE)("saveMatchResult — ELO integration (#263)", () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
    userA = await prisma.user.create({
      data: { email: EMAIL_A, passwordHash: "x", displayName: "EloA" },
      select: { id: true },
    });
    userB = await prisma.user.create({
      data: { email: EMAIL_B, passwordHash: "x", displayName: "EloB" },
      select: { id: true },
    });
  });

  afterAll(async () => {
    await cleanup();
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
  });

  beforeEach(async () => {
    await cleanup();
  });

  it("rates a 1v1 match between two registered players (1216/1184 from start)", async () => {
    const outcome = await saveMatchResult(baseResult());

    expect(outcome).not.toBeNull();
    expect(outcome!.ratings).not.toBeNull();
    const winner = outcome!.ratings!.find((r) => r.userId === userA.id)!;
    const loser = outcome!.ratings!.find((r) => r.userId === userB.id)!;
    expect(winner.before).toBe(1200);
    expect(winner.after).toBe(1216);
    expect(loser.before).toBe(1200);
    expect(loser.after).toBe(1184);

    const stored = await prisma.playerRating.findMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    expect(stored.find((r) => r.userId === userA.id)).toMatchObject({
      rating: 1216,
      peak: 1216,
      gamesPlayed: 1,
    });
    expect(stored.find((r) => r.userId === userB.id)).toMatchObject({
      rating: 1184,
      peak: 1200,
      gamesPlayed: 1,
    });

    const matchPlayers = await prisma.matchPlayer.findMany({
      where: { matchId: outcome!.matchId },
    });
    expect(matchPlayers.find((p) => p.userId === userA.id)).toMatchObject({
      ratingBefore: 1200,
      ratingAfter: 1216,
    });
  });

  it("accumulates ratings across consecutive matches", async () => {
    await saveMatchResult(baseResult());
    const second = await saveMatchResult(baseResult());

    const winner = second!.ratings!.find((r) => r.userId === userA.id)!;
    // Winner is now higher-rated: second win pays less than 16
    expect(winner.before).toBe(1216);
    expect(winner.after - winner.before).toBeLessThan(16);
    expect(winner.after - winner.before).toBeGreaterThan(0);
  });

  it("leaves matches with an anonymous player unrated", async () => {
    const result = baseResult();
    result.players[1] = { ...result.players[1], userId: null, playerId: "guest-123" };

    const outcome = await saveMatchResult(result);
    expect(outcome!.ratings).toBeNull();

    const ratings = await prisma.playerRating.count({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    expect(ratings).toBe(0);

    const matchPlayers = await prisma.matchPlayer.findMany({
      where: { matchId: outcome!.matchId },
    });
    expect(matchPlayers.every((p) => p.ratingBefore === null && p.ratingAfter === null)).toBe(true);
  });

  it("leaves non-1v1 modes unrated", async () => {
    const outcome = await saveMatchResult(baseResult({ gameMode: "2v2" }));
    expect(outcome!.ratings).toBeNull();
  });

  it("awards first-win to the winner and persists the unlock (#264)", async () => {
    const outcome = await saveMatchResult(baseResult());

    const winnerUnlocks = outcome!.achievements.find((a) => a.userId === userA.id);
    expect(winnerUnlocks).toBeDefined();
    expect(winnerUnlocks!.ids).toContain("first-win");

    const loserUnlocks = outcome!.achievements.find((a) => a.userId === userB.id);
    expect(loserUnlocks).toBeUndefined();

    const stored = await prisma.userAchievement.findMany({ where: { userId: userA.id } });
    expect(stored.map((s) => s.achievementId)).toContain("first-win");

    // Second win must NOT re-award first-win
    const second = await saveMatchResult(baseResult());
    const secondUnlocks = second!.achievements.find((a) => a.userId === userA.id);
    expect(secondUnlocks?.ids ?? []).not.toContain("first-win");
  });

  it("awards flawless for a shutout win (#264)", async () => {
    const result = baseResult({ finalScore: { left: 5, right: 0 } });
    result.players[1] = { ...result.players[1], score: 0 };

    const outcome = await saveMatchResult(result);
    const unlocks = outcome!.achievements.find((a) => a.userId === userA.id);
    expect(unlocks!.ids).toContain("flawless");
  });
});
