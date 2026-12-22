import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Mocks ──────────────────────────────────────────────────

const mockAuth = vi.fn();
const mockGetTranslations = vi.fn(() => (key: string) => key);
const mockPrismaMatchCount = vi.fn();
const mockGetLeaderboard = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/lib/leaderboard", () => ({
  getLeaderboard: (...args: unknown[]) => mockGetLeaderboard(...args),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: () => mockGetTranslations(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    match: {
      count: (...args: unknown[]) => mockPrismaMatchCount(...args),
    },
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    ({ type: "a", props: { href, children } }),
}));

vi.mock("@/components/landing/attract-mode", () => ({
  // Pass children through — hero content renders inside the attract shell
  AttractMode: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/components/landing/hex-grid-background", () => ({
  HexGridBackground: () => null,
}));

vi.mock("@/components/landing/quick-match-hero", () => ({
  QuickMatchHero: () => null,
}));

vi.mock("@/components/landing/lobby-live-pill", () => ({
  LobbyLivePill: () => ({ type: "div", props: { "data-mock": "lobby-live-pill" } }),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: Record<string, unknown>) =>
    ({ type: "button", props: { ...props, children } }),
}));

// ─── Import AFTER mocks ─────────────────────────────────────

import HomePage from "./page";

// ─── Tests ──────────────────────────────────────────────────

describe("HomePage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrismaMatchCount.mockResolvedValue(0);
    mockGetLeaderboard.mockResolvedValue({ data: [], total: 0 });
  });

  it("sets isLoggedIn=true when session has user", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } });

    const result = await HomePage();

    // The JSX tree should contain a link to /lobby (not /register)
    const json = JSON.stringify(result);
    expect(json).toContain("hero.goToLobby");
    expect(json).not.toContain("hero.createAccount");
  });

  it("sets isLoggedIn=false when no session", async () => {
    mockAuth.mockResolvedValue(null);

    const result = await HomePage();

    const json = JSON.stringify(result);
    expect(json).toContain("hero.createAccount");
    expect(json).not.toContain("hero.goToLobby");
  });

  it("sets isLoggedIn=false when session has no user", async () => {
    mockAuth.mockResolvedValue({ user: null });

    const result = await HomePage();

    const json = JSON.stringify(result);
    expect(json).toContain("hero.createAccount");
  });

  it("fetches match count from database", async () => {
    mockAuth.mockResolvedValue(null);
    mockPrismaMatchCount.mockResolvedValue(42);

    const result = await HomePage();

    expect(mockPrismaMatchCount).toHaveBeenCalledWith({
      where: { status: "FINISHED" },
    });

    const json = JSON.stringify(result);
    expect(json).toContain("hero.matchesPlayed");
  });

  it("handles match count fetch errors gracefully", async () => {
    mockAuth.mockResolvedValue(null);
    mockPrismaMatchCount.mockRejectedValue(new Error("DB connection failed"));

    // Should not throw — returns 0 as fallback
    const result = await HomePage();
    expect(result).toBeDefined();
  });

  it("does not show match count when count is 0", async () => {
    mockAuth.mockResolvedValue(null);
    mockPrismaMatchCount.mockResolvedValue(0);

    const result = await HomePage();

    const json = JSON.stringify(result);
    // matchCount > 0 guard means this text should not appear
    expect(json).not.toContain("hero.matchesPlayed");
  });

  it("renders the real top 3 players from the leaderboard (#285)", async () => {
    mockAuth.mockResolvedValue(null);
    mockGetLeaderboard.mockResolvedValue({
      data: [
        { rank: 1, id: "u1", displayName: "NeonAce", winRate: 91.5 },
        { rank: 2, id: "u2", displayName: "PixelBrawler", winRate: 74 },
        { rank: 3, id: "u3", displayName: "Schmetterhand", winRate: 68.2 },
      ],
      total: 3,
    });

    const result = await HomePage();

    const json = JSON.stringify(result);
    expect(mockGetLeaderboard).toHaveBeenCalledWith({ sort: "wins", limit: 3 });
    expect(json).toContain("NeonAce");
    expect(json).toContain("Schmetterhand");
    expect(json).toContain("91.5%");
    // The old fake leaderboard names must be gone
    expect(json).not.toContain("ProPlayer");
    expect(json).not.toContain("AceServe");
    expect(json).not.toContain("PongKing");
  });

  it("shows the leaderboard empty state when no players exist (#285)", async () => {
    mockAuth.mockResolvedValue(null);
    mockGetLeaderboard.mockResolvedValue({ data: [], total: 0 });

    const result = await HomePage();

    const json = JSON.stringify(result);
    expect(json).toContain("benefits.leaderboardEmpty");
  });

  it("renders without throwing when the leaderboard query fails (#285)", async () => {
    mockAuth.mockResolvedValue(null);
    mockGetLeaderboard.mockRejectedValue(new Error("DB connection failed"));

    const result = await HomePage();
    expect(result).toBeDefined();
    expect(JSON.stringify(result)).toContain("benefits.leaderboardEmpty");
  });
});
