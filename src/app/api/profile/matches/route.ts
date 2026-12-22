export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { generateRequestId } from "@/lib/request-id";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export async function GET(request: Request) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const userId = session.user.id;
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const opponent = searchParams.get("opponent")?.trim() ?? "";
    const limitParam = Number(searchParams.get("limit") ?? DEFAULT_LIMIT);
    const limit = Math.min(Math.max(1, limitParam), MAX_LIMIT);

    // Build where clause — optionally filter by exact opponent name
    const where: Record<string, unknown> = { userId };
    if (opponent) {
      // OR handles anonymous opponents where userId is null
      // (SQL: NULL != 'value' evaluates to NULL/false, not true)
      where.match = {
        players: {
          some: {
            displayName: { equals: opponent, mode: "insensitive" },
            OR: [{ userId: { not: userId } }, { userId: null }],
          },
        },
      };
    }

    // Fetch matches where this user participated, ordered by most recent
    const matchPlayers = await prisma.matchPlayer.findMany({
      where,
      orderBy: { match: { endedAt: "desc" } },
      take: limit + 1, // Fetch one extra to determine if there's a next page
      ...(cursor
        ? {
            cursor: { id: cursor },
            skip: 1, // Skip the cursor item
          }
        : {}),
      select: {
        id: true,
        score: true,
        isWinner: true,
        displayName: true,
        ratingBefore: true,
        ratingAfter: true,
        match: {
          select: {
            id: true,
            scoreLimit: true,
            startedAt: true,
            endedAt: true,
            totalRallies: true,
            durationMs: true,
            players: {
              select: {
                id: true,
                userId: true,
                guestId: true,
                displayName: true,
                score: true,
                isWinner: true,
              },
            },
            rounds: {
              select: {
                roundNumber: true,
                rallies: true,
                durationMs: true,
                scorerSide: true,
              },
              orderBy: { roundNumber: "asc" },
            },
          },
        },
      },
    });

    // Check if there's a next page
    const hasMore = matchPlayers.length > limit;
    const results = hasMore ? matchPlayers.slice(0, limit) : matchPlayers;
    const nextCursor = hasMore ? results[results.length - 1]?.id : null;

    // Which of these matches have a stored replay? (PONG-34)
    const matchIds = results.map((mp) => mp.match.id);
    const replays = await prisma.replay.findMany({
      where: { matchId: { in: matchIds } },
      select: { matchId: true },
    });
    const replayIds = new Set(replays.map((r) => r.matchId));

    // Transform to a cleaner response shape
    const matches = results.map((mp) => {
      const opponentPlayer = mp.match.players.find(
        (p) => p.userId !== userId && p.guestId !== userId,
      );

      return {
        id: mp.match.id,
        cursor: mp.id,
        playerScore: mp.score,
        opponentScore: opponentPlayer?.score ?? 0,
        opponentName: opponentPlayer?.displayName ?? "Unknown",
        isWin: mp.isWinner,
        scoreLimit: mp.match.scoreLimit,
        startedAt: mp.match.startedAt,
        endedAt: mp.match.endedAt,
        totalRallies: mp.match.totalRallies,
        durationMs: mp.match.durationMs,
        rounds: mp.match.rounds,
        // Rating delta for rated matches, null when the match was unrated
        ratingDelta:
          mp.ratingBefore !== null && mp.ratingAfter !== null
            ? mp.ratingAfter - mp.ratingBefore
            : null,
        hasReplay: replayIds.has(mp.match.id),
      };
    });

    // Compute per-opponent stats when filtering by opponent
    let opponentStats = null;
    if (opponent && matches.length > 0) {
      const wins = matches.filter((m) => m.isWin).length;
      const losses = matches.length - wins;
      const totalPlayerScore = matches.reduce((s, m) => s + m.playerScore, 0);
      const totalOpponentScore = matches.reduce((s, m) => s + m.opponentScore, 0);

      opponentStats = {
        opponentName: matches[0].opponentName,
        totalMatches: matches.length,
        wins,
        losses,
        winRate: Math.round((wins / matches.length) * 100),
        totalPlayerScore,
        totalOpponentScore,
      };

      // If paginated, compute stats from ALL matches against this opponent
      if (hasMore) {
        const allMatchPlayers = await prisma.matchPlayer.findMany({
          where,
          select: {
            score: true,
            isWinner: true,
            match: {
              select: {
                players: {
                  select: { userId: true, guestId: true, score: true, displayName: true },
                },
              },
            },
          },
        });

        const allWins = allMatchPlayers.filter((mp) => mp.isWinner).length;
        const allTotal = allMatchPlayers.length;
        const allPlayerScore = allMatchPlayers.reduce((s, mp) => s + mp.score, 0);
        const allOpponentScore = allMatchPlayers.reduce((s, mp) => {
          const opp = mp.match.players.find(
            (p) => p.userId !== userId && p.guestId !== userId,
          );
          return s + (opp?.score ?? 0);
        }, 0);

        opponentStats = {
          opponentName: matches[0].opponentName,
          totalMatches: allTotal,
          wins: allWins,
          losses: allTotal - allWins,
          winRate: allTotal > 0 ? Math.round((allWins / allTotal) * 100) : 0,
          totalPlayerScore: allPlayerScore,
          totalOpponentScore: allOpponentScore,
        };
      }
    }

    return NextResponse.json({
      data: matches,
      meta: {
        nextCursor,
        hasMore,
        limit,
        ...(opponentStats ? { opponentStats } : {}),
      },
    });
  } catch (err) {
    const requestId = generateRequestId();
    logger.error({ requestId, err }, "Match history fetch failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}
