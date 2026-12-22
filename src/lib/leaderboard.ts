import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";

// ─── Leaderboard Query (shared by API route and landing page) ─

export const LEADERBOARD_SORT_FIELDS = [
  "wins",
  "winRate",
  "totalMatches",
  "totalScore",
  "rating",
] as const;
export type LeaderboardSortField = (typeof LEADERBOARD_SORT_FIELDS)[number];

export const LEADERBOARD_MODES = ["1v1", "ai", "2v2", "polygon"] as const;
export type LeaderboardMode = (typeof LEADERBOARD_MODES)[number];

export interface LeaderboardEntry {
  rank: number;
  id: string;
  displayName: string;
  paddleColor: string | null;
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;
  totalScore: number;
  rating: number | null;
}

export interface LeaderboardResult {
  data: LeaderboardEntry[];
  total: number;
}

export interface LeaderboardOptions {
  sort?: LeaderboardSortField;
  mode?: LeaderboardMode | null;
  limit?: number;
}

/**
 * Ranked players aggregated from finished matches.
 * Raw SQL for efficient aggregation with LIMIT at DB level. The optional
 * mode filter is a parameterized Prisma.sql fragment (no SQL injection);
 * only the allowlist-validated ORDER BY uses Prisma.raw.
 */
export async function getLeaderboard({
  sort = "wins",
  mode = null,
  limit = 20,
}: LeaderboardOptions = {}): Promise<LeaderboardResult> {
  let orderBy: string;
  switch (sort) {
    case "wins":
      orderBy = '"wins" DESC, "winRate" DESC';
      break;
    case "winRate":
      orderBy = '"winRate" DESC, "wins" DESC';
      break;
    case "totalMatches":
      orderBy = '"totalMatches" DESC, "wins" DESC';
      break;
    case "totalScore":
      orderBy = '"totalScore" DESC, "wins" DESC';
      break;
    case "rating":
      orderBy = '"rating" DESC NULLS LAST, "wins" DESC';
      break;
    default:
      orderBy = '"wins" DESC';
  }

  const modeFilter = mode
    ? Prisma.sql`AND m."gameMode" = ${mode}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<Array<{
    id: string;
    displayName: string;
    paddleColor: string | null;
    totalMatches: bigint;
    wins: bigint;
    totalScore: bigint;
    winRate: number;
    rating: number | null;
  }>>(Prisma.sql`SELECT
      u."id",
      u."displayName",
      u."paddleColor",
      COUNT(mp."id") AS "totalMatches",
      COUNT(mp."id") FILTER (WHERE mp."isWinner" = true) AS "wins",
      COALESCE(SUM(mp."score"), 0) AS "totalScore",
      CASE
        WHEN COUNT(mp."id") > 0
        THEN ROUND(COUNT(mp."id") FILTER (WHERE mp."isWinner" = true)::numeric / COUNT(mp."id") * 100, 1)
        ELSE 0
      END AS "winRate",
      pr."rating" AS "rating"
    FROM "User" u
    INNER JOIN "MatchPlayer" mp ON mp."userId" = u."id"
    INNER JOIN "Match" m ON m."id" = mp."matchId"
    LEFT JOIN "PlayerRating" pr ON pr."userId" = u."id" AND pr."mode" = '1v1'
    WHERE m."status" = 'FINISHED' ${modeFilter}
    GROUP BY u."id", u."displayName", u."paddleColor", pr."rating"
    HAVING COUNT(mp."id") > 0
    ORDER BY ${Prisma.raw(orderBy)}
    LIMIT ${limit}`);

  const countResult = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
      SELECT COUNT(DISTINCT mp."userId") AS "count"
      FROM "MatchPlayer" mp
      INNER JOIN "Match" m ON m."id" = mp."matchId"
      WHERE mp."userId" IS NOT NULL AND m."status" = 'FINISHED' ${modeFilter}`);

  const total = Number(countResult[0]?.count ?? 0);

  const data = rows.map((row, index) => ({
    rank: index + 1,
    id: row.id,
    displayName: row.displayName,
    paddleColor: row.paddleColor,
    totalMatches: Number(row.totalMatches),
    wins: Number(row.wins),
    losses: Number(row.totalMatches) - Number(row.wins),
    winRate: Number(row.winRate),
    totalScore: Number(row.totalScore),
    rating: row.rating === null ? null : Number(row.rating),
  }));

  return { data, total };
}
