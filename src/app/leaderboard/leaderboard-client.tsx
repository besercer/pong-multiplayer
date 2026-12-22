"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Trophy, Medal, ArrowUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DEFAULT_PADDLE_COLOR } from "@/lib/constants";

// ─── Types ───────────────────────────────────────────────────

interface LeaderboardEntry {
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

interface LeaderboardResponse {
  data: LeaderboardEntry[];
  meta: {
    total: number;
    sort: string;
    mode: string;
    limit: number;
  };
}

type SortField = "wins" | "winRate" | "totalMatches" | "totalScore" | "rating";
type ModeFilter = "all" | "1v1" | "ai" | "2v2" | "polygon";

const MODE_KEYS: Record<ModeFilter, string> = {
  all: "allModes",
  "1v1": "mode1v1",
  ai: "modeAi",
  "2v2": "mode2v2",
  polygon: "modePolygon",
};

const SORT_KEYS: Record<SortField, string> = {
  wins: "sortWins",
  winRate: "sortWinRate",
  totalMatches: "sortMatches",
  totalScore: "sortScore",
  rating: "sortRating",
};

const MODE_VALUES: ModeFilter[] = ["all", "1v1", "ai", "2v2", "polygon"];
const SORT_VALUES: SortField[] = ["rating", "wins", "winRate", "totalMatches", "totalScore"];

// ─── Component ───────────────────────────────────────────────

export function LeaderboardClient() {
  const { data: session } = useSession();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<SortField>("wins");
  const [mode, setMode] = useState<ModeFilter>("all");
  const [total, setTotal] = useState(0);
  const t = useTranslations("leaderboard");

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ sort, limit: "50" });
      if (mode !== "all") params.set("mode", mode);
      const res = await fetch(`/api/leaderboard?${params}`);
      if (!res.ok) throw new Error("Failed to fetch");
      const json: LeaderboardResponse = await res.json();
      setEntries(json.data);
      setTotal(json.meta.total);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [sort, mode]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const myUserId = session?.user?.id;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <Trophy className="h-7 w-7 text-yellow-500" aria-hidden="true" />
        <h1 className="text-primary">{t("title")}</h1>
        <Badge variant="cyan" className="ml-auto">{t("players", { count: total })}</Badge>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-col gap-3">
        {/* Mode Filter */}
        <div className="flex gap-1 rounded-lg border border-border p-0.5">
          {MODE_VALUES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={`min-h-[44px] flex-1 rounded-md px-2 py-2 text-xs font-medium transition-colors ${
                mode === value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t(MODE_KEYS[value])}
            </button>
          ))}
        </div>

        {/* Sort */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{t("sortBy")}</span>
          {SORT_VALUES.map((value) => (
            <Button
              key={value}
              variant={sort === value ? "primary" : "ghost"}
              size="sm"
              className="h-11 shrink-0 text-xs"
              onClick={() => setSort(value)}
            >
              {t(SORT_KEYS[value])}
            </Button>
          ))}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-16">
          <span className="text-muted-foreground">{t("loading")}</span>
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16">
          <Medal className="h-10 w-10 text-muted-foreground/40" aria-hidden="true" />
          <p className="text-muted-foreground">{t("noMatches")}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-primary/20">
          <table className="w-full" aria-label="Player rankings">
            <thead>
              <tr className="border-b border-primary/20 bg-primary/5 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-center">{t("headerRank")}</th>
                <th className="px-4 py-3">{t("headerPlayer")}</th>
                <th className="px-4 py-3 text-center">{t("headerMatches")}</th>
                <th className="px-4 py-3 text-center">{t("headerWL")}</th>
                <th className="px-4 py-3 text-center">{t("headerWinRate")}</th>
                <th className="px-4 py-3 text-center">{t("headerScore")}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const isMe = myUserId === entry.id;
                const isTop3 = entry.rank <= 3;
                const rankGlow =
                  entry.rank === 1 ? "text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.5)]" :
                  entry.rank === 2 ? "text-gray-300 drop-shadow-[0_0_4px_rgba(209,213,219,0.4)]" :
                  entry.rank === 3 ? "text-amber-500 drop-shadow-[0_0_4px_rgba(245,158,11,0.4)]" : "";
                return (
                  <tr
                    key={entry.id}
                    className={`border-b border-border/50 transition-colors ${
                      isMe
                        ? "bg-primary/10 shadow-[inset_3px_0_0_var(--neon-cyan)]"
                        : isTop3
                          ? "bg-yellow-500/[0.03]"
                          : "hover:bg-muted/30"
                    }`}
                  >
                    <td className="px-4 py-3 text-center">
                      {isTop3 ? (
                        <span className={`font-[family-name:var(--font-pixel)] text-base ${rankGlow}`}>
                          {entry.rank}
                        </span>
                      ) : (
                        <span className="font-mono text-sm text-muted-foreground">{entry.rank}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {entry.paddleColor && entry.paddleColor !== DEFAULT_PADDLE_COLOR && (
                          <span
                            className="inline-block h-3 w-3 rounded-full"
                            style={{ backgroundColor: entry.paddleColor }}
                          />
                        )}
                        <span className={`font-medium ${isMe ? "text-primary" : isTop3 ? "text-foreground" : ""}`}>
                          {entry.displayName}
                        </span>
                        {entry.rating !== null && (
                          <span
                            className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-primary"
                            aria-label={t("ratingLabel", { rating: entry.rating })}
                          >
                            {entry.rating}
                          </span>
                        )}
                        {isMe && (
                          <Badge variant="cyan" className="text-[10px]">{t("you")}</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-sm tabular-nums">
                      {entry.totalMatches}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-sm tabular-nums">
                      <span className="text-neon-green">{entry.wins}</span>
                      {" / "}
                      <span className="text-neon-pink">{entry.losses}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`font-mono text-sm tabular-nums ${
                        entry.winRate >= 60 ? "text-neon-green" :
                        entry.winRate >= 40 ? "text-foreground" :
                        "text-neon-pink"
                      }`}>
                        {entry.winRate}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-sm tabular-nums text-muted-foreground">
                      {entry.totalScore}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
