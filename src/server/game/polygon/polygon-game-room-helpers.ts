// ─── Polygon Game Room Helpers ───────────────────────────────
// Pure helper functions for the polygon game room.
// No class coupling — takes data, returns results.

import type {
  PolygonGameState,
  PolygonPlayerState,
  PolygonRoomPlayer,
  Room,
  ScoreLimit,
} from "../../../types/game";
import type { ServerMessages } from "../../../types/messages";
import type { ConnectedPolygonPlayer } from "./polygon-game-room-types";
import type { PolygonAiPlayer } from "./polygon-ai";
import { redistributePlayers } from "./geometry";

// ─── Side Allocation ────────────────────────────────────────

/** Find the next available side index for a new player */
export function getAvailableSideIndex(
  players: ReadonlyMap<string, ConnectedPolygonPlayer>,
  maxPlayers: number,
): number | null {
  const usedSides = new Set(Array.from(players.values()).map((p) => p.sideIndex));
  for (let i = 0; i < maxPlayers; i++) {
    if (!usedSides.has(i)) return i;
  }
  return null;
}

// ─── Finish Payloads ────────────────────────────────────────

export interface EliminationEntry {
  playerId: string;
  displayName: string;
}

export interface PolygonFinishData {
  payload: ServerMessages["game:polygonOver"];
  matchPlayers: Array<{
    playerId: string;
    userId: string | null;
    displayName: string;
    side: "left";
    score: number;
    isWinner: boolean;
  }>;
  durationMs: number;
}

/** Build the polygon game-over payload and match persistence data */
export function buildPolygonFinishData(
  matchId: string,
  winnerId: string,
  winnerName: string,
  eliminationOrder: EliminationEntry[],
  totalRallies: number,
  startedAt: Date | null,
  players: ReadonlyMap<string, ConnectedPolygonPlayer>,
): PolygonFinishData {
  const endedAt = new Date();
  const durationMs = startedAt ? endedAt.getTime() - startedAt.getTime() : 0;

  // Build placement order: winner is 1st, then reverse elimination order
  const placements: Array<{ playerId: string; displayName: string; placement: number }> = [];
  for (let i = 0; i < eliminationOrder.length; i++) {
    const elim = eliminationOrder[i];
    placements.push({
      playerId: elim.playerId,
      displayName: elim.displayName,
      placement: eliminationOrder.length + 1 - i,
    });
  }
  placements.push({ playerId: winnerId, displayName: winnerName, placement: 1 });
  placements.sort((a, b) => a.placement - b.placement);

  const payload: ServerMessages["game:polygonOver"] = {
    winnerId,
    winnerName,
    eliminationOrder: placements,
    duration: durationMs,
    matchId,
    totalRallies,
  };

  const matchPlayers = Array.from(players.values()).map((p) => ({
    playerId: p.id,
    userId: p.userId,
    displayName: p.displayName,
    side: "left" as const,
    score: 0,
    isWinner: p.id === winnerId,
  }));

  return { payload, matchPlayers, durationMs };
}

// ─── Reshape Logic ──────────────────────────────────────────

/** Apply side redistribution after elimination to game state, connected players, and AI */
export function applyRedistribution(
  activePlayers: PolygonPlayerState[],
  newSideCount: number,
  gameState: PolygonGameState,
  connectedPlayers: ReadonlyMap<string, ConnectedPolygonPlayer>,
  aiPlayers: ReadonlyMap<string, PolygonAiPlayer>,
): Map<string, number> {
  const playerSides = activePlayers.map((p) => ({
    playerId: p.playerId,
    sideIndex: p.sideIndex,
  }));
  const newAssignments = redistributePlayers(playerSides, newSideCount);

  // Update game state players
  for (const p of gameState.players) {
    if (p.eliminated) {
      p.sideIndex = -1;
      continue;
    }
    const newSide = newAssignments.get(p.playerId);
    if (newSide !== undefined) {
      p.sideIndex = newSide;
      p.paddlePos = 0.5;
    }
  }

  // Update connected players
  for (const player of connectedPlayers.values()) {
    const newSide = newAssignments.get(player.id);
    if (newSide !== undefined) {
      player.sideIndex = newSide;
    }
  }

  // Update AI players
  for (const [aiId, aiPlayer] of aiPlayers) {
    const newSide = newAssignments.get(aiId);
    if (newSide !== undefined) {
      aiPlayer.updateSideIndex(newSide);
    }
  }

  return newAssignments;
}

// ─── Room Serialization ─────────────────────────────────────

export interface PolygonRoomDataInput {
  id: string;
  name: string;
  creatorId: string;
  creatorName: string;
  scoreLimit: ScoreLimit;
  mapTheme: Room["mapTheme"];
  advancedMode: boolean;
  aiDifficulty?: Room["aiDifficulty"];
  status: Room["status"];
  createdAt: number;
  maxPlayers: number;
  players: ReadonlyMap<string, ConnectedPolygonPlayer>;
  spectatorCount: number;
}

/** Build a Room DTO for a polygon game room */
export function buildPolygonRoomDto(input: PolygonRoomDataInput): Room {
  const polygonPlayers: PolygonRoomPlayer[] = Array.from(input.players.values()).map((p) => ({
    id: p.id,
    displayName: p.displayName,
    sideIndex: p.sideIndex,
    isAnonymous: p.isAnonymous,
    paddleColor: p.paddleColor ?? undefined,
  }));

  return {
    id: input.id,
    name: input.name,
    creatorId: input.creatorId,
    creatorName: input.creatorName,
    scoreLimit: input.scoreLimit,
    fieldSize: "standard",
    gameMode: "polygon",
    aiDifficulty: input.aiDifficulty,
    mapTheme: input.mapTheme,
    advancedMode: input.advancedMode || undefined,
    status: input.status,
    players: { left: undefined, right: undefined },
    spectatorCount: input.spectatorCount,
    createdAt: input.createdAt,
    maxPlayers: input.maxPlayers,
    polygonPlayers,
  };
}
