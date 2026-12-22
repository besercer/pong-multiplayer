import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Mocks ──────────────────────────────────────────────────

const mockRedirect = vi.fn();
const mockAuth = vi.fn();
const mockGetTranslations = vi.fn(() => (key: string) => key);

vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => {
    mockRedirect(...args);
    throw new Error("NEXT_REDIRECT");
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: () => mockGetTranslations(),
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import RegisterPage from "./page";

// ─── Tests ──────────────────────────────────────────────────

describe("RegisterPage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to /lobby when user is authenticated", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", email: "test@example.com" } });

    await expect(RegisterPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/lobby");
  });

  it("does not redirect when user is not authenticated", async () => {
    mockAuth.mockResolvedValue(null);

    const result = await RegisterPage();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it("does not redirect when session has no user", async () => {
    mockAuth.mockResolvedValue({ user: null });

    const result = await RegisterPage();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(result).toBeDefined();
  });
});
