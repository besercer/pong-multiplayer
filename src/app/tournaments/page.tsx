import type { Metadata } from "next";
import { TournamentsClient } from "./tournaments-client";

export const metadata: Metadata = {
  title: "Tournaments",
  description: "Create or join single-elimination Pong tournaments for 4 or 8 players.",
};

export default function TournamentsPage() {
  return <TournamentsClient />;
}
