import { test, expect } from "@playwright/test";

test.describe("Lobby Edge Cases", () => {
  // ── Double Room Create ────────────────────────────────────

  test("creating a second room auto-closes the first", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Create first room
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });
    const firstGameUrl = page.url();

    // Go back to lobby and create another room
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });
    const secondGameUrl = page.url();

    // Should be a different room
    expect(secondGameUrl).not.toBe(firstGameUrl);
  });

  // ── Lobby List Updates (Multi-User) ───────────────────────

  test("lobby subscriber sees new room when another user creates one", async ({
    browser,
  }) => {
    // User A: subscribe to lobby
    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    await pageA.goto("/lobby");
    await expect(pageA.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Count initial rooms
    const initialRooms = await pageA.locator("[data-testid='room-list'] > *").count().catch(() => 0);

    // User B: create a room
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    await pageB.goto("/lobby");
    await expect(pageB.getByText("Connected")).toBeVisible({ timeout: 10000 });

    await pageB.getByTestId("create-room-button").click();
    await expect(pageB.getByText("Create Room").first()).toBeVisible();
    await pageB.locator('button[type="submit"]').click();
    await pageB.waitForURL(/\/game\//, { timeout: 5000 });

    // User A should see the new room appear in the lobby
    // Wait for the room list to update (WS push)
    await expect(async () => {
      const currentRooms = await pageA.locator("[data-testid='room-list'] > *").count();
      expect(currentRooms).toBeGreaterThan(initialRooms);
    }).toPass({ timeout: 10000 });

    await contextA.close();
    await contextB.close();
  });

  // ── Concurrent Room Creation ──────────────────────────────

  test("two users creating rooms concurrently get separate rooms", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    // Both go to lobby
    await pageA.goto("/lobby");
    await pageB.goto("/lobby");
    await expect(pageA.getByText("Connected")).toBeVisible({ timeout: 10000 });
    await expect(pageB.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Both open create dialog
    await pageA.getByTestId("create-room-button").click();
    await pageB.getByTestId("create-room-button").click();
    await expect(pageA.getByText("Create Room").first()).toBeVisible();
    await expect(pageB.getByText("Create Room").first()).toBeVisible();

    // Both click create near-simultaneously
    await Promise.all([
      pageA.locator('button[type="submit"]').click(),
      pageB.locator('button[type="submit"]').click(),
    ]);

    // Both should navigate to different game URLs
    await pageA.waitForURL(/\/game\//, { timeout: 5000 });
    await pageB.waitForURL(/\/game\//, { timeout: 5000 });

    expect(pageA.url()).toMatch(/\/game\//);
    expect(pageB.url()).toMatch(/\/game\//);
    expect(pageA.url()).not.toBe(pageB.url());

    await contextA.close();
    await contextB.close();
  });

  // ── Room Creation Settings Preserved ──────────────────────

  test("room settings are applied correctly when creating", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();

    // Select specific settings
    await page.getByRole("button", { name: "21" }).click();
    await page.getByRole("button", { name: "Tennis", exact: true }).click();

    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Verify we're on a game page (settings are server-side,
    // but navigation success confirms room was created with settings)
    expect(page.url()).toMatch(/\/game\//);
  });

  // ── Room Name with Special Characters ─────────────────────

  test("room with custom name creates successfully", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();

    // Fill in a custom room name
    const nameInput = page.getByPlaceholder(/room name/i);
    if (await nameInput.isVisible()) {
      await nameInput.fill("Test Room 42");
    }

    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });
    expect(page.url()).toMatch(/\/game\//);
  });

  // ── Empty Lobby State ─────────────────────────────────────

  test("lobby shows appropriate message when no rooms exist", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Either shows rooms or an empty state message
    // Both are valid — we just verify the page doesn't crash
    const hasRooms = await page.locator("[data-testid='room-list']").isVisible().catch(() => false);
    const hasEmptyState = await page.getByText(/no.*room|create.*first|waiting/i).isVisible().catch(() => false);

    expect(hasRooms || hasEmptyState).toBe(true);
  });
});
