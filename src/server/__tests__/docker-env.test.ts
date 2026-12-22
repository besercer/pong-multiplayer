import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

// ─── Helpers ─────────────────────────────────────────────────

const ROOT = resolve(__dirname, "../../..");

function readFile(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf-8");
}

function extractEnvVarsFromCompose(content: string): string[] {
  // Match ${VAR_NAME} and ${VAR_NAME:-default} patterns
  const matches = content.matchAll(/\$\{([A-Z_][A-Z0-9_]*)(?::-[^}]*)?\}/g);
  return [...new Set([...matches].map((m) => m[1]))];
}

function extractEnvVarsFromEnvFile(content: string): string[] {
  return content
    .split("\n")
    .filter((line) => /^[A-Z_][A-Z0-9_]*=/.test(line.trim()))
    .map((line) => line.trim().split("=")[0]);
}

// ─── Tests ───────────────────────────────────────────────────

describe("Docker environment configuration", () => {
  const composeProd = readFile("docker-compose.prod.yml");
  const envExample = readFile(".env.production.example");
  // composeVars extracted for potential future alignment checks
  void extractEnvVarsFromCompose(composeProd);
  const exampleVars = extractEnvVarsFromEnvFile(envExample);

  describe("docker-compose.prod.yml completeness", () => {
    // Required vars that MUST be in docker-compose.prod.yml
    const requiredVars = [
      "POSTGRES_PASSWORD",
      "NEXTAUTH_URL",
      "NEXTAUTH_SECRET",
      "ALLOWED_ORIGINS",
    ];

    it.each(requiredVars)("references required var %s", (varName) => {
      expect(composeProd).toContain(varName);
    });

    it("references NEXT_PUBLIC_WS_URL as build arg", () => {
      // NEXT_PUBLIC_WS_URL is baked at build time via build args, not runtime env
      expect(composeProd).toContain("NEXT_PUBLIC_WS_URL");
    });
  });

  describe(".env.production.example completeness", () => {
    it("contains all required production variables", () => {
      const requiredVars = [
        "POSTGRES_PASSWORD",
        "NEXTAUTH_URL",
        "NEXTAUTH_SECRET",
        "NEXT_PUBLIC_WS_URL",
        "ALLOWED_ORIGINS",
      ];

      for (const v of requiredVars) {
        expect(exampleVars, `Missing ${v} in .env.production.example`).toContain(v);
      }
    });

    it("includes example values (no empty assignments)", () => {
      const lines = envExample
        .split("\n")
        .filter((line) => /^[A-Z_][A-Z0-9_]*=/.test(line.trim()));

      for (const line of lines) {
        const [key, ...valueParts] = line.split("=");
        const value = valueParts.join("=");
        expect(value.length, `${key} has empty value in .env.production.example`).toBeGreaterThan(0);
      }
    });
  });

  describe("compose and env file alignment", () => {
    it("all env.production.example vars are referenced in docker-compose.prod.yml", () => {
      // Vars from .env.production.example that should be referenced in compose
      // (either as env vars or build args)
      const missing = exampleVars.filter(
        (v) => !composeProd.includes(v),
      );
      expect(
        missing,
        `Variables in .env.production.example but not in docker-compose.prod.yml: ${missing.join(", ")}`,
      ).toEqual([]);
    });
  });

  describe("security checks", () => {
    it("NEXTAUTH_SECRET placeholder is not a real secret", () => {
      const secretLine = envExample
        .split("\n")
        .find((line) => line.startsWith("NEXTAUTH_SECRET="));

      expect(secretLine).toBeDefined();
      // Should contain a placeholder, not a real secret
      const value = secretLine!.split("=").slice(1).join("=");
      expect(value).toMatch(/CHANGE|GENERATE|REPLACE|example|placeholder/i);
    });

    it("POSTGRES_PASSWORD placeholder is not a real password", () => {
      const passwordLine = envExample
        .split("\n")
        .find((line) => line.startsWith("POSTGRES_PASSWORD="));

      expect(passwordLine).toBeDefined();
      const value = passwordLine!.split("=").slice(1).join("=");
      expect(value).toMatch(/CHANGE|GENERATE|REPLACE|example|placeholder/i);
    });

    it("docker-compose.prod.yml does not expose database port to host", () => {
      // DB service should NOT have ports mapping in production
      const dbSection = composeProd.split(/^\s*db:/m)[1]?.split(/^\s*\w+:/m)[0] ?? "";
      expect(dbSection).not.toMatch(/ports:/);
    });

    it("docker-compose.prod.yml does not expose redis port to host", () => {
      const redisSection = composeProd.split(/^\s*redis:/m)[1]?.split(/^\s*\w+:/m)[0] ?? "";
      expect(redisSection).not.toMatch(/ports:/);
    });
  });

  describe("healthchecks", () => {
    it("app service has a healthcheck", () => {
      expect(composeProd).toMatch(/healthcheck:[\s\S]*?test:.*health/);
    });

    it("db service has a healthcheck", () => {
      expect(composeProd).toMatch(/pg_isready/);
    });

    it("redis service has a healthcheck", () => {
      expect(composeProd).toMatch(/redis-cli.*ping/);
    });
  });
});
