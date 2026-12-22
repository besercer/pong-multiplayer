import { test, expect } from "@playwright/test";

/**
 * Regression for #266: the async WS connect used to leak an untracked
 * duplicate socket per page (StrictMode double-mount), exhausting the
 * per-IP connection limit — the creator then never received game:joined
 * and the game page hung on "Waiting to join...".
 */
test("room creator lands in the waiting room after navigation (#266)", async ({ page }) => {
  await page.goto("/lobby");
  await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

  await page.getByTestId("create-room-button").click();
  await page.getByRole("button", { name: "Medium" }).click();
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/game\//, { timeout: 5000 });

  // game:joined must arrive — the waiting room shows the roster with "you"
  await expect(page.getByText(/you/i).first()).toBeVisible({ timeout: 8000 });
});
