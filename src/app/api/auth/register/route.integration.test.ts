import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { POST } from "./route";

// Skip if no DATABASE_URL (unit-test-only CI job)
const DB_AVAILABLE = !!process.env.DATABASE_URL;

function createRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe.skipIf(!DB_AVAILABLE)("POST /api/auth/register — integration", () => {
  const TEST_EMAIL = "integration-register@test.example";
  const TEST_PASSWORD = "securepassword123";
  const TEST_DISPLAY = "IntegTest";

  beforeAll(async () => {
    // Ensure clean state
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  });

  beforeEach(async () => {
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  });

  it("creates a new user and returns 201", async () => {
    const req = createRequest({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      displayName: TEST_DISPLAY,
    });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const json = await res.json();
    expect(json.data).toMatchObject({
      email: TEST_EMAIL,
      displayName: TEST_DISPLAY,
    });
    expect(json.data.id).toBeDefined();
    expect(json.data.createdAt).toBeDefined();

    // Verify user exists in DB
    const user = await prisma.user.findUnique({ where: { email: TEST_EMAIL } });
    expect(user).not.toBeNull();
    expect(user!.displayName).toBe(TEST_DISPLAY);
  });

  it("lowercases and trims email", async () => {
    const req = createRequest({
      email: "  INTEGRATION-register@TEST.EXAMPLE  ",
      password: TEST_PASSWORD,
      displayName: TEST_DISPLAY,
    });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const json = await res.json();
    expect(json.data.email).toBe(TEST_EMAIL);
  });

  it("returns 409 for duplicate email", async () => {
    // Create user first
    const req1 = createRequest({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      displayName: TEST_DISPLAY,
    });
    const res1 = await POST(req1);
    expect(res1.status).toBe(201);

    // Try duplicate
    const req2 = createRequest({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      displayName: "OtherName",
    });
    const res2 = await POST(req2);
    expect(res2.status).toBe(409);

    const json = await res2.json();
    expect(json.error).toContain("already exists");
  });

  it("returns 400 for invalid email", async () => {
    const req = createRequest({
      email: "not-an-email",
      password: TEST_PASSWORD,
      displayName: TEST_DISPLAY,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const json = await res.json();
    expect(json.error).toBe("Validation failed");
    expect(json.details.email).toBeDefined();
  });

  it("returns 400 for short password", async () => {
    const req = createRequest({
      email: TEST_EMAIL,
      password: "short",
      displayName: TEST_DISPLAY,
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const json = await res.json();
    expect(json.details.password).toBeDefined();
  });

  it("returns 400 for invalid display name", async () => {
    const req = createRequest({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      displayName: "a", // too short (min 3)
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const json = await res.json();
    expect(json.details.displayName).toBeDefined();
  });

  it("returns 400 for missing fields", async () => {
    const req = createRequest({});

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("hashes the password (not stored in plain text)", async () => {
    const req = createRequest({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      displayName: TEST_DISPLAY,
    });

    await POST(req);

    const user = await prisma.user.findUnique({ where: { email: TEST_EMAIL } });
    expect(user).not.toBeNull();
    expect(user!.passwordHash).not.toBe(TEST_PASSWORD);
    expect(user!.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt hash format
  });
});
