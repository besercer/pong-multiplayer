// ─── Extracted WS Security Functions (testable) ─────────────

/**
 * Check if the request origin is in the allowed origins list.
 * If origin is undefined (e.g. server-to-server, non-browser), allow by default.
 */
export function isOriginAllowed(
  origin: string | undefined,
  allowedOrigins: string[],
): boolean {
  if (!origin) return true;
  return allowedOrigins.includes(origin);
}

/**
 * Check if the IP has not exceeded the maximum connection limit.
 * Returns true if the connection should be allowed.
 */
export function checkConnectionLimit(
  ip: string,
  connections: Map<string, number>,
  max: number,
): boolean {
  const current = connections.get(ip) ?? 0;
  return current < max;
}

/**
 * Release one connection slot for the IP. Safe to call for unknown IPs.
 */
export function releaseConnectionSlot(
  ip: string,
  connections: Map<string, number>,
): void {
  const count = connections.get(ip) ?? 1;
  if (count <= 1) {
    connections.delete(ip);
  } else {
    connections.set(ip, count - 1);
  }
}

/**
 * Check if the client's message rate is within limits.
 * Cleans up timestamps older than 1 second.
 * Returns true if the message should be allowed.
 */
export function checkMessageRate(
  timestamps: number[],
  maxRate: number,
  now?: number,
): boolean {
  const currentTime = now ?? Date.now();

  // Remove timestamps older than 1 second (mutates in place)
  let writeIdx = 0;
  for (let i = 0; i < timestamps.length; i++) {
    if (currentTime - timestamps[i] < 1000) {
      timestamps[writeIdx++] = timestamps[i];
    }
  }
  timestamps.length = writeIdx;

  return timestamps.length < maxRate;
}
