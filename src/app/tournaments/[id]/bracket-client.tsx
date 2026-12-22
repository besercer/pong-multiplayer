"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Crown, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWebSocket } from "@/hooks/use-websocket";
import type { ServerMessages } from "@/types/messages";
import type { TournamentDto, TournamentMatchDto } from "@/types/tournament";
import { knownErrorCode } from "../tournament-errors";

// ─── Match Card ──────────────────────────────────────────────

function nameOf(tournament: TournamentDto, playerId: string | null): string {
  if (!playerId) return "—";
  return (
    tournament.participants.find((p) => p.playerId === playerId)?.displayName ?? playerId.slice(0, 8)
  );
}

function MatchCard({
  tournament,
  match,
  myPlayerId,
}: {
  tournament: TournamentDto;
  match: TournamentMatchDto;
  myPlayerId: string;
}) {
  const t = useTranslations("tournaments");
  const router = useRouter();
  const isMyLiveMatch =
    match.status === "playing" &&
    match.roomId &&
    (match.p1 === myPlayerId || match.p2 === myPlayerId);

  return (
    <div
      className={`rounded-lg border p-2 text-sm ${
        match.status === "playing"
          ? "border-primary/60 bg-primary/5"
          : "border-border/60 bg-muted/20"
      }`}
    >
      {[match.p1, match.p2].map((playerId, i) => {
        const won = match.winnerId !== null && match.winnerId === playerId;
        const lost = match.winnerId !== null && playerId !== null && match.winnerId !== playerId;
        return (
          <p
            key={i}
            className={`flex items-center gap-1 truncate py-0.5 ${
              won ? "font-semibold text-success" : lost ? "text-muted-foreground line-through" : ""
            } ${playerId === myPlayerId ? "text-primary" : ""}`}
          >
            {won && <Crown className="h-3 w-3 shrink-0 text-yellow-500" aria-hidden="true" />}
            <span className="truncate">{nameOf(tournament, playerId)}</span>
          </p>
        );
      })}
      <div className="mt-1 flex items-center justify-between gap-1">
        <Badge
          variant={match.status === "playing" ? "success" : "outline"}
          className="text-[10px]"
        >
          {t(`matchStatus.${match.status}`)}
        </Badge>
        {isMyLiveMatch && (
          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={() => router.push(`/game/${match.roomId}`)}
          >
            {t("goToMatch")}
          </Button>
        )}
      </div>
    </div>
  );
}

// ─── Component ───────────────────────────────────────────────

export function BracketClient({ tournamentId }: { tournamentId: string }) {
  const router = useRouter();
  const t = useTranslations("tournaments");
  const { status, send, on } = useWebSocket();

  const [tournament, setTournament] = useState<TournamentDto | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string>("");

  useEffect(() => {
    if (status !== "connected") return;
    send("tournament:subscribe", {});
    return () => {
      send("tournament:unsubscribe", {});
    };
  }, [status, send]);

  useEffect(() => {
    const unsubs = [
      on("system:connected", (data: ServerMessages["system:connected"]) => {
        setMyPlayerId(data.playerId);
      }),
      on("tournament:list", (data: ServerMessages["tournament:list"]) => {
        const match = data.tournaments.find((entry) => entry.id === tournamentId);
        if (match) setTournament(match);
      }),
      on("tournament:state", (data: ServerMessages["tournament:state"]) => {
        if (data.tournament.id === tournamentId) {
          setTournament(data.tournament);
        }
      }),
      on("tournament:matchReady", (data: ServerMessages["tournament:matchReady"]) => {
        if (data.tournamentId === tournamentId) {
          router.push(`/game/${data.roomId}`);
        }
      }),
      on("tournament:finished", (data: ServerMessages["tournament:finished"]) => {
        if (data.tournamentId === tournamentId) {
          toast(`🏆 ${t("championToast", { name: data.winnerName })}`);
        }
      }),
      on("tournament:error", (data: ServerMessages["tournament:error"]) => {
        toast.error(t(`errors.${knownErrorCode(data.code)}`));
      }),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [on, router, tournamentId, t]);

  const rounds = useMemo(() => {
    if (!tournament) return [];
    const grouped = new Map<number, TournamentMatchDto[]>();
    for (const match of tournament.matches) {
      const list = grouped.get(match.round) ?? [];
      list.push(match);
      grouped.set(match.round, list);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a - b)
      .map(([round, matches]) => ({
        round,
        matches: matches.sort((a, b) => a.slot - b.slot),
      }));
  }, [tournament]);

  const isMine = tournament?.participants.some((p) => p.playerId === myPlayerId) ?? false;
  const isCreator = tournament?.createdById === myPlayerId;
  const isFull = tournament ? tournament.participants.length >= tournament.size : false;

  const handleStart = useCallback(() => {
    send("tournament:start", { tournamentId });
  }, [send, tournamentId]);

  const handleJoin = useCallback(() => {
    send("tournament:join", { tournamentId });
  }, [send, tournamentId]);

  const handleLeave = useCallback(() => {
    send("tournament:leave", { tournamentId });
    router.push("/tournaments");
  }, [send, tournamentId, router]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Button variant="ghost" size="sm" className="mb-4" onClick={() => router.push("/tournaments")}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("backToList")}
      </Button>

      {!tournament ? (
        <div className="flex flex-col items-center gap-2 py-16">
          <Trophy className="h-10 w-10 text-muted-foreground/40" aria-hidden="true" />
          <p className="text-muted-foreground">
            {status === "connected" ? t("notFound") : t("connecting")}
          </p>
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="text-primary">{tournament.name}</h1>
            <Badge variant={tournament.status === "running" ? "success" : "cyan"}>
              {t(`status.${tournament.status}`)}
            </Badge>
            <span className="text-sm text-muted-foreground">
              {tournament.participants.length}/{tournament.size} {t("participantsLabel")}
            </span>
            {tournament.winnerName && (
              <Badge variant="cyan" className="ml-auto">
                🏆 {tournament.winnerName}
              </Badge>
            )}
          </div>

          {/* Waiting room: participants + actions */}
          {tournament.status === "open" && (
            <div className="mb-6 rounded-xl border border-primary/20 p-4">
              <ul className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Array.from({ length: tournament.size }, (_, i) => {
                  const participant = tournament.participants[i];
                  return (
                    <li
                      key={i}
                      className={`truncate rounded-md border px-2 py-2 text-sm ${
                        participant ? "border-primary/30" : "border-dashed border-border/60 text-muted-foreground"
                      }`}
                    >
                      {participant ? participant.displayName : t("openSlot")}
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap gap-2">
                {!isMine && !isFull && (
                  <Button className="min-h-11" onClick={handleJoin}>
                    {t("joinButton")}
                  </Button>
                )}
                {isCreator && (
                  <Button
                    className="min-h-11"
                    onClick={handleStart}
                    disabled={!isFull}
                    data-testid="tournament-start-button"
                  >
                    {isFull ? t("startButton") : t("startWaiting", { count: tournament.size - tournament.participants.length })}
                  </Button>
                )}
                {isMine && (
                  <Button variant="ghost" className="min-h-11" onClick={handleLeave}>
                    {isCreator ? t("cancelButton") : t("leaveButton")}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Bracket */}
          {rounds.length > 0 && (
            <div className="overflow-x-auto pb-2" role="region" aria-label={t("bracketLabel")}>
              <div className="flex min-w-fit gap-4">
                {rounds.map(({ round, matches }) => (
                  <div key={round} className="flex w-44 shrink-0 flex-col justify-around gap-3">
                    <h2 className="text-center text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      {round === rounds.length ? t("finalRound") : t("round", { number: round })}
                    </h2>
                    {matches.map((match) => (
                      <MatchCard
                        key={`${match.round}-${match.slot}`}
                        tournament={tournament}
                        match={match}
                        myPlayerId={myPlayerId}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
