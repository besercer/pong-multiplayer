"use client";

import { Bot } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PaddleColorPicker } from "@/components/game/paddle-color-picker";
import { ShareRoomLink } from "@/components/game/share-room-link";
import { LeaveRoomButton } from "@/components/game/leave-room-button";
import type { GameMode, MapTheme, PlayerSlot, RoomPlayer, TeamVariant } from "@/types/game";
import { DEFAULT_PADDLE_COLOR } from "@/lib/constants";

// ─── Types ───────────────────────────────────────────────────

interface WaitingRoomProps {
  roomPlayers: RoomPlayer[];
  gameMode: GameMode;
  teamVariant: TeamVariant | undefined;
  myPlayerId: string;
  mySide: "left" | "right";
  mySlot: PlayerSlot | null;
  myPaddleColor: string;
  positionLabel: string | null;
  roomCreatorId: string;
  roomId: string;
  roomName: string;
  scoreLimit: number;
  mapTheme: MapTheme;
  advancedMode: boolean;
  onSwapSlot: (targetSlot: PlayerSlot) => void;
  isStarting: boolean;
  onForceStart: () => void;
  onPaddleColorChange: (color: string) => void;
  onLeave: () => void;
}

// ─── Player Card ─────────────────────────────────────────────

function PlayerCard({
  player,
  label,
  isMe,
  paddleColor,
}: {
  player: RoomPlayer | undefined;
  label: string;
  isMe: boolean;
  paddleColor?: string;
}) {
  const color = player?.paddleColor ?? paddleColor ?? DEFAULT_PADDLE_COLOR;

  return (
    <div
      className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
        isMe ? "border-primary/40 bg-primary/5" : "border-border bg-card/50"
      }`}
    >
      {/* Paddle preview */}
      <div
        className="h-10 w-2 rounded-full"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        {player ? (
          <p className={`truncate text-sm font-medium ${isMe ? "text-primary" : "text-foreground"}`}>
            {player.displayName}
          </p>
        ) : (
          <p className="text-sm italic text-muted-foreground/40">waiting...</p>
        )}
      </div>
      {isMe && (
        <span className="text-[10px] uppercase tracking-wider text-primary">you</span>
      )}
    </div>
  );
}

// ─── 2v2 Field Preview ───────────────────────────────────────

const SLOTS_FULL_RANGE: { slot: PlayerSlot; labelKey: "back" | "front"; style: React.CSSProperties }[] = [
  { slot: "leftBack", labelKey: "back", style: { left: "8%", top: "50%", transform: "translateY(-50%)" } },
  { slot: "leftFront", labelKey: "front", style: { left: "30%", top: "50%", transform: "translateY(-50%)" } },
  { slot: "rightBack", labelKey: "back", style: { right: "8%", top: "50%", transform: "translateY(-50%)" } },
  { slot: "rightFront", labelKey: "front", style: { right: "30%", top: "50%", transform: "translateY(-50%)" } },
];

const SLOTS_SPLIT_ZONE: { slot: PlayerSlot; labelKey: "top" | "bottom"; style: React.CSSProperties }[] = [
  { slot: "leftBack", labelKey: "top", style: { left: "8%", top: "25%", transform: "translateY(-50%)" } },
  { slot: "leftFront", labelKey: "bottom", style: { left: "8%", top: "75%", transform: "translateY(-50%)" } },
  { slot: "rightBack", labelKey: "top", style: { right: "8%", top: "25%", transform: "translateY(-50%)" } },
  { slot: "rightFront", labelKey: "bottom", style: { right: "8%", top: "75%", transform: "translateY(-50%)" } },
];

function FieldPreview({
  roomPlayers,
  teamVariant,
  myPlayerId,
  mySlot,
  onSwapSlot,
}: {
  roomPlayers: RoomPlayer[];
  teamVariant: TeamVariant | undefined;
  myPlayerId: string;
  mySlot: PlayerSlot | null;
  onSwapSlot: (slot: PlayerSlot) => void;
}) {
  const t = useTranslations("game.waitingRoom");
  const slots = teamVariant === "split-zone" ? SLOTS_SPLIT_ZONE : SLOTS_FULL_RANGE;

  return (
    <div className="relative h-28 w-64 rounded-lg border border-border/50 bg-arcade-dark sm:h-32 sm:w-80">
      {/* Center line */}
      <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 border-l border-dashed border-border/40" />

      {/* Team labels */}
      <span className="absolute left-2 top-1 text-[8px] uppercase tracking-wider text-blue-400/60">L</span>
      <span className="absolute right-2 top-1 text-[8px] uppercase tracking-wider text-red-400/60">R</span>

      {/* Paddle positions */}
      {slots.map(({ slot, labelKey, style }) => {
        const player = roomPlayers.find((p) => p.slot === slot);
        const isMe = player?.id === myPlayerId;
        const canSwap = !player && mySlot !== slot;
        const paddleColor = player?.paddleColor ?? "#555";
        const label = t(labelKey);

        return (
          <div key={slot} className="absolute flex flex-col items-center gap-0.5" style={style}>
            {canSwap ? (
              <button
                type="button"
                onClick={() => onSwapSlot(slot)}
                className="flex h-8 w-2 items-center justify-center rounded-full border border-dashed border-primary/40 transition-colors hover:border-primary hover:bg-primary/10"
                aria-label={t("moveHere", { label })}
              />
            ) : (
              <div
                className={`h-8 w-2 rounded-full ${isMe ? "shadow-neon-sm" : ""}`}
                style={{ backgroundColor: paddleColor }}
                title={player?.displayName ?? ""}
              />
            )}
            <span className={`text-[7px] ${isMe ? "text-primary" : "text-muted-foreground/60"}`}>
              {player ? (player.displayName.length > 6 ? player.displayName.slice(0, 5) + "…" : player.displayName) : label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Component ───────────────────────────────────────────────

export function WaitingRoom({
  roomPlayers,
  gameMode,
  teamVariant,
  myPlayerId,
  mySlot,
  myPaddleColor,
  roomId,
  roomName,
  scoreLimit,
  mapTheme,
  advancedMode,
  roomCreatorId,
  isStarting,
  onSwapSlot,
  onForceStart,
  onPaddleColorChange,
  onLeave,
}: WaitingRoomProps) {
  const t = useTranslations("game.waitingRoom");
  const tLobby = useTranslations("lobby");
  const themeLabel = mapTheme === "table-tennis" ? "Table Tennis" : mapTheme;

  const leftPlayer = roomPlayers.find((p) => p.side === "left");
  const rightPlayer = roomPlayers.find((p) => p.side === "right");

  return (
    <div className="absolute inset-0 flex flex-col items-center gap-3 overflow-y-auto rounded-lg bg-black/80 px-4 py-4 backdrop-blur-sm sm:justify-center sm:gap-4 sm:px-0">
      {/* Room Info Bar */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        <span className="font-[family-name:var(--font-pixel)] text-[10px] tracking-wider text-foreground sm:text-xs">
          {roomName || tLobby("untitledRoom")}
        </span>
        <Badge variant="cyan" className="text-[10px]">
          {gameMode === "2v2" ? "2v2" : "1v1"}
        </Badge>
        <Badge variant="outline" className="text-[10px]">{tLobby("firstTo", { limit: scoreLimit })}</Badge>
        <Badge variant="outline" className="text-[10px] capitalize">{themeLabel}</Badge>
        {advancedMode && (
          <Badge variant="yellow" className="text-[10px]">{tLobby("powerUps")}</Badge>
        )}
      </div>

      {/* Action Section — START BUTTON FIRST on mobile for visibility */}
      <div className="flex flex-col items-center gap-2 sm:hidden">
        {myPlayerId === roomCreatorId && (
          gameMode === "2v2" ? (
            <>
              <Button size="lg" onClick={onForceStart} disabled={isStarting} className="px-8 text-base">
                {isStarting ? t("starting") : t("startGame")}
              </Button>
              <p className="text-xs text-muted-foreground">{t("emptySlotAi")}</p>
            </>
          ) : roomPlayers.length < 2 ? (
            <>
              <Button size="lg" onClick={onForceStart} disabled={isStarting} className="px-8 text-base">
                {isStarting ? t("starting") : t("startWithAi")}
              </Button>
              <p className="animate-pulse text-xs text-muted-foreground">
                {t("waitingForOpponentAi")}
              </p>
            </>
          ) : null
        )}
        {gameMode !== "2v2" && myPlayerId !== roomCreatorId && roomPlayers.length < 2 && (
          <p className="animate-pulse text-sm text-muted-foreground">
            {t("waitingForOpponent")}
          </p>
        )}
        {gameMode === "2v2" && myPlayerId !== roomCreatorId && (
          <p className="animate-pulse text-sm text-muted-foreground">{t("waitingForHost")}</p>
        )}
      </div>

      {/* 2v2 Mini-Field Preview */}
      {gameMode === "2v2" && (
        <FieldPreview
          roomPlayers={roomPlayers}
          teamVariant={teamVariant}
          myPlayerId={myPlayerId}
          mySlot={mySlot}
          onSwapSlot={onSwapSlot}
        />
      )}

      {/* Player Cards */}
      {gameMode === "2v2" ? (
        <div className="flex gap-4">
          {/* Left Team */}
          <div className="min-w-[160px] space-y-2 rounded-lg border border-blue-500/30 bg-blue-950/40 p-3">
            <p className="text-center text-[10px] font-semibold uppercase tracking-wider text-blue-400">{t("leftTeam")}</p>
            {(["leftBack", "leftFront"] as const).map((slot) => {
              const player = roomPlayers.find((p) => p.slot === slot);
              const label = teamVariant === "split-zone"
                ? (slot === "leftBack" ? t("top") : t("bottom"))
                : (slot === "leftBack" ? t("back") : t("front"));
              const isMe = player?.id === myPlayerId;
              const canSwap = !player && mySlot !== slot;
              return canSwap ? (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onSwapSlot(slot)}
                  className="flex w-full items-center gap-2 rounded-lg border border-dashed border-primary/30 px-3 py-2.5 text-xs text-primary/60 transition-colors hover:border-primary hover:text-primary"
                >
                  <Bot className="h-3 w-3" aria-hidden="true" />
                  {t("moveHere", { label })}
                </button>
              ) : (
                <PlayerCard key={slot} player={player} label={label} isMe={isMe} paddleColor={myPaddleColor} />
              );
            })}
          </div>
          {/* VS */}
          <div className="flex items-center">
            <span className="font-[family-name:var(--font-pixel)] text-sm text-muted-foreground">{t("vs")}</span>
          </div>
          {/* Right Team */}
          <div className="min-w-[160px] space-y-2 rounded-lg border border-red-500/30 bg-red-950/40 p-3">
            <p className="text-center text-[10px] font-semibold uppercase tracking-wider text-red-400">{t("rightTeam")}</p>
            {(["rightBack", "rightFront"] as const).map((slot) => {
              const player = roomPlayers.find((p) => p.slot === slot);
              const label = teamVariant === "split-zone"
                ? (slot === "rightBack" ? t("top") : t("bottom"))
                : (slot === "rightBack" ? t("back") : t("front"));
              const isMe = player?.id === myPlayerId;
              const canSwap = !player && mySlot !== slot;
              return canSwap ? (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onSwapSlot(slot)}
                  className="flex w-full items-center gap-2 rounded-lg border border-dashed border-primary/30 px-3 py-2.5 text-xs text-primary/60 transition-colors hover:border-primary hover:text-primary"
                >
                  <Bot className="h-3 w-3" aria-hidden="true" />
                  {t("moveHere", { label })}
                </button>
              ) : (
                <PlayerCard key={slot} player={player} label={label} isMe={isMe} paddleColor={myPaddleColor} />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <PlayerCard player={leftPlayer} label={t("leftTeam")} isMe={leftPlayer?.id === myPlayerId} paddleColor={myPaddleColor} />
          <span className="font-[family-name:var(--font-pixel)] text-sm text-muted-foreground">{t("vs")}</span>
          <PlayerCard player={rightPlayer} label={t("rightTeam")} isMe={rightPlayer?.id === myPlayerId} paddleColor={myPaddleColor} />
        </div>
      )}

      {/* Paddle Color Picker */}
      <PaddleColorPicker selectedColor={myPaddleColor} onSelect={onPaddleColorChange} size="sm" />

      {/* Share Link */}
      <ShareRoomLink roomId={roomId} />

      {/* Action Section — desktop only (mobile version is above player cards) */}
      <div className="hidden flex-col items-center gap-2 sm:flex">
        {/* Force Start button (creator only, when room is not full) */}
        {myPlayerId === roomCreatorId && (
          gameMode === "2v2" ? (
            <>
              <Button onClick={onForceStart} disabled={isStarting}>
                {isStarting ? t("starting") : t("startGame")}
              </Button>
              <p className="text-xs text-muted-foreground">{t("emptySlotAi")}</p>
            </>
          ) : roomPlayers.length < 2 ? (
            <>
              <Button onClick={onForceStart} disabled={isStarting}>
                {isStarting ? t("starting") : t("startWithAi")}
              </Button>
              <p className="animate-pulse text-sm text-muted-foreground">
                {t("waitingForOpponentAi")}
              </p>
            </>
          ) : null
        )}

        {/* 1v1 non-creator waiting */}
        {gameMode !== "2v2" && myPlayerId !== roomCreatorId && roomPlayers.length < 2 && (
          <p className="animate-pulse text-sm text-muted-foreground">
            {t("waitingForOpponent")}
          </p>
        )}

        {/* 2v2 non-creator waiting */}
        {gameMode === "2v2" && myPlayerId !== roomCreatorId && (
          <p className="animate-pulse text-sm text-muted-foreground">{t("waitingForHost")}</p>
        )}
      </div>

      {/* Leave Button */}
      <LeaveRoomButton onLeave={onLeave} />
    </div>
  );
}
