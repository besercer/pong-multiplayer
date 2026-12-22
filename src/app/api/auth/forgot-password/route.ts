export const dynamic = "force-dynamic";

import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forgotPasswordSchema } from "@/lib/validations/auth";
import { checkRateLimit, PASSWORD_RESET_LIMIT } from "@/lib/rate-limit";
import { logger, maskEmail } from "@/lib/logger";
import { generateRequestId } from "@/lib/request-id";

const TOKEN_EXPIRY_MS = 60 * 60 * 1000; // 1 hour

function getClientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rateLimitResult = await checkRateLimit(
      `forgot-password:${ip}`,
      PASSWORD_RESET_LIMIT,
    );

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { error: "Too many password reset attempts. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.ceil(rateLimitResult.retryAfterMs / 1000),
            ),
          },
        },
      );
    }

    const body: unknown = await request.json();
    const result = forgotPasswordSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const email = result.data.email;

    // Always return success to prevent email enumeration
    const genericResponse = NextResponse.json({
      data: { message: "If an account with this email exists, a password reset link has been generated. Check the server console." },
    });

    // Check if user exists (don't reveal result to client)
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      logger.info({ email: maskEmail(email) }, "Password reset requested for non-existent email");
      return genericResponse;
    }

    // Invalidate any existing unused tokens for this email
    await prisma.passwordResetToken.updateMany({
      where: { email, usedAt: null },
      data: { usedAt: new Date() },
    });

    // Generate secure token
    const token = randomUUID();
    const expiresAt = new Date(Date.now() + TOKEN_EXPIRY_MS);

    await prisma.passwordResetToken.create({
      data: { email, token, expiresAt },
    });

    // Dev mode: log the reset URL to console
    const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
    const resetUrl = `${baseUrl}/reset-password/${token}`;

    // The reset URL is a live credential — never log it in production (#256)
    logger.info(
      { email: maskEmail(email) },
      "Password reset token generated",
    );

    // Log to stdout only in development (prevents PII leak in production logs)
    if (process.env.NODE_ENV === "development") {
      console.log("\n╔══════════════════════════════════════════════════╗");
      console.log("║          PASSWORD RESET LINK (Dev Mode)          ║");
      console.log("╠══════════════════════════════════════════════════╣");
      console.log(`║ Email: ${email}`);
      console.log(`║ URL:   ${resetUrl}`);
      console.log(`║ Expires: ${expiresAt.toISOString()}`);
      console.log("╚══════════════════════════════════════════════════╝\n");
    }

    return genericResponse;
  } catch (error) {
    const requestId = generateRequestId();
    logger.error({ requestId, err: error }, "Forgot password failed");
    return NextResponse.json(
      { error: "Internal server error", requestId },
      { status: 500 },
    );
  }
}
