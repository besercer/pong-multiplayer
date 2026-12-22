import type { Metadata } from "next";
import { LeaderboardClient } from "./leaderboard-client";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "Global Pong Multiplayer rankings — see the top players by wins, win rate, and total matches.",
};

export const dynamic = "force-dynamic";

export default function LeaderboardPage() {
  return <LeaderboardClient />;
}
