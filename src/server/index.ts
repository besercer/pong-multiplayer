import "dotenv/config";
import { WebSocketServer, WebSocket } from "ws";
import type { IncomingMessage } from "http";
import { v4 as uuid } from "uuid";
import type { WsMessage } from "../types/messages";
import { RoomManager } from "./game/room-manager";
import { getAnonymousSession } from "../lib/redis";
import { logger, maskEmail, maskIp } from "../lib/logger";
import { wsMessageSchema } from "../lib/validations/ws";
import { decodeSessionToken, parseCookies, getClientIp } from "./ws-auth";
import {
  isOriginAllowed,
  checkConnectionLimit,
  checkMessageRate,
  releaseConnectionSlot,
} from "./ws-security";
import { sendTo, broadcastPlayerCount, broadcastToLobby } from "./broadcasting";
import { handleMessage, type MessageRouterContext } from "./message-router";
import { Matchmaker } from "./matchmaking";
import { TournamentManager } from "./tournament/tournament-manager";
import type { ClientSocket } from "./ws-types";

// ─── Config ──────────────────────────────────────────────────

const PORT = Number(process.env.WS_PORT ?? 3001);
const MAX_MESSAGE_RATE = 120; // per second (2x tick rate at 60 Hz)
// Generous default: every open page currently holds ~2 sockets (#268) and
// NAT/shared IPs put many players behind one address. Override via env.
const MAX_CONNECTIONS_PER_IP = Number(process.env.MAX_CONNECTIONS_PER_IP ?? 20);
const MAX_MESSAGE_SIZE = 1024; // 1KB max message size

// Allowed origins for WebSocket connections
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

// ─── Server Setup ────────────────────────────────────────────

const wss = new WebSocketServer({ port: PORT, maxPayload: MAX_MESSAGE_SIZE });
const clients: Map<string, ClientSocket> = new Map();
const connectionsPerIp: Map<string, number> = new Map();

// Lobby subscribers (for broadcasting room updates)
const lobbySubscribers: Set<string> = new Set();

// Grace period for reconnection during SPA page navigation
const RECONNECT_GRACE_MS = 5000;
const pendingDisconnects: Map<string, ReturnType<typeof setTimeout>> = new Map();

// Room manager with lobby broadcast
const roomManager = new RoomManager((event, payload) => {
  broadcastToLobby(event, payload, clients, lobbySubscribers);
});

// Matchmaker for quick match
const matchmaker = new Matchmaker(roomManager, clients);

// Tournament orchestration (PONG-33) — notifies players via their sockets
const tournamentManager = new TournamentManager(roomManager, (playerIds, event, payload) => {
  for (const playerId of playerIds) {
    const target = clients.get(playerId);
    if (target) sendTo(target, event, payload);
  }
});
// No resume across restarts (ADR-0016): cancel stale DB tournaments
void TournamentManager.cancelStale();

// Message router context (shared state for message handling)
const routerCtx: MessageRouterContext = {
  clients,
  lobbySubscribers,
  roomManager,
  matchmaker,
  tournamentManager,
};

logger.info({ port: PORT, allowedOrigins: ALLOWED_ORIGINS }, "Pong WebSocket server starting");

// ─── Connection Handling ─────────────────────────────────────

wss.on("connection", async (ws: WebSocket, req: IncomingMessage) => {
  const client = ws as ClientSocket;
  const ip = getClientIp(req);
  client.ip = ip;

  // ── Origin validation ───────────────────────────────────
  const origin = req.headers.origin;
  if (!isOriginAllowed(origin, ALLOWED_ORIGINS)) {
    logger.warn({ origin }, "Rejected connection from unauthorized origin");
    ws.close(1008, "Unauthorized origin");
    return;
  }

  // ── Per-IP connection limit ─────────────────────────────
  if (!checkConnectionLimit(ip, connectionsPerIp, MAX_CONNECTIONS_PER_IP)) {
    // Log it — a silent rejection shows up client-side only as an endless
    // "Connecting..." state and is painful to diagnose
    logger.warn({ ip: maskIp(ip), limit: MAX_CONNECTIONS_PER_IP }, "Rejected connection: per-IP limit reached");
    ws.close(1008, "Too many connections");
    return;
  }
  connectionsPerIp.set(ip, (connectionsPerIp.get(ip) ?? 0) + 1);

  // ── Close/error handling — registered BEFORE the async auth steps ──
  // A socket that dies during the auth awaits would otherwise never
  // release its IP slot: 5 such events lock the IP out permanently (#251).
  let ipSlotReleased = false;
  client.on("close", () => {
    if (!ipSlotReleased) {
      ipSlotReleased = true;
      releaseConnectionSlot(client.ip, connectionsPerIp);
    }
    handleDisconnect(client);
  });

  // Without an error listener a single ECONNRESET is an uncaught
  // exception that kills the whole process (#250). 'close' follows.
  client.on("error", (err) => {
    logger.warn(
      { playerId: client.playerId, ip: maskIp(client.ip), err: err.message },
      "WebSocket client error",
    );
    client.terminate();
  });

  // ── Auth: try to extract identity from cookies ──────────
  const cookies = parseCookies(req.headers.cookie);
  const isSecureCookie = "__Secure-authjs.session-token" in cookies;
  const sessionToken =
    cookies["__Secure-authjs.session-token"] ??
    cookies["authjs.session-token"];
  const anonSessionId = cookies["pong-anon-session"];

  // Default: anonymous identity
  client.playerId = uuid();
  client.userId = null;
  client.displayName = `Guest-${client.playerId.slice(0, 4)}`;
  client.isAnonymous = true;
  client.isAlive = true;
  client.subscribedToLobby = false;
  client.messageTimestamps = [];

  // Try authenticated session first (NextAuth JWT)
  if (sessionToken) {
    const decoded = await decodeSessionToken(sessionToken, isSecureCookie);
    if (decoded) {
      client.playerId = decoded.id;
      client.userId = decoded.id;
      client.displayName = decoded.name || decoded.email.split("@")[0];
      client.isAnonymous = false;
      logger.info(
        { userId: decoded.id, email: maskEmail(decoded.email), ip: maskIp(ip) },
        "Authenticated user connected",
      );
    }
  }

  // Fall back to anonymous session (Redis)
  if (client.isAnonymous && anonSessionId) {
    try {
      const anonSession = await getAnonymousSession(anonSessionId);
      if (anonSession) {
        client.playerId = anonSession.sessionId;
        client.displayName = anonSession.displayName;
        logger.info(
          { displayName: anonSession.displayName, ip: maskIp(ip) },
          "Anonymous session restored",
        );
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "Failed to fetch anonymous session");
    }
  }

  // Socket died while we were awaiting auth — nothing to register.
  // The close handler above has already released the IP slot.
  if (client.readyState !== WebSocket.OPEN) {
    logger.info({ ip: maskIp(ip) }, "Socket closed during auth, skipping registration");
    return;
  }

  // Cancel any pending disconnect grace period (player reconnected)
  const pendingTimer = pendingDisconnects.get(client.playerId);
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingDisconnects.delete(client.playerId);
    logger.info({ playerId: client.playerId }, "Player reconnected, cancelled pending disconnect");
  }

  clients.set(client.playerId, client);

  // Send connection confirmation
  sendTo(client, "system:connected", {
    playerId: client.playerId,
    displayName: client.displayName,
    isAnonymous: client.isAnonymous,
    serverTime: Date.now(),
  });

  // Broadcast updated player count to all clients
  broadcastPlayerCount(clients);

  logger.info(
    { playerId: client.playerId, anonymous: client.isAnonymous, ip: maskIp(ip), totalClients: clients.size },
    "Client connected",
  );

  // ─── Message Handling ─────────────────────────────────

  client.on("message", (data) => {
    // Rate limiting (allocation-free sliding window, see ws-security.ts)
    const now = Date.now();
    if (!checkMessageRate(client.messageTimestamps, MAX_MESSAGE_RATE, now)) {
      sendTo(client, "system:error", {
        code: "RATE_LIMITED",
        message: "Too many messages",
      });
      return;
    }
    client.messageTimestamps.push(now);

    // Parse and validate wire format
    let raw: unknown;
    try {
      raw = JSON.parse(data.toString());
    } catch {
      sendTo(client, "system:error", {
        code: "INVALID_MESSAGE",
        message: "Invalid JSON",
      });
      return;
    }

    const wireResult = wsMessageSchema.safeParse(raw);
    if (!wireResult.success) {
      sendTo(client, "system:error", {
        code: "INVALID_MESSAGE",
        message: "Invalid message format",
      });
      return;
    }

    handleMessage(client, wireResult.data as WsMessage, routerCtx);
  });

  // ─── Heartbeat ────────────────────────────────────────

  client.on("pong", () => {
    client.isAlive = true;
  });
});

wss.on("error", (err) => {
  logger.error({ err: err.message }, "WebSocket server error");
});

// ─── Disconnect ──────────────────────────────────────────────

function handleDisconnect(client: ClientSocket): void {
  // Only clean up if this socket is the registered one for its playerId —
  // during a reconnect the old socket's close must not evict the new one (#251)
  if (clients.get(client.playerId) !== client) {
    return;
  }

  logger.info({ playerId: client.playerId }, "Client disconnected");
  lobbySubscribers.delete(client.playerId);
  clients.delete(client.playerId);

  // Broadcast updated player count to all clients
  broadcastPlayerCount(clients);

  // Grace period: don't remove from rooms immediately.
  // During SPA navigation (lobby → game), the old WS closes before
  // the new one opens. Give the player time to reconnect.
  // Remove from matchmaking queue immediately (don't hold a room slot)
  matchmaker.dequeue(client.playerId);

  const playerId = client.playerId;
  const timer = setTimeout(() => {
    pendingDisconnects.delete(playerId);
    // Only remove if player hasn't reconnected with a new socket
    if (!clients.has(playerId)) {
      logger.info({ playerId }, "Grace period expired, removing from rooms");
      roomManager.removePlayerFromAll(playerId);
      roomManager.removeOrphanedCreatorRooms(playerId);
      roomManager.removeSpectatorFromAll(playerId);
      tournamentManager.removePlayerEverywhere(playerId);
    }
  }, RECONNECT_GRACE_MS);
  pendingDisconnects.set(playerId, timer);
}

// ─── Heartbeat (detect dead connections) ─────────────────────

const HEARTBEAT_INTERVAL = 30_000;

const heartbeatTimer = setInterval(() => {
  for (const client of clients.values()) {
    if (!client.isAlive) {
      logger.info({ playerId: client.playerId }, "Terminating dead connection");
      client.terminate();
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, HEARTBEAT_INTERVAL);

// ─── Graceful Shutdown ───────────────────────────────────────

let shuttingDown = false;

async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Shutting down...");

  // Force exit if graceful shutdown hangs (e.g. a socket that won't close) —
  // otherwise Docker SIGKILLs us after its stop timeout with no log trace (#254)
  const forceExit = setTimeout(() => {
    logger.error("Graceful shutdown timed out — forcing exit");
    process.exit(1);
  }, 5000);
  forceExit.unref();

  clearInterval(heartbeatTimer);
  for (const timer of pendingDisconnects.values()) {
    clearTimeout(timer);
  }
  pendingDisconnects.clear();

  for (const client of clients.values()) {
    sendTo(client, "system:error", {
      code: "SERVER_SHUTDOWN",
      message: "Server is shutting down",
    });
    client.close();
  }

  // Disconnect Redis
  const { disconnectRedis } = await import("../lib/redis");
  await disconnectRedis().catch((err: unknown) => {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      "Redis disconnect failed during shutdown",
    );
  });

  wss.close(() => {
    logger.info("Server closed");
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// ─── Last-resort error guards (#250) ─────────────────────────
// Individual sockets have error listeners; these catch anything that
// slips through so the crash is at least observable in the logs.

process.on("uncaughtException", (err) => {
  logger.fatal({ err: err.message, stack: err.stack }, "Uncaught exception — exiting");
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  logger.error(
    { reason: reason instanceof Error ? reason.message : String(reason) },
    "Unhandled promise rejection",
  );
});

logger.info({ port: PORT }, "Pong WebSocket server running");
