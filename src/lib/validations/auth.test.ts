import { describe, it, expect } from "vitest";
import { anonymousSchema, registerSchema, loginSchema } from "./auth";

describe("Auth Validation Schemas", () => {
  describe("anonymousSchema", () => {
    it("accepts empty object (display name is optional)", () => {
      const result = anonymousSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("accepts valid display name", () => {
      const result = anonymousSchema.safeParse({ displayName: "TestPlayer" });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.displayName).toBe("TestPlayer");
      }
    });

    it("accepts display names with hyphens and underscores", () => {
      const result = anonymousSchema.safeParse({ displayName: "Cool_Player-1" });
      expect(result.success).toBe(true);
    });

    it("rejects display name too short", () => {
      const result = anonymousSchema.safeParse({ displayName: "A" });
      expect(result.success).toBe(false);
    });

    it("rejects display name too long", () => {
      const result = anonymousSchema.safeParse({
        displayName: "A".repeat(21),
      });
      expect(result.success).toBe(false);
    });

    it("rejects display name with special characters", () => {
      const result = anonymousSchema.safeParse({ displayName: "Player@#$" });
      expect(result.success).toBe(false);
    });

    it("rejects display name with spaces", () => {
      const result = anonymousSchema.safeParse({ displayName: "My Name" });
      expect(result.success).toBe(false);
    });
  });

  describe("registerSchema", () => {
    const validInput = {
      email: "test@example.com",
      password: "securepass123",
      displayName: "TestUser",
    };

    it("accepts valid registration data", () => {
      const result = registerSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it("normalizes email to lowercase", () => {
      const result = registerSchema.safeParse({
        ...validInput,
        email: "TEST@EXAMPLE.COM",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe("test@example.com");
      }
    });

    it("rejects invalid email", () => {
      const result = registerSchema.safeParse({
        ...validInput,
        email: "not-an-email",
      });
      expect(result.success).toBe(false);
    });

    it("rejects short password", () => {
      const result = registerSchema.safeParse({
        ...validInput,
        password: "short",
      });
      expect(result.success).toBe(false);
    });

    it("rejects short display name", () => {
      const result = registerSchema.safeParse({
        ...validInput,
        displayName: "AB",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("loginSchema", () => {
    it("accepts valid login data", () => {
      const result = loginSchema.safeParse({
        email: "user@example.com",
        password: "password123",
      });
      expect(result.success).toBe(true);
    });

    it("normalizes email to lowercase", () => {
      const result = loginSchema.safeParse({
        email: "USER@EXAMPLE.COM",
        password: "password123",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe("user@example.com");
      }
    });

    it("rejects empty password", () => {
      const result = loginSchema.safeParse({
        email: "user@example.com",
        password: "",
      });
      expect(result.success).toBe(false);
    });
  });
});
