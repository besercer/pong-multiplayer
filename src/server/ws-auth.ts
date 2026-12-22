import type { IncomingMessage } from "http";
import { decode } from "@auth/core/jwt";
import { logger } from "../lib/logger";

// ─── Config ──────────────────────────────────────────────────

const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;

if (!NEXTAUTH_SECRET) {
  logger.warn("NEXTAUTH_SECRET not set — JWT decode will fail for authenticated users");
}

// ─── Types ───────────────────────────────────────────────────

export interface DecodedSession {
  id: string;
  email: string;
  name: string;
}

// ─── Auth Functions ──────────────────────────────────────────

export async function decodeSessionToken(
  token: string,
  isSecureCookie: boolean,
): Promise<DecodedSession | null> {
  if (!NEXTAUTH_SECRET) return null;

  try {
    const salt = isSecureCookie
      ? "__Secure-authjs.session-token"
      : "authjs.session-token";

    const decoded = await decode({ token, secret: NEXTAUTH_SECRET, salt });
    if (!decoded || typeof decoded.id !== "string") return null;

    return {
      id: decoded.id as string,
      email: (decoded.email as string) ?? "",
      name: (decoded.name as string) ?? "",
    };
  } catch (err) {
    logger.error({ err: (err as Error).message }, "JWT decode failed");
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const pair of cookieHeader.split(";")) {
    const [key, ...rest] = pair.trim().split("=");
    if (key) {
      cookies[key.trim()] = rest.join("=").trim();
    }
  }
  return cookies;
}

export function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress ?? "unknown";
}
