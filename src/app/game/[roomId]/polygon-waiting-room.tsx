"use client";

import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PaddleColorPicker } from "@/components/game/paddle-color-picker";
import { ShareRoomLink } from "@/components/game/share-room-link";
import { LeaveRoomButton } from "@/components/game/leave-room-button";
import type { MapTheme, PolygonRoomPlayer } from "@/types/game";
import { DEFAULT_PADDLE_COLOR } from "@/lib/constants";

// ─── Types ───────────────────────────────────────────────────

interface PolygonWaitingRoomProps {
  polygonPlayers: PolygonRoomPlayer[];
  maxPlayers: number;
  myPlayerId: string;
  mySideIndex: number;
  myPaddleColor: string;
  roomCreatorId: string;
  roomId: string;
  roomName: string;
  scoreLimit: number;
  mapTheme: MapTheme;
  advancedMode: boolean;
  isStarting: boolean;
  onForceStart: (desiredPlayers: number) => void;
  onPaddleColorChange: (color: string) => void;
  onLeave: () => void;
}

// ─── Polygon Preview ─────────────────────────────────────────

function PolygonPreview({
  polygonPlayers,
  maxPlayers,
  myPlayerId,
}: {
  polygonPlayers: PolygonRoomPlayer[];
  maxPlayers: number;
  myPlayerId: string;
}) {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.37;

  // Generate polygon vertices
  const vertices: { x: number; y: number }[] = [];
  for (let i = 0; i < maxPlayers; i++) {
    const angle = (2 * Math.PI * i) / maxPlayers - Math.PI / 2;
    vertices.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }

  // Build polygon path
  const polygonPath = vertices.map((v, i) => `${i === 0 ? "M" : "L"}${v.x},${v.y}`).join(" ") + " Z";

  const labelOffset = size * 0.11;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="w-[min(240px,65vw)] opacity-90"
      style={{ height: "auto" }}
      role="img"
      aria-label={`Polygon preview with ${maxPlayers} sides`}
    >
      {/* Polygon outline */}
      <path d={polygonPath} fill="none" stroke="currentColor" strokeWidth="1.5" className="text-border" />

      {/* Side labels */}
      {vertices.map((v, i) => {
        const nextV = vertices[(i + 1) % maxPlayers];
        const midX = (v.x + nextV.x) / 2;
        const midY = (v.y + nextV.y) / 2;
        // Push label outward from center
        const dx = midX - cx;
        const dy = midY - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const labelX = midX + (dx / dist) * labelOffset;
        const labelY = midY + (dy / dist) * labelOffset;

        const player = polygonPlayers.find((p) => p.sideIndex === i);
        const isMe = player?.id === myPlayerId;
        const paddleColor = player?.paddleColor ?? "#555";

        // Draw paddle on edge
        const edgeMidX = (v.x + nextV.x) / 2;
        const edgeMidY = (v.y + nextV.y) / 2;
        const edgeDx = nextV.x - v.x;
        const edgeDy = nextV.y - v.y;
        const edgeLen = Math.sqrt(edgeDx * edgeDx + edgeDy * edgeDy);
        const paddleLen = edgeLen * 0.25;
        const px1 = edgeMidX - (edgeDx / edgeLen) * paddleLen / 2;
        const py1 = edgeMidY - (edgeDy / edgeLen) * paddleLen / 2;
        const px2 = edgeMidX + (edgeDx / edgeLen) * paddleLen / 2;
        const py2 = edgeMidY + (edgeDy / edgeLen) * paddleLen / 2;

        const fontSize = Math.max(8, size * 0.05);

        return (
          <g key={i}>
            {/* Paddle */}
            {player && (
              <line
                x1={px1} y1={py1} x2={px2} y2={py2}
                stroke={paddleColor}
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}
            {/* Glow on own paddle */}
            {player && isMe && (
              <line
                x1={px1} y1={py1} x2={px2} y2={py2}
                stroke={paddleColor}
                strokeWidth="6"
                strokeLinecap="round"
                opacity="0.3"
              />
            )}
            {/* Player name */}
            <text
              x={labelX}
              y={labelY}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={fontSize}
              className={isMe ? "fill-primary font-bold" : player ? "fill-foreground" : "fill-muted-foreground/40"}
            >
              {player
                ? (player.displayName.length > 8 ? player.displayName.slice(0, 7) + "…" : player.displayName)
                : `P${i + 1}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── Component ───────────────────────────────────────────────

export function PolygonWaitingRoom({
  polygonPlayers,
  maxPlayers,
  myPlayerId,
  myPaddleColor,
  roomCreatorId,
  roomId,
  roomName,
  scoreLimit,
  mapTheme,
  advancedMode,
  isStarting,
  onForceStart,
  onPaddleColorChange,
  onLeave,
}: PolygonWaitingRoomProps) {
  const t = useTranslations("game.waitingRoom");
  const tLobby = useTranslations("lobby");
  const tPoly = useTranslations("game.polygon");
  const themeLabel = mapTheme === "table-tennis" ? "Table Tennis" : mapTheme;
  const isCreator = myPlayerId === roomCreatorId;
  const playerCount = polygonPlayers.length;
  const botCount = Math.max(0, maxPlayers - playerCount);
  const needsBots = botCount > 0;

  return (
    <div className="w-full rounded-xl border border-primary/20 bg-arcade-dark shadow-neon-sm">
      <div className="flex flex-col items-center gap-4 p-4 sm:p-6">
        {/* Room Info Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="font-[family-name:var(--font-pixel)] text-xs tracking-wider text-foreground">
            {roomName || tLobby("untitledRoom")}
          </span>
          <Badge variant="cyan" className="text-[10px]">
            {tPoly("mode")}
          </Badge>
          <Badge variant="outline" className="text-[10px]">
            {tPoly("eliminationThreshold", { count: scoreLimit })}
          </Badge>
          <Badge variant="outline" className="text-[10px] capitalize">{themeLabel}</Badge>
          {advancedMode && (
            <Badge variant="yellow" className="text-[10px]">{tLobby("powerUps")}</Badge>
          )}
        </div>

        {/* Main content: two-column on wider canvases, single-column on small */}
        <div className="flex w-full flex-col items-center gap-6 sm:flex-row sm:items-start sm:justify-center sm:gap-8">

          {/* Left: Polygon Preview */}
          <div className="flex flex-shrink-0 flex-col items-center gap-2">
            <PolygonPreview
              polygonPlayers={polygonPlayers}
              maxPlayers={maxPlayers}
              myPlayerId={myPlayerId}
            />
            {/* Player Count */}
            <p className="text-sm text-muted-foreground">
              {tPoly("playerCount", { current: playerCount, max: maxPlayers })}
            </p>
          </div>

          {/* Right: Controls */}
          <div className="flex flex-col items-center gap-4 sm:items-start">
            {/* Player List */}
            <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
              {polygonPlayers.map((player) => {
                const isMe = player.id === myPlayerId;
                const color = player.paddleColor ?? DEFAULT_PADDLE_COLOR;
                return (
                  <div
                    key={player.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                      isMe ? "border-primary/40 bg-primary/5" : "border-border bg-card/50"
                    }`}
                  >
                    <div
                      className="h-6 w-1.5 rounded-full"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className={`text-xs font-medium ${isMe ? "text-primary" : "text-foreground"}`}>
                      {player.displayName}
                    </span>
                    {isMe && (
                      <span className="text-[9px] uppercase tracking-wider text-primary">you</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Paddle Color Picker */}
            <PaddleColorPicker
              selectedColor={myPaddleColor}
              onSelect={onPaddleColorChange}
              size="sm"
              className="sm:items-start"
            />

            {/* Share Link */}
            <ShareRoomLink roomId={roomId} />

            {/* Action Section */}
            <div className="flex flex-col items-center gap-3 sm:items-start">
              {isCreator ? (
                <>
                  {needsBots && (
                    <p className="text-xs text-muted-foreground">
                      {playerCount} 👤 + {botCount} 🤖 {tPoly("botsWillFill")}
                    </p>
                  )}
                  <Button onClick={() => onForceStart(maxPlayers)} disabled={isStarting}>
                    {isStarting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        {t("starting")}
                      </>
                    ) : needsBots ? (
                      tPoly("startWithBots", { botCount })
                    ) : (
                      t("startGame")
                    )}
                  </Button>
                </>
              ) : (
                <p className="animate-pulse text-sm text-muted-foreground">
                  {t("waitingForHost")}
                </p>
              )}
            </div>

            {/* Leave Button */}
            <LeaveRoomButton onLeave={onLeave} />
          </div>
        </div>
      </div>
    </div>
  );
}
