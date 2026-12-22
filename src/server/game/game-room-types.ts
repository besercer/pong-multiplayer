// ─── Game Room Types ─────────────────────────────────────────
// Shared types used by GameRoom and its extracted modules.

import type { AiDifficulty, InputDirection, PlayerSide, PlayerSlot, Room } from "../../types/game";

/**
 * Difficulty used when the creator force-starts a room that has no explicit
 * AI difficulty. Quick-match rooms leave aiDifficulty unset so findOpenRoom
 * keeps them joinable — bot filling must not depend on it.
 */
export const DEFAULT_AI_DIFFICULTY: AiDifficulty = "medium";

/** Result of a force-start attempt. */
export type ForceStartResult =
  | { ok: true }
  | { ok: false; reason: "not_waiting" | "not_creator" | "no_players" };

export interface ConnectedPlayer {
  id: string;
  userId: string | null; // Database user ID (null for anonymous)
  displayName: string;
  side: PlayerSide;
  slot: PlayerSlot;
  isAnonymous: boolean;
  paddleColor: string | null;
  input: InputDirection;
  sprint: boolean;
  targetY: number | null; // Mouse control: direct Y position
  send: (event: string, payload: unknown) => void;
}

export interface Spectator {
  id: string;
  displayName: string;
  send: (event: string, payload: unknown) => void;
}

export type GameRoomEvent =
  | { type: "started"; roomId: string }
  // winnerPlayerId is unset when the game was abandoned (no winner)
  | { type: "finished"; roomId: string; winnerPlayerId?: string }
  | { type: "restarted"; roomId: string }
  | { type: "updated"; room: Room }
  | { type: "deleted"; roomId: string };

export type EventCallback = (event: GameRoomEvent) => void;
