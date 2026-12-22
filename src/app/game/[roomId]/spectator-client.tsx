"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GameCanvas } from "@/components/game/game-canvas";
import { GameChat, type ChatMessage } from "@/components/game/game-chat";
import { AudioControls } from "@/components/game/audio-controls";
import { useWebSocket } from "@/hooks/use-websocket";
import { useGameSfx } from "@/lib/audio/use-game-sfx";
import type { FieldSize, GameMode, GameState, MapTheme, TeamVariant } from "@/types/game";
import type { ServerMessages } from "@/types/messages";
import { PADDLE_HEIGHT } from "@/server/game/constants";

// ─── Types ───────────────────────────────────────────────────

interface SpectatorClientProps {
  roomId: string;
}

// ─── Initial State ───────────────────────────────────────────

const INITIAL_GAME_STATE: GameState = {
  phase: "countdown",
  tick: 0,
  ball: { x: 0.5, y: 0.5, vx: 0, vy: 0, speed: 0 },
  paddles: {
    left: { y: 0.5, height: PADDLE_HEIGHT },
    right: { y: 0.5, height: PADDLE_HEIGHT },
  },
  score: { left: 0, right: 0, limit: 5 },
  countdown: 3,
  rallies: 0,
};

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return minutes > 0 ? `${minutes}m ${secs}s` : `${secs}s`;
}

// ─── Component ───────────────────────────────────────────────

export function SpectatorClient({ roomId }: SpectatorClientProps) {
  const router = useRouter();
  const t = useTranslations("game.spectator");
  const { status, send, on, latency } = useWebSocket();

  const [gameState, setGameState] = useState<GameState>(INITIAL_GAME_STATE);
  const [fieldSize, setFieldSize] = useState<FieldSize>("standard");
  const [, setGameMode] = useState<GameMode>("1v1");
  const [mapTheme, setMapTheme] = useState<MapTheme>("classic");
  const [teamVariant, setTeamVariant] = useState<TeamVariant | undefined>(undefined);
  const [roomName, setRoomName] = useState<string>("");
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [gameOver, setGameOver] = useState<ServerMessages["game:over"] | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [myPlayerId, setMyPlayerId] = useState<string>("");

  // ─── Audio SFX ────────────────────────────────────────
  useGameSfx({ gameState, mySide: null, mapTheme });

  // ─── Join as Spectator ──────────────────────────────────

  useEffect(() => {
    if (status !== "connected") return;
    send("game:spectate", { roomId });
  }, [status, send, roomId]);

  // ─── Event Handlers ────────────────────────────────────

  useEffect(() => {
    const unsubs = [
      on("system:connected", (data: ServerMessages["system:connected"]) => {
        setMyPlayerId(data.playerId);
      }),
      on("game:spectating", (data: ServerMessages["game:spectating"]) => {
        setFieldSize(data.room.fieldSize);
        setGameMode(data.room.gameMode);
        setMapTheme(data.room.mapTheme);
        setTeamVariant(data.room.teamVariant);
        setRoomName(data.room.name);
      }),
      on("game:state", (state: ServerMessages["game:state"]) => {
        setGameState(state);
      }),
      on("game:countdown", ({ seconds }: ServerMessages["game:countdown"]) => {
        setCountdown(seconds);
      }),
      on("game:over", (data: ServerMessages["game:over"]) => {
        setGameOver(data);
      }),
      on("game:spectatorCount", (data: ServerMessages["game:spectatorCount"]) => {
        setSpectatorCount(data.count);
      }),
      on("chat:message", (msg: ServerMessages["chat:message"]) => {
        if (msg.roomId !== roomId) return;
        setChatMessages((prev) => [
          ...prev,
          {
            id: `${msg.timestamp}-${msg.senderId}`,
            senderId: msg.senderId,
            senderName: msg.senderName,
            text: msg.text,
            timestamp: msg.timestamp,
          },
        ]);
      }),
      on("system:error", (err: ServerMessages["system:error"]) => {
        if (err.code === "ROOM_NOT_FOUND") {
          toast.error("Room not found. It may have been closed.");
          router.push("/lobby");
        } else if (err.code === "ROOM_FULL") {
          toast.error("This room is full. Try another one.");
          router.push("/lobby");
        }
      }),
    ];

    return () => unsubs.forEach((unsub) => unsub());
  }, [on, router, roomId]);

  // ─── Leave Spectating ────────────────────────────────────

  const handleLeave = useCallback(() => {
    send("game:spectate:leave", { roomId });
    router.push("/lobby");
  }, [send, roomId, router]);

  const handleChatSend = useCallback(
    (text: string) => {
      send("chat:send", { roomId, text });
    },
    [send, roomId],
  );

  // ─── Render ────────────────────────────────────────────

  return (
    <div className={`mx-auto flex flex-col items-center gap-4 px-4 py-6 ${fieldSize === "wide" ? "max-w-6xl" : "max-w-5xl"}`}>
      <AudioControls />
      {/* Top Bar */}
      <div className="flex w-full items-center justify-between">
        <Button variant="ghost" size="sm" onClick={handleLeave}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("backToLobby")}
        </Button>

        <div className="flex items-center gap-3">
          <Badge variant="outline" className="gap-1">
            <Eye className="h-3 w-3" aria-hidden="true" />
            {t("spectating")}{roomName ? `: ${roomName}` : ""}
          </Badge>
          {spectatorCount > 0 && (
            <Badge variant="outline">
              <Eye className="mr-1 h-3 w-3" aria-hidden="true" />
              {spectatorCount}
            </Badge>
          )}
          <Badge
            variant={status === "connected" ? "outline" : "destructive"}
            className={status === "connected" && latency !== null
              ? latency < 50
                ? "border-emerald-500/50 text-emerald-500"
                : latency < 100
                  ? "border-yellow-500/50 text-yellow-500"
                  : latency < 150
                    ? "border-orange-500/50 text-orange-500"
                    : "border-red-500/50 text-red-500"
              : undefined}
          >
            {status === "connected" ? (
              <Wifi className="mr-1 h-3 w-3" aria-hidden="true" />
            ) : (
              <WifiOff className="mr-1 h-3 w-3" aria-hidden="true" />
            )}
            {latency !== null ? `${latency}ms` : status}
          </Badge>
        </div>
      </div>

      {/* Game Canvas — read-only, no cursor hide, no local paddle */}
      <div className={`relative w-full ${fieldSize === "wide" ? "max-w-5xl" : "max-w-3xl"}`}>
        <GameCanvas
          gameState={gameState}
          width={fieldSize === "wide" ? 1100 : 800}
          height={500}
          mapTheme={mapTheme}
          teamVariant={teamVariant}
        />

        {/* Countdown Overlay */}
        {countdown !== null && countdown > 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-7xl font-bold text-primary drop-shadow-lg">
              {countdown}
            </span>
          </div>
        )}
      </div>

      {/* Rally Counter (during gameplay) */}
      {!gameOver && gameState.phase === "playing" && (
        <div className="flex w-full max-w-3xl justify-center">
          <Badge variant="outline" className="font-mono tabular-nums">
            {t("totalRallies")}: {gameState.rallies}
          </Badge>
        </div>
      )}

      {/* Game Over — Match Summary */}
      {gameOver && (
        <div className="w-full max-w-3xl rounded-xl border border-border bg-card p-6">
          <h2 className="mb-2 text-center text-2xl font-bold">
            {t("gameOver")}
          </h2>
          <p className="mb-4 text-center text-muted-foreground">
            {t("finalScore", { left: gameOver.finalScore.left, right: gameOver.finalScore.right })}
            {" "}&middot; {t("winner", { side: gameOver.winner === "left" ? t("left") : t("right") })}
          </p>

          {/* Match Stats */}
          <div className="mb-4 grid grid-cols-3 gap-4 text-center">
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-2xl font-bold tabular-nums">{gameOver.totalRallies}</p>
              <p className="text-xs text-muted-foreground">{t("totalRallies")}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-2xl font-bold tabular-nums">{gameOver.rounds.length}</p>
              <p className="text-xs text-muted-foreground">{t("rounds")}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-2xl font-bold tabular-nums">{formatDuration(gameOver.duration)}</p>
              <p className="text-xs text-muted-foreground">{t("matchTime")}</p>
            </div>
          </div>

          {/* Round-by-Round Breakdown */}
          {gameOver.rounds.length > 0 && (
            <div className="mb-4">
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{t("roundBreakdown")}</h3>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {gameOver.rounds.map((round) => (
                  <div key={round.roundNumber} className="flex items-center justify-between rounded-md bg-muted/30 px-3 py-1.5 text-sm">
                    <span className="text-muted-foreground">{t("round", { number: round.roundNumber })}</span>
                    <div className="flex items-center gap-4 font-mono tabular-nums text-xs">
                      <span>{t("hits", { count: round.rallies })}</span>
                      <span>{formatDuration(round.durationMs)}</span>
                      <Badge variant="outline" className="text-xs">
                        {round.scorerSide === "left" ? t("left") : t("right")}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-center gap-3">
            <Button onClick={handleLeave}>{t("backToLobby")}</Button>
          </div>
        </div>
      )}

      {/* Bottom: Chat */}
      <div className="flex w-full max-w-3xl items-end justify-between">
        <p className="text-xs text-muted-foreground">
          {t("spectatorNotice")}
        </p>
        <GameChat
          playerId={myPlayerId}
          onSend={handleChatSend}
          messages={chatMessages}
        />
      </div>
    </div>
  );
}
