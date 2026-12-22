import type { Metadata } from "next";
import { BracketClient } from "./bracket-client";

export const metadata: Metadata = {
  title: "Tournament Bracket",
  description: "Live single-elimination bracket — follow every round to the champion.",
};

export default async function TournamentBracketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BracketClient tournamentId={id} />;
}
