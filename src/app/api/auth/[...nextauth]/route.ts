export const dynamic = "force-dynamic";

import { handlers } from "@/lib/auth";
import { type NextRequest, NextResponse } from "next/server";
import { checkRateLimit, LOGIN_LIMIT } from "@/lib/rate-limit";

type NextAuthRouteHandler = (
  req: NextRequest,
  ctx: { params: Promise<{ nextauth: string[] }> },
) => Promise<Response>;

export const GET = handlers.GET;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> },
) {
  // Rate limit credentials login attempts
  const url = new URL(request.url);
  if (url.pathname.includes("/callback/credentials")) {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";

    const result = await checkRateLimit(`login:${ip}`, LOGIN_LIMIT);

    if (!result.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(result.retryAfterMs / 1000)),
          },
        },
      );
    }
  }

  // Forward both request and route context to NextAuth
  // NextAuth needs context.params.nextauth to determine the auth action
  return (handlers.POST as NextAuthRouteHandler)(request, context);
}
