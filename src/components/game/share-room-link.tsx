"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

interface ShareRoomLinkProps {
  roomId: string;
}

export function ShareRoomLink({ roomId }: ShareRoomLinkProps) {
  const t = useTranslations("game.waitingRoom");
  const [copied, setCopied] = useState(false);

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/game/${roomId}` : "";

  function handleCopyLink() {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <Button variant="outline" size="sm" onClick={handleCopyLink} className="gap-1.5">
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-neon-green" aria-hidden="true" />
          {t("copied")}
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {t("copyRoomLink")}
        </>
      )}
    </Button>
  );
}
