"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PolygonCanvas } from "@/components/game/polygon-canvas";
import { GameErrorBoundary } from "@/components/game/game-error-boundary";
import { GameChat, type ChatMessage } from "@/components/game/game-chat";
import { AudioControls } from "@/components/game/audio-controls";
import { useWebSocket } from "@/hooks/use-websocket";
import type {
  MapTheme,
  PolygonGameState,
  PolygonGeometry,
  PolygonRoomPlayer,
} from "@/types/game";
import type { ServerMessages } from "@/types/messages";
import { COUNTDOWN_SECONDS } from "@/server/game/polygon/constants";
import { usePolygonInput } from "./use-polygon-input";
import { deriveMySideIndex, isEliminated } from "./polygon-client-helpers";
import { isMotionAvailable, requestMotionPermission } from "./use-device-motion";
import { PolygonWaitingRoom } from "./polygon-waiting-room";
import { PolygonSummary } from "./polygon-summary";
import { DEFAULT_PADDLE_COLOR, PADDLE_COLOR_STORAGE_KEY } from "@/lib/constants";
import { safeStorage } from "@/lib/safe-storage";

// ─── Types ───────────────────────────────────────────────────

interface PolygonClientProps {
  roomId: string;
}

// ─── Initial State ──────────────────────────────────────────

const INITIAL_POLYGON_STATE: PolygonGameState = {
  phase: "countdown",
  tick: 0,
  ball: { x: 0.5, y: 0.5, vx: 0, vy: 0, speed: 0 },
  polygon: { sides: 6, vertices: [], center: { x: 0.5, y: 0.5 }, radius: 0.42 },
  players: [],
  eliminationOrder: [],
  eliminationThreshold: 3,
  countdown: COUNTDOWN_SECONDS,
  rallies: 0,
};

// ─── Component ──────────────────────────────────────────────

export function PolygonClient({ roomId }: PolygonClientProps) {
  const router = useRouter();
  const t = useTranslations("game");
  const tAchievements = useTranslations("achievements");
  const { status, send, on, latency } = useWebSocket();

  const [gameState, setGameState] = useState<PolygonGameState>(INITIAL_POLYGON_STATE);
  const [mySideIndex, setMySideIndex] = useState<number | null>(null);
  const [mapTheme, setMapTheme] = useState<MapTheme>("classic");
  const [gameOver, setGameOver] = useState<ServerMessages["game:polygonOver"] | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [myPlayerId, setMyPlayerId] = useState<string>("");
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [roomCreatorId, setRoomCreatorId] = useState<string>("");
  const [roomName, setRoomName] = useState<string>("");
  const [scoreLimit, setScoreLimit] = useState<number>(3);
  const [maxPlayers, setMaxPlayers] = useState<number>(6);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [isWaiting, setIsWaiting] = useState(true);
  const [polygonPlayers, setPolygonPlayers] = useState<PolygonRoomPlayer[]>([]);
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
  const [eliminationMsg, setEliminationMsg] = useState<string | null>(null);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [motionSensitivity, setMotionSensitivity] = useState(1.0);
  const [isStarting, setIsStarting] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const pendingQuickStartRef = useRef<number | null>(null);
  const startTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ─── Input ──────────────────────────────────────────────

  const tickRef = useRef(gameState.tick);
  useEffect(() => {
    tickRef.current = gameState.tick;
  }, [gameState.tick]);

  const sendGameInput = useMemo(() => {
    return (type: "game:input", payload: {
      direction: "up" | "down" | "none";
      tick: number;
      sprint: boolean;
      targetPos?: number;
    }) => {
      send(type, payload);
    };
  }, [send]);

  const polygon: PolygonGeometry | null = gameState.polygon.vertices.length > 0
    ? gameState.polygon
    : null;

  // Side indices shift when the polygon reshapes after an elimination —
  // always derive the current one from live state (#275)
  const liveSideIndex = deriveMySideIndex(gameState.players, myPlayerId, mySideIndex);
  const amEliminated = isEliminated(gameState.players, myPlayerId);

  const { localPaddlePos, motionRecalibrate } = usePolygonInput({
    send: sendGameInput,
    tickRef,
    mySideIndex: liveSideIndex,
    polygon,
    canvasRef,
    motionEnabled,
    motionSensitivity,
  });

  // ─── Join Room ──────────────────────────────────────────

  useEffect(() => {
    if (status !== "connected") return;
    send("game:join", { roomId });
  }, [status, send, roomId]);

  // Send paddle color after joining
  useEffect(() => {
    if (status !== "connected" || mySideIndex === null || myPaddleColor === DEFAULT_PADDLE_COLOR) return;
    send("game:paddleColor", { roomId, color: myPaddleColor });
  }, [status, send, roomId, mySideIndex, myPaddleColor]);

  // ─── Event Handlers ──────────────────────────────────────

  useEffect(() => {
    const unsubs = [
      on("system:connected", (data: ServerMessages["system:connected"]) => {
        setMyPlayerId(data.playerId);
      }),
      on("game:polygonJoined", (data: ServerMessages["game:polygonJoined"]) => {
        setMySideIndex(data.sideIndex);
        setMapTheme(data.room.mapTheme);
        setRoomCreatorId(data.room.creatorId);
        setRoomName(data.room.name);
        setScoreLimit(data.room.scoreLimit);
        const roomMaxPlayers = data.room.maxPlayers ?? 6;
        setMaxPlayers(roomMaxPlayers);
        setAdvancedMode(data.room.advancedMode ?? false);
        setIsWaiting(data.room.status === "waiting");
        setPolygonPlayers(data.room.polygonPlayers ?? []);

        // Quick-Start: signal auto-forceStart if flag is set in sessionStorage
        const quickStartRoomKey = `pong-quick-start-${roomId}`;
        if (
          typeof sessionStorage !== "undefined" &&
          sessionStorage.getItem(quickStartRoomKey) === "true" &&
          data.room.status === "waiting"
        ) {
          sessionStorage.removeItem(quickStartRoomKey);
          // Signal via ref — separate useEffect picks it up with correct deps
          pendingQuickStartRef.current = roomMaxPlayers;
        }
      }),
      on("game:roomUpdated", (room: ServerMessages["game:roomUpdated"]) => {
        setPolygonPlayers(room.polygonPlayers ?? []);
        setIsWaiting(room.status === "waiting");
      }),
      on("game:polygonState", (state: ServerMessages["game:polygonState"]) => {
        setGameState(state);
      }),
      on("game:countdown", () => {
        // First countdown tick confirms the start — the waiting phase is over
        if (startTimeoutRef.current) {
          clearTimeout(startTimeoutRef.current);
          startTimeoutRef.current = null;
        }
        setIsStarting(false);
        setIsWaiting(false);
      }),
      on("game:polygonElimination", (data: ServerMessages["game:polygonElimination"]) => {
        // Store the raw name — translated at render time so this effect
        // doesn't depend on the (unstable) translator identity
        setEliminationMsg(data.displayName);
        setTimeout(() => setEliminationMsg(null), 2000);
      }),
      on("game:polygonOver", (data: ServerMessages["game:polygonOver"]) => {
        setGameOver(data);
      }),
      on("game:spectatorCount", (data: ServerMessages["game:spectatorCount"]) => {
        setSpectatorCount(data.count);
      }),
      on("game:rematchStatus", (data: ServerMessages["game:rematchStatus"]) => {
        setRematchStatus(data);
      }),
      on("game:rematchStart", () => {
        setGameOver(null);
        setRematchStatus(null);
        setRematchVoted(false);
        setEliminationMsg(null);
      }),
      on("chat:message", (msg: ServerMessages["chat:message"]) => {
        setChatMessages((prev) => [...prev, {
          id: `${msg.timestamp}-${msg.senderId}`,
          senderId: msg.senderId,
          senderName: msg.senderName,
          text: msg.text,
          timestamp: msg.timestamp,
        }]);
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
  // resubscribe ALL game handlers mid-flow (missing e.g. game:polygonJoined).
  useEffect(() => {
    return on("achievement:unlocked", (data: ServerMessages["achievement:unlocked"]) => {
      for (const a of data.achievements) {
        toast(`${a.icon} ${tAchievements(`${a.id}.name`)}`, {
          description: tAchievements("unlockedToast"),
        });
      }
    });
  }, [on, tAchievements]);

  // ─── Handlers ──────────────────────────────────────────

  const handleLeave = useCallback(() => {
    send("game:leave", { roomId });
    router.push("/lobby");
  }, [send, roomId, router]);

  const handleEnableMotion = useCallback(async () => {
    const granted = await requestMotionPermission();
    if (granted) setMotionEnabled(true);
  }, []);

  const handleForceStart = useCallback((desiredPlayers: number) => {
    const sent = send("room:forceStart", { roomId, desiredPlayers });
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

  // Auto quick-start when room is ready and pendingQuickStartRef is set
  useEffect(() => {
    if (isWaiting && pendingQuickStartRef.current !== null) {
      const desiredPlayers = pendingQuickStartRef.current;
      pendingQuickStartRef.current = null;
      const timer = setTimeout(() => handleForceStart(desiredPlayers), 300);
      return () => clearTimeout(timer);
    }
  }, [isWaiting, handleForceStart]);

  const handlePaddleColorChange = useCallback(
    (color: string) => {
      setMyPaddleColor(color);
      safeStorage.set(PADDLE_COLOR_STORAGE_KEY, color);
      send("game:paddleColor", { roomId, color });
    },
    [send, roomId],
  );

  const handleRematchVote = useCallback(
    (accept: boolean) => {
      send("game:rematchVote", { roomId, accept });
      setRematchVoted(true);
    },
    [send, roomId],
  );

  // ─── Canvas Size ─────────────────────────────────────────

  const canvasSize = useMemo(() => {
    if (typeof window === "undefined") return 600;
    const isMobile = window.innerWidth < 640;
    const padding = isMobile ? 16 : 64;
    const topBarHeight = 56;
    const chatHeight = isMobile ? 0 : 120;
    const maxSize = Math.min(
      window.innerWidth - padding,
      window.innerHeight - topBarHeight - chatHeight - padding,
      900,
    );
    return Math.max(isMobile ? 280 : 400, maxSize);
  }, []);

  // ─── Render ────────────────────────────────────────────

  // While waiting, the room info renders as a content-sized card instead of
  // stretching an overlay across the (empty) square game canvas (#282)
  const showWaitingCard = mySideIndex !== null && isWaiting;
  const topWidthClass = showWaitingCard ? "max-w-2xl" : "";
  const topWidthStyle = showWaitingCard ? undefined : { maxWidth: canvasSize };

  return (
    <div className="flex flex-col items-center gap-4 p-4">
      {/* Top Bar */}
      <div className={`flex w-full items-center justify-between ${topWidthClass}`} style={topWidthStyle}>
        <Button variant="ghost" size="sm" onClick={handleLeave} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" />
          {t("backToLobby")}
        </Button>

        <div className="flex items-center gap-2">
          {spectatorCount > 0 && (
            <Badge variant="outline" className="gap-1">
              <Eye className="h-3 w-3" />
              {spectatorCount}
            </Badge>
          )}

          <Badge variant={status === "connected" ? "cyan" : "destructive"} className="gap-1">
            {status === "connected" ? (
              <>
                <Wifi className="h-3 w-3" />
                {latency !== null && `${latency}ms`}
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" />
                {t("disconnected")}
              </>
            )}
          </Badge>

          <AudioControls />
        </div>
      </div>

      {/* Waiting Room Card (pre-game) or Game Canvas */}
      {showWaitingCard ? (
        <div className="w-full max-w-2xl">
          <PolygonWaitingRoom
            polygonPlayers={polygonPlayers}
            maxPlayers={maxPlayers}
            myPlayerId={myPlayerId}
            mySideIndex={mySideIndex}
            myPaddleColor={myPaddleColor}
            roomCreatorId={roomCreatorId}
            roomId={roomId}
            roomName={roomName}
            scoreLimit={scoreLimit}
            mapTheme={mapTheme}
            advancedMode={advancedMode}
            isStarting={isStarting}
            onForceStart={handleForceStart}
            onPaddleColorChange={handlePaddleColorChange}
            onLeave={handleLeave}
          />
        </div>
      ) : (
        <div
          ref={canvasRef}
          className="relative"
          style={{ width: canvasSize, height: canvasSize }}
        >
          <GameErrorBoundary>
          <PolygonCanvas
            gameState={gameState}
            size={canvasSize}
            mySideIndex={liveSideIndex}
            localPaddlePos={localPaddlePos}
            mapTheme={mapTheme}
          />
          </GameErrorBoundary>

          {/* Elimination notification */}
          {eliminationMsg && (
            <div className="absolute left-1/2 top-4 -translate-x-1/2 animate-pulse rounded-lg bg-red-500/80 px-4 py-2 text-sm font-bold text-white backdrop-blur-sm">
              {t("polygon.playerEliminated", { name: eliminationMsg })}
            </div>
          )}

          {/* Own elimination: persistent spectator banner (#275) */}
          {amEliminated && !gameOver && (
            <div className="absolute inset-x-0 bottom-4 z-10 flex justify-center">
              <div className="flex items-center gap-3 rounded-lg border border-red-500/40 bg-black/70 px-4 py-2 backdrop-blur-sm">
                <span className="text-sm font-bold text-red-400">{t("polygon.youAreOut")}</span>
                <span className="hidden text-xs text-white/70 sm:inline">{t("polygon.spectatingHint")}</span>
                <Button size="sm" variant="outline" onClick={handleLeave} className="h-7 text-xs">
                  {t("backToLobby")}
                </Button>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {gameOver && (
            <PolygonSummary
              result={gameOver}
              myPlayerId={myPlayerId}
              rematchStatus={rematchStatus}
              rematchVoted={rematchVoted}
              onRematchVote={handleRematchVote}
              onLeave={handleLeave}
            />
          )}
        </div>
      )}

      {/* Motion Controls (mobile only) */}
      {mySideIndex !== null && isMotionAvailable() && !motionEnabled && (
        <div style={topWidthStyle} className={`w-full ${topWidthClass}`}>
          <Button size="sm" variant="outline" onClick={handleEnableMotion} className="text-xs">
            {t("controls.enableMotion")}
          </Button>
        </div>
      )}
      {motionEnabled && (
        <div style={topWidthStyle} className={`w-full ${topWidthClass}`}>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
            <span className="text-xs text-primary">{t("controls.motionActive")}</span>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground" htmlFor="polygon-motion-sensitivity">
                {t("controls.sensitivity")}
              </label>
              <input
                id="polygon-motion-sensitivity"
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
        </div>
      )}

      {/* Chat */}
      {mySideIndex !== null && (
        <div className={`w-full ${topWidthClass}`} style={topWidthStyle}>
          <GameChat
            messages={chatMessages}
            onSend={(text) => send("chat:send", { roomId, text })}
            playerId={myPlayerId}
          />
        </div>
      )}
    </div>
  );
}
