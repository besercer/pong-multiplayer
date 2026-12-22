import type { Metadata } from "next";
import { GameClient } from "./game-client";
import { SpectatorClient } from "./spectator-client";

export const metadata: Metadata = {
  title: "Game",
  robots: { index: false },
};

export default async function GamePage({
  params,
  searchParams,
}: {
  params: Promise<{ roomId: string }>;
  searchParams: Promise<{ spectate?: string }>;
}) {
  const { roomId } = await params;
  const { spectate } = await searchParams;
  const isSpectator = spectate === "true";

  if (isSpectator) {
    return <SpectatorClient roomId={roomId} />;
  }

  return <GameClient roomId={roomId} />;
}
