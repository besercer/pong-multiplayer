"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { Gamepad2, Hexagon, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AiDifficulty, FieldSize, GameMode, MapTheme, ScoreLimit, TeamVariant } from "@/types/game";
import { THEME_PREVIEWS } from "@/lib/theme-previews";

// ─── Types ───────────────────────────────────────────────────

interface CreateRoomPanelProps {
  onCreateRoom: (options: {
    name: string;
    scoreLimit: ScoreLimit;
    fieldSize: FieldSize;
    gameMode: GameMode;
    aiDifficulty: AiDifficulty;
    teamVariant?: TeamVariant;
    mapTheme: MapTheme;
    advancedMode: boolean;
    maxPlayers?: number;
  }) => void;
  onClose: () => void;
  isCreating?: boolean;
  error?: string | null;
}

const SCORE_LIMITS: ScoreLimit[] = [5, 7, 11, 21];
const POLYGON_ELIMINATION_LIMITS: ScoreLimit[] = [1, 3, 5];

const MODE_OPTIONS: { value: GameMode; labelKey: string; icon: typeof Gamepad2 }[] = [
  { value: "1v1", labelKey: "mode1v1", icon: Gamepad2 },
  { value: "2v2", labelKey: "mode2v2", icon: Users },
  { value: "polygon", labelKey: "modePolygon", icon: Hexagon },
];

// ─── Component ───────────────────────────────────────────────

export function CreateRoomPanel({ onCreateRoom, onClose, isCreating = false, error = null }: CreateRoomPanelProps) {
  const [name, setName] = useState("");
  const [scoreLimit, setScoreLimit] = useState<ScoreLimit>(7);
  const [fieldSize, setFieldSize] = useState<FieldSize>("standard");
  const [gameMode, setGameMode] = useState<GameMode>("1v1");
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>("medium");
  const [teamVariant, setTeamVariant] = useState<TeamVariant>("full-range");
  const [mapTheme, setMapTheme] = useState<MapTheme>("classic");
  const [advancedMode, setAdvancedMode] = useState(false);
  const [maxPlayers, setMaxPlayers] = useState(6);
  const panelRef = useRef<HTMLDivElement>(null);
  const t = useTranslations("lobby.create");

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleModeChange(mode: GameMode) {
    setGameMode(mode);
    // Adjust score limit defaults per mode
    if (mode === "polygon") {
      if (!POLYGON_ELIMINATION_LIMITS.includes(scoreLimit)) {
        setScoreLimit(3);
      }
    } else {
      if (!SCORE_LIMITS.includes(scoreLimit)) {
        setScoreLimit(7);
      }
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onCreateRoom({
      name: name.trim(),
      scoreLimit,
      fieldSize,
      gameMode,
      aiDifficulty,
      teamVariant: gameMode === "2v2" ? teamVariant : undefined,
      mapTheme,
      advancedMode,
      maxPlayers: gameMode === "polygon" ? maxPlayers : undefined,
    });
  }

  return (
    <div
      ref={panelRef}
      className="absolute right-0 top-full z-50 mt-2 max-h-[80dvh] w-[min(420px,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-primary/20 bg-arcade-dark p-5 shadow-neon-sm"
    >
      <h2 className="mb-4 font-[family-name:var(--font-pixel)] text-sm tracking-wider">{t("heading")}</h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Room Name */}
        <div className="space-y-1.5">
          <Label htmlFor="room-name">{t("roomName")} <span className="font-normal text-muted-foreground">{t("roomNameOptional")}</span></Label>
          <Input
            id="room-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("roomNamePlaceholder")}
            maxLength={50}
            autoFocus
          />
        </div>

        {/* Game Mode */}
        <div className="space-y-1.5">
          <Label>{t("gameMode")}</Label>
          <div className="grid grid-cols-3 gap-2">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleModeChange(opt.value)}
                className={`flex items-center justify-center gap-2 rounded-lg border p-2.5 text-xs transition-all ${
                  gameMode === opt.value
                    ? "border-primary bg-primary/10 text-primary shadow-neon-sm"
                    : "border-border text-muted-foreground hover:border-primary/30"
                }`}
              >
                <opt.icon className="h-4 w-4" aria-hidden="true" />
                {t(opt.labelKey)}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("emptySlotAi")}
          </p>
        </div>

        {/* AI Difficulty — always visible, applies to all modes (empty slots = AI) */}
        <div className="space-y-1.5">
          <Label>{t("aiDifficulty")}</Label>
          <div className="flex gap-2">
            {(["easy", "medium", "hard"] as const).map((diff) => (
              <Button
                key={diff}
                type="button"
                variant={aiDifficulty === diff ? "primary" : "outline"}
                size="sm"
                onClick={() => setAiDifficulty(diff)}
              >
                {t(diff)}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("aiHint")}
          </p>
        </div>

        {/* Team Variant (animated expand for 2v2) */}
        <div
          className="grid transition-[grid-template-rows] duration-200 ease-out"
          style={{ gridTemplateRows: gameMode === "2v2" ? "1fr" : "0fr" }}
        >
          <div className="overflow-hidden">
            <div className="space-y-1.5 pb-4">
              <Label>{t("teamVariant")}</Label>
              <div className="flex gap-2">
                {(["full-range", "split-zone"] as const).map((variant) => (
                  <Button
                    key={variant}
                    type="button"
                    variant={teamVariant === variant ? "primary" : "outline"}
                    size="sm"
                    onClick={() => setTeamVariant(variant)}
                  >
                    {variant === "full-range" ? t("fullRange") : t("splitZone")}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {teamVariant === "full-range"
                  ? t("fullRangeDesc")
                  : t("splitZoneDesc")}
              </p>
            </div>
          </div>
        </div>

        {/* Polygon: Max Players (animated expand) */}
        <div
          className="grid transition-[grid-template-rows] duration-200 ease-out"
          style={{ gridTemplateRows: gameMode === "polygon" ? "1fr" : "0fr" }}
        >
          <div className="overflow-hidden">
            <div className="space-y-1.5 pb-4">
              <Label>{t("maxPlayers")}</Label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={3}
                  max={8}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-primary"
                />
                <span className="w-6 text-center font-mono text-sm font-bold text-primary">{maxPlayers}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("polygonPlayersHint")}
              </p>
            </div>
          </div>
        </div>

        {/* Map Theme with Arena Thumbnails */}
        <div className="space-y-1.5">
          <Label>{t("mapTheme")}</Label>
          <div className="grid grid-cols-3 gap-2">
            {THEME_PREVIEWS.map((theme) => (
              <button
                key={theme.value}
                type="button"
                onClick={() => setMapTheme(theme.value)}
                aria-pressed={mapTheme === theme.value}
                className={`relative aspect-[5/3] overflow-hidden rounded-lg border text-xs transition-all ${
                  mapTheme === theme.value
                    ? "border-primary shadow-neon-sm"
                    : "border-border opacity-75 hover:border-primary/30 hover:opacity-100"
                }`}
              >
                {/* Decorative: the button's visible text label names the theme */}
                <Image
                  src={`/themes/${theme.value}.png`}
                  alt=""
                  width={400}
                  height={240}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span
                  className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-1 pb-1 pt-4 text-center font-medium ${
                    mapTheme === theme.value ? "text-primary" : "text-white"
                  }`}
                >
                  {t(theme.labelKey)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Power-Ups Toggle */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="advanced-mode">{t("enablePowerUps")}</Label>
            <button
              id="advanced-mode"
              type="button"
              role="switch"
              aria-checked={advancedMode}
              onClick={() => setAdvancedMode(!advancedMode)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                advancedMode ? "bg-primary" : "bg-muted"
              }`}
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                  advancedMode ? "translate-x-5" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Score Limit / Elimination Threshold */}
        <div className="space-y-1.5">
          <Label>{gameMode === "polygon" ? t("eliminationThreshold") : t("scoreLimit")}</Label>
          <div className="flex gap-2">
            {(gameMode === "polygon" ? POLYGON_ELIMINATION_LIMITS : SCORE_LIMITS).map((limit) => (
              <Button
                key={limit}
                type="button"
                variant={scoreLimit === limit ? "primary" : "outline"}
                size="sm"
                onClick={() => setScoreLimit(limit)}
              >
                {limit}
              </Button>
            ))}
          </div>
          {gameMode === "polygon" && (
            <p className="text-xs text-muted-foreground">
              {t("eliminationThresholdHint")}
            </p>
          )}
        </div>

        {/* Field Size (hidden for polygon — always square) */}
        {gameMode !== "polygon" && (
          <div className="space-y-1.5">
            <Label>{t("fieldSize")}</Label>
            <div className="flex gap-2">
              {(["standard", "wide"] as const).map((size) => (
                <Button
                  key={size}
                  type="button"
                  variant={fieldSize === size ? "primary" : "outline"}
                  size="sm"
                  onClick={() => setFieldSize(size)}
                >
                  {size === "standard" ? t("standard") : t("wide")}
                </Button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="text-sm text-destructive">{error}</p>
        )}

        <Button type="submit" className="w-full" disabled={isCreating}>
          {isCreating ? t("creating") : t("createButton")}
        </Button>
      </form>
    </div>
  );
}
