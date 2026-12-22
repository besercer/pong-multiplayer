import { WebSocket } from "ws";
import type { WsMessage } from "../types/messages";
import type { ClientSocket } from "./ws-types";
import type { RoomManager } from "./game/room-manager";

// ─── Send to Single Client ──────────────────────────────────

export function sendTo(client: ClientSocket, type: string, payload: unknown): void {
  if (client.readyState !== WebSocket.OPEN) return;

  const message: WsMessage = { type, payload, timestamp: Date.now() };
  client.send(JSON.stringify(message));
}

// ─── Broadcast Player Count ─────────────────────────────────

export function broadcastPlayerCount(clients: Map<string, ClientSocket>): void {
  const count = clients.size;
  for (const client of clients.values()) {
    sendTo(client, "system:playerCount", { count });
  }
}

// ─── Broadcast to Lobby Subscribers ─────────────────────────

export function broadcastToLobby(
  event: string,
  payload: unknown,
  clients: Map<string, ClientSocket>,
  lobbySubscribers: Set<string>,
): void {
  for (const playerId of lobbySubscribers) {
    const client = clients.get(playerId);
    if (client) {
      sendTo(client, event, payload);
    }
  }
}

// ─── Broadcast to All Players and Spectators in a Room ──────

export function broadcastToRoom(
  roomId: string,
  event: string,
  payload: unknown,
  clients: Map<string, ClientSocket>,
  roomManager: RoomManager,
): void {
  const room = roomManager.getRoom(roomId);
  if (!room) return;
  for (const client of clients.values()) {
    if (room.hasPlayer(client.playerId) || room.hasSpectator(client.playerId)) {
      sendTo(client, event, payload);
    }
  }
}
