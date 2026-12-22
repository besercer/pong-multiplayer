import type { WebSocket } from "ws";

/**
 * Extended WebSocket with player identity and connection metadata.
 * Used across all server modules.
 */
export interface ClientSocket extends WebSocket {
  playerId: string;
  userId: string | null; // Database user ID (null for anonymous)
  displayName: string;
  isAnonymous: boolean;
  isAlive: boolean;
  subscribedToLobby: boolean;
  messageTimestamps: number[];
  ip: string;
}
