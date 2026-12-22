import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Mocks ──────────────────────────────────────────────────

const mockRedirect = vi.fn();
const mockAuth = vi.fn();
const mockGetTranslations = vi.fn(() => (key: string) => key);

vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => {
    mockRedirect(...args);
    throw new Error("NEXT_REDIRECT"); // redirect() throws in Next.js
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: () => mockGetTranslations(),
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import LoginPage from "./page";

// ─── Tests ──────────────────────────────────────────────────

describe("LoginPage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to /lobby when user is authenticated", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", email: "test@example.com" } });

    await expect(LoginPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/lobby");
  });

  it("does not redirect when user is not authenticated", async () => {
    mockAuth.mockResolvedValue(null);

    const result = await LoginPage();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it("does not redirect when session has no user", async () => {
    mockAuth.mockResolvedValue({ user: null });

    const result = await LoginPage();
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it("fetches session and translations in parallel", async () => {
    mockAuth.mockResolvedValue(null);

    await LoginPage();

    expect(mockAuth).toHaveBeenCalledTimes(1);
    expect(mockGetTranslations).toHaveBeenCalledTimes(1);
  });
});
