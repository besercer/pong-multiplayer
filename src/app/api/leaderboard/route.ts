export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getLeaderboard,
  LEADERBOARD_MODES,
  LEADERBOARD_SORT_FIELDS,
  type LeaderboardMode,
  type LeaderboardSortField,
} from "@/lib/leaderboard";
import { logger } from "@/lib/logger";
import { generateRequestId } from "@/lib/request-id";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const sortParam = searchParams.get("sort") ?? "wins";
    const modeParam = searchParams.get("mode");
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 20)));

    const sort: LeaderboardSortField = LEADERBOARD_SORT_FIELDS.includes(sortParam as LeaderboardSortField)
      ? (sortParam as LeaderboardSortField)
      : "wins";

    const mode = modeParam && LEADERBOARD_MODES.includes(modeParam as LeaderboardMode)
      ? (modeParam as LeaderboardMode)
      : null;

    const { data, total } = await getLeaderboard({ sort, mode, limit });

    return NextResponse.json({
      data,
      meta: {
        total,
        sort,
        mode: mode ?? "all",
        limit,
      },
    });
  } catch (err) {
    const requestId = generateRequestId();
    logger.error({ requestId, err }, "Leaderboard fetch failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}
