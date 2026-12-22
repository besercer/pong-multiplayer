"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { PlayerSide } from "@/types/game";
import type { ServerMessages } from "@/types/messages";

// ─── Helpers ─────────────────────────────────────────────────

export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return minutes > 0 ? `${minutes}m ${secs}s` : `${secs}s`;
}

// ─── Types ───────────────────────────────────────────────────

interface RematchStatus {
  accepted: number;
  total: number;
  countdown: number;
  declined: boolean;
}

interface MatchSummaryProps {
  gameOver: ServerMessages["game:over"];
  mySide: PlayerSide | null;
  /** My ELO change for rated matches, null when unrated (ADR-0015) */
  myRatingChange: { before: number; after: number } | null;
  rematchStatus: RematchStatus | null;
  rematchVoted: boolean;
  onRematchVote: (accept: boolean) => void;
  onLeave: () => void;
}

// ─── Component ───────────────────────────────────────────────

export function MatchSummary({
  gameOver,
  mySide,
  myRatingChange,
  rematchStatus,
  rematchVoted,
  onRematchVote,
  onLeave,
}: MatchSummaryProps) {
  const t = useTranslations("game.summary");
  const ratingDelta = myRatingChange ? myRatingChange.after - myRatingChange.before : 0;

  return (
    <div className="w-full max-w-3xl rounded-xl border border-border bg-card p-4 sm:p-6">
      <h2 className={`mb-2 text-center text-2xl font-bold ${gameOver.winner === mySide ? "text-success" : "text-destructive"}`}>
        {gameOver.winner === mySide ? t("youWin") : t("youLose")}
      </h2>
      <p className="mb-4 text-center text-muted-foreground">
        {t("finalScore", { left: gameOver.finalScore.left, right: gameOver.finalScore.right })}
      </p>

      {myRatingChange && (
        <p
          className="mb-4 text-center font-mono text-sm tabular-nums"
          aria-live="polite"
        >
          <span className="text-muted-foreground">{t("ratingChange")} </span>
          <span className={ratingDelta >= 0 ? "text-success" : "text-destructive"}>
            {myRatingChange.before} → {myRatingChange.after} ({ratingDelta >= 0 ? "+" : ""}{ratingDelta})
          </span>
        </p>
      )}

      {/* Match Stats */}
      <div className="mb-4 grid grid-cols-3 gap-2 text-center sm:gap-4">
        <div className="rounded-lg bg-muted/50 p-2 sm:p-3">
          <p className="text-lg font-bold tabular-nums sm:text-2xl">{gameOver.totalRallies}</p>
          <p className="text-[10px] text-muted-foreground sm:text-xs">{t("totalRallies")}</p>
        </div>
        <div className="rounded-lg bg-muted/50 p-2 sm:p-3">
          <p className="text-lg font-bold tabular-nums sm:text-2xl">{gameOver.rounds.length}</p>
          <p className="text-[10px] text-muted-foreground sm:text-xs">{t("rounds")}</p>
        </div>
        <div className="rounded-lg bg-muted/50 p-2 sm:p-3">
          <p className="text-lg font-bold tabular-nums sm:text-2xl">{formatDuration(gameOver.duration)}</p>
          <p className="text-[10px] text-muted-foreground sm:text-xs">{t("matchTime")}</p>
        </div>
      </div>

      {/* Round-by-Round Breakdown */}
      {gameOver.rounds.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{t("roundBreakdown")}</h3>
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {gameOver.rounds.map((round) => (
              <div key={round.roundNumber} className="flex items-center justify-between rounded-md bg-muted/30 px-2 py-1.5 text-sm sm:px-3">
                <span className="text-muted-foreground">{t("round", { number: round.roundNumber })}</span>
                <div className="flex items-center gap-2 font-mono tabular-nums text-xs sm:gap-4">
                  <span>{t("hits", { count: round.rallies })}</span>
                  <span className="hidden sm:inline">{formatDuration(round.durationMs)}</span>
                  <Badge variant={round.scorerSide === mySide ? "success" : "destructive"} className="text-xs">
                    {round.scorerSide === mySide ? t("you") : t("opponent")}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rematch Section */}
      <div className="flex flex-col items-center gap-3">
        {rematchStatus && !rematchStatus.declined && !rematchVoted && (
          <div className="flex gap-3">
            <Button className="min-h-11" onClick={() => onRematchVote(true)}>
              {t("rematch")}
            </Button>
            <Button variant="ghost" className="min-h-11" onClick={() => onRematchVote(false)}>
              {t("decline")}
            </Button>
          </div>
        )}

        {rematchStatus && !rematchStatus.declined && rematchVoted && (
          <p className="text-sm text-muted-foreground">
            {t("waitingForOthers", { accepted: rematchStatus.accepted, total: rematchStatus.total })}
          </p>
        )}

        {rematchStatus?.declined && (
          <p className="text-sm text-destructive">
            {t("rematchDeclined")}
          </p>
        )}

        <Button variant="ghost" className="min-h-11" onClick={onLeave}>{t("backToLobby")}</Button>
      </div>
    </div>
  );
}
