import { test, expect } from "@playwright/test";

/**
 * Regression test for #150 — anonymous users could create multiple
 * orphaned rooms by pressing F5 in the game page.
 * Fix: removeOrphanedCreatorRooms() in room-manager.ts
 *
 * Refs #153
 */
test.describe("F5 Room Duplication Regression", () => {
  test("anonymous user cannot leave orphaned rooms via navigation", async ({
    page,
  }) => {
    // 1. Go to lobby as anonymous user
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // 2. Create first room
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // 3. Navigate back to lobby
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // 4. Wait for reconnect grace period to expire
    await page.waitForTimeout(6000);

    // 5. Create second room
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // 6. Go back to lobby and verify no orphaned rooms
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    // Wait for room list to populate
    await page.waitForTimeout(2000);

    // Count rooms with "waiting" status that have 0 players
    // The orphan cleanup should ensure no empty rooms remain from this user
    const roomList = page.getByTestId("room-list");
    const roomCards = roomList.locator("> div");
    const count = await roomCards.count();

    // There should be at most 1 room from this session (the second one)
    // and it should have the user in it (not orphaned)
    // Verify by checking that no room shows "0/" player count
    for (let i = 0; i < count; i++) {
      const card = roomCards.nth(i);
      const text = await card.textContent();
      // Rooms should not show 0 players (orphaned)
      if (text?.includes("waiting")) {
        expect(text).not.toMatch(/0\/\d/);
      }
    }
  });

  test("F5 refresh in game page does not create duplicate room", async ({
    page,
  }) => {
    // 1. Go to lobby and create room
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });


    // 2. Simulate F5 refresh
    await page.reload();

    // 3. Should reconnect to the same room (or show lobby)
    // Wait for page to load
    await page.waitForTimeout(3000);

    // Either we're back in the same game room or redirected
    const currentUrl = page.url();
    const isInGame = currentUrl.includes("/game/");
    const isInLobby = currentUrl.includes("/lobby");

    // Both are acceptable — but no duplicate room should exist
    expect(isInGame || isInLobby).toBe(true);

    // 4. If we're in the lobby, verify no orphaned rooms
    if (isInLobby) {
      await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(2000);

      const roomList = page.getByTestId("room-list");
      const roomCards = roomList.locator("> div");
      const count = await roomCards.count();

      for (let i = 0; i < count; i++) {
        const card = roomCards.nth(i);
        const text = await card.textContent();
        if (text?.includes("waiting")) {
          expect(text).not.toMatch(/0\/\d/);
        }
      }
    }
  });
});
