"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useWebSocket } from "@/hooks/use-websocket";
import type { ServerMessages } from "@/types/messages";

export function OnlineCounter() {
  const { on, status } = useWebSocket();
  const [count, setCount] = useState<number | null>(null);
  const t = useTranslations("online");

  useEffect(() => {
    const unsub = on("system:playerCount", (data: ServerMessages["system:playerCount"]) => {
      setCount(data.count);
    });
    return unsub;
  }, [on]);

  if (status !== "connected" || count === null) {
    return null;
  }

  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="relative flex h-2 w-2" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-neon-green opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-neon-green" />
      </span>
      {count} {count === 1 ? t("player") : t("players")} {t("online")}
    </span>
  );
}
