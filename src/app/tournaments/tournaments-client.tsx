"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trophy, Plus, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useWebSocket } from "@/hooks/use-websocket";
import type { ServerMessages } from "@/types/messages";
import type { TournamentDto } from "@/types/tournament";
import { knownErrorCode } from "./tournament-errors";

// ─── Component ───────────────────────────────────────────────

export function TournamentsClient() {
  const router = useRouter();
  const t = useTranslations("tournaments");
  const { status, send, on } = useWebSocket();

  const [tournaments, setTournaments] = useState<TournamentDto[]>([]);
  const [myPlayerId, setMyPlayerId] = useState<string>("");
  const [name, setName] = useState("");
  const [size, setSize] = useState<4 | 8>(4);
  const [creating, setCreating] = useState(false);

  // Subscribe to tournament updates while on this page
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
        setTournaments(data.tournaments);
      }),
      on("tournament:state", (data: ServerMessages["tournament:state"]) => {
        setTournaments((prev) => {
          const next = prev.filter((entry) => entry.id !== data.tournament.id);
          if (data.tournament.status === "open" || data.tournament.status === "running") {
            next.push(data.tournament);
          }
          return next;
        });
        setCreating(false);
      }),
      on("tournament:matchReady", (data: ServerMessages["tournament:matchReady"]) => {
        router.push(`/game/${data.roomId}`);
      }),
      on("tournament:error", (data: ServerMessages["tournament:error"]) => {
        setCreating(false);
        toast.error(t(`errors.${knownErrorCode(data.code)}`));
      }),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [on, router, t]);

  const myTournament = tournaments.find((entry) =>
    entry.participants.some((p) => p.playerId === myPlayerId),
  );

  const handleCreate = useCallback(() => {
    if (creating) return;
    setCreating(true);
    const ok = send("tournament:create", { name, size });
    if (!ok) {
      setCreating(false);
      toast.error(t("errors.notConnected"));
    }
  }, [creating, send, name, size, t]);

  const handleJoin = useCallback(
    (tournamentId: string) => {
      if (!send("tournament:join", { tournamentId })) {
        toast.error(t("errors.notConnected"));
      }
    },
    [send, t],
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <Trophy className="h-7 w-7 text-yellow-500" aria-hidden="true" />
        <h1 className="text-primary">{t("title")}</h1>
        <Badge variant="cyan" className="ml-auto">
          {status === "connected" ? t("connected") : t("connecting")}
        </Badge>
      </div>

      {/* Create */}
      <Card className="mb-6 border-primary/20">
        <CardHeader>
          <CardTitle>{t("createTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="tournament-name" className="mb-1 block text-xs text-muted-foreground">
                {t("nameLabel")}
              </label>
              <input
                id="tournament-name"
                type="text"
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("namePlaceholder")}
                className="h-11 w-full rounded-md border border-border bg-background px-3 text-sm"
              />
            </div>
            <fieldset>
              <legend className="mb-1 block text-xs text-muted-foreground">{t("sizeLabel")}</legend>
              <div className="flex gap-1 rounded-lg border border-border p-0.5">
                {[4, 8].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setSize(option as 4 | 8)}
                    aria-pressed={size === option}
                    className={`min-h-[44px] rounded-md px-4 text-sm font-medium transition-colors ${
                      size === option
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t("players", { count: option })}
                  </button>
                ))}
              </div>
            </fieldset>
            <Button
              className="min-h-11"
              onClick={handleCreate}
              disabled={creating || Boolean(myTournament)}
              data-testid="tournament-create-button"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("createButton")}
            </Button>
          </div>
          {myTournament && (
            <p className="mt-2 text-xs text-muted-foreground">{t("alreadyInHint")}</p>
          )}
        </CardContent>
      </Card>

      {/* List */}
      {tournaments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16">
          <Trophy className="h-10 w-10 text-muted-foreground/40" aria-hidden="true" />
          <p className="text-muted-foreground">{t("emptyState")}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {tournaments
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((tournament) => {
              const isMine = tournament.participants.some((p) => p.playerId === myPlayerId);
              const isFull = tournament.participants.length >= tournament.size;
              return (
                <li
                  key={tournament.id}
                  className="flex flex-col gap-3 rounded-xl border border-primary/20 p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex-1">
                    <p className="font-medium">{tournament.name}</p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {tournament.participants.length}/{tournament.size}
                      <Badge
                        variant={tournament.status === "running" ? "success" : "cyan"}
                        className="ml-2 text-[10px]"
                      >
                        {t(`status.${tournament.status}`)}
                      </Badge>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {tournament.status === "open" && !isMine && !isFull && (
                      <Button
                        size="sm"
                        className="min-h-11"
                        onClick={() => handleJoin(tournament.id)}
                      >
                        {t("joinButton")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      className="min-h-11"
                      onClick={() => router.push(`/tournaments/${tournament.id}`)}
                    >
                      {t("viewButton")}
                    </Button>
                  </div>
                </li>
              );
            })}
        </ul>
      )}
    </div>
  );
}
