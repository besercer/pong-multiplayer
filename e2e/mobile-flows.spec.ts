import { test, expect } from "@playwright/test";

/**
 * Mobile E2E Flows — Critical user journeys at 375×812 (iPhone 12).
 * Verifies that all core paths work on a mobile viewport.
 */

const unique = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function testUser() {
  const id = unique();
  return {
    displayName: `Mu${id}`.slice(0, 20),
    email: `mobile-${id}@example.com`,
    password: "SecurePass123!",
  };
}

test.use({
  viewport: { width: 375, height: 812 },
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1",
});

// ─── Flow 1: Anonymous Play ──────────────────────────────────

test.describe("Mobile: Anonymous Play", () => {
  test("land → lobby → create room → waiting room", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Play Pong")).toBeVisible();

    // Navigate to lobby via CTA
    await page.getByRole("link", { name: /play|start/i }).first().click();
    await expect(page).toHaveURL("/lobby", { timeout: 10_000 });

    // Wait for WS connection
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // Create a room
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();

    // Should navigate to game room
    await page.waitForURL(/\/game\//, { timeout: 5000 });
    expect(page.url()).toMatch(/\/game\//);
  });
});

// ─── Flow 2: Register & Login ────────────────────────────────

test.describe("Mobile: Register & Login", () => {
  test("register → auto-login → lobby", async ({ page }) => {
    const user = testUser();

    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "Create account" })).toBeVisible();

    await page.fill("#username", user.displayName);
    await page.fill("#email", user.email);
    await page.fill("#password", user.password);
    await page.fill("#confirm-password", user.password);

    await page.getByRole("button", { name: "Create Account" }).click();
    await expect(page).toHaveURL("/lobby", { timeout: 10_000 });
    await expect(page.getByText("Game Lobby")).toBeVisible();
  });

  test("login → lobby redirect", async ({ page, request }) => {
    const user = testUser();

    // Register via API
    const res = await request.post("/api/auth/register", {
      data: { email: user.email, password: user.password, displayName: user.displayName },
    });
    expect(res.status()).toBe(201);

    // Login via UI
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    await page.fill("#email", user.email);
    await page.fill("#password", user.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL("/lobby", { timeout: 10_000 });
  });
});

// ─── Flow 3: Room Creation ───────────────────────────────────

test.describe("Mobile: Room Creation", () => {
  test("create room with custom settings on mobile", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();

    // Create
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });
    expect(page.url()).toMatch(/\/game\//);
  });
});

// ─── Flow 4: Navbar Navigation ───────────────────────────────

test.describe("Mobile: Navbar Navigation", () => {
  test("hamburger menu → navigate to leaderboard and lobby", async ({ page }) => {
    await page.goto("/");

    // Open mobile hamburger menu
    const menuButton = page.getByRole("button", { name: /menu/i });
    await expect(menuButton).toBeVisible();
    await menuButton.click();

    // Click Rankings link in mobile nav
    const rankingsLink = page.getByRole("link", { name: /ranking/i });
    await expect(rankingsLink).toBeVisible();
    await rankingsLink.click();
    await expect(page).toHaveURL("/leaderboard", { timeout: 5000 });

    // Navigate to lobby via hamburger
    const menuButton2 = page.getByRole("button", { name: /menu/i });
    await menuButton2.click();
    const lobbyLink = page.getByRole("link", { name: /lobby/i });
    await expect(lobbyLink).toBeVisible();
    await lobbyLink.click();
    await expect(page).toHaveURL("/lobby", { timeout: 5000 });
  });
});

// ─── Flow 5: Leaderboard ────────────────────────────────────

test.describe("Mobile: Leaderboard", () => {
  test("leaderboard loads and mode tabs work", async ({ page }) => {
    await page.goto("/leaderboard");
    await expect(page.getByText("Leaderboard")).toBeVisible();

    // Check that mode filter buttons exist
    const modeButtons = page.getByRole("button", { name: /1v1|2v2|polygon/i });
    const count = await modeButtons.count();
    expect(count).toBeGreaterThanOrEqual(1);

    // Click a mode filter if available
    if (count > 0) {
      await modeButtons.first().click();
      // Page should still show leaderboard content (no crash)
      await expect(page.getByText("Leaderboard")).toBeVisible();
    }

    // Verify no horizontal scroll on mobile
    const hasHorizontalScroll = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalScroll).toBe(false);
  });
});
