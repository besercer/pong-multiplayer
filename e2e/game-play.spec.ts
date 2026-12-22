import { test, expect } from "@playwright/test";

/**
 * Game Play Flow — E2E tests for waiting room and game features.
 *
 * NOTE: Full AI game completion requires WS auth cookie to cross from
 * port 3000 (Next.js) to port 3001 (WS server). In dev mode, anonymous
 * users get new UUIDs per WS connection, preventing "Start with AI".
 * Tests focus on room creation + waiting room features.
 *
 * Refs #196
 */

test.describe("Game Play Flow", () => {
  test("create room shows waiting room with paddle colors and share link", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("create-room-button").click();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Waiting room should show paddle color picker
    await expect(page.getByText(/paddle color/i)).toBeVisible({ timeout: 10_000 });

    // Copy Room Link button
    await expect(page.getByText(/copy room link/i)).toBeVisible({ timeout: 5000 });

    // Leave button
    await expect(page.getByText(/leave/i).first()).toBeVisible({ timeout: 5000 });
  });

  test("leave room returns to lobby", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("create-room-button").click();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Wait for waiting room to load
    await expect(page.getByText(/paddle color/i)).toBeVisible({ timeout: 10_000 });

    const leaveButton = page.getByRole("button", { name: "Leave Room" });
    await expect(leaveButton).toBeVisible({ timeout: 5000 });
    await leaveButton.click();

    await expect(page).toHaveURL("/lobby", { timeout: 10_000 });
  });

  test("game room shows connection latency badge", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("create-room-button").click();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Connection latency badge (e.g. "0ms", "5ms", or "connected")
    const statusBadge = page.locator("text=/\\d+ms|connected/i");
    await expect(statusBadge.first()).toBeVisible({ timeout: 10_000 });
  });
});
