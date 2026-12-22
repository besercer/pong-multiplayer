"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Film, Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { renderGameCanvas } from "@/components/game/game-canvas-renderer";
import { GAME_THEME_COLORS } from "@/lib/theme-colors";
import type { GameState, MapTheme } from "@/types/game";

// ─── Types ───────────────────────────────────────────────────

interface ReplayPayload {
  version: number;
  meta: {
    mapTheme: string;
    gameMode: string;
    scoreLimit: number;
    players: Array<{ side: string; displayName: string }>;
  };
  snapshots: GameState[];
}

const SNAPSHOT_HZ = 10;
const SPEEDS = [0.5, 1, 2] as const;
const CANVAS_W = 800;
const CANVAS_H = 500;

/** Linear interpolation between two snapshots for smooth 60fps playback. */
function interpolate(a: GameState, b: GameState, t: number): GameState {
  const lerp = (x: number, y: number) => x + (y - x) * t;
  return {
    ...b,
    ball: {
      ...b.ball,
      x: lerp(a.ball.x, b.ball.x),
      y: lerp(a.ball.y, b.ball.y),
    },
    paddles: {
      left: { ...b.paddles.left, y: lerp(a.paddles.left.y, b.paddles.left.y) },
      right: { ...b.paddles.right, y: lerp(a.paddles.right.y, b.paddles.right.y) },
    },
  };
}

// ─── Component ───────────────────────────────────────────────

export function ReplayClient({ matchId }: { matchId: string }) {
  const router = useRouter();
  const t = useTranslations("replay");

  const [replay, setReplay] = useState<ReplayPayload | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [positionIndex, setPositionIndex] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const positionRef = useRef(0); // fractional snapshot index
  const playingRef = useRef(false);
  const speedRef = useRef<number>(1);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/replays/${matchId}`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404) {
          setLoadState("missing");
          return;
        }
        if (!res.ok) {
          setLoadState("error");
          return;
        }
        const json = (await res.json()) as { data: ReplayPayload };
        if (cancelled) return;
        setReplay(json.data);
        setLoadState("ready");
      })
      .catch(() => {
        if (!cancelled) setLoadState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const snapshots = useMemo(() => replay?.snapshots ?? [], [replay]);
  const theme = (replay?.meta.mapTheme ?? "classic") as MapTheme;
  const colors = GAME_THEME_COLORS[theme] ?? GAME_THEME_COLORS.classic;
  const durationSeconds = Math.round(snapshots.length / SNAPSHOT_HZ);

  // Playback loop — rAF drives the fractional position and renders
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    if (snapshots.length === 0) return;
    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const deltaSeconds = (now - last) / 1000;
      last = now;

      if (playingRef.current) {
        positionRef.current += deltaSeconds * SNAPSHOT_HZ * speedRef.current;
        if (positionRef.current >= snapshots.length - 1) {
          positionRef.current = snapshots.length - 1;
          playingRef.current = false;
          setPlaying(false);
        }
        setPositionIndex(Math.floor(positionRef.current));
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) {
        const index = Math.floor(positionRef.current);
        const next = Math.min(index + 1, snapshots.length - 1);
        const fraction = positionRef.current - index;
        const state = interpolate(snapshots[index], snapshots[next], fraction);
        renderGameCanvas(ctx, state, CANVAS_W, CANVAS_H, colors, null, undefined, undefined, theme, true);
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [snapshots, colors, theme]);

  const handleScrub = useCallback((value: number) => {
    positionRef.current = value;
    setPositionIndex(Math.floor(value));
  }, []);

  const togglePlay = useCallback(() => {
    if (snapshots.length === 0) return;
    if (!playing && positionRef.current >= snapshots.length - 1) {
      positionRef.current = 0; // replay from the start
    }
    setPlaying((prev) => !prev);
  }, [playing, snapshots.length]);

  const leftName = replay?.meta.players.find((p) => p.side === "left")?.displayName ?? "—";
  const rightName = replay?.meta.players.find((p) => p.side === "right")?.displayName ?? "—";

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Button variant="ghost" size="sm" className="mb-4" onClick={() => router.push("/profile")}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("back")}
      </Button>

      {loadState === "loading" && (
        <p className="py-16 text-center text-muted-foreground">{t("loading")}</p>
      )}

      {(loadState === "missing" || loadState === "error") && (
        <div className="flex flex-col items-center gap-2 py-16">
          <Film className="h-10 w-10 text-muted-foreground/40" aria-hidden="true" />
          <p className="text-muted-foreground">
            {loadState === "missing" ? t("notFound") : t("loadError")}
          </p>
        </div>
      )}

      {loadState === "ready" && replay && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h1 className="text-primary">{t("title")}</h1>
            <Badge variant="cyan">{leftName} vs {rightName}</Badge>
            <Badge variant="outline" className="capitalize">{replay.meta.mapTheme}</Badge>
            <Badge variant="outline">{t("duration", { seconds: durationSeconds })}</Badge>
          </div>

          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="w-full rounded-lg border border-border"
            role="img"
            aria-label={t("canvasLabel", { left: leftName, right: rightName })}
          />

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button className="min-h-11" onClick={togglePlay} data-testid="replay-play-button">
              {playing ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
              {playing ? t("pause") : t("play")}
            </Button>

            <div className="flex gap-1 rounded-lg border border-border p-0.5" role="group" aria-label={t("speedLabel")}>
              {SPEEDS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSpeed(option)}
                  aria-pressed={speed === option}
                  className={`min-h-[44px] rounded-md px-3 text-sm font-medium transition-colors ${
                    speed === option
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {option}×
                </button>
              ))}
            </div>

            <label className="flex flex-1 items-center gap-2 text-xs text-muted-foreground">
              <span className="sr-only">{t("scrubLabel")}</span>
              <input
                type="range"
                min={0}
                max={Math.max(snapshots.length - 1, 0)}
                step={1}
                value={positionIndex}
                onChange={(e) => handleScrub(Number(e.target.value))}
                className="h-11 w-full accent-[var(--neon-cyan)]"
                aria-label={t("scrubLabel")}
              />
              <span className="shrink-0 font-mono tabular-nums">
                {Math.round(positionIndex / SNAPSHOT_HZ)}s / {durationSeconds}s
              </span>
            </label>
          </div>
        </>
      )}
    </div>
  );
}
