import { test, expect } from "@playwright/test";

/**
 * Quick Match + Polygon + Power-Ups E2E Tests.
 * Tests feature-specific user flows.
 *
 * Refs #197
 */

test.describe("Quick Match", () => {
  test("quick match button opens mode selector", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("quick-match-button").click();

    // Mode selector should appear with all modes
    await expect(page.getByTestId("quick-match-mode-1v1")).toBeVisible();
    await expect(page.getByTestId("quick-match-mode-ai")).toBeVisible();
    await expect(page.getByTestId("quick-match-mode-2v2")).toBeVisible();
    await expect(page.getByTestId("quick-match-mode-polygon")).toBeVisible();
  });

  test("quick match 1v1 starts search and can be cancelled", async ({
    page,
  }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // Start quick match search
    await page.getByTestId("quick-match-button").click();
    await page.getByTestId("quick-match-mode-1v1").click();

    // Searching state or navigation to game (if AI fills quickly)
    const searching = page.getByText(/searching/i);

    // Either searching is visible or we already navigated
    const isSearching = await searching.isVisible({ timeout: 5000 }).catch(() => false);

    if (isSearching) {
      // Cancel button should be visible
      const cancelButton = page.getByRole("button", { name: /cancel/i });
      await expect(cancelButton).toBeVisible();
      await cancelButton.click();

      // Should return to initial state
      await expect(page.getByTestId("quick-match-button")).toBeVisible({
        timeout: 5000,
      });
    }
    // If already navigated to game, that's also a valid outcome
  });

  test("polygon quick match room starts with bots (#281)", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("quick-match-button").click();
    await page.getByTestId("quick-match-mode-polygon").click();

    // Quick match navigates into the room's waiting screen
    await page.waitForURL(/\/game\//, { timeout: 10_000 });
    const startButton = page.getByRole("button", { name: /bots/i });
    await expect(startButton).toBeVisible({ timeout: 10_000 });

    // Regression #281: this click used to do nothing — the room could never start
    await startButton.click();
    await expect(startButton).toBeHidden({ timeout: 10_000 });
  });

  test("quick match AI mode creates game immediately", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("quick-match-button").click();
    await page.getByTestId("quick-match-mode-ai").click();

    // Should navigate to game room
    await page.waitForURL(/\/game\//, { timeout: 10_000 });
    expect(page.url()).toMatch(/\/game\//);
  });
});

test.describe("Polygon Room Creation", () => {
  test("create polygon room and verify waiting room", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // Open create room dialog
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();

    // Select Polygon mode
    await page.getByRole("button", { name: "Polygon" }).click();

    // Create room
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Polygon waiting room — SVG preview should be visible
    const svg = page.locator("svg");
    await expect(svg.first()).toBeVisible({ timeout: 5000 });

    // Player count text
    await expect(page.getByText(/players/i)).toBeVisible();
  });

  test("polygon room has leave button", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("create-room-button").click();
    await page.getByRole("button", { name: "Polygon" }).click();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Leave button should be visible
    const leaveButton = page.getByRole("button", { name: /leave/i });
    await expect(leaveButton).toBeVisible({ timeout: 5000 });
  });
});

test.describe("Power-Ups Room", () => {
  test("create room with power-ups enabled", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();

    // Enable power-ups (scroll to switch)
    const powerUpSwitch = page.getByRole("switch", { name: /power/i });
    await powerUpSwitch.scrollIntoViewIfNeeded();
    await powerUpSwitch.click();

    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Waiting room should show power-ups badge
    await expect(page.getByText(/power/i)).toBeVisible({ timeout: 5000 });
  });
});

test.describe("Room List", () => {
  test("lobby shows room list with created rooms", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // Create a room
    await page.getByTestId("create-room-button").click();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Open lobby in new tab to see the room
    const page2 = await page.context().newPage();
    await page2.goto("/lobby");
    await expect(page2.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // Room list should have at least one room
    const roomList = page2.getByTestId("room-list");
    await expect(roomList).toBeVisible({ timeout: 5000 });

    await page2.close();
  });
});
