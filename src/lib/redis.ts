import Redis from "ioredis";
import { v4 as uuid } from "uuid";
import { logger } from "./logger";

// ─── Redis Client (Singleton) ───────────────────────────────
// Used for: anonymous sessions, rate limiting (future), pub/sub (future)

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

let redis: Redis | null = null;

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        if (times > 5) return null; // stop retrying after 5 attempts
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
    });

    redis.on("error", (err) => {
      logger.error({ err: err.message }, "Redis connection error");
    });

    redis.on("connect", () => {
      logger.info("Redis connected");
    });
  }

  return redis;
}

// ─── Anonymous Session Helpers ──────────────────────────────

const ANON_SESSION_PREFIX = "anon:session:";
const ANON_SESSION_TTL = 24 * 60 * 60; // 24 hours in seconds

export interface AnonymousSession {
  /** Secret: whoever knows it is this guest. Never send it to clients or log it. */
  sessionId: string;
  /** Public identity, visible to every other player. */
  playerId: string;
  displayName: string;
  createdAt: number;
}

export async function createAnonymousSession(
  sessionId: string,
  displayName: string,
): Promise<AnonymousSession> {
  const r = getRedis();
  const session: AnonymousSession = {
    sessionId,
    playerId: uuid(),
    displayName,
    createdAt: Date.now(),
  };

  await r.set(
    `${ANON_SESSION_PREFIX}${sessionId}`,
    JSON.stringify(session),
    "EX",
    ANON_SESSION_TTL,
  );

  return session;
}

export async function getAnonymousSession(
  sessionId: string,
): Promise<AnonymousSession | null> {
  const r = getRedis();
  const data = await r.get(`${ANON_SESSION_PREFIX}${sessionId}`);
  if (!data) return null;

  try {
    const session = JSON.parse(data) as Partial<AnonymousSession>;
    // Sessions from before playerId existed have a publicly known sessionId
    return session.playerId ? (session as AnonymousSession) : null;
  } catch {
    return null;
  }
}

export async function deleteAnonymousSession(
  sessionId: string,
): Promise<void> {
  const r = getRedis();
  await r.del(`${ANON_SESSION_PREFIX}${sessionId}`);
}

export async function refreshAnonymousSession(
  sessionId: string,
): Promise<boolean> {
  const r = getRedis();
  const result = await r.expire(
    `${ANON_SESSION_PREFIX}${sessionId}`,
    ANON_SESSION_TTL,
  );
  return result === 1;
}

// ─── Cleanup ────────────────────────────────────────────────

export async function disconnectRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
