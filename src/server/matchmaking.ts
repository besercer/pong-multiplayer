import type { GameMode, MapTheme } from "../types/game";
import type { RoomManager } from "./game/room-manager";
import { sendTo } from "./broadcasting";
import type { ClientSocket } from "./ws-types";
import { generateRoomName } from "../lib/random-name";

// ─── Constants ───────────────────────────────────────────────

const AI_FALLBACK_TIMEOUT_MS = 15_000;

const RANDOM_THEMES: MapTheme[] = ["classic", "tennis", "hockey", "table-tennis", "playground", "party", "space"];

function randomTheme(): MapTheme {
  return RANDOM_THEMES[Math.floor(Math.random() * RANDOM_THEMES.length)] as MapTheme;
}

// ─── Matchmaker ──────────────────────────────────────────────

/**
 * Simple in-memory matchmaker. Supports 1v1, 2v2, and polygon quick match.
 * For "ai" mode: creates a room and force-starts with AI immediately.
 * For other modes: finds an open room or creates one, then waits 15s before AI fallback.
 */
export class Matchmaker {
  private queues: Map<GameMode, Map<string, ReturnType<typeof setTimeout>>> = new Map();
  private readonly roomManager: RoomManager;
  private readonly clients: Map<string, ClientSocket>;

  constructor(roomManager: RoomManager, clients: Map<string, ClientSocket>) {
    this.roomManager = roomManager;
    this.clients = clients;
  }

  /**
   * Enqueue a player for quick match.
   * @param playerId — the requesting player's ID
   * @param mode — "1v1" | "2v2" | "polygon" for PvP, or "ai" for immediate AI game
   */
  enqueue(playerId: string, mode: "1v1" | "2v2" | "polygon" | "ai"): void {
    const client = this.clients.get(playerId);
    if (!client) return;

    // Cancel any existing search before starting a new one (AC4: double-enqueue prevention)
    this.dequeue(playerId);

    // AI mode: create room + force start immediately
    if (mode === "ai") {
      const room = this.roomManager.createRoom({
        name: generateRoomName(),
        creatorId: playerId,
        creatorName: client.displayName,
        scoreLimit: 7,
        gameMode: "1v1",
        aiDifficulty: "medium",
        mapTheme: randomTheme(),
      });
      sendTo(client, "matchmaking:matched", { roomId: room.id, isNewRoom: true, aiStart: true });
      return;
    }

    // Look for an existing open room to join
    const openRoom = this.roomManager.findOpenRoom(mode);
    if (openRoom) {
      sendTo(client, "matchmaking:matched", { roomId: openRoom.id, isNewRoom: false, aiStart: false });
      return;
    }

    // Create a new room and put player in queue, waiting for opponent.
    // No aiDifficulty: findOpenRoom treats rooms with aiDifficulty as solo
    // vs-AI rooms and would hide this one from other quick-matchers (#281).
    // forceStart falls back to the default difficulty when bots are needed.
    const room = this.roomManager.createRoom({
      name: generateRoomName(),
      creatorId: playerId,
      creatorName: client.displayName,
      scoreLimit: mode === "polygon" ? 3 : 7,
      gameMode: mode,
      mapTheme: randomTheme(),
      maxPlayers: mode === "polygon" ? 5 : undefined,
    });

    sendTo(client, "matchmaking:matched", { roomId: room.id, isNewRoom: true, aiStart: false });
    sendTo(client, "matchmaking:searching", { estimatedWait: AI_FALLBACK_TIMEOUT_MS / 1000 });

    // Schedule AI fallback
    const queue = this.getQueue(mode);
    const timer = setTimeout(() => {
      queue.delete(playerId);
      // Only trigger if player is still in the room and it's waiting
      const currentRoom = this.roomManager.findPlayerRoom(playerId);
      if (!currentRoom || currentRoom.id !== room.id) return;
      if (currentRoom.getStatus() !== "waiting") return;

      // forceStart fills all empty slots/sides with default-difficulty bots
      const started = currentRoom.forceStart(playerId);
      if (started.ok) {
        const freshClient = this.clients.get(playerId);
        if (freshClient) {
          sendTo(freshClient, "matchmaking:aiStart", { roomId: room.id });
        }
      }
    }, AI_FALLBACK_TIMEOUT_MS);

    queue.set(playerId, timer);
  }

  /** Remove a player from all queues (e.g., on disconnect or cancel). */
  dequeue(playerId: string): void {
    for (const queue of this.queues.values()) {
      const timer = queue.get(playerId);
      if (timer !== undefined) {
        clearTimeout(timer);
        queue.delete(playerId);
      }
    }
  }

  private getQueue(mode: GameMode): Map<string, ReturnType<typeof setTimeout>> {
    if (!this.queues.has(mode)) {
      this.queues.set(mode, new Map());
    }
    return this.queues.get(mode)!;
  }
}
