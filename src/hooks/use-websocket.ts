"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { WsMessage, ServerMessageType, ServerMessages } from "@/types/messages";

// ─── Types ───────────────────────────────────────────────────

type ConnectionStatus = "connecting" | "connected" | "disconnected" | "failed";

type MessageHandler<T extends ServerMessageType = ServerMessageType> = (
  payload: ServerMessages[T],
) => void;

interface UseWebSocketOptions {
  url?: string;
  autoConnect?: boolean;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

interface UseWebSocketReturn {
  status: ConnectionStatus;
  send: (type: string, payload: unknown) => boolean;
  on: <T extends ServerMessageType>(type: T, handler: MessageHandler<T>) => () => void;
  connect: () => void;
  disconnect: () => void;
  reconnect: () => void;
  latency: number | null;
}

// ─── Default Config ──────────────────────────────────────────

const DEFAULT_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:3001";
const DEFAULT_RECONNECT_INTERVAL = 2000;
const DEFAULT_MAX_RECONNECT_ATTEMPTS = 5;
const PING_INTERVAL = 5000;
// Keep the socket alive briefly after the last consumer unmounts so SPA
// navigations (lobby → game) reuse the connection and the player identity
const LINGER_MS = 300;

// ─── Anonymous Session ──────────────────────────────────────

// A hanging request must neither block the connection nor other tabs
const ANON_REQUEST_TIMEOUT_MS = 1500;
const ANON_SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000; // matches the cookie and Redis TTL

let anonSession: Promise<void> | null = null;
let anonSessionExpiresAt = 0;

/**
 * Ensure anonymous session cookie exists before WS connects.
 * Parallel callers share one request, and tabs take turns: a second POST would
 * replace the cookie, and with it the player's identity, after the socket is
 * already open. A known session is not checked again until it expires, so that
 * reconnects stay within the server's grace period.
 */
export function ensureAnonymousSession(): Promise<void> {
  if (Date.now() < anonSessionExpiresAt) return Promise.resolve();
  anonSession ??= withTabLock(requestAnonymousSession).finally(() => {
    anonSession = null;
  });
  return anonSession;
}

async function withTabLock(task: () => Promise<void>): Promise<void> {
  // Web Locks are missing on insecure origins
  const locks = globalThis.navigator?.locks;
  if (!locks) return task();
  try {
    await locks.request("pong-anon-session", task);
  } catch {
    // Browsers may refuse the lock, e.g. when storage is blocked
    await task();
  }
}

async function requestAnonymousSession(): Promise<void> {
  try {
    // Check if session already exists
    const check = await fetch("/api/auth/anonymous", {
      signal: AbortSignal.timeout(ANON_REQUEST_TIMEOUT_MS),
    });
    // On a server error the existing session may well be valid — keep it
    if (!check.ok) return;
    const { data } = await check.json();
    if (data?.playerId) {
      anonSessionExpiresAt = data.createdAt + ANON_SESSION_LIFETIME_MS;
      return;
    }
    // Create new anonymous session
    const created = await fetch("/api/auth/anonymous", {
      method: "POST",
      signal: AbortSignal.timeout(ANON_REQUEST_TIMEOUT_MS),
    });
    if (created.ok) anonSessionExpiresAt = Date.now() + ANON_SESSION_LIFETIME_MS;
  } catch {
    // Non-blocking — WS will fall back to random UUID
  }
}

// ─── Shared Connection (one per tab, #268) ───────────────────
// Multiple components use this hook on the same page (game client, online
// counter, tournament pages, …). With one socket per hook instance the
// server's clients map only kept the LAST socket per playerId — targeted
// messages went to whichever socket won. All consumers now share a single
// connection with centrally dispatched handlers.

interface SharedConnection {
  ws: WebSocket | null;
  url: string;
  status: ConnectionStatus;
  latency: number | null;
  /** Cached system:connected payload — replayed to late subscribers, since
   * the shared socket outlives page navigations and the event fires once */
  connectedPayload: ServerMessages["system:connected"] | null;
  handlers: Map<string, Set<MessageHandler>>;
  storeListeners: Set<() => void>;
  consumers: number;
  reconnectAttempts: number;
  maxReconnectAttempts: number;
  reconnectInterval: number;
  /** Invalidates in-flight async connects (#266) */
  epoch: number;
  pingTimer: ReturnType<typeof setInterval> | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  lingerTimer: ReturnType<typeof setTimeout> | null;
}

const shared: SharedConnection = {
  ws: null,
  url: DEFAULT_URL,
  status: "disconnected",
  latency: null,
  connectedPayload: null,
  handlers: new Map(),
  storeListeners: new Set(),
  consumers: 0,
  reconnectAttempts: 0,
  maxReconnectAttempts: DEFAULT_MAX_RECONNECT_ATTEMPTS,
  reconnectInterval: DEFAULT_RECONNECT_INTERVAL,
  epoch: 0,
  pingTimer: null,
  reconnectTimer: null,
  lingerTimer: null,
};

function notifyStore(): void {
  for (const listener of shared.storeListeners) listener();
}

function setSharedStatus(status: ConnectionStatus): void {
  shared.status = status;
  notifyStore();
}

function setSharedLatency(latency: number | null): void {
  shared.latency = latency;
  notifyStore();
}

// Stable subscribe/snapshot functions for useSyncExternalStore
function subscribeStore(onStoreChange: () => void): () => void {
  shared.storeListeners.add(onStoreChange);
  return () => shared.storeListeners.delete(onStoreChange);
}

const getStatusSnapshot = (): ConnectionStatus => shared.status;
const getStatusServerSnapshot = (): ConnectionStatus => "disconnected";
const getLatencySnapshot = (): number | null => shared.latency;
const getLatencyServerSnapshot = (): number | null => null;

function clearSharedTimers(): void {
  if (shared.pingTimer) {
    clearInterval(shared.pingTimer);
    shared.pingTimer = null;
  }
  if (shared.reconnectTimer) {
    clearTimeout(shared.reconnectTimer);
    shared.reconnectTimer = null;
  }
}

function sharedConnect(): void {
  if (shared.ws?.readyState === WebSocket.OPEN) return;
  if (shared.ws?.readyState === WebSocket.CONNECTING) return;

  const epoch = ++shared.epoch;
  setSharedStatus("connecting");

  // Ensure anonymous session cookie exists before connecting WS.
  // This guarantees the same playerId across page navigations.
  void ensureAnonymousSession().then(() => {
    // Superseded by a newer connect or a full teardown (#266)
    if (epoch !== shared.epoch) return;
    if (shared.ws?.readyState === WebSocket.OPEN) return;
    if (shared.ws?.readyState === WebSocket.CONNECTING) return;

    const ws = new WebSocket(shared.url);
    shared.ws = ws;

    ws.onopen = () => {
      if (shared.ws !== ws) return;
      setSharedStatus("connected");
      shared.reconnectAttempts = 0;

      shared.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          const msg: WsMessage = {
            type: "system:ping",
            payload: { timestamp: Date.now() },
            timestamp: Date.now(),
          };
          ws.send(JSON.stringify(msg));
        }
      }, PING_INTERVAL);
    };

    ws.onmessage = (event) => {
      if (shared.ws !== ws) return;

      let msg: WsMessage;
      try {
        msg = JSON.parse(event.data as string) as WsMessage;
      } catch {
        return;
      }

      if (msg.type === "system:pong") {
        const payload = msg.payload as { timestamp: number };
        setSharedLatency(Date.now() - payload.timestamp);
        return;
      }

      if (msg.type === "system:connected") {
        shared.connectedPayload = msg.payload as ServerMessages["system:connected"];
      }

      const typeHandlers = shared.handlers.get(msg.type);
      if (typeHandlers) {
        for (const handler of typeHandlers) {
          handler(msg.payload as never);
        }
      }
    };

    ws.onclose = () => {
      if (shared.ws !== ws) return;
      clearSharedTimers();
      shared.ws = null;

      // No consumers left — plain teardown, no reconnect
      if (shared.consumers <= 0) {
        setSharedStatus("disconnected");
        return;
      }

      if (shared.reconnectAttempts < shared.maxReconnectAttempts) {
        setSharedStatus("disconnected");
        shared.reconnectAttempts++;
        shared.reconnectTimer = setTimeout(() => {
          if (shared.consumers > 0) sharedConnect();
        }, shared.reconnectInterval);
      } else {
        setSharedStatus("failed");
      }
    };

    ws.onerror = () => {
      // onclose will fire after onerror, no need to handle here
    };
  });
}

function sharedTeardown(): void {
  shared.epoch++;
  clearSharedTimers();
  if (shared.lingerTimer) {
    clearTimeout(shared.lingerTimer);
    shared.lingerTimer = null;
  }
  shared.reconnectAttempts = shared.maxReconnectAttempts;
  shared.ws?.close();
  shared.ws = null;
  shared.connectedPayload = null;
  setSharedStatus("disconnected");
}

// ─── Hook ────────────────────────────────────────────────────

export function useWebSocket(options: UseWebSocketOptions = {}): UseWebSocketReturn {
  const {
    url = DEFAULT_URL,
    autoConnect = true,
    reconnectInterval = DEFAULT_RECONNECT_INTERVAL,
    maxReconnectAttempts = DEFAULT_MAX_RECONNECT_ATTEMPTS,
  } = options;

  const status = useSyncExternalStore(subscribeStore, getStatusSnapshot, getStatusServerSnapshot);
  const latency = useSyncExternalStore(subscribeStore, getLatencySnapshot, getLatencyServerSnapshot);

  useEffect(() => {
    shared.consumers++;
    if (shared.lingerTimer) {
      clearTimeout(shared.lingerTimer);
      shared.lingerTimer = null;
    }

    shared.url = url;
    shared.reconnectInterval = reconnectInterval;
    shared.maxReconnectAttempts = maxReconnectAttempts;

    if (autoConnect) {
      shared.reconnectAttempts = 0;
      sharedConnect();
    }

    return () => {
      shared.consumers--;

      // Last consumer gone: linger briefly so SPA navigation reuses the
      // socket, then tear down if still unused
      if (shared.consumers <= 0) {
        if (shared.lingerTimer) clearTimeout(shared.lingerTimer);
        shared.lingerTimer = setTimeout(() => {
          shared.lingerTimer = null;
          if (shared.consumers <= 0) {
            sharedTeardown();
          }
        }, LINGER_MS);
      }
    };
  }, [url, autoConnect, reconnectInterval, maxReconnectAttempts]);

  const send = useCallback((type: string, payload: unknown): boolean => {
    if (shared.ws?.readyState !== WebSocket.OPEN) return false;

    const msg: WsMessage = { type, payload, timestamp: Date.now() };
    shared.ws.send(JSON.stringify(msg));
    return true;
  }, []);

  const on = useCallback(
    <T extends ServerMessageType>(type: T, handler: MessageHandler<T>) => {
      if (!shared.handlers.has(type)) {
        shared.handlers.set(type, new Set());
      }
      const handlers = shared.handlers.get(type)!;
      handlers.add(handler as MessageHandler);

      // Replay the one-time connect payload to late subscribers
      if (type === "system:connected" && shared.connectedPayload) {
        const payload = shared.connectedPayload;
        queueMicrotask(() => {
          if (handlers.has(handler as MessageHandler)) {
            (handler as MessageHandler)(payload as never);
          }
        });
      }

      return () => {
        handlers.delete(handler as MessageHandler);
        if (handlers.size === 0) {
          shared.handlers.delete(type);
        }
      };
    },
    [],
  );

  const connect = useCallback(() => {
    shared.reconnectAttempts = 0;
    sharedConnect();
  }, []);

  const disconnect = useCallback(() => {
    sharedTeardown();
  }, []);

  const reconnect = useCallback(() => {
    sharedTeardown();
    shared.reconnectAttempts = 0;
    sharedConnect();
  }, []);

  return { status, send, on, connect, disconnect, reconnect, latency };
}
