"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Users, Gamepad2, Eye, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CreateRoomPanel } from "@/components/lobby/create-room-dialog";
import { QuickMatchButton } from "@/components/lobby/quick-match-button";
import { useWebSocket } from "@/hooks/use-websocket";
import type { AiDifficulty, FieldSize, GameMode, MapTheme, Room, ScoreLimit, TeamVariant } from "@/types/game";
import type { ServerMessages } from "@/types/messages";

// ─── RoomCard ────────────────────────────────────────────────

function RoomCard({
  room,
  onJoin,
  onSpectate,
}: {
  room: Room;
  onJoin: (roomId: string) => void;
  onSpectate: (roomId: string) => void;
}) {
  const t = useTranslations("lobby");
  const isWaiting = room.status === "waiting";
  const isPlaying = room.status === "playing";
  const isFinished = room.status === "finished";
  const playerCount = room.gameMode === "polygon"
    ? (room.polygonPlayers?.length ?? 0)
    : room.gameMode === "2v2"
      ? (room.teamPlayers?.length ?? 0)
      : (room.players.left ? 1 : 0) + (room.players.right ? 1 : 0);
  const maxPlayers = room.gameMode === "polygon"
    ? (room.maxPlayers ?? 6)
    : room.gameMode === "2v2" ? 4 : 2;
  const modeLabel = room.gameMode === "polygon" ? "Polygon" : room.gameMode === "2v2" ? "2v2" : "1v1";
  const themeLabel = room.mapTheme === "table-tennis" ? "Table Tennis" : room.mapTheme ?? "classic";

  return (
    <Card
      className={
        isWaiting
          ? "border-primary/30 shadow-glow-sm transition-[border-color,box-shadow] hover:shadow-glow"
          : isPlaying
            ? "border-neon-yellow/20"
            : "opacity-60"
      }
    >
      <CardContent className="p-4">
        {/* Status + Key Info */}
        <div className="mb-2 flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${isWaiting ? "bg-neon-green" : isPlaying ? "bg-neon-yellow" : "bg-muted-foreground/50"}`}
            aria-hidden="true"
          />
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {isWaiting ? t("statusWaiting") : isPlaying ? t("statusLive") : t("statusFinished")}
          </span>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-3 w-3" aria-hidden="true" />
            {playerCount}/{maxPlayers}
          </span>
        </div>

        {/* Mode + Theme + Score */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <Badge variant="cyan" className="text-[10px]">{modeLabel}</Badge>
          <Badge variant="outline" className="text-[10px] capitalize">{themeLabel}</Badge>
          <Badge variant="outline" className="text-[10px]">{t("firstTo", { limit: room.scoreLimit })}</Badge>
          {room.advancedMode && (
            <Badge variant="yellow" className="text-[10px]">{t("powerUps")}</Badge>
          )}
          {room.aiDifficulty && (
            <Badge variant="outline" className="text-[10px] capitalize">{t("aiDifficulty", { difficulty: room.aiDifficulty })}</Badge>
          )}
        </div>

        {/* Room name + creator */}
        <div className="mb-3">
          <p className="truncate text-sm font-semibold" title={room.name}>
            {room.name || t("untitledRoom")}
          </p>
          <p className="text-xs text-muted-foreground">
            by {room.creatorName}
            {room.gameMode === "2v2" && (
              <span className="ml-1.5">· {room.teamVariant === "split-zone" ? "Split" : "Full Range"}</span>
            )}
            {room.fieldSize === "wide" && (
              <span className="ml-1.5">· Wide</span>
            )}
          </p>
        </div>

        {/* Spectator count for live games */}
        {isPlaying && room.spectatorCount > 0 && (
          <p className="mb-3 flex items-center gap-1 text-xs text-muted-foreground">
            <Eye className="h-3 w-3" aria-hidden="true" />
            {t("watching", { count: room.spectatorCount })}
          </p>
        )}

        {/* Action buttons */}
        {isWaiting && (
          <Button
            variant="primary"
            size="sm"
            className="w-full"
            onClick={() => onJoin(room.id)}
          >
            {t("joinGame")}
          </Button>
        )}
        {isPlaying && (
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => onSpectate(room.id)}
          >
            <Eye className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            {t("watchLive")}
          </Button>
        )}
        {isFinished && (
          <p className="text-center text-xs text-muted-foreground/60">{t("matchEnded")}</p>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Lobby ───────────────────────────────────────────────────

export function LobbyClient() {
  const router = useRouter();
  const { status, send, on, reconnect } = useWebSocket();
  const [rooms, setRooms] = useState<Map<string, Room>>(new Map());
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const createTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quickStartRef = useRef(false);
  const t = useTranslations("lobby");

  // Subscribe to lobby when connected
  useEffect(() => {
    if (status !== "connected") return;
    send("lobby:subscribe", {});
    return () => {
      send("lobby:unsubscribe", {});
    };
  }, [status, send]);

  // Handle lobby events
  useEffect(() => {
    const unsubs = [
      on("lobby:room:created", (room: ServerMessages["lobby:room:created"]) => {
        setRooms((prev) => new Map(prev).set(room.id, room));
      }),
      on("lobby:room:updated", (room: ServerMessages["lobby:room:updated"]) => {
        setRooms((prev) => new Map(prev).set(room.id, room));
      }),
      on("lobby:room:deleted", ({ roomId }: ServerMessages["lobby:room:deleted"]) => {
        setRooms((prev) => {
          const next = new Map(prev);
          next.delete(roomId);
          return next;
        });
      }),
      on("lobby:room:started", ({ roomId }: ServerMessages["lobby:room:started"]) => {
        setRooms((prev) => {
          const room = prev.get(roomId);
          if (!room) return prev;
          return new Map(prev).set(roomId, { ...room, status: "playing" });
        });
      }),
      on("room:created", (data: ServerMessages["room:created"]) => {
        if (createTimeoutRef.current) {
          clearTimeout(createTimeoutRef.current);
          createTimeoutRef.current = null;
        }
        setCreating(false);
        setShowCreate(false);
        setCreateError(null);
        // Store quick-start flag before navigation (polygon-client reads it on mount)
        if (quickStartRef.current && typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(`pong-quick-start-${data.roomId}`, "true");
          quickStartRef.current = false;
        }
        router.push(`/game/${data.roomId}`);
      }),
      on("system:error", (data: ServerMessages["system:error"]) => {
        if (creating) {
          if (createTimeoutRef.current) {
            clearTimeout(createTimeoutRef.current);
            createTimeoutRef.current = null;
          }
          setCreating(false);
          setCreateError(data.message || "Failed to create room. Please try again.");
        }
      }),
    ];

    return () => unsubs.forEach((unsub) => unsub());
  }, [on, router, creating]);

  const handleCreateRoom = useCallback(
    (options: {
      name: string;
      scoreLimit: ScoreLimit;
      fieldSize: FieldSize;
      gameMode: GameMode;
      aiDifficulty?: AiDifficulty;
      teamVariant?: TeamVariant;
      mapTheme?: MapTheme;
      advancedMode?: boolean;
      maxPlayers?: number;
      quickStartWithBots?: boolean;
    }) => {
      setCreateError(null);

      const { quickStartWithBots, ...roomOptions } = options;
      quickStartRef.current = quickStartWithBots ?? false;
      const sent = send("room:create", roomOptions);
      if (!sent) {
        setCreateError("Not connected to server. Please wait and try again.");
        return;
      }

      setCreating(true);

      // Timeout: if no room:created response within 5s, show error
      createTimeoutRef.current = setTimeout(() => {
        setCreating(false);
        setCreateError("Server did not respond. Please try again.");
      }, 5000);
    },
    [send],
  );

  const handleJoinRoom = useCallback(
    (roomId: string) => {
      router.push(`/game/${roomId}`);
    },
    [router],
  );

  const handleSpectateRoom = useCallback(
    (roomId: string) => {
      router.push(`/game/${roomId}?spectate=true`);
    },
    [router],
  );

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (createTimeoutRef.current) {
        clearTimeout(createTimeoutRef.current);
      }
    };
  }, []);

  const roomList = Array.from(rooms.values());
  const waitingCount = roomList.filter((r) => r.status === "waiting").length;
  const playingCount = roomList.filter((r) => r.status === "playing").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t("title")}</h1>
          <p className="mt-1 text-muted-foreground">
            {t("subtitle")}
          </p>
        </div>
        <div className="relative flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => router.push("/tournaments")}
            data-testid="tournaments-button"
          >
            <Trophy className="h-5 w-5" aria-hidden="true" />
            {t("tournaments")}
          </Button>
          <Button
            data-testid="create-room-button"
            size="lg"
            onClick={() => {
              setShowCreate((prev) => !prev);
              if (showCreate) setCreateError(null);
            }}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            {t("createRoom")}
          </Button>
          {showCreate && (
            <CreateRoomPanel
              onCreateRoom={handleCreateRoom}
              onClose={() => {
                if (!creating) {
                  setShowCreate(false);
                  setCreateError(null);
                }
              }}
              isCreating={creating}
              error={createError}
            />
          )}
        </div>
      </div>

      {/* Connection status + Stats bar */}
      <div className="mb-8 rounded-xl border border-border/60 bg-card/60 p-4 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2 text-sm">
            <span
              className={`h-2 w-2 flex-shrink-0 rounded-full ${status === "connected" ? "bg-success" : status === "failed" ? "bg-destructive" : "bg-muted-foreground"}`}
              aria-hidden="true"
            />
            <span className="text-muted-foreground">
              {status === "connected" ? t("connected") : status === "failed" ? t("connectionFailed") : t("connecting")}
            </span>
            {status === "failed" && (
              <button
                onClick={reconnect}
                className="text-xs text-primary underline-offset-2 hover:underline"
              >
                {t("retry")}
              </button>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span><span className="text-muted-foreground">{t("rooms")}</span>{" "}<span className="font-medium">{roomList.length}</span></span>
            <span><span className="text-muted-foreground">{t("waiting")}</span>{" "}<span className="font-medium">{waitingCount}</span></span>
            <span><span className="text-muted-foreground">{t("inGame")}</span>{" "}<span className="font-medium">{playingCount}</span></span>
          </div>
        </div>
      </div>

      {/* Quick Match */}
      <div className="bento-card mb-8 flex flex-col items-center gap-4 px-6 py-8 text-center">
        <p className="font-pixel text-[10px] tracking-[0.25em] text-primary">{t("quickMatchHint")}</p>
        <QuickMatchButton send={send} on={on} wsStatus={status} compact />
      </div>

      {/* Room grid */}
      <div data-testid="room-list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {roomList.map((room) => (
          <RoomCard key={room.id} room={room} onJoin={handleJoinRoom} onSpectate={handleSpectateRoom} />
        ))}

        {/* Empty state */}
        {roomList.length === 0 && (
          <Card className="flex flex-col items-center justify-center border-dashed p-8 text-center sm:col-span-2 lg:col-span-3">
            <Gamepad2
              className="mb-3 h-8 w-8 text-muted-foreground/50"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-muted-foreground">
              {status === "connected"
                ? t("noRooms")
                : status === "failed"
                  ? t("connectionFailed")
                  : t("connectingToServer")}
            </p>
            {status === "failed" ? (
              <button
                onClick={reconnect}
                className="mt-2 text-xs text-primary underline-offset-2 hover:underline"
              >
                {t("retry")}
              </button>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground/70">
                {t("createHint")}
              </p>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
