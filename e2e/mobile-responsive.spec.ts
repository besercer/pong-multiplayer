import { test, expect } from "@playwright/test";

/**
 * Mobile Responsive + i18n E2E Tests.
 * Tests at 320px viewport (iPhone SE), language switching,
 * and touch target compliance.
 *
 * Refs #198
 */

// ─── Mobile Responsive (320px) ──────────────────────────────

test.describe("Mobile 320px — Layout & Scroll", () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test("landing page has no horizontal scroll at 320px", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const hasHorizontalScroll = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });
    expect(hasHorizontalScroll).toBe(false);
  });

  test("lobby page has no horizontal scroll at 320px", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    const hasHorizontalScroll = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });
    expect(hasHorizontalScroll).toBe(false);
  });

  test("leaderboard page has no horizontal scroll at 320px", async ({
    page,
  }) => {
    await page.goto("/leaderboard");
    await expect(page.getByText("Leaderboard")).toBeVisible();

    const hasHorizontalScroll = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });
    expect(hasHorizontalScroll).toBe(false);
  });

  test("login page has no horizontal scroll at 320px", async ({ page }) => {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");

    const hasHorizontalScroll = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });
    expect(hasHorizontalScroll).toBe(false);
  });

  test("lobby room cards stack vertically at 320px", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    // Create a room so there's at least one card
    await page.getByTestId("create-room-button").click();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Go back to lobby
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    // Room list should not overflow
    const hasOverflow = await page.evaluate(() => {
      const roomList = document.querySelector('[data-testid="room-list"]');
      if (!roomList) return false;
      return roomList.scrollWidth > roomList.clientWidth;
    });
    expect(hasOverflow).toBe(false);
  });
});

// ─── Hamburger Menu Navigation ──────────────────────────────

test.describe("Mobile 320px — Hamburger Menu", () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test("hamburger menu opens and navigates correctly", async ({ page }) => {
    await page.goto("/");

    // Hamburger button should be visible at 320px
    const menuButton = page.getByRole("button", { name: /menu/i });
    await expect(menuButton).toBeVisible();
    await menuButton.click();

    // Navigation links should be visible in drawer
    const lobbyLink = page.getByRole("link", { name: /lobby/i });
    await expect(lobbyLink).toBeVisible();
    await lobbyLink.click();

    await expect(page).toHaveURL("/lobby", { timeout: 5000 });
  });

  test("hamburger menu closes on link click", async ({ page }) => {
    await page.goto("/");

    const menuButton = page.getByRole("button", { name: /menu/i });
    await menuButton.click();

    // Click a nav link
    const rankingsLink = page.getByRole("link", { name: /ranking/i });
    await expect(rankingsLink).toBeVisible();
    await rankingsLink.click();

    // After navigation, menu should close
    await expect(page).toHaveURL("/leaderboard", { timeout: 5000 });
    await page.waitForLoadState("networkidle");

    // Hamburger button should still be visible (drawer closed back to default)
    await expect(menuButton).toBeVisible();
  });
});

// ─── Play Button Always Clickable ────────────────────────────

test.describe("Mobile — Play Button Never Disabled", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("landing page play button is always clickable and navigates to lobby", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");

    // The primary CTA must NEVER be disabled — it should be a link or button
    const playButton = page.getByTestId("quick-match-button").first();
    await expect(playButton).toBeVisible({ timeout: 5000 });
    await expect(playButton).toBeEnabled();

    // Click it — should navigate to lobby (fallback) or open mode picker (WS connected)
    await playButton.click();

    // Either we navigated to lobby OR the mode picker opened
    const wentToLobby = page.url().includes("/lobby");
    const modePicker = page.getByText(/1v1|choose.*mode|Spielmodus/i);
    const modePickerVisible = await modePicker.isVisible().catch(() => false);

    expect(wentToLobby || modePickerVisible).toBe(true);
  });

  test("CTA section play button is also clickable", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("domcontentloaded");

    // Both quick-match-buttons (hero + CTA) must be enabled
    const playButtons = page.getByTestId("quick-match-button");
    const count = await playButtons.count();
    expect(count).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < count; i++) {
      await expect(playButtons.nth(i)).toBeEnabled();
    }
  });
});

// ─── Touch Targets ──────────────────────────────────────────

test.describe("Mobile — Touch Target Compliance", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("lobby buttons meet 44px minimum touch target", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    // Create room button
    const createButton = page.getByTestId("create-room-button");
    const createBox = await createButton.boundingBox();
    expect(createBox).not.toBeNull();
    expect(createBox!.height).toBeGreaterThanOrEqual(44);

    // Quick match button
    const quickMatchButton = page.getByTestId("quick-match-button");
    const qmBox = await quickMatchButton.boundingBox();
    expect(qmBox).not.toBeNull();
    expect(qmBox!.height).toBeGreaterThanOrEqual(44);
  });

  test("leaderboard sort buttons meet 44px minimum", async ({ page }) => {
    await page.goto("/leaderboard");
    await expect(page.getByText("Leaderboard")).toBeVisible();

    // Sort buttons (Wins, Win Rate, etc.)
    const sortButtons = page.getByRole("button", {
      name: /wins|win rate|matches|score/i,
    });
    const count = await sortButtons.count();

    for (let i = 0; i < count; i++) {
      const box = await sortButtons.nth(i).boundingBox();
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

// ─── Language Switch (i18n) ─────────────────────────────────

test.describe("Language Switching", () => {
  test("switch from EN to DE updates page content", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Verify English content first
    await expect(page.getByText("Play Pong")).toBeVisible({ timeout: 5000 });

    // Find and click the DE button
    const deButton = page.getByRole("button", { name: "DE", exact: true });
    await expect(deButton).toBeVisible();
    await deButton.click();

    // Wait for RSC refresh to update content (router.refresh(), not full nav)
    await expect(page.getByText("Spiel Pong")).toBeVisible({ timeout: 10_000 });
  });

  test("language preference persists across navigation", async ({ page }) => {
    await page.goto("/");

    // Switch to DE
    const deButton = page.getByRole("button", { name: "DE", exact: true });
    await deButton.click();

    // Wait for RSC refresh
    await expect(page.getByText("Spiel Pong")).toBeVisible({ timeout: 10_000 });

    // Navigate to another page — locale cookie should persist
    await page.goto("/leaderboard");
    await page.waitForLoadState("networkidle");

    // Page should still be in German (check body text)
    await expect(async () => {
      const body = await page.textContent("body");
      expect(body).toMatch(/Rangliste|Bestenliste|Siege|Spiele/);
    }).toPass({ timeout: 10_000 });
  });

  test("switch back to EN restores English content", async ({ page }) => {
    await page.goto("/");

    // Switch to DE first
    await page.getByRole("button", { name: "DE", exact: true }).click();
    await expect(page.getByText("Spiel Pong")).toBeVisible({ timeout: 10_000 });

    // Switch back to EN
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(page.getByText("Play Pong")).toBeVisible({ timeout: 10_000 });
  });
});

// ─── Game Canvas Fits Mobile ────────────────────────────────

test.describe("Mobile — Game Canvas", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("game canvas does not overflow viewport", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    // Quick Match AI for reliable auto-start
    await page.getByTestId("quick-match-button").click();
    await page.getByTestId("quick-match-mode-ai").click();
    await page.waitForURL(/\/game\//, { timeout: 10_000 });

    // Canvas should be visible (AI game auto-starts)
    const canvas = page.locator("canvas");
    await expect(canvas).toBeVisible({ timeout: 15_000 });

    // Canvas should not overflow viewport width
    const canvasBox = await canvas.boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(canvasBox!.width).toBeLessThanOrEqual(375);

    // No horizontal scroll
    const hasHorizontalScroll = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
      );
    });
    expect(hasHorizontalScroll).toBe(false);
  });
});
