"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GameCanvas } from "@/components/game/game-canvas";
import { PowerUpHud } from "@/components/game/powerup-hud";
import { GameErrorBoundary } from "@/components/game/game-error-boundary";
import { GameChat, type ChatMessage } from "@/components/game/game-chat";
import { AudioControls } from "@/components/game/audio-controls";
import { useWebSocket } from "@/hooks/use-websocket";
import type { FieldSize, GameMode, GameState, MapTheme, PlayerSide, PlayerSlot, RoomPlayer, TeamVariant } from "@/types/game";
import type { ServerMessages } from "@/types/messages";
import { PADDLE_HEIGHT } from "@/server/game/constants";
import { useGameInput } from "./use-game-input";
import { isMotionAvailable, requestMotionPermission } from "./use-device-motion";
import { useGameSfx } from "@/lib/audio/use-game-sfx";
import { getAudioManager } from "@/lib/audio/audio-manager";
import { useGameParticles } from "@/components/game/use-game-particles";
import { ParticlePool } from "@/components/game/particle-system";
import { WaitingRoom } from "./waiting-room";
import { MatchSummary } from "./match-summary";
import { PolygonClient } from "./polygon-client";
import { DEFAULT_PADDLE_COLOR, PADDLE_COLOR_STORAGE_KEY } from "@/lib/constants";
import { safeStorage } from "@/lib/safe-storage";

// ─── Types ───────────────────────────────────────────────────

interface GameClientProps {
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

// ─── Component ───────────────────────────────────────────────

export function GameClient({ roomId }: GameClientProps) {
  const router = useRouter();
  const t = useTranslations("game");
  const tAchievements = useTranslations("achievements");
  const { status, send, on, latency } = useWebSocket();

  const [gameState, setGameState] = useState<GameState>(INITIAL_GAME_STATE);
  const [mySide, setMySide] = useState<PlayerSide | null>(null);
  const [mySlot, setMySlot] = useState<PlayerSlot | null>(null);
  const [fieldSize, setFieldSize] = useState<FieldSize>("standard");
  const [gameMode, setGameMode] = useState<GameMode>("1v1");
  const [mapTheme, setMapTheme] = useState<MapTheme>("classic");
  const [teamVariant, setTeamVariant] = useState<TeamVariant | undefined>(undefined);
  const [gameOver, setGameOver] = useState<ServerMessages["game:over"] | null>(null);
  const [showIntro, setShowIntro] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [myPlayerId, setMyPlayerId] = useState<string>("");
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [ratingChanges, setRatingChanges] = useState<
    NonNullable<ServerMessages["game:matchSaved"]["ratings"]> | null
  >(null);
  const [roomCreatorId, setRoomCreatorId] = useState<string>("");
  const [roomName, setRoomName] = useState<string>("");
  const [scoreLimit, setScoreLimit] = useState<number>(5);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [isWaiting, setIsWaiting] = useState(true);
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayer[]>([]);
  const [rematchStatus, setRematchStatus] = useState<{
    accepted: number;
    total: number;
    countdown: number;
    declined: boolean;
  } | null>(null);
  const [rematchVoted, setRematchVoted] = useState(false);
  const [myPaddleColor, setMyPaddleColor] = useState<string>(() => {
    return safeStorage.get(PADDLE_COLOR_STORAGE_KEY) ?? DEFAULT_PADDLE_COLOR;
  });

  const [isPolygonMode, setIsPolygonMode] = useState(false);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [motionSensitivity, setMotionSensitivity] = useState(1.0);
  const [isStarting, setIsStarting] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const prevPlayerCountRef = useRef(0);
  const startTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ─── Input (Keyboard + Mouse) ──────────────────────────

  // Keep tick in a ref so the input hook always reads the latest value
  // without re-creating its sendInput callback on every game state update
  const tickRef = useRef(gameState.tick);
  useEffect(() => {
    tickRef.current = gameState.tick;
  }, [gameState.tick]);

  // Memoize the send wrapper so useGameInput deps stay stable
  const sendGameInput = useMemo(() => {
    return (type: "game:input", payload: {
      direction: "up" | "down" | "none";
      tick: number;
      sprint: boolean;
      targetY?: number;
    }) => {
      send(type, payload);
    };
  }, [send]);

  const { localPaddleY, motionRecalibrate } = useGameInput({
    send: sendGameInput,
    tickRef,
    teamVariant,
    mySlot,
    canvasRef,
    motionEnabled,
    motionSensitivity,
  });

  // ─── Audio SFX ────────────────────────────────────────
  useGameSfx({ gameState, mySide, mapTheme });

  // ─── Particle System ─────────────────────────────────
  const particlePool = useMemo(() => new ParticlePool(), []);
  useGameParticles({ gameState, mySide, particlePool });

  // ─── Join Room ──────────────────────────────────────────

  useEffect(() => {
    if (status !== "connected") return;
    send("game:join", { roomId });
  }, [status, send, roomId]);

  // Send paddle color after joining
  useEffect(() => {
    if (status !== "connected" || !mySide || myPaddleColor === DEFAULT_PADDLE_COLOR) return;
    send("game:paddleColor", { roomId, color: myPaddleColor });
  }, [status, send, roomId, mySide, myPaddleColor]);

  // ─── Event Handlers ────────────────────────────────────

  useEffect(() => {
    const unsubs = [
      on("system:connected", (data: ServerMessages["system:connected"]) => {
        setMyPlayerId(data.playerId);
      }),
      on("game:polygonJoined", () => {
        setIsPolygonMode(true);
      }),
      on("game:joined", (data: ServerMessages["game:joined"]) => {
        setMySide(data.side);
        setMySlot(data.slot);
        setFieldSize(data.room.fieldSize);
        setGameMode(data.room.gameMode);
        setMapTheme(data.room.mapTheme);
        setTeamVariant(data.room.teamVariant);
        setRoomCreatorId(data.room.creatorId);
        setRoomName(data.room.name);
        setScoreLimit(data.room.scoreLimit);
        setAdvancedMode(data.room.advancedMode ?? false);
        setIsWaiting(data.room.status === "waiting");
        // Set initial player roster
        const players: RoomPlayer[] = data.room.teamPlayers ?? [
          data.room.players.left,
          data.room.players.right,
        ].filter((p): p is RoomPlayer => p !== undefined);
        setRoomPlayers(players);
      }),
      on("game:roomUpdated", (room: ServerMessages["game:roomUpdated"]) => {
        const players: RoomPlayer[] = room.teamPlayers ?? [
          room.players.left,
          room.players.right,
        ].filter((p): p is RoomPlayer => p !== undefined);
        // Play roomJoin chime when a new player joins the waiting room
        if (players.length > prevPlayerCountRef.current && room.status === "waiting") {
          getAudioManager().play("roomJoin");
        }
        prevPlayerCountRef.current = players.length;
        setRoomPlayers(players);
        setIsWaiting(room.status === "waiting");
      }),
      on("game:state", (state: ServerMessages["game:state"]) => {
        setGameState(state);
      }),
      on("game:countdown", ({ seconds }: ServerMessages["game:countdown"]) => {
        // First countdown tick confirms the start — the waiting phase is over
        if (startTimeoutRef.current) {
          clearTimeout(startTimeoutRef.current);
          startTimeoutRef.current = null;
        }
        setIsStarting(false);
        setIsWaiting(false);
        // Show position intro on first countdown tick (3)
        if (seconds === 3) setShowIntro(true);
        // Hide intro after first tick so canvas countdown is visible
        if (seconds <= 2) setShowIntro(false);
      }),
      on("game:over", (data: ServerMessages["game:over"]) => {
        setGameOver(data);
      }),
      on("game:matchSaved", (data: ServerMessages["game:matchSaved"]) => {
        setRatingChanges(data.ratings ?? null);
      }),
      on("game:spectatorCount", (data: ServerMessages["game:spectatorCount"]) => {
        setSpectatorCount(data.count);
      }),
      on("game:rematchStatus", (data: ServerMessages["game:rematchStatus"]) => {
        setRematchStatus(data);
      }),
      on("game:slotChanged", (data: ServerMessages["game:slotChanged"]) => {
        setMySide(data.side);
        setMySlot(data.slot);
      }),
      on("game:rematchStart", () => {
        // Reset client state for new match
        setGameOver(null);
        setRematchStatus(null);
        setRematchVoted(false);
        setRatingChanges(null);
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
    ];

    return () => unsubs.forEach((unsub) => unsub());
  }, [on, router, roomId]);

  // System errors get their own subscription: the handler needs the (unstable)
  // translator identity, which must not resubscribe the main game handlers.
  useEffect(() => {
    return on("system:error", (err: ServerMessages["system:error"]) => {
      if (err.code === "ROOM_NOT_FOUND") {
        toast.error(t("wsErrors.roomNotFound"));
        router.push("/lobby");
      } else if (err.code === "ROOM_FULL") {
        toast.error(t("wsErrors.roomFull"));
        router.push("/lobby");
      } else if (err.code === "NOT_CREATOR") {
        setIsStarting(false);
        toast.error(t("wsErrors.notCreator"));
      } else if (err.code === "CANNOT_START") {
        setIsStarting(false);
        toast.error(t("wsErrors.cannotStart"));
      }
    });
  }, [on, router, t]);

  // Achievement toasts live in their own subscription: tAchievements has an
  // unstable identity, and putting it in the main effect's deps would
  // resubscribe ALL game handlers mid-flow (missing e.g. game:joined).
  useEffect(() => {
    return on("achievement:unlocked", (data: ServerMessages["achievement:unlocked"]) => {
      for (const a of data.achievements) {
        toast(`${a.icon} ${tAchievements(`${a.id}.name`)}`, {
          description: tAchievements("unlockedToast"),
        });
      }
    });
  }, [on, tAchievements]);

  // ─── Callbacks ────────────────────────────────────────

  const handleLeave = useCallback(() => {
    send("game:leave", { roomId });
    router.push("/lobby");
  }, [send, roomId, router]);

  const handleForceStart = useCallback(() => {
    const sent = send("room:forceStart", { roomId });
    if (!sent) {
      toast.error(t("wsErrors.notConnected"));
      return;
    }
    setIsStarting(true);
    if (startTimeoutRef.current) clearTimeout(startTimeoutRef.current);
    startTimeoutRef.current = setTimeout(() => {
      startTimeoutRef.current = null;
      setIsStarting(false);
      toast.error(t("wsErrors.startTimeout"));
    }, 5000);
  }, [send, roomId, t]);

  useEffect(() => () => {
    if (startTimeoutRef.current) clearTimeout(startTimeoutRef.current);
  }, []);

  const handleChatSend = useCallback(
    (text: string) => {
      send("chat:send", { roomId, text });
    },
    [send, roomId],
  );

  const handleSwapSlot = useCallback(
    (targetSlot: PlayerSlot) => {
      send("game:swapSlot", { roomId, targetSlot });
    },
    [send, roomId],
  );

  const handleRematchVote = useCallback(
    (accept: boolean) => {
      setRematchVoted(true);
      send("game:rematchVote", { roomId, accept });
      getAudioManager().play("rematchVote");
    },
    [send, roomId],
  );

  const handlePaddleColorChange = useCallback(
    (color: string) => {
      setMyPaddleColor(color);
      safeStorage.set(PADDLE_COLOR_STORAGE_KEY, color);
      send("game:paddleColor", { roomId, color });
    },
    [send, roomId],
  );

  const handleEnableMotion = useCallback(async () => {
    const granted = await requestMotionPermission();
    if (granted) setMotionEnabled(true);
  }, []);

  // ─── Position Label ───────────────────────────────────

  const positionLabel = mySide
    ? gameMode === "2v2" && mySlot
      ? (() => {
          const isBack = mySlot === "leftBack" || mySlot === "rightBack";
          const posName = teamVariant === "split-zone"
            ? (isBack ? t("waitingRoom.top") : t("waitingRoom.bottom"))
            : (isBack ? t("waitingRoom.back") : t("waitingRoom.front"));
          const sideLabel = mySide === "left" ? t("waitingRoom.leftTeam") : t("waitingRoom.rightTeam");
          return `${posName} (${sideLabel})`;
        })()
      : mySide === "left" ? t("waitingRoom.leftTeam") : t("waitingRoom.rightTeam")
    : null;

  // ─── Polygon Mode Redirect ──────────────────────────────

  if (isPolygonMode) {
    return <PolygonClient roomId={roomId} />;
  }

  // ─── Render ────────────────────────────────────────────

  return (
    <div className={`mx-auto flex flex-col items-center gap-4 px-4 py-6 ${fieldSize === "wide" ? "max-w-6xl" : "max-w-5xl"}`}>
      <AudioControls />
      {/* Top Bar */}
      <div className="flex w-full items-center justify-between">
        <Button variant="ghost" size="sm" onClick={handleLeave}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("leave")}
        </Button>

        <div className="flex items-center gap-3">
          {spectatorCount > 0 && (
            <Badge variant="outline" className="gap-1">
              <Eye className="h-3 w-3" aria-hidden="true" />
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

      {/* Match Info Bar */}
      {mySide && !gameOver && (
        <div className={`flex w-full items-center justify-center gap-3 ${fieldSize === "wide" ? "max-w-5xl" : "max-w-3xl"}`}>
          {!isWaiting && (gameState.phase === "playing" || gameState.phase === "paused") && (
            <Badge variant="outline" className="font-mono tabular-nums">
              {t("firstTo", { limit: gameState.score.limit })}
            </Badge>
          )}
          <Badge variant="secondary" className="text-xs">
            {gameMode === "2v2" ? t("mode2v2") : t("mode1v1")}
          </Badge>
          {gameMode === "2v2" && teamVariant && (
            <Badge variant="secondary" className="text-xs">
              {teamVariant === "split-zone" ? t("splitZone") : t("fullRange")}
            </Badge>
          )}
          {fieldSize === "wide" && (
            <Badge variant="secondary" className="text-xs">{t("wide")}</Badge>
          )}
          {mapTheme !== "classic" && (
            <Badge variant="secondary" className="text-xs capitalize">
              {mapTheme}
            </Badge>
          )}
        </div>
      )}

      {/* Game Canvas */}
      <div ref={canvasRef} className={`relative w-full ${!isWaiting && !gameOver ? "cursor-none" : ""} ${fieldSize === "wide" ? "max-w-5xl" : "max-w-3xl"} ${isWaiting ? "min-h-[70vh] sm:min-h-0" : ""}`}>
        <GameErrorBoundary>
        <GameCanvas
          gameState={gameState}
          width={fieldSize === "wide" ? 1100 : 800}
          height={500}
          localPaddleY={localPaddleY}
          localPaddleSide={mySide}
          localPaddleSlot={mySlot}
          mapTheme={mapTheme}
          teamVariant={teamVariant}
          highlightSlot={showIntro ? (mySlot ?? mySide) : undefined}
          paddleColors={Object.fromEntries(
            roomPlayers
              .filter((p) => p.paddleColor)
              .map((p) => [p.slot, p.paddleColor!]),
          )}
          particlePool={particlePool}
        />
        </GameErrorBoundary>

        {/* Power-Up Effect Badges (HTML overlay, only in advanced mode) */}
        {advancedMode && gameState.activeEffects && (
          <PowerUpHud activeEffects={gameState.activeEffects} mySide={mySide} />
        )}

        {/* Position Intro Overlay (shown on first countdown tick) */}
        {showIntro && positionLabel && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="animate-pulse text-4xl font-bold text-primary drop-shadow-lg">
              {positionLabel}
            </span>
          </div>
        )}

        {/* Waiting Overlay */}
        {!mySide && (
          <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/60">
            <p className="text-lg text-muted-foreground">
              {t("waitingToJoin")}
            </p>
          </div>
        )}

        {/* Waiting Room with Player Roster */}
        {mySide && isWaiting && (
          <WaitingRoom
            roomPlayers={roomPlayers}
            gameMode={gameMode}
            teamVariant={teamVariant}
            myPlayerId={myPlayerId}
            mySide={mySide}
            mySlot={mySlot}
            myPaddleColor={myPaddleColor}
            positionLabel={positionLabel}
            roomCreatorId={roomCreatorId}
            roomId={roomId}
            roomName={roomName}
            scoreLimit={scoreLimit}
            mapTheme={mapTheme}
            advancedMode={advancedMode}
            isStarting={isStarting}
            onSwapSlot={handleSwapSlot}
            onForceStart={handleForceStart}
            onPaddleColorChange={handlePaddleColorChange}
            onLeave={handleLeave}
          />
        )}
      </div>

      {/* Rally Counter (during gameplay) */}
      {!gameOver && gameState.phase === "playing" && (
        <div className="flex w-full max-w-3xl justify-center">
          <Badge variant="outline" className="font-mono tabular-nums">
            {t("rally", { count: gameState.rallies })}
          </Badge>
        </div>
      )}

      {/* Game Over — Match Summary */}
      {gameOver && (
        <MatchSummary
          gameOver={gameOver}
          mySide={mySide}
          myRatingChange={ratingChanges?.find((r) => r.playerId === myPlayerId) ?? null}
          rematchStatus={rematchStatus}
          rematchVoted={rematchVoted}
          onRematchVote={handleRematchVote}
          onLeave={handleLeave}
        />
      )}

      {/* Bottom: Chat + Controls */}
      <div className="flex w-full max-w-3xl flex-col gap-2">
        {/* Motion Controls (mobile only) */}
        {isMotionAvailable() && mySide && !motionEnabled && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={handleEnableMotion} className="text-xs">
              {t("controls.enableMotion")}
            </Button>
          </div>
        )}
        {motionEnabled && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
            <span className="text-xs text-primary">{t("controls.motionActive")}</span>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground" htmlFor="motion-sensitivity">
                {t("controls.sensitivity")}
              </label>
              <input
                id="motion-sensitivity"
                type="range"
                min="0.5"
                max="2"
                step="0.1"
                value={motionSensitivity}
                onChange={(e) => setMotionSensitivity(Number(e.target.value))}
                className="w-20 accent-primary"
              />
            </div>
            <Button size="sm" variant="ghost" onClick={motionRecalibrate} className="h-auto py-1 text-xs">
              {t("controls.recalibrate")}
            </Button>
          </div>
        )}

        <div className="flex items-end justify-between">
          {!motionEnabled ? (
            <p className="hidden text-xs text-muted-foreground sm:block">
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">{t("controls.ws")}</kbd>,{" "}
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">{t("controls.arrows")}</kbd>,{" "}
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">{t("controls.mouse")}</kbd>{" "}
              &middot; <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono">{t("controls.sprint")}</kbd>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">{t("controls.sprintDoubleTap")}</p>
          )}
          {mySide && (
            <GameChat
              playerId={myPlayerId}
              onSend={handleChatSend}
              messages={chatMessages}
            />
          )}
        </div>
      </div>
    </div>
  );
}
