"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

interface LeaveRoomButtonProps {
  onLeave: () => void;
}

export function LeaveRoomButton({ onLeave }: LeaveRoomButtonProps) {
  const t = useTranslations("game.waitingRoom");

  return (
    <Button variant="ghost" size="sm" onClick={onLeave} className="text-muted-foreground hover:text-destructive">
      <LogOut className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
      {t("leaveRoom")}
    </Button>
  );
}
