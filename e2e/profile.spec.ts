import { test, expect } from "@playwright/test";

// ─── Helpers ────────────────────────────────────────────────

const unique = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/**
 * Register and login a test user, returning authenticated page context.
 */
async function registerAndLogin(
  page: import("@playwright/test").Page,
  request: import("@playwright/test").APIRequestContext,
) {
  const id = unique();
  const user = {
    username: `Pu${id}`.slice(0, 20),
    email: `profile-${id}@example.com`,
    password: "SecurePass123!",
  };

  // Register via API
  const res = await request.post("/api/auth/register", {
    data: {
      email: user.email,
      password: user.password,
      displayName: user.username,
    },
  });
  expect(res.status()).toBe(201);

  // Login via UI
  await page.goto("/login");
  await page.fill("#email", user.email);
  await page.fill("#password", user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/lobby", { timeout: 10_000 });

  return user;
}

// ─── Profile Page ───────────────────────────────────────────

test.describe("Profile", () => {
  test("authenticated user can access profile page", async ({ page, request }) => {
    const user = await registerAndLogin(page, request);

    await page.goto("/profile");

    // Profile page should show the user's name
    await expect(page.getByText(user.username)).toBeVisible({ timeout: 10_000 });
  });

  test("profile shows stats section", async ({ page, request }) => {
    await registerAndLogin(page, request);

    await page.goto("/profile");

    // Stats like "Matches Played", "Wins", "Win Rate" should be visible
    await expect(page.getByText("Matches Played", { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Wins", { exact: true })).toBeVisible();
  });

  test("profile shows empty match history for new user", async ({ page, request }) => {
    await registerAndLogin(page, request);

    await page.goto("/profile");

    // New user has no matches
    await expect(page.getByText(/no matches/i)).toBeVisible({ timeout: 10_000 });
  });

  test("profile shows delete account button", async ({ page, request }) => {
    await registerAndLogin(page, request);

    await page.goto("/profile");

    await expect(page.getByRole("button", { name: /delete account/i })).toBeVisible({
      timeout: 10_000,
    });
  });
});
