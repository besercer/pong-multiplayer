import { test, expect, type BrowserContext, type Page } from "@playwright/test";

/**
 * Tournament happy path (#270): 4 players (separate browser contexts)
 * create/join a tournament, the creator starts it, and every player is
 * auto-navigated into their round-1 match room. Full bracket progression
 * is covered by tournament-manager unit tests.
 */
test("4 players: create, join, start — everyone lands in a match room", async ({ browser }) => {
  test.slow();

  const contexts: BrowserContext[] = [];
  const pages: Page[] = [];
  try {
    for (let i = 0; i < 4; i++) {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      pages.push(page);
      await page.goto("/tournaments");
      await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });
    }

    const [creator, ...joiners] = pages;

    // Creator creates a 4-player tournament
    await creator.getByLabel("Name (optional)").fill("E2E Cup");
    await creator.getByTestId("tournament-create-button").click();
    await expect(creator.getByText("E2E Cup")).toBeVisible({ timeout: 5000 });

    // The others see it in their live list and join
    for (const page of joiners) {
      await expect(page.getByText("E2E Cup")).toBeVisible({ timeout: 5000 });
      await page.getByRole("button", { name: "Join" }).first().click();
    }

    // Creator opens the bracket page and starts once full
    await creator.getByRole("button", { name: "View" }).first().click();
    await creator.waitForURL(/\/tournaments\/[0-9a-f-]{36}/, { timeout: 5000 });
    const startButton = creator.getByTestId("tournament-start-button");
    await expect(startButton).toBeEnabled({ timeout: 5000 });
    await startButton.click();

    // Everyone is auto-navigated into a round-1 match room
    for (const page of pages) {
      await page.waitForURL(/\/game\//, { timeout: 10_000 });
    }
  } finally {
    for (const context of contexts) {
      await context.close();
    }
  }
});
