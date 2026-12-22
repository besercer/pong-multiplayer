import { type AchievementId } from "./catalog";

// ─── Award Engine (PONG-31) ──────────────────────────────────
// Pure evaluator: given one player's view of a finished match plus
// aggregate stats, returns the newly unlocked achievement ids.

export interface AwardContext {
  gameMode: string;
  scoreLimit: number;
  isWinner: boolean;
  /** Best score of the opposing side (0 = flawless win) */
  opponentBestScore: number;
  /** Player count for polygon matches */
  polygonPlayerCount?: number;
  /** Round scorers in order, plus this player's side ("left"/"right"); null for polygon */
  rounds: ReadonlyArray<{ scorerSide: string }>;
  mySide: string | null;
  /** Aggregate totals INCLUDING this match */
  totals: { wins: number; matches: number };
  /** isWinner of the most recent matches, newest first, including this one */
  lastResults: readonly boolean[];
  unlocked: ReadonlySet<string>;
}

const COMEBACK_DEFICIT = 3;
const MARATHON_LIMIT = 21;
const STREAK_LENGTH = 5;

/** True if the player won after trailing by COMEBACK_DEFICIT at any point. */
function hadComeback(ctx: AwardContext): boolean {
  if (!ctx.isWinner || !ctx.mySide || ctx.rounds.length === 0) return false;
  let mine = 0;
  let theirs = 0;
  for (const round of ctx.rounds) {
    if (round.scorerSide === ctx.mySide) mine++;
    else theirs++;
    if (theirs - mine >= COMEBACK_DEFICIT) return true;
  }
  return false;
}

export function evaluateAchievements(ctx: AwardContext): AchievementId[] {
  const candidates: Array<[AchievementId, boolean]> = [
    ["first-win", ctx.isWinner],
    ["wins-10", ctx.totals.wins >= 10],
    ["wins-50", ctx.totals.wins >= 50],
    ["matches-100", ctx.totals.matches >= 100],
    [
      "flawless",
      ctx.isWinner && ctx.gameMode !== "polygon" && ctx.opponentBestScore === 0,
    ],
    ["marathon", ctx.isWinner && ctx.scoreLimit >= MARATHON_LIMIT],
    [
      "streak-5",
      ctx.lastResults.length >= STREAK_LENGTH &&
        ctx.lastResults.slice(0, STREAK_LENGTH).every(Boolean),
    ],
    ["comeback", hadComeback(ctx)],
    ["polygon-champ", ctx.isWinner && ctx.gameMode === "polygon"],
    [
      "polygon-crowd",
      ctx.isWinner && ctx.gameMode === "polygon" && (ctx.polygonPlayerCount ?? 0) >= 6,
    ],
    ["team-player", ctx.isWinner && ctx.gameMode === "2v2"],
  ];

  return candidates
    .filter(([id, met]) => met && !ctx.unlocked.has(id))
    .map(([id]) => id);
}
