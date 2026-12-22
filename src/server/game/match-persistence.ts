import { prisma } from "../../lib/db";
import { logger } from "../../lib/logger";
import { applyEloResult } from "./elo";
import { evaluateAchievements } from "./achievements/award-engine";
import type { AchievementId } from "./achievements/catalog";
import type { PlayerSide, ScoreLimit } from "../../types/game";

// ─── Match Persistence ──────────────────────────────────────
// Saves completed game results to the database (Match + MatchPlayer records).
// Rated 1v1 matches (both players registered) additionally update ELO
// ratings inside the same transaction (ADR-0015).

interface MatchPlayerData {
  playerId: string;
  userId: string | null; // null for anonymous players
  displayName: string;
  side: PlayerSide;
  score: number;
  isWinner: boolean;
}

export interface RatingChange {
  userId: string;
  playerId: string;
  displayName: string;
  before: number;
  after: number;
}

export interface AchievementUnlocks {
  playerId: string;
  userId: string;
  ids: AchievementId[];
}

export interface SaveMatchOutcome {
  matchId: string;
  /** Per-player rating changes for rated matches, null when unrated */
  ratings: RatingChange[] | null;
  /** Newly unlocked achievements per registered player (empty if none) */
  achievements: AchievementUnlocks[];
}

interface RoundData {
  roundNumber: number;
  rallies: number;
  durationMs: number;
  scorerSide: PlayerSide;
}

interface MatchResult {
  scoreLimit: ScoreLimit;
  gameMode: string;
  winner: PlayerSide;
  finalScore: { left: number; right: number };
  players: MatchPlayerData[];
  startedAt: Date;
  endedAt: Date;
  rounds: RoundData[];
  totalRallies: number;
  durationMs: number;
}

/** Rated: 1v1, exactly two players, both registered (ADR-0015). */
function isRatedMatch(result: MatchResult): boolean {
  return (
    result.gameMode === "1v1" &&
    result.players.length === 2 &&
    result.players.every((p) => p.userId !== null)
  );
}

function buildMatchCreateData(result: MatchResult, ratingByPlayerId: Map<string, RatingChange>) {
  return {
    status: "FINISHED" as const,
    scoreLimit: result.scoreLimit,
    gameMode: result.gameMode,
    startedAt: result.startedAt,
    endedAt: result.endedAt,
    totalRallies: result.totalRallies,
    durationMs: result.durationMs,
    players: {
      create: result.players.map((p) => ({
        userId: p.userId,
        guestId: p.userId ? null : p.playerId,
        displayName: p.displayName,
        score: p.score,
        isWinner: p.isWinner,
        ratingBefore: ratingByPlayerId.get(p.playerId)?.before ?? null,
        ratingAfter: ratingByPlayerId.get(p.playerId)?.after ?? null,
      })),
    },
    rounds: {
      create: result.rounds.map((r) => ({
        roundNumber: r.roundNumber,
        rallies: r.rallies,
        durationMs: r.durationMs,
        scorerSide: r.scorerSide,
      })),
    },
  };
}

/**
 * Evaluate + persist newly unlocked achievements for all registered players.
 * Runs after the match insert so aggregate counts include this match.
 * Failures are logged but never fail the match save.
 */
async function awardAchievements(result: MatchResult): Promise<AchievementUnlocks[]> {
  const unlocksPerPlayer: AchievementUnlocks[] = [];

  for (const player of result.players) {
    if (!player.userId) continue;
    const userId = player.userId;

    try {
      const [matches, wins, recent, unlockedRows] = await Promise.all([
        prisma.matchPlayer.count({ where: { userId } }),
        prisma.matchPlayer.count({ where: { userId, isWinner: true } }),
        prisma.matchPlayer.findMany({
          where: { userId },
          orderBy: { match: { endedAt: "desc" } },
          take: 5,
          select: { isWinner: true },
        }),
        prisma.userAchievement.findMany({
          where: { userId },
          select: { achievementId: true },
        }),
      ]);

      const opponentBestScore = Math.max(
        0,
        ...result.players.filter((o) => o.side !== player.side).map((o) => o.score),
      );

      const ids = evaluateAchievements({
        gameMode: result.gameMode,
        scoreLimit: result.scoreLimit,
        isWinner: player.isWinner,
        opponentBestScore,
        polygonPlayerCount:
          result.gameMode === "polygon" ? result.players.length : undefined,
        rounds: result.rounds,
        mySide: result.gameMode === "polygon" ? null : player.side,
        totals: { wins, matches },
        lastResults: recent.map((r) => r.isWinner),
        unlocked: new Set(unlockedRows.map((r) => r.achievementId)),
      });

      if (ids.length > 0) {
        await prisma.userAchievement.createMany({
          data: ids.map((achievementId) => ({ userId, achievementId })),
          skipDuplicates: true,
        });
        unlocksPerPlayer.push({ playerId: player.playerId, userId, ids });
        logger.info({ userId, achievements: ids }, "Achievements unlocked");
      }
    } catch (err) {
      logger.error(
        { userId, err: (err as Error).message },
        "Achievement evaluation failed",
      );
    }
  }

  return unlocksPerPlayer;
}

export async function saveMatchResult(result: MatchResult): Promise<SaveMatchOutcome | null> {
  try {
    if (!isRatedMatch(result)) {
      const match = await prisma.match.create({
        data: buildMatchCreateData(result, new Map()),
        select: { id: true },
      });
      logger.info({ matchId: match.id }, "Saved match result");
      const achievements = await awardAchievements(result);
      return { matchId: match.id, ratings: null, achievements };
    }

    const winner = result.players.find((p) => p.isWinner);
    const loser = result.players.find((p) => !p.isWinner);
    if (!winner?.userId || !loser?.userId) {
      // Draws don't exist in Pong; defensive fallback to unrated
      const match = await prisma.match.create({
        data: buildMatchCreateData(result, new Map()),
        select: { id: true },
      });
      const achievements = await awardAchievements(result);
      return { matchId: match.id, ratings: null, achievements };
    }
    const winnerUserId = winner.userId;
    const loserUserId = loser.userId;

    const outcome = await prisma.$transaction(async (tx) => {
      const winnerRating = await tx.playerRating.upsert({
        where: { userId_mode: { userId: winnerUserId, mode: "1v1" } },
        create: { userId: winnerUserId, mode: "1v1" },
        update: {},
      });
      const loserRating = await tx.playerRating.upsert({
        where: { userId_mode: { userId: loserUserId, mode: "1v1" } },
        create: { userId: loserUserId, mode: "1v1" },
        update: {},
      });

      const elo = applyEloResult(winnerRating.rating, loserRating.rating);

      await tx.playerRating.update({
        where: { id: winnerRating.id },
        data: {
          rating: elo.winnerAfter,
          peak: Math.max(winnerRating.peak, elo.winnerAfter),
          gamesPlayed: { increment: 1 },
        },
      });
      await tx.playerRating.update({
        where: { id: loserRating.id },
        data: { rating: elo.loserAfter, gamesPlayed: { increment: 1 } },
      });

      const ratings: RatingChange[] = [
        {
          userId: winnerUserId,
          playerId: winner.playerId,
          displayName: winner.displayName,
          before: elo.winnerBefore,
          after: elo.winnerAfter,
        },
        {
          userId: loserUserId,
          playerId: loser.playerId,
          displayName: loser.displayName,
          before: elo.loserBefore,
          after: elo.loserAfter,
        },
      ];

      const ratingByPlayerId = new Map(ratings.map((r) => [r.playerId, r]));
      const match = await tx.match.create({
        data: buildMatchCreateData(result, ratingByPlayerId),
        select: { id: true },
      });

      return { matchId: match.id, ratings };
    });

    logger.info({ matchId: outcome.matchId, rated: true }, "Saved rated match result");
    const achievements = await awardAchievements(result);
    return { ...outcome, achievements };
  } catch (err) {
    logger.error({ err: (err as Error).message }, "Failed to save match result");
    return null;
  }
}
