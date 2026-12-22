// ─── Polygon Game Room Types ─────────────────────────────────
// Shared types used by PolygonGameRoom and its extracted modules.

import type { InputDirection, Room } from "../../../types/game";

export interface ConnectedPolygonPlayer {
  id: string;
  userId: string | null;
  displayName: string;
  sideIndex: number;
  isAnonymous: boolean;
  paddleColor: string | null;
  input: InputDirection;
  sprint: boolean;
  targetPos: number | null;
  send: (event: string, payload: unknown) => void;
}

export interface PolygonSpectator {
  id: string;
  displayName: string;
  send: (event: string, payload: unknown) => void;
}

export type PolygonGameRoomEvent =
  | { type: "started"; roomId: string }
  | { type: "finished"; roomId: string }
  | { type: "restarted"; roomId: string }
  | { type: "updated"; room: Room }
  | { type: "deleted"; roomId: string };

export type PolygonEventCallback = (event: PolygonGameRoomEvent) => void;
