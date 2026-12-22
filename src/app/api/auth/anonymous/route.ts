export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { v4 as uuid } from "uuid";
import { anonymousSchema } from "@/lib/validations/auth";
import { createAnonymousSession, getAnonymousSession } from "@/lib/redis";
import { checkRateLimit, REGISTER_LIMIT } from "@/lib/rate-limit";
import { generateGuestName } from "@/lib/random-name";
import { logger } from "@/lib/logger";
import { generateRequestId } from "@/lib/request-id";

const ANON_COOKIE_MAX_AGE = 24 * 60 * 60; // 24 hours

export async function POST(request: Request) {
  try {
    // Rate limit: reuse register limits (3 per hour per IP)
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
      "unknown";
    const rateResult = await checkRateLimit(`anon:${ip}`, REGISTER_LIMIT);

    if (!rateResult.allowed) {
      return NextResponse.json(
        {
          error: "Too many requests",
          retryAfterMs: rateResult.retryAfterMs,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(rateResult.retryAfterMs / 1000)),
          },
        },
      );
    }

    // Parse optional display name
    let displayName: string;
    const contentType = request.headers.get("content-type");

    if (contentType?.includes("application/json")) {
      const body: unknown = await request.json();
      const result = anonymousSchema.safeParse(body);

      if (!result.success) {
        return NextResponse.json(
          {
            error: "Validation failed",
            details: result.error.flatten().fieldErrors,
          },
          { status: 400 },
        );
      }

      displayName = result.data.displayName ?? generateGuestName();
    } else {
      displayName = generateGuestName();
    }

    // Create session in Redis
    const sessionId = uuid();
    const session = await createAnonymousSession(sessionId, displayName);

    // Set cookie and return session data
    const response = NextResponse.json(
      {
        data: {
          playerId: session.playerId,
          displayName: session.displayName,
          createdAt: session.createdAt,
        },
      },
      { status: 201 },
    );

    response.cookies.set("pong-anon-session", sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: ANON_COOKIE_MAX_AGE,
      path: "/",
    });

    return response;
  } catch (err) {
    const requestId = generateRequestId();
    // Message only: ioredis errors carry the command, and with it the secret session ID
    logger.error({ requestId, err: (err as Error).message }, "Anonymous session creation failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}

// GET: Check if anonymous session exists and is valid
export async function GET(request: Request) {
  try {
    const cookieHeader = request.headers.get("cookie") ?? "";
    const match = cookieHeader.match(/pong-anon-session=([^;]+)/);
    const sessionId = match?.[1];

    if (!sessionId) {
      return NextResponse.json(
        { data: null },
        { status: 200 },
      );
    }

    const session = await getAnonymousSession(sessionId);
    if (!session) {
      // Session expired — clear the cookie
      const response = NextResponse.json(
        { data: null },
        { status: 200 },
      );
      response.cookies.delete("pong-anon-session");
      return response;
    }

    return NextResponse.json({
      data: {
        playerId: session.playerId,
        displayName: session.displayName,
        createdAt: session.createdAt,
      },
    });
  } catch (err) {
    const requestId = generateRequestId();
    // Message only: ioredis errors carry the command, and with it the secret session ID
    logger.error({ requestId, err: (err as Error).message }, "Anonymous session check failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}
