import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    passwordResetToken: { updateMany: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  PASSWORD_RESET_LIMIT: { max: 5, windowMs: 3_600_000 },
}));

vi.mock("@/lib/logger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/logger")>();
  return {
    ...actual,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  };
});

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

const TEST_EMAIL = "reset-target@example.com";

function makeRequest(email: string): Request {
  return new Request("http://localhost:3000/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

function allLoggedText(): string {
  return [
    ...vi.mocked(logger.info).mock.calls,
    ...vi.mocked(logger.warn).mock.calls,
    ...vi.mocked(logger.error).mock.calls,
  ]
    .map((call) => JSON.stringify(call))
    .join("\n");
}

describe("POST /api/auth/forgot-password — PII-safe logging (#256)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("never logs the raw email for an existing user", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "u1", email: TEST_EMAIL } as never);

    const res = await POST(makeRequest(TEST_EMAIL));
    expect(res.status).toBe(200);

    const logged = allLoggedText();
    expect(logged).not.toContain(TEST_EMAIL);
  });

  it("never logs the reset URL / token", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "u1", email: TEST_EMAIL } as never);

    await POST(makeRequest(TEST_EMAIL));

    expect(allLoggedText()).not.toContain("/reset-password/");
  });

  it("never logs the raw email for a non-existent user", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null as never);

    const res = await POST(makeRequest(TEST_EMAIL));
    expect(res.status).toBe(200);

    expect(allLoggedText()).not.toContain(TEST_EMAIL);
  });
});
