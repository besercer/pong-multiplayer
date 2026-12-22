import type { Metadata } from "next";
import { ReplayClient } from "./replay-client";

export const metadata: Metadata = {
  title: "Replay",
  description: "Watch a recorded Pong match — play, pause, and scrub through every rally.",
};

export default async function ReplayPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;
  return <ReplayClient matchId={matchId} />;
}
