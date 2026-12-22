"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trophy, Medal } from "lucide-react";
import type { ServerMessages } from "@/types/messages";
import { formatDuration } from "./match-summary";

// ─── Types ───────────────────────────────────────────────────

interface RematchStatus {
  accepted: number;
  total: number;
  countdown: number;
  declined: boolean;
}

interface PolygonSummaryProps {
  result: ServerMessages["game:polygonOver"];
  myPlayerId: string;
  rematchStatus: RematchStatus | null;
  rematchVoted: boolean;
  onRematchVote: (accept: boolean) => void;
  onLeave: () => void;
}

// ─── Component ───────────────────────────────────────────────

export function PolygonSummary({
  result,
  myPlayerId,
  rematchStatus,
  rematchVoted,
  onRematchVote,
  onLeave,
}: PolygonSummaryProps) {
  const t = useTranslations("game.summary");
  const tPoly = useTranslations("game.polygon");

  const isWinner = result.winnerId === myPlayerId;
  const myPlacement = result.eliminationOrder.find((p) => p.playerId === myPlayerId)?.placement ?? 1;

  // Sort by placement (1st, 2nd, 3rd, ...)
  const standings = [...result.eliminationOrder].sort((a, b) => a.placement - b.placement);

  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-5">
        {/* Headline */}
        <h2 className={`mb-1 text-center text-2xl font-bold ${isWinner ? "text-success" : "text-foreground"}`}>
          {isWinner ? t("youWin") : tPoly("placement", { place: myPlacement })}
        </h2>

        {/* Match Stats */}
        <div className="mb-4 mt-3 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-lg bg-muted/50 p-3">
            <p className="text-2xl font-bold tabular-nums">{result.totalRallies}</p>
            <p className="text-xs text-muted-foreground">{t("totalRallies")}</p>
          </div>
          <div className="rounded-lg bg-muted/50 p-3">
            <p className="text-2xl font-bold tabular-nums">{formatDuration(result.duration)}</p>
            <p className="text-xs text-muted-foreground">{t("matchTime")}</p>
          </div>
        </div>

        {/* Final Standings */}
        <div className="mb-4">
          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{tPoly("finalStandings")}</h3>
          <div className="space-y-1">
            {standings.map((entry) => {
              const isMe = entry.playerId === myPlayerId;
              return (
                <div
                  key={entry.playerId}
                  className={`flex items-center justify-between rounded-md px-3 py-1.5 text-sm ${
                    isMe ? "bg-primary/10 text-primary" : "bg-muted/30 text-foreground"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {entry.placement === 1 ? (
                      <Trophy className="h-4 w-4 text-yellow-400" />
                    ) : entry.placement <= 3 ? (
                      <Medal className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <span className="w-4 text-center text-xs text-muted-foreground">{entry.placement}</span>
                    )}
                    <span className={`font-medium ${isMe ? "text-primary" : ""}`}>
                      {entry.displayName}
                    </span>
                    {isMe && (
                      <span className="text-[9px] uppercase tracking-wider text-primary">you</span>
                    )}
                  </div>
                  <Badge
                    variant={entry.placement === 1 ? "success" : "outline"}
                    className="text-xs"
                  >
                    #{entry.placement}
                  </Badge>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rematch Section */}
        <div className="flex flex-col items-center gap-3">
          {rematchStatus && !rematchStatus.declined && !rematchVoted && (
            <div className="flex gap-3">
              <Button onClick={() => onRematchVote(true)}>
                {t("rematch")}
              </Button>
              <Button variant="ghost" onClick={() => onRematchVote(false)}>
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

          <Button variant="ghost" onClick={onLeave}>{t("backToLobby")}</Button>
        </div>
      </div>
    </div>
  );
}
