// ─── Redis Sliding Window Rate Limiter ──────────────────────
// Uses sorted sets for precise sliding window counting.
// Fails open (allows request) if Redis is unavailable.

import { getRedis } from "./redis";
import { logger } from "./logger";

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

const RATE_LIMIT_PREFIX = "ratelimit:";

// Atomic Lua script: clean expired → count → conditionally add → set TTL
// Returns: [allowed (0|1), remaining, retryAfterMs]
const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, 0, now - window)

local count = redis.call('ZCARD', key)

if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryAfter = 0
  if #oldest >= 2 then
    retryAfter = tonumber(oldest[2]) + window - now
  end
  return {0, 0, math.max(retryAfter, 0)}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window)

return {1, limit - count - 1, 0}
`;

export async function checkRateLimit(
  key: string,
  config: RateLimitConfig,
): Promise<{ allowed: boolean; remaining: number; retryAfterMs: number }> {
  try {
    const redis = getRedis();
    const now = Date.now();
    const member = `${now}:${Math.random().toString(36).slice(2, 8)}`;
    const fullKey = `${RATE_LIMIT_PREFIX}${key}`;

    const result = (await redis.eval(
      SLIDING_WINDOW_SCRIPT,
      1,
      fullKey,
      String(now),
      String(config.windowMs),
      String(config.maxRequests),
      member,
    )) as [number, number, number];

    return {
      allowed: result[0] === 1,
      remaining: result[1],
      retryAfterMs: result[2],
    };
  } catch (error) {
    logger.error({ err: error }, "Redis rate limit error, failing open");
    return { allowed: true, remaining: config.maxRequests, retryAfterMs: 0 };
  }
}

// ─── Preset Configs ──────────────────────────────────────────
// Configurable via environment variables for testing/deployment flexibility.

/** 10 registrations per hour per IP (override: RATE_LIMIT_REGISTER_MAX) */
export const REGISTER_LIMIT: RateLimitConfig = {
  windowMs: 3_600_000,
  maxRequests: Number(process.env.RATE_LIMIT_REGISTER_MAX) || 10,
};

/** 10 login attempts per minute per IP (override: RATE_LIMIT_LOGIN_MAX) */
export const LOGIN_LIMIT: RateLimitConfig = {
  windowMs: 60_000,
  maxRequests: Number(process.env.RATE_LIMIT_LOGIN_MAX) || 10,
};

/** 5 password reset requests per hour per IP (override: RATE_LIMIT_RESET_MAX) */
export const PASSWORD_RESET_LIMIT: RateLimitConfig = {
  windowMs: 3_600_000,
  maxRequests: Number(process.env.RATE_LIMIT_RESET_MAX) || 5,
};
