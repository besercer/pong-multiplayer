import type { AiDifficulty, FieldSize, GameMode, GameState, InputDirection, MapTheme, PlayerSlot, PolygonGameState, Room, ScoreLimit, TeamVariant } from "./game";
import type { TournamentDto } from "./tournament";

// ─── Client → Server Messages ────────────────────────────────

export interface ClientMessages {
  // Lobby
  "lobby:subscribe": Record<string, never>;
  "lobby:unsubscribe": Record<string, never>;

  // Game
  "game:join": { roomId: string };
  "game:leave": { roomId: string };
  "game:spectate": { roomId: string };
  "game:spectate:leave": { roomId: string };
  "game:input": { direction: InputDirection; tick: number; sprint?: boolean; targetY?: number; targetPos?: number };

  // Chat
  "chat:send": { roomId: string; text: string };

  // Paddle customization
  "game:paddleColor": { roomId: string; color: string };

  // Rematch
  "game:rematchVote": { roomId: string; accept: boolean };

  // Team swap (2v2)
  "game:swapSlot": { roomId: string; targetSlot: PlayerSlot };

  // Tournaments (PONG-33)
  "tournament:create": { name?: string; size: number };
  "tournament:join": { tournamentId: string };
  "tournament:leave": { tournamentId: string };
  "tournament:start": { tournamentId: string };
  "tournament:list": Record<string, never>;
  "tournament:subscribe": Record<string, never>;
  "tournament:unsubscribe": Record<string, never>;

  // System
  "system:ping": { timestamp: number };

  // Room management (via WS for real-time)
  "room:create": {
    name: string;
    scoreLimit: ScoreLimit;
    fieldSize?: FieldSize;
    gameMode?: GameMode;
    aiDifficulty?: AiDifficulty;
    teamVariant?: TeamVariant;
    mapTheme?: MapTheme;
    advancedMode?: boolean;
    maxPlayers?: number; // polygon mode: 3-8
  };
  "room:forceStart": { roomId: string; desiredPlayers?: number };

  // Matchmaking
  "matchmaking:quickMatch": { gameMode: "1v1" | "ai" | "2v2" | "polygon" };
  "matchmaking:cancel": Record<string, never>;
}

// ─── Server → Client Messages ────────────────────────────────

export interface ServerMessages {
  // Lobby
  "lobby:room:created": Room;
  "lobby:room:updated": Room;
  "lobby:room:deleted": { roomId: string };
  "lobby:room:started": { roomId: string };

  // Game
  "game:state": GameState;
  "game:countdown": { seconds: number };
  "game:score": { left: number; right: number; scorer: "left" | "right" };
  "game:over": {
    winner: "left" | "right";
    finalScore: { left: number; right: number };
    duration: number;
    matchId: string;
    rounds: Array<{ roundNumber: number; rallies: number; durationMs: number; scorerSide: "left" | "right" }>;
    totalRallies: number;
  };
  "game:paused": { reason: string; resumeIn: number };
  "game:joined": { roomId: string; side: "left" | "right"; slot: PlayerSlot; room: Room };
  "game:spectating": { roomId: string; room: Room };
  "game:spectatorCount": { count: number };
  "game:matchSaved": {
    matchId: string;
    /** Present only for rated 1v1 matches (ADR-0015) */
    ratings?: Array<{ playerId: string; displayName: string; before: number; after: number }>;
  };
  // Tournaments (PONG-33)
  "tournament:state": { tournament: TournamentDto };
  "tournament:list": { tournaments: TournamentDto[] };
  "tournament:matchReady": { tournamentId: string; roomId: string; round: number };
  "tournament:finished": { tournamentId: string; winnerName: string };
  "tournament:error": { code: string; message: string };

  /** Sent only to the player who unlocked (PONG-31) */
  "achievement:unlocked": {
    achievements: Array<{ id: string; icon: string }>;
  };
  "game:roomUpdated": Room;
  "game:rematchStatus": {
    accepted: number;
    total: number;
    countdown: number;
    declined: boolean;
  };
  "game:rematchStart": Record<string, never>;
  "game:slotChanged": { side: "left" | "right"; slot: PlayerSlot };

  // Polygon mode
  "game:polygonState": PolygonGameState;
  "game:polygonJoined": { roomId: string; sideIndex: number; room: Room };
  "game:polygonElimination": { playerId: string; displayName: string; newSides: number };
  "game:polygonOver": {
    winnerId: string;
    winnerName: string;
    eliminationOrder: Array<{ playerId: string; displayName: string; placement: number }>;
    duration: number;
    matchId: string;
    totalRallies: number;
  };

  // Room
  "room:created": { roomId: string };

  // Chat
  "chat:message": {
    roomId: string;
    senderId: string;
    senderName: string;
    text: string;
    timestamp: number;
  };

  // Matchmaking
  "matchmaking:matched": { roomId: string; isNewRoom: boolean; aiStart: boolean };
  "matchmaking:searching": { estimatedWait: number };
  "matchmaking:aiStart": { roomId: string };

  // System
  "system:connected": {
    playerId: string;
    displayName: string;
    isAnonymous: boolean;
    serverTime: number;
  };
  "system:error": { code: string; message: string };
  "system:pong": { timestamp: number };
  "system:playerCount": { count: number };
}

// ─── Wire Format ─────────────────────────────────────────────

export interface WsMessage<T extends string = string> {
  type: T;
  payload: unknown;
  timestamp: number;
}

export type ClientMessageType = keyof ClientMessages;
export type ServerMessageType = keyof ServerMessages;
