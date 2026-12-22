export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { generateRequestId } from "@/lib/request-id";
import { ACHIEVEMENTS } from "@/server/game/achievements/catalog";

export async function GET() {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const unlocked = await prisma.userAchievement.findMany({
      where: { userId: session.user.id },
      select: { achievementId: true, unlockedAt: true },
    });
    const unlockedById = new Map(unlocked.map((u) => [u.achievementId, u.unlockedAt]));

    return NextResponse.json({
      data: ACHIEVEMENTS.map((a) => ({
        id: a.id,
        icon: a.icon,
        unlockedAt: unlockedById.get(a.id) ?? null,
      })),
      meta: { total: ACHIEVEMENTS.length, unlocked: unlocked.length },
    });
  } catch (err) {
    const requestId = generateRequestId();
    logger.error({ requestId, err }, "Achievements fetch failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}
