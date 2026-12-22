import { test, expect } from "@playwright/test";

// ─── Helpers ────────────────────────────────────────────────

const unique = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function testUser() {
  const id = unique();
  return {
    username: `Tu${id}`.slice(0, 20),
    email: `test-${id}@example.com`,
    password: "SecurePass123!",
  };
}

// ─── Registration ───────────────────────────────────────────

test.describe("Registration", () => {
  test("should register a new user and redirect to lobby", async ({ page }) => {
    const user = testUser();

    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "Create account" })).toBeVisible();

    await page.fill("#username", user.username);
    await page.fill("#email", user.email);
    await page.fill("#password", user.password);
    await page.fill("#confirm-password", user.password);

    await page.getByRole("button", { name: "Create Account" }).click();

    // Should redirect to lobby after auto-login
    await expect(page).toHaveURL("/lobby", { timeout: 10_000 });
    await expect(page.getByText("Game Lobby")).toBeVisible();
  });

  test("should show error for mismatched passwords", async ({ page }) => {
    await page.goto("/register");

    await page.fill("#username", "SomeUser");
    await page.fill("#email", "mismatch@example.com");
    await page.fill("#password", "SecurePass123!");
    await page.fill("#confirm-password", "DifferentPass!");

    await page.getByRole("button", { name: "Create Account" }).click();

    await expect(page.getByText("Passwords do not match")).toBeVisible();
  });

  test("should link to login page", async ({ page }) => {
    await page.goto("/register");

    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/login");
  });
});

// ─── Login ──────────────────────────────────────────────────

test.describe("Login", () => {
  let user: ReturnType<typeof testUser>;

  test.beforeAll(async ({ request }) => {
    user = testUser();
    // Register user via API
    const res = await request.post("/api/auth/register", {
      data: {
        email: user.email,
        password: user.password,
        displayName: user.username,
      },
    });
    expect(res.status()).toBe(201);
  });

  test("should login with valid credentials and redirect to lobby", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    await page.fill("#email", user.email);
    await page.fill("#password", user.password);

    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL("/lobby", { timeout: 10_000 });
    await expect(page.getByText("Game Lobby")).toBeVisible();
  });

  test("should show error for invalid credentials", async ({ page }) => {
    await page.goto("/login");

    await page.fill("#email", "nonexistent@example.com");
    await page.fill("#password", "WrongPassword123!");

    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Invalid email or password")).toBeVisible();
  });

  test("should link to register page", async ({ page }) => {
    await page.goto("/login");

    await page.getByRole("link", { name: "Register" }).click();
    await expect(page).toHaveURL("/register");
  });

  test("should allow guest access via 'Play as Guest' link", async ({ page }) => {
    await page.goto("/login");

    await page.getByRole("link", { name: "Play as Guest" }).click();
    await expect(page).toHaveURL("/lobby");
  });
});
