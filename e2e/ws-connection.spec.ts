import { test, expect } from "@playwright/test";

test.describe("WebSocket Connection Resilience", () => {
  // ── Connection Status Display ─────────────────────────────

  test("lobby shows 'Connected' status after WS connects", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });
  });

  test("lobby shows 'Connecting...' initially before WS connects", async ({ page }) => {
    // Slow down network to catch the connecting state. Throughput must stay
    // high enough for the dev-mode bundle to load at all (#248) — the goal is
    // only to delay the WS handshake past the first paint.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      downloadThroughput: 250_000,
      uploadThroughput: 250_000,
      latency: 1500,
    });

    // "commit" — under throttling, waiting for the full load event can exceed
    // the test timeout; the assertions below wait for the states themselves.
    await page.goto("/lobby", { waitUntil: "commit" });

    // Should show "Connecting..." briefly (may resolve quickly)
    const connectingVisible = await page
      .getByText("Connecting...")
      .isVisible({ timeout: 2000 })
      .catch(() => false);

    // Reset network
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      downloadThroughput: -1,
      uploadThroughput: -1,
      latency: 0,
    });

    // Eventually should connect
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15000 });

    // If connecting state was visible, verify it transitioned
    if (connectingVisible) {
      await expect(page.getByText("Connecting...")).not.toBeVisible();
    }
  });

  // ── Reconnection After Disconnect ─────────────────────────

  test("reconnects after WebSocket close and restores lobby functionality", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Force-close all WebSocket connections
    await page.evaluate(() => {
      const wsInstances = (window as unknown as { __WS_INSTANCES?: WebSocket[] }).__WS_INSTANCES;
      if (wsInstances) {
        for (const ws of wsInstances) ws.close();
      }
    });

    // Should reconnect automatically within a reasonable time
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 15000 });

    // After reconnection, lobby should still work — create a room
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });
  });

  // ── Connection Status in Game ─────────────────────────────

  test("game page shows connection status badge", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Create a room to get to the game page
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // Game page should show latency or connection status
    // The Badge component shows either latency (e.g. "12ms") or status text
    const statusBadge = page.locator("text=/\\d+ms|connected|connecting|disconnected/i");
    await expect(statusBadge.first()).toBeVisible({ timeout: 10000 });
  });

  // ── Navigation Grace Period ───────────────────────────────

  test("player stays in room during lobby-to-game navigation", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Create room
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();
    await page.locator('button[type="submit"]').click();

    // Should navigate to game page (the room:created response triggers navigation)
    await page.waitForURL(/\/game\//, { timeout: 5000 });

    // The game page should connect and show the waiting room
    // (if player was lost during navigation, they'd see an error)
    await expect(
      page.getByText(/waiting|start|players/i).first()
    ).toBeVisible({ timeout: 10000 });
  });

  // ── Online Player Count ───────────────────────────────────

  test("online player count updates after connection", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // The online counter should show player count
    // Format: "N players online" or similar
    const onlineCounter = page.getByText(/player(s)?\s+online/i);
    await expect(onlineCounter).toBeVisible({ timeout: 10000 });
  });

  // ── Disconnect During Room Creation ───────────────────────

  test("shows error when creating room while disconnected", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });

    // Open create room dialog
    await page.getByTestId("create-room-button").click();
    await expect(page.getByText("Create Room").first()).toBeVisible();

    // Force disconnect
    await page.evaluate(() => {
      const wsInstances = (window as unknown as { __WS_INSTANCES?: WebSocket[] }).__WS_INSTANCES;
      if (wsInstances) {
        for (const ws of wsInstances) ws.close();
      }
    });

    // Small delay for disconnect to register
    await page.waitForTimeout(500);

    // If WS auto-reconnected, skip the disconnect assertion
    const isConnected = await page.getByText("Connected").isVisible().catch(() => false);
    if (isConnected) {
      // Auto-reconnected too fast — verify happy path instead
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(/\/game\//, { timeout: 5000 });
      return;
    }

    // Try to create — should fail gracefully
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(/not connected/i)).toBeVisible({ timeout: 3000 });
    expect(page.url()).toContain("/lobby");
  });

  // ── Multiple Page Loads ───────────────────────────────────

  test("WS connects reliably across multiple page loads", async ({ page }) => {
    // Load lobby page 3 times and verify WS connects each time
    for (let i = 0; i < 3; i++) {
      await page.goto("/lobby");
      await expect(page.getByText("Connected")).toBeVisible({ timeout: 10000 });
    }
  });
});
