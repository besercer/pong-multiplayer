import type { AiDifficulty, FieldSize, GameMode, MapTheme, Room, ScoreLimit, TeamVariant } from "../../types/game";
import { GameRoom, type GameRoomEvent } from "./game-room";
import { PolygonGameRoom, type PolygonGameRoomEvent } from "./polygon/polygon-game-room";
import { REMATCH_TIMEOUT_MS } from "./rematch-manager";

// ─── Types ───────────────────────────────────────────────────

type LobbyBroadcast = (event: string, payload: unknown) => void;

/** Union type for any game room. */
export type AnyGameRoom = GameRoom | PolygonGameRoom;

// Must outlast the rematch voting window — a shorter delay destroyed the
// room mid-vote and any vote after 5s silently hit a dead room (#267)
const FINISHED_ROOM_CLEANUP_DELAY_MS = REMATCH_TIMEOUT_MS + 5_000;

// ─── RoomManager ─────────────────────────────────────────────

export class RoomManager {
  private rooms: Map<string, AnyGameRoom> = new Map();
  private cleanupTimeouts: Map<string, ReturnType<typeof setTimeout>> = new Map();
  // Per-room completion callbacks (tournaments): fire once on "finished"
  private finishedCallbacks: Map<string, (winnerPlayerId?: string) => void> = new Map();
  private lobbyBroadcast: LobbyBroadcast;

  constructor(lobbyBroadcast: LobbyBroadcast) {
    this.lobbyBroadcast = lobbyBroadcast;
  }

  createRoom(options: {
    name: string;
    creatorId: string;
    creatorName: string;
    scoreLimit: ScoreLimit;
    fieldSize?: FieldSize;
    gameMode?: GameMode;
    aiDifficulty?: AiDifficulty;
    teamVariant?: TeamVariant;
    mapTheme?: MapTheme;
    advancedMode?: boolean;
    maxPlayers?: number;
    suppressRematch?: boolean;
  }): AnyGameRoom {
    if (options.gameMode === "polygon") {
      const room = new PolygonGameRoom(
        {
          name: options.name,
          creatorId: options.creatorId,
          creatorName: options.creatorName,
          scoreLimit: options.scoreLimit,
          maxPlayers: options.maxPlayers ?? 6,
          aiDifficulty: options.aiDifficulty,
          mapTheme: options.mapTheme,
          advancedMode: options.advancedMode,
        },
        (event) => this.handlePolygonRoomEvent(event),
      );

      this.rooms.set(room.id, room);
      this.lobbyBroadcast("lobby:room:created", room.toRoom());
      return room;
    }

    const room = new GameRoom(options, (event) =>
      this.handleRoomEvent(event),
    );

    this.rooms.set(room.id, room);
    this.lobbyBroadcast("lobby:room:created", room.toRoom());

    return room;
  }

  getRoom(roomId: string): AnyGameRoom | undefined {
    return this.rooms.get(roomId);
  }

  listRooms(): Room[] {
    return Array.from(this.rooms.values()).map((r) => r.toRoom());
  }

  listWaitingRooms(): Room[] {
    return Array.from(this.rooms.values())
      .filter((r) => r.getStatus() === "waiting" || r.getStatus() === "playing")
      .map((r) => r.toRoom());
  }

  removeRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    room.destroy();
    this.rooms.delete(roomId);
    this.finishedCallbacks.delete(roomId);
    this.lobbyBroadcast("lobby:room:deleted", { roomId });
  }

  /**
   * Register a one-shot callback fired when the room's game finishes
   * (tournaments, ADR-0016). winnerPlayerId is unset for abandoned games.
   */
  onRoomFinished(roomId: string, callback: (winnerPlayerId?: string) => void): void {
    this.finishedCallbacks.set(roomId, callback);
  }

  /** Remove a player from whatever room they're in. */
  removePlayerFromAll(playerId: string): void {
    for (const room of this.rooms.values()) {
      if (room.hasPlayer(playerId)) {
        room.removePlayer(playerId);
      }
    }
  }

  /**
   * Remove a player from every room except the given one.
   * Enforces the one-room-per-player invariant on game:join — anonymous
   * players keep a stable playerId across connections, so lingering rooms
   * (disconnect grace period, finished-room cleanup delay) would otherwise
   * shadow the new room in findPlayerRoom and swallow game:input (#272).
   */
  removePlayerFromOtherRooms(playerId: string, exceptRoomId: string): void {
    for (const room of this.rooms.values()) {
      if (room.id !== exceptRoomId && room.hasPlayer(playerId)) {
        room.removePlayer(playerId);
      }
    }
  }

  /**
   * Remove waiting rooms created by this player that have no joined players.
   * This handles the case where a player creates a room and disconnects before
   * the game page sends game:join — the room has no players and would otherwise
   * linger in the lobby forever (removePlayerFromAll won't find them since the
   * creator never joined the room).
   */
  removeOrphanedCreatorRooms(creatorId: string): void {
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.getStatus() === "waiting" && room.toRoom().creatorId === creatorId && room.isEmpty()) {
        this.removeRoom(roomId);
      }
    }
  }

  /** Remove a spectator from all rooms. */
  removeSpectatorFromAll(playerId: string): void {
    for (const room of this.rooms.values()) {
      if (room.hasSpectator(playerId)) {
        room.removeSpectator(playerId);
      }
    }
  }

  /** Find which room a player is in. */
  findPlayerRoom(playerId: string): AnyGameRoom | undefined {
    for (const room of this.rooms.values()) {
      if (room.hasPlayer(playerId)) return room;
    }
    return undefined;
  }

  /**
   * Find an open waiting room for quick match — has at least 1 player but room for more.
   * Excludes AI-only rooms (rooms with aiDifficulty set are intended for solo play).
   */
  findOpenRoom(gameMode: GameMode): AnyGameRoom | undefined {
    for (const room of this.rooms.values()) {
      if (room.gameMode !== gameMode) continue;
      if (room.getStatus() !== "waiting") continue;
      const r = room.toRoom();
      // Exclude rooms that already have aiDifficulty (solo vs-AI rooms)
      if (r.aiDifficulty) continue;

      if (gameMode === "polygon") {
        const count = r.polygonPlayers?.length ?? 0;
        const max = r.maxPlayers ?? 6;
        if (count > 0 && count < max) return room;
      } else if (gameMode === "2v2") {
        const count = r.teamPlayers?.length ?? 0;
        if (count > 0 && count < 4) return room;
      } else {
        // 1v1: one side taken, other empty
        const hasLeft = r.players.left !== undefined;
        const hasRight = r.players.right !== undefined;
        if ((hasLeft || hasRight) && !(hasLeft && hasRight)) return room;
      }
    }
    return undefined;
  }

  /** Find a waiting room created by a specific player. */
  findWaitingRoomByCreator(creatorId: string): AnyGameRoom | undefined {
    for (const room of this.rooms.values()) {
      if (room.getStatus() === "waiting" && room.toRoom().creatorId === creatorId) {
        return room;
      }
    }
    return undefined;
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  // ─── Internal ───────────────────────────────────────────

  private scheduleCleanup(roomId: string): void {
    // Cancel any existing cleanup for this room before scheduling a new one
    const existing = this.cleanupTimeouts.get(roomId);
    if (existing) {
      clearTimeout(existing);
    }
    const timeout = setTimeout(() => {
      this.cleanupTimeouts.delete(roomId);
      this.removeRoom(roomId);
    }, FINISHED_ROOM_CLEANUP_DELAY_MS);
    this.cleanupTimeouts.set(roomId, timeout);
  }

  private cancelCleanup(roomId: string): void {
    const timeout = this.cleanupTimeouts.get(roomId);
    if (timeout) {
      clearTimeout(timeout);
      this.cleanupTimeouts.delete(roomId);
    }
  }

  private handleRoomEvent(event: GameRoomEvent): void {
    switch (event.type) {
      case "started":
        this.lobbyBroadcast("lobby:room:started", { roomId: event.roomId });
        break;

      case "finished": {
        // Notify a registered completion callback exactly once (tournaments)
        const callback = this.finishedCallbacks.get(event.roomId);
        if (callback) {
          this.finishedCallbacks.delete(event.roomId);
          callback(event.winnerPlayerId);
        }
        // Clean up finished rooms after a delay
        this.scheduleCleanup(event.roomId);
        break;
      }

      case "restarted":
        // Rematch accepted — cancel any pending cleanup so the new game isn't destroyed
        this.cancelCleanup(event.roomId);
        break;

      case "updated":
        this.lobbyBroadcast("lobby:room:updated", event.room);
        break;

      case "deleted":
        this.cancelCleanup(event.roomId);
        this.removeRoom(event.roomId);
        break;
    }
  }

  private handlePolygonRoomEvent(event: PolygonGameRoomEvent): void {
    // Same handling as regular rooms
    switch (event.type) {
      case "started":
        this.lobbyBroadcast("lobby:room:started", { roomId: event.roomId });
        break;

      case "finished":
        this.scheduleCleanup(event.roomId);
        break;

      case "restarted":
        // Rematch accepted — cancel any pending cleanup so the new game isn't destroyed
        this.cancelCleanup(event.roomId);
        break;

      case "updated":
        this.lobbyBroadcast("lobby:room:updated", event.room);
        break;

      case "deleted":
        this.cancelCleanup(event.roomId);
        this.removeRoom(event.roomId);
        break;
    }
  }
}
