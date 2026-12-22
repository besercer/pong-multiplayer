import type { WsMessage } from "../types/messages";
import type { RoomManager } from "./game/room-manager";
import { GameRoom } from "./game/game-room";
import { PolygonGameRoom } from "./game/polygon/polygon-game-room";
import { generateRoomName } from "../lib/random-name";
import type { Matchmaker } from "./matchmaking";

/** Escape HTML entities to prevent XSS in non-React consumers (defense in depth). */
function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
import {
  roomCreateSchema,
  roomForceStartSchema,
  gameJoinSchema,
  gameLeaveSchema,
  gameSpectateSchema,
  gameInputSchema,
  gamePaddleColorSchema,
  gameRematchVoteSchema,
  gameSwapSlotSchema,
  chatSendSchema,
  systemPingSchema,
  matchmakingQuickMatchSchema,
  tournamentCreateSchema,
  tournamentIdSchema,
} from "../lib/validations/ws";
import type { TournamentManager, TournamentPlayer } from "./tournament/tournament-manager";
import type { ClientSocket } from "./ws-types";
import { sendTo, broadcastToRoom } from "./broadcasting";

// ─── Context ─────────────────────────────────────────────────

export interface MessageRouterContext {
  clients: Map<string, ClientSocket>;
  lobbySubscribers: Set<string>;
  roomManager: RoomManager;
  matchmaker: Matchmaker;
  tournamentManager: TournamentManager;
}

// ─── Message Router ──────────────────────────────────────────

export function handleMessage(
  client: ClientSocket,
  msg: WsMessage,
  ctx: MessageRouterContext,
): void {
  const { clients, lobbySubscribers, roomManager, matchmaker, tournamentManager } = ctx;

  switch (msg.type) {
    // ── Lobby ──────────────────────────────────────────
    case "lobby:subscribe": {
      client.subscribedToLobby = true;
      lobbySubscribers.add(client.playerId);
      // Send current room list
      const rooms = roomManager.listWaitingRooms();
      for (const room of rooms) {
        sendTo(client, "lobby:room:created", room);
      }
      break;
    }

    case "lobby:unsubscribe": {
      client.subscribedToLobby = false;
      lobbySubscribers.delete(client.playerId);
      break;
    }

    // ── Room ──────────────────────────────────────────
    case "room:create": {
      const result = roomCreateSchema.safeParse(msg.payload);
      if (!result.success) {
        sendTo(client, "system:error", {
          code: "INVALID_PAYLOAD",
          message: result.error.issues[0]?.message ?? "Invalid room data",
        });
        return;
      }

      // Auto-close any existing waiting room by this player
      const oldRoom = roomManager.findWaitingRoomByCreator(client.playerId);
      if (oldRoom) {
        oldRoom.removePlayer(client.playerId);
      }

      const roomName = result.data.name.trim() || generateRoomName();
      const room = roomManager.createRoom({
        name: roomName,
        creatorId: client.playerId,
        creatorName: client.displayName,
        scoreLimit: result.data.scoreLimit,
        fieldSize: result.data.fieldSize,
        gameMode: result.data.gameMode,
        aiDifficulty: result.data.aiDifficulty,
        teamVariant: result.data.teamVariant,
        mapTheme: result.data.mapTheme,
        advancedMode: result.data.advancedMode,
        maxPlayers: result.data.maxPlayers,
      });

      // Don't auto-join here — the game page will send game:join
      // when it mounts. This avoids the disconnect-on-navigation issue
      // where the lobby WS closes before the game page WS opens.
      sendTo(client, "room:created", { roomId: room.id });
      break;
    }

    case "room:forceStart": {
      const result = roomForceStartSchema.safeParse(msg.payload);
      if (!result.success) {
        sendTo(client, "system:error", {
          code: "INVALID_PAYLOAD",
          message: "Invalid room ID",
        });
        return;
      }

      const forceRoom = roomManager.getRoom(result.data.roomId);
      if (!forceRoom) {
        sendTo(client, "system:error", {
          code: "ROOM_NOT_FOUND",
          message: "Room does not exist",
        });
        return;
      }

      const started = forceRoom.forceStart(client.playerId, result.data.desiredPlayers);
      if (!started.ok) {
        if (started.reason === "not_creator") {
          sendTo(client, "system:error", {
            code: "NOT_CREATOR",
            message: "The game was not started because only the room creator can start it. Ask the host to press start.",
          });
        } else {
          sendTo(client, "system:error", {
            code: "CANNOT_START",
            message: "The game cannot be started right now because the room is already running or has no players. Return to the lobby and try again.",
          });
        }
      }
      break;
    }

    // ── Game ──────────────────────────────────────────
    case "game:join": {
      const result = gameJoinSchema.safeParse(msg.payload);
      if (!result.success) {
        sendTo(client, "system:error", {
          code: "INVALID_PAYLOAD",
          message: "Invalid room ID",
        });
        return;
      }

      const room = roomManager.getRoom(result.data.roomId);
      if (!room) {
        sendTo(client, "system:error", {
          code: "ROOM_NOT_FOUND",
          message: "Room does not exist",
        });
        return;
      }

      if (room.gameMode === "polygon") {
        const polyRoom = room as PolygonGameRoom;
        const polyResult = polyRoom.addPlayer(
          client.playerId,
          client.displayName,
          client.isAnonymous,
          (event, data) => sendTo(client, event, data),
          client.userId,
        );

        if (!polyResult) {
          sendTo(client, "system:error", {
            code: "ROOM_FULL",
            message: "Room is full or game already started",
          });
          return;
        }

        // One room per player: drop stale memberships so input routing
        // via findPlayerRoom hits this room, not a lingering old one (#272)
        roomManager.removePlayerFromOtherRooms(client.playerId, room.id);

        sendTo(client, "game:polygonJoined", {
          roomId: room.id,
          sideIndex: polyResult.sideIndex,
          room: room.toRoom(),
        });
      } else {
        const stdRoom = room as GameRoom;
        const joinResult = stdRoom.addPlayer(
          client.playerId,
          client.displayName,
          client.isAnonymous,
          (event, data) => sendTo(client, event, data),
          client.userId,
        );

        if (!joinResult) {
          sendTo(client, "system:error", {
            code: "ROOM_FULL",
            message: "Room is full or game already started",
          });
          return;
        }

        // One room per player: drop stale memberships so input routing
        // via findPlayerRoom hits this room, not a lingering old one (#272)
        roomManager.removePlayerFromOtherRooms(client.playerId, room.id);

        sendTo(client, "game:joined", {
          roomId: room.id,
          side: joinResult.side,
          slot: joinResult.slot,
          room: room.toRoom(),
        });
      }
      break;
    }

    case "game:leave": {
      const result = gameLeaveSchema.safeParse(msg.payload);
      if (!result.success) return;

      const room = roomManager.getRoom(result.data.roomId);
      if (room) {
        room.removePlayer(client.playerId);
      }
      break;
    }

    case "game:input": {
      const result = gameInputSchema.safeParse(msg.payload);
      if (!result.success) return;

      const playerRoom = roomManager.findPlayerRoom(client.playerId);
      if (playerRoom) {
        if (playerRoom.gameMode === "polygon") {
          (playerRoom as PolygonGameRoom).handleInput(
            client.playerId,
            result.data.direction,
            result.data.sprint,
            result.data.targetPos,
          );
        } else {
          (playerRoom as GameRoom).handleInput(
            client.playerId,
            result.data.direction,
            result.data.sprint,
            result.data.targetY,
          );
        }
      }
      break;
    }

    // ── Paddle Color ─────────────────────────────────────
    case "game:paddleColor": {
      const result = gamePaddleColorSchema.safeParse(msg.payload);
      if (!result.success) return;

      const colorRoom = roomManager.getRoom(result.data.roomId);
      if (colorRoom && colorRoom.hasPlayer(client.playerId)) {
        colorRoom.setPaddleColor(client.playerId, result.data.color);
      }
      break;
    }

    // ── Rematch ────────────────────────────────────────
    case "game:rematchVote": {
      const result = gameRematchVoteSchema.safeParse(msg.payload);
      if (!result.success) return;

      const rematchRoom = roomManager.getRoom(result.data.roomId);
      if (rematchRoom && rematchRoom.hasPlayer(client.playerId)) {
        rematchRoom.voteRematch(client.playerId, result.data.accept);
      }
      break;
    }

    // ── Slot Swap (2v2) ─────────────────────────────────
    case "game:swapSlot": {
      const result = gameSwapSlotSchema.safeParse(msg.payload);
      if (!result.success) return;

      const swapRoom = roomManager.getRoom(result.data.roomId);
      if (swapRoom && swapRoom.hasPlayer(client.playerId) && swapRoom.gameMode !== "polygon") {
        (swapRoom as GameRoom).swapSlot(client.playerId, result.data.targetSlot);
      }
      break;
    }

    // ── Spectate ────────────────────────────────────────
    case "game:spectate": {
      const result = gameSpectateSchema.safeParse(msg.payload);
      if (!result.success) {
        sendTo(client, "system:error", {
          code: "INVALID_PAYLOAD",
          message: "Invalid room ID",
        });
        return;
      }

      const specRoom = roomManager.getRoom(result.data.roomId);
      if (!specRoom) {
        sendTo(client, "system:error", {
          code: "ROOM_NOT_FOUND",
          message: "Room does not exist",
        });
        return;
      }

      specRoom.addSpectator(
        client.playerId,
        client.displayName,
        (event, data) => sendTo(client, event, data),
      );

      sendTo(client, "game:spectating", {
        roomId: specRoom.id,
        room: specRoom.toRoom(),
      });
      break;
    }

    case "game:spectate:leave": {
      const result = gameSpectateSchema.safeParse(msg.payload);
      if (!result.success) return;

      const specLeaveRoom = roomManager.getRoom(result.data.roomId);
      if (specLeaveRoom) {
        specLeaveRoom.removeSpectator(client.playerId);
      }
      break;
    }

    // ── Chat ──────────────────────────────────────────
    case "chat:send": {
      const result = chatSendSchema.safeParse(msg.payload);
      if (!result.success) return;

      const chatRoom = roomManager.getRoom(result.data.roomId);
      if (!chatRoom || (!chatRoom.hasPlayer(client.playerId) && !chatRoom.hasSpectator(client.playerId))) return;

      broadcastToRoom(result.data.roomId, "chat:message", {
        roomId: result.data.roomId,
        senderId: client.playerId,
        senderName: escapeHtml(client.displayName),
        text: escapeHtml(result.data.text),
        timestamp: Date.now(),
      }, clients, roomManager);
      break;
    }

    // ── System ────────────────────────────────────────
    case "system:ping": {
      const result = systemPingSchema.safeParse(msg.payload);
      if (!result.success) return;
      sendTo(client, "system:pong", { timestamp: result.data.timestamp });
      break;
    }

    // ── Tournaments (PONG-33) ─────────────────────────────
    case "tournament:create": {
      const result = tournamentCreateSchema.safeParse(msg.payload);
      if (!result.success) {
        sendTo(client, "tournament:error", { code: "INVALID_PAYLOAD", message: "Invalid tournament data" });
        return;
      }
      const outcome = tournamentManager.create(
        toTournamentPlayer(client),
        result.data.name,
        result.data.size,
      );
      if ("error" in outcome) {
        sendTo(client, "tournament:error", { code: outcome.error, message: outcome.error });
      }
      break;
    }

    case "tournament:join": {
      const result = tournamentIdSchema.safeParse(msg.payload);
      if (!result.success) return;
      const outcome = tournamentManager.join(result.data.tournamentId, toTournamentPlayer(client));
      if ("error" in outcome) {
        sendTo(client, "tournament:error", { code: outcome.error, message: outcome.error });
      }
      break;
    }

    case "tournament:leave": {
      const result = tournamentIdSchema.safeParse(msg.payload);
      if (!result.success) return;
      tournamentManager.leave(result.data.tournamentId, client.playerId);
      break;
    }

    case "tournament:start": {
      const result = tournamentIdSchema.safeParse(msg.payload);
      if (!result.success) return;
      const outcome = tournamentManager.start(result.data.tournamentId, client.playerId);
      if ("error" in outcome) {
        sendTo(client, "tournament:error", { code: outcome.error, message: outcome.error });
      }
      break;
    }

    case "tournament:list": {
      sendTo(client, "tournament:list", { tournaments: tournamentManager.list() });
      break;
    }

    case "tournament:subscribe": {
      tournamentManager.subscribe(client.playerId);
      sendTo(client, "tournament:list", { tournaments: tournamentManager.list() });
      break;
    }

    case "tournament:unsubscribe": {
      tournamentManager.unsubscribe(client.playerId);
      break;
    }

    // ── Matchmaking ───────────────────────────────────────
    case "matchmaking:quickMatch": {
      const result = matchmakingQuickMatchSchema.safeParse(msg.payload);
      if (!result.success) {
        sendTo(client, "system:error", {
          code: "INVALID_PAYLOAD",
          message: "Invalid gameMode for quick match",
        });
        return;
      }
      matchmaker.enqueue(client.playerId, result.data.gameMode);
      break;
    }

    case "matchmaking:cancel": {
      matchmaker.dequeue(client.playerId);
      break;
    }

    default: {
      sendTo(client, "system:error", {
        code: "UNKNOWN_MESSAGE",
        message: `Unknown message type: ${msg.type}`,
      });
    }
  }
}

function toTournamentPlayer(client: ClientSocket): TournamentPlayer {
  return {
    playerId: client.playerId,
    userId: client.userId,
    displayName: client.displayName,
  };
}
