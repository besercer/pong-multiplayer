export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { generateRequestId } from "@/lib/request-id";

export async function GET() {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const userId = session.user.id;

    // Fetch user + stats + rating in parallel
    const [user, stats, rating] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          displayName: true,
          createdAt: true,
        },
      }),
      prisma.matchPlayer.aggregate({
        where: { userId },
        _count: { id: true },
        _sum: { score: true },
      }),
      prisma.playerRating.findUnique({
        where: { userId_mode: { userId, mode: "1v1" } },
        select: { rating: true, peak: true, gamesPlayed: true },
      }),
    ]);

    if (!user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 },
      );
    }

    // Count wins separately
    const wins = await prisma.matchPlayer.count({
      where: { userId, isWinner: true },
    });

    const totalMatches = stats._count.id;
    const winRate = totalMatches > 0 ? Math.round((wins / totalMatches) * 1000) / 10 : 0;

    return NextResponse.json({
      data: {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        createdAt: user.createdAt,
        stats: {
          totalMatches,
          wins,
          losses: totalMatches - wins,
          winRate,
          totalScore: stats._sum.score ?? 0,
        },
        // null until the first rated 1v1 match (ADR-0015)
        rating: rating
          ? { current: rating.rating, peak: rating.peak, gamesPlayed: rating.gamesPlayed }
          : null,
      },
    });
  } catch (err) {
    const requestId = generateRequestId();
    logger.error({ requestId, err }, "Profile fetch failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}

// ─── Account Deletion (GDPR Art. 17) ───────────────────────

export async function DELETE() {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const userId = session.user.id;

    // Anonymize match history (keep match data, remove user link)
    // MatchPlayer.userId is set to null via onDelete: SetNull in schema
    await prisma.user.delete({
      where: { id: userId },
    });

    logger.info({ userId }, "Account deleted");

    return NextResponse.json(
      { data: { deleted: true } },
      { status: 200 },
    );
  } catch (err) {
    const requestId = generateRequestId();
    logger.error({ requestId, err }, "Account deletion failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}
