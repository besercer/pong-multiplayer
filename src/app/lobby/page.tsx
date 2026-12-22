import type { Metadata } from "next";
import { HexGridBackground } from "@/components/landing/hex-grid-background";
import { LobbyClient } from "./lobby-client";

export const metadata: Metadata = {
  title: "Lobby",
  description: "Browse open Pong rooms or create your own. Play 1v1, 2v2, or vs AI — jump in instantly.",
};

export default function LobbyPage() {
  return (
    <div className="arcade-bg min-h-[calc(100svh-4rem)]">
      <HexGridBackground />
      <section>
        <LobbyClient />
      </section>
    </div>
  );
}
