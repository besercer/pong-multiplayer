"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Trophy, Target, TrendingUp, Calendar, ArrowLeft, Loader2, Trash2, X, Zap, Film } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AchievementsSection } from "./achievements-section";
import { Badge } from "@/components/ui/badge";

// ─── Types ──────────────────────────────────────────────────

interface ProfileStats {
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;
  totalScore: number;
}

interface ProfileData {
  id: string;
  displayName: string;
  email: string;
  createdAt: string;
  stats: ProfileStats;
  rating: { current: number; peak: number; gamesPlayed: number } | null;
}

interface MatchEntry {
  id: string;
  cursor: string;
  playerScore: number;
  opponentScore: number;
  opponentName: string;
  isWin: boolean;
  scoreLimit: number;
  startedAt: string | null;
  endedAt: string | null;
  totalRallies: number;
  durationMs: number;
  rounds: Array<{ roundNumber: number; rallies: number; durationMs: number; scorerSide: string }>;
  ratingDelta: number | null;
  hasReplay: boolean;
}

interface OpponentStats {
  opponentName: string;
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;
  totalPlayerScore: number;
  totalOpponentScore: number;
}

// ─── StatCard ───────────────────────────────────────────────

function StatCard({
  label,
  value,
  icon: Icon,
  variant = "default",
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  variant?: "default" | "win" | "loss";
}) {
  const borderClass =
    variant === "win"
      ? "border-neon-green/40"
      : variant === "loss"
        ? "border-neon-pink/40"
        : "border-primary/30";
  const valueClass =
    variant === "win"
      ? "text-neon-green"
      : variant === "loss"
        ? "text-neon-pink"
        : "text-primary";

  return (
    <Card className={borderClass}>
      <CardContent className="flex items-center gap-4 p-6">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10">
          <Icon className={`h-6 w-6 ${valueClass}`} />
        </div>
        <div>
          <p className={`font-[family-name:var(--font-pixel)] text-2xl ${valueClass}`}>{value}</p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── MatchRow ───────────────────────────────────────────────

function formatMatchDuration(ms: number): string {
  if (ms === 0) return "—";
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return minutes > 0 ? `${minutes}m ${secs}s` : `${secs}s`;
}

function MatchRow({
  match,
  isFiltered,
  onClickOpponent,
}: {
  match: MatchEntry;
  isFiltered: boolean;
  onClickOpponent: (name: string) => void;
}) {
  const t = useTranslations("profile");
  const date = match.endedAt
    ? new Date(match.endedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })
    : "—";

  return (
    <div className="flex items-center justify-between border-b border-border py-3 last:border-b-0">
      <div className="flex items-center gap-4">
        <span className="w-16 text-sm text-muted-foreground">{date}</span>
        <span className="text-sm">
          {t("vs")}{" "}
          <button
            type="button"
            className={`font-medium underline-offset-2 transition-colors duration-150 hover:text-primary hover:underline ${
              isFiltered ? "text-primary" : ""
            }`}
            onClick={() => onClickOpponent(match.opponentName)}
          >
            {match.opponentName}
          </button>
        </span>
      </div>
      <div className="flex items-center gap-3">
        {match.totalRallies > 0 && (
          <span className="text-xs text-muted-foreground">{t("rallies", { count: match.totalRallies })}</span>
        )}
        {match.durationMs > 0 && (
          <span className="text-xs text-muted-foreground">{formatMatchDuration(match.durationMs)}</span>
        )}
        {match.ratingDelta !== null && (
          <span
            className={`font-mono text-xs tabular-nums ${
              match.ratingDelta >= 0 ? "text-neon-green" : "text-neon-pink"
            }`}
            aria-label={t("ratingDelta", { delta: match.ratingDelta })}
          >
            {match.ratingDelta >= 0 ? `+${match.ratingDelta}` : match.ratingDelta}
          </span>
        )}
        <span className="font-[family-name:var(--font-pixel)] text-xs">
          {match.playerScore}-{match.opponentScore}
        </span>
        {match.hasReplay && (
          <a
            href={`/replay/${match.id}`}
            className="flex min-h-11 items-center gap-1 rounded-md px-2 text-xs text-primary underline-offset-2 hover:underline"
            aria-label={t("watchReplay")}
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t("watchReplay")}</span>
          </a>
        )}
        <Badge variant={match.isWin ? "success" : "destructive"} className="w-16 justify-center">
          {match.isWin ? t("win") : t("loss")}
        </Badge>
      </div>
    </div>
  );
}

// ─── ProfileClient ──────────────────────────────────────────

export function ProfileClient() {
  const router = useRouter();
  const t = useTranslations("profile");
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [matches, setMatches] = useState<MatchEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [activeFilter, setActiveFilter] = useState("");
  const [opponentStats, setOpponentStats] = useState<OpponentStats | null>(null);

  // Fetch profile data
  useEffect(() => {
    async function fetchProfile() {
      try {
        const res = await fetch("/api/profile");
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) throw new Error("Failed to load profile");

        const json = await res.json();
        setProfile(json.data);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    }
    fetchProfile();
  }, [router]);

  // Fetch match history
  useEffect(() => {
    async function fetchMatches() {
      try {
        const params = new URLSearchParams({ limit: "20" });
        if (activeFilter) params.set("opponent", activeFilter);

        const res = await fetch(`/api/profile/matches?${params}`);
        if (!res.ok) return;

        const json = await res.json();
        setMatches(json.data);
        setCursor(json.meta.nextCursor);
        setHasMore(json.meta.hasMore);
        setOpponentStats(json.meta.opponentStats ?? null);
      } catch (err) {
        if (process.env.NODE_ENV === "development") {
          console.error("[Profile] Failed to load match history:", err);
        }
      }
    }
    fetchMatches();
  }, [activeFilter]);

  const loadMore = useCallback(async () => {
    if (!cursor || matchesLoading) return;
    setMatchesLoading(true);

    try {
      const params = new URLSearchParams({ cursor, limit: "20" });
      if (activeFilter) params.set("opponent", activeFilter);

      const res = await fetch(`/api/profile/matches?${params}`);
      if (!res.ok) return;

      const json = await res.json();
      setMatches((prev) => [...prev, ...json.data]);
      setCursor(json.meta.nextCursor);
      setHasMore(json.meta.hasMore);
    } catch (err) {
      if (process.env.NODE_ENV === "development") {
        console.error("[Profile] Failed to load more matches:", err);
      }
    } finally {
      setMatchesLoading(false);
    }
  }, [cursor, matchesLoading, activeFilter]);

  const handleClickOpponent = useCallback((name: string) => {
    setActiveFilter((prev) => (prev === name ? "" : name));
  }, []);

  const clearFilter = useCallback(() => {
    setActiveFilter("");
    setOpponentStats(null);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <Card className="border-destructive/30">
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <p className="text-muted-foreground">{error ?? t("notFound")}</p>
            <Button variant="secondary" onClick={() => router.push("/lobby")}>
              {t("backToLobby")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const memberSince = new Date(profile.createdAt).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  // Show opponent stats when filtered, otherwise global stats
  const displayStats = opponentStats
    ? {
        matchesPlayed: opponentStats.totalMatches,
        wins: opponentStats.wins,
        winRate: opponentStats.winRate,
      }
    : {
        matchesPlayed: profile.stats.totalMatches,
        wins: profile.stats.wins,
        winRate: profile.stats.winRate,
      };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {/* Back button */}
      <Button
        variant="ghost"
        size="sm"
        className="mb-6"
        onClick={() => router.push("/lobby")}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("backToLobby")}
      </Button>

      {/* Profile header */}
      <div className="mb-8">
        <h1 className="text-primary">{profile.displayName}</h1>
        <p className="mt-2 flex items-center gap-2 text-muted-foreground">
          <Calendar className="h-4 w-4" aria-hidden="true" />
          {t("memberSince")} {memberSince}
        </p>
      </div>

      {/* Filter indicator */}
      {activeFilter && (
        <div className="mb-4 flex items-center gap-2">
          <Badge variant="outline" className="gap-1.5 py-1">
            {t("vs")} {activeFilter}
            <button type="button" onClick={clearFilter} className="hover:text-primary">
              <X className="h-3 w-3" aria-hidden="true" />
              <span className="sr-only">{t("clearFilter")}</span>
            </button>
          </Badge>
          <span className="text-xs text-muted-foreground">
            {t("filterHint")}
          </span>
        </div>
      )}

      {/* Stats grid */}
      <h2 className="mb-4 text-primary">
        {activeFilter ? t("statsVs", { name: activeFilter }) : t("yourStats")}
      </h2>
      <div className={`mb-8 grid gap-4 ${profile.rating ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
        <StatCard
          label={activeFilter ? t("matchesVs", { name: activeFilter }) : t("matchesPlayed")}
          value={displayStats.matchesPlayed}
          icon={Target}
        />
        <StatCard
          label={activeFilter ? t("winsVs", { name: activeFilter }) : t("wins")}
          value={displayStats.wins}
          icon={Trophy}
          variant="win"
        />
        <StatCard
          label={activeFilter ? t("winRateVs", { name: activeFilter }) : t("winRate")}
          value={`${displayStats.winRate}%`}
          icon={TrendingUp}
        />
        {profile.rating && (
          <StatCard
            label={t("ratingPeak", { peak: profile.rating.peak })}
            value={profile.rating.current}
            icon={Zap}
          />
        )}
      </div>

      {/* Achievements */}
      <AchievementsSection />

      {/* Match History */}
      <Card className="border-primary/20">
        <CardHeader>
          <CardTitle>
            {activeFilter ? t("matchHistoryVs", { name: activeFilter }) : t("matchHistory")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {matches.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {activeFilter
                ? t("noMatchesVs", { name: activeFilter })
                : t("noMatches")}
            </p>
          ) : (
            <>
              <div className="divide-y divide-border">
                {matches.map((match) => (
                  <MatchRow
                    key={match.id}
                    match={match}
                    isFiltered={match.opponentName === activeFilter}
                    onClickOpponent={handleClickOpponent}
                  />
                ))}
              </div>
              {hasMore && (
                <div className="mt-4 flex justify-center">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={loadMore}
                    disabled={matchesLoading}
                  >
                    {matchesLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}
                    {t("loadMore")}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="mt-8 border-destructive/30">
        <CardHeader>
          <CardTitle className="text-destructive">{t("dangerZone")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{t("deleteAccount")}</p>
              <p className="text-xs text-muted-foreground">
                {t("deleteDescription")}
              </p>
            </div>
            <DeleteAccountButton />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Delete Account ─────────────────────────────────────────

function DeleteAccountButton() {
  const t = useTranslations("profile");
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = useCallback(async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/profile", { method: "DELETE" });
      if (res.ok) {
        await signOut({ callbackUrl: "/" });
      }
    } catch (err) {
      if (process.env.NODE_ENV === "development") {
        console.error("[Profile] Account deletion failed:", err);
      }
      setDeleting(false);
      setConfirming(false);
    }
  }, []);

  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setConfirming(false)}
          disabled={deleting}
        >
          {t("cancel")}
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={handleDelete}
          disabled={deleting}
        >
          {deleting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          )}
          {t("confirmDelete")}
        </Button>
      </div>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="border-destructive/50 text-destructive hover:bg-destructive hover:text-destructive-foreground"
      onClick={() => setConfirming(true)}
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
      {t("deleteAccount")}
    </Button>
  );
}
