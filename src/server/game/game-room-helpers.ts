// ─── Game Room Helpers ───────────────────────────────────────
// Pure helper functions for the rectangular pong game room.
// No class coupling — takes data, returns results.

import type {
  GameMode,
  GameState,
  PlayerSide,
  PlayerSlot,
  Room,
  RoomPlayer,
  ScoreLimit,
} from "../../types/game";
import type { ServerMessages } from "../../types/messages";
import type { ConnectedPlayer } from "./game-room-types";
import type { RoundStat } from "./game-room-tick";

// ─── Slot Allocation ────────────────────────────────────────

/** Find the next available slot for a player to join */
export function getAvailableSlot(
  gameMode: GameMode,
  players: ReadonlyMap<string, ConnectedPlayer>,
): PlayerSlot | null {
  const usedSlots = new Set(
    Array.from(players.values()).map((p) => p.slot),
  );

  if (gameMode === "2v2") {
    if (!usedSlots.has("leftBack")) return "leftBack";
    if (!usedSlots.has("rightBack")) return "rightBack";
    if (!usedSlots.has("leftFront")) return "leftFront";
    if (!usedSlots.has("rightFront")) return "rightFront";
    return null;
  }

  if (!usedSlots.has("left")) return "left";
  if (!usedSlots.has("right")) return "right";
  return null;
}

// ─── Player Lookups ─────────────────────────────────────────

export function findPlayerOnSide(
  players: ReadonlyMap<string, ConnectedPlayer>,
  side: PlayerSide,
): ConnectedPlayer | undefined {
  return Array.from(players.values()).find((p) => p.side === side);
}

export function findPlayerBySlot(
  players: ReadonlyMap<string, ConnectedPlayer>,
  slot: PlayerSlot,
): ConnectedPlayer | undefined {
  return Array.from(players.values()).find((p) => p.slot === slot);
}

// ─── DTO Mapping ────────────────────────────────────────────

export function toRoomPlayer(player: ConnectedPlayer): RoomPlayer {
  return {
    id: player.id,
    displayName: player.displayName,
    side: player.side,
    slot: player.slot,
    isAnonymous: player.isAnonymous,
    paddleColor: player.paddleColor ?? undefined,
  };
}

// ─── Finish Payloads ────────────────────────────────────────

export interface MatchPlayerEntry {
  playerId: string;
  userId: string | null;
  displayName: string;
  side: PlayerSide;
  score: number;
  isWinner: boolean;
}

export interface GameFinishData {
  payload: ServerMessages["game:over"];
  matchPlayers: MatchPlayerEntry[];
  totalRallies: number;
  durationMs: number;
}

/** Build the game-over payload and match persistence data */
export function buildGameFinishData(
  matchId: string,
  winner: PlayerSide,
  score: GameState["score"],
  roundStats: RoundStat[],
  startedAt: Date | null,
  players: ReadonlyMap<string, ConnectedPlayer>,
): GameFinishData {
  const endedAt = new Date();
  const totalRallies = roundStats.reduce((sum, r) => sum + r.rallies, 0);
  const durationMs = startedAt ? endedAt.getTime() - startedAt.getTime() : 0;

  const payload: ServerMessages["game:over"] = {
    winner,
    finalScore: { left: score.left, right: score.right },
    duration: durationMs,
    matchId,
    rounds: roundStats,
    totalRallies,
  };

  const matchPlayers: MatchPlayerEntry[] = Array.from(players.values()).map((p) => ({
    playerId: p.id,
    userId: p.userId,
    displayName: p.displayName,
    side: p.side,
    score: score[p.side],
    isWinner: p.side === winner,
  }));

  return { payload, matchPlayers, totalRallies, durationMs };
}

// ─── Room Serialization ─────────────────────────────────────

export interface RoomDataInput {
  id: string;
  name: string;
  creatorId: string;
  creatorName: string;
  scoreLimit: ScoreLimit;
  fieldSize: Room["fieldSize"];
  gameMode: GameMode;
  aiDifficulty?: Room["aiDifficulty"];
  teamVariant?: Room["teamVariant"];
  mapTheme: Room["mapTheme"];
  advancedMode: boolean;
  status: Room["status"];
  createdAt: number;
  players: ReadonlyMap<string, ConnectedPlayer>;
  spectatorCount: number;
}

/** Build a Room DTO from room data */
export function buildRoomDto(input: RoomDataInput): Room {
  const left = findPlayerOnSide(input.players, "left");
  const right = findPlayerOnSide(input.players, "right");

  const room: Room = {
    id: input.id,
    name: input.name,
    creatorId: input.creatorId,
    creatorName: input.creatorName,
    scoreLimit: input.scoreLimit,
    fieldSize: input.fieldSize,
    gameMode: input.gameMode,
    aiDifficulty: input.aiDifficulty,
    teamVariant: input.teamVariant,
    mapTheme: input.mapTheme,
    advancedMode: input.advancedMode || undefined,
    status: input.status,
    players: {
      left: left ? toRoomPlayer(left) : undefined,
      right: right ? toRoomPlayer(right) : undefined,
    },
    spectatorCount: input.spectatorCount,
    createdAt: input.createdAt,
  };

  if (input.gameMode === "2v2") {
    room.teamPlayers = Array.from(input.players.values()).map((p) => toRoomPlayer(p));
  }

  return room;
}
