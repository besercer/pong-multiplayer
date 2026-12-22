// ─── Tournament Types (PONG-33) ──────────────────────────────
// Shared between the WS server (TournamentManager) and the client UI.

export type TournamentStatus = "open" | "running" | "finished" | "cancelled";

export type TournamentMatchStatus = "pending" | "ready" | "playing" | "done" | "walkover";

export interface TournamentParticipantDto {
  playerId: string;
  displayName: string;
  seed: number;
}

export interface TournamentMatchDto {
  round: number;
  slot: number;
  p1: string | null;
  p2: string | null;
  winnerId: string | null;
  status: string;
  roomId: string | null;
}

export interface TournamentDto {
  id: string;
  name: string;
  size: number;
  status: TournamentStatus;
  createdById: string;
  winnerName: string | null;
  participants: TournamentParticipantDto[];
  matches: TournamentMatchDto[];
}
