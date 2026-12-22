"use client";

import { useWebSocket } from "@/hooks/use-websocket";
import { QuickMatchButton } from "@/components/lobby/quick-match-button";

/**
 * Client island that wraps QuickMatchButton for the Server Component landing page.
 * Opens its own WS connection exclusively for matchmaking.
 */
export function QuickMatchHero() {
  const { send, on, status } = useWebSocket();
  return <QuickMatchButton send={send} on={on} wsStatus={status} />;
}
