"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useWebSocket } from "@/hooks/use-websocket";
import type { ServerMessages } from "@/types/messages";

/**
 * Live "players online" pill linking to the lobby. Shows real player count
 * from the WebSocket server; falls back to a plain lobby link while
 * disconnected — never invents numbers.
 */
export function LobbyLivePill() {
  const { on, status } = useWebSocket();
  const [count, setCount] = useState<number | null>(null);
  const t = useTranslations("landing.benefits");

  useEffect(() => {
    return on("system:playerCount", (data: ServerMessages["system:playerCount"]) => {
      setCount(data.count);
    });
  }, [on]);

  const isLive = status === "connected" && count !== null;

  return (
    <Link
      href="/lobby"
      className="flex items-center gap-2 self-start rounded-lg border border-primary/20 bg-arcade-black/60 px-3 py-2 text-xs text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:border-primary/40 hover:text-foreground"
    >
      {isLive && (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neon-green opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-neon-green" />
        </span>
      )}
      {isLive ? t("livePlayers", { count }) : t("openLobby")}
      <ArrowRight className="h-3 w-3" aria-hidden="true" />
    </Link>
  );
}
