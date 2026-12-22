import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// ─── Accessibility Tests ────────────────────────────────────

test.describe("Accessibility (axe-core)", () => {
  test("home page has no critical a11y violations", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Real-time Pong/i })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    const critical = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(critical).toEqual([]);
  });

  test("login page has no critical a11y violations", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    const critical = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(critical).toEqual([]);
  });

  test("register page has no critical a11y violations", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "Create account" })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    const critical = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(critical).toEqual([]);
  });

  test("lobby page has no critical a11y violations", async ({ page }) => {
    await page.goto("/lobby");
    await expect(page.getByText("Game Lobby")).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    const critical = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(critical).toEqual([]);
  });

  test("privacy page has no critical a11y violations", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    const critical = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(critical).toEqual([]);
  });
});

// ─── data-testid Selectors ──────────────────────────────────

test.describe("data-testid selectors", () => {
  test("home page has data-testid on key elements", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByTestId("hero-section")).toBeVisible();
    // quick-match-button appears twice (hero + insert-coin CTA) — check the hero one
    await expect(page.getByTestId("quick-match-button").first()).toBeVisible();
    await expect(page.getByTestId("features-section")).toBeVisible();
  });

  test("lobby page has data-testid on key elements", async ({ page }) => {
    await page.goto("/lobby");

    await expect(page.getByTestId("create-room-button")).toBeVisible();
    await expect(page.getByTestId("room-list")).toBeVisible();
  });

  test("login page uses data-testid selectors", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByTestId("email-input")).toBeVisible();
    await expect(page.getByTestId("password-input")).toBeVisible();
    await expect(page.getByTestId("login-submit")).toBeVisible();
  });
});
