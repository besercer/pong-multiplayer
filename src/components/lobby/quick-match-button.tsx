"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, Gamepad2, Hexagon, Loader2, Users, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { ServerMessageType, ServerMessages } from "@/types/messages";

// ─── Types ────────────────────────────────────────────────────

type MatchmakingMode = "1v1" | "ai" | "2v2" | "polygon";

const MODES: MatchmakingMode[] = ["1v1", "ai", "2v2", "polygon"];

const MODE_ICONS: Record<MatchmakingMode, typeof Gamepad2> = {
  "1v1": Gamepad2,
  ai: Bot,
  "2v2": Users,
  polygon: Hexagon,
};

const AI_HINT_AFTER_SECONDS = 10;

// ─── Props ────────────────────────────────────────────────────

export interface QuickMatchButtonProps {
  send: (type: string, payload: unknown) => boolean;
  on: <T extends ServerMessageType>(
    type: T,
    handler: (payload: ServerMessages[T]) => void,
  ) => () => void;
  wsStatus: "connecting" | "connected" | "disconnected" | "failed";
  /** Compact layout for embedding in lobby header */
  compact?: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ─── Component ────────────────────────────────────────────────

export function QuickMatchButton({ send, on, wsStatus, compact = false }: QuickMatchButtonProps) {
  const router = useRouter();
  const t = useTranslations("quickMatch");
  const [showModes, setShowModes] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isConnected = wsStatus === "connected";

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    };
  }, []);

  // Listen for matchmaking server responses — subscribed always so we never
  // miss a fast response (AI mode responds before isSearching re-render fires)
  useEffect(() => {
    const unsubs = [
      on("matchmaking:matched", ({ roomId }: ServerMessages["matchmaking:matched"]) => {
        if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
        router.push(`/game/${roomId}`);
      }),
      on("matchmaking:aiStart", ({ roomId }: ServerMessages["matchmaking:aiStart"]) => {
        if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
        router.push(`/game/${roomId}`);
      }),
    ];

    return () => unsubs.forEach((u) => u());
  }, [on, router]);

  const startSearch = useCallback(
    (mode: MatchmakingMode) => {
      const sent = send("matchmaking:quickMatch", { gameMode: mode });
      if (!sent) return;
      setIsSearching(true);
      setElapsed(0);
      setShowModes(false);
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = setInterval(() => {
        setElapsed((prev) => prev + 1);
      }, 1000);
    },
    [send],
  );

  const cancelSearch = useCallback(() => {
    send("matchmaking:cancel", {});
    setIsSearching(false);
    setElapsed(0);
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }, [send]);

  // Panel chrome for the searching/mode-picker states. The lobby (compact)
  // embeds this inside an already-styled bento card — no double chrome there.
  const panelClass = compact
    ? "flex w-full flex-col items-center gap-3 text-center"
    : "flex w-[min(92vw,24rem)] flex-col items-center gap-4 rounded-xl border border-primary/20 bg-arcade-dark p-5 text-center shadow-neon-sm";

  // ── Searching state ────────────────────────────────────────

  if (isSearching) {
    return (
      <div className={panelClass}>
        <div className="flex items-center gap-2 text-base font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          {t("searching")}
        </div>
        <p className="text-sm tabular-nums text-muted-foreground">{formatElapsed(elapsed)}</p>
        {elapsed >= AI_HINT_AFTER_SECONDS && (
          <p className="text-xs text-muted-foreground">{t("aiSoonHint")}</p>
        )}
        <Button variant="outline" size="sm" onClick={cancelSearch}>
          {t("cancel")}
        </Button>
      </div>
    );
  }

  // ── Mode picker ────────────────────────────────────────────

  if (showModes) {
    return (
      <div className={panelClass}>
        <p className="font-[family-name:var(--font-pixel)] text-[10px] tracking-[0.25em] text-primary">
          {t("chooseMode")}
        </p>
        <div className="grid w-full grid-cols-2 gap-2">
          {MODES.map((mode) => {
            const Icon = MODE_ICONS[mode];
            return (
              <Button
                key={mode}
                variant="outline"
                disabled={!isConnected}
                onClick={() => startSearch(mode)}
                data-testid={`quick-match-mode-${mode}`}
                className="h-auto min-h-[44px] flex-col gap-1.5 py-3"
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {t(`mode.${mode}`)}
              </Button>
            );
          })}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setShowModes(false)}>
          {t("cancel")}
        </Button>
      </div>
    );
  }

  // ── Default: Play Now button ───────────────────────────────

  // When WebSocket is connected: open mode picker for Quick Match
  // When not connected: navigate to lobby as fallback (never disable the CTA)
  const cta = isConnected ? (
    <Button
      size={compact ? "md" : "lg"}
      variant="primary"
      onClick={() => setShowModes(true)}
      data-testid="quick-match-button"
      className={compact ? "" : "px-8 text-base"}
    >
      <Zap className="mr-2 h-4 w-4" aria-hidden="true" />
      {t("playNow")}
    </Button>
  ) : (
    <Button
      size={compact ? "md" : "lg"}
      variant="primary"
      asChild
      data-testid="quick-match-button"
      className={compact ? "" : "px-8 text-base"}
    >
      <Link href="/lobby">
        <Zap className="mr-2 h-4 w-4" aria-hidden="true" />
        {t("playNow")}
      </Link>
    </Button>
  );

  if (compact) return cta;

  // Glow pulse only around the closed CTA — the open panel carries its own chrome
  return (
    <div className="animate-[glow-pulse_2.4s_ease-in-out_infinite] rounded-lg motion-reduce:animate-none">
      {cta}
    </div>
  );
}
