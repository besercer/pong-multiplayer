import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import type { IncomingMessage } from "http";

// Mock @auth/core/jwt before importing ws-auth
vi.mock("@auth/core/jwt", () => ({
  decode: vi.fn(),
}));

// Mock logger to suppress output
vi.mock("../lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
  maskEmail: (e: string) => e,
  maskIp: (ip: string) => ip,
}));

// We must use dynamic import because ws-auth reads NEXTAUTH_SECRET at module level
let parseCookies: typeof import("./ws-auth").parseCookies;
let getClientIp: typeof import("./ws-auth").getClientIp;
let decodeSessionToken: typeof import("./ws-auth").decodeSessionToken;
let decodeMock: ReturnType<typeof vi.fn>;

beforeAll(async () => {
  // Set env BEFORE the module is loaded
  process.env.NEXTAUTH_SECRET = "test-secret-for-unit-tests-minimum-32-chars";

  // Force fresh module evaluation with the env var set
  vi.resetModules();
  const wsAuth = await import("./ws-auth");
  parseCookies = wsAuth.parseCookies;
  getClientIp = wsAuth.getClientIp;
  decodeSessionToken = wsAuth.decodeSessionToken;

  const jwtModule = await import("@auth/core/jwt");
  decodeMock = jwtModule.decode as ReturnType<typeof vi.fn>;
});

// ─── parseCookies ─────────────────────────────────────────────

describe("parseCookies", () => {
  it("parses a standard cookie header", () => {
    const result = parseCookies("a=1; b=2; c=3");
    expect(result).toEqual({ a: "1", b: "2", c: "3" });
  });

  it("handles values with equals signs", () => {
    const result = parseCookies("token=abc=def=ghi; name=test");
    expect(result).toEqual({ token: "abc=def=ghi", name: "test" });
  });

  it("returns empty object for undefined", () => {
    expect(parseCookies(undefined)).toEqual({});
  });

  it("returns empty object for empty string", () => {
    expect(parseCookies("")).toEqual({});
  });

  it("trims whitespace from keys and values", () => {
    const result = parseCookies("  key  =  value  ;  other  =  data  ");
    expect(result).toEqual({ key: "value", other: "data" });
  });

  it("handles single cookie without semicolons", () => {
    const result = parseCookies("session=abc123");
    expect(result).toEqual({ session: "abc123" });
  });
});

// ─── getClientIp ──────────────────────────────────────────────

describe("getClientIp", () => {
  function makeReq(headers: Record<string, string | undefined>, remoteAddress?: string): IncomingMessage {
    return {
      headers,
      socket: { remoteAddress },
    } as unknown as IncomingMessage;
  }

  it("extracts first IP from x-forwarded-for", () => {
    const req = makeReq({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" });
    expect(getClientIp(req)).toBe("1.2.3.4");
  });

  it("trims whitespace from forwarded IP", () => {
    const req = makeReq({ "x-forwarded-for": "  10.0.0.1  " });
    expect(getClientIp(req)).toBe("10.0.0.1");
  });

  it("falls back to socket.remoteAddress when no x-forwarded-for", () => {
    const req = makeReq({}, "192.168.1.1");
    expect(getClientIp(req)).toBe("192.168.1.1");
  });

  it("returns 'unknown' when no IP available", () => {
    const req = makeReq({}, undefined);
    expect(getClientIp(req)).toBe("unknown");
  });

  it("handles IPv6 addresses", () => {
    const req = makeReq({}, "::1");
    expect(getClientIp(req)).toBe("::1");
  });
});

// ─── decodeSessionToken ───────────────────────────────────────

describe("decodeSessionToken", () => {
  beforeEach(() => {
    decodeMock.mockReset();
  });

  it("returns decoded session for valid token", async () => {
    decodeMock.mockResolvedValue({
      id: "user-123",
      email: "test@example.com",
      name: "Test User",
    });

    const result = await decodeSessionToken("valid-token", false);
    expect(result).toEqual({
      id: "user-123",
      email: "test@example.com",
      name: "Test User",
    });
  });

  it("uses secure cookie salt when isSecureCookie is true", async () => {
    decodeMock.mockResolvedValue({ id: "u1", email: "e@x.com", name: "N" });

    await decodeSessionToken("token", true);
    expect(decodeMock).toHaveBeenCalledWith(
      expect.objectContaining({ salt: "__Secure-authjs.session-token" }),
    );
  });

  it("uses non-secure cookie salt when isSecureCookie is false", async () => {
    decodeMock.mockResolvedValue({ id: "u1", email: "e@x.com", name: "N" });

    await decodeSessionToken("token", false);
    expect(decodeMock).toHaveBeenCalledWith(
      expect.objectContaining({ salt: "authjs.session-token" }),
    );
  });

  it("returns null when decoded token has no id", async () => {
    decodeMock.mockResolvedValue({ email: "no-id@test.com" });

    const result = await decodeSessionToken("token", false);
    expect(result).toBeNull();
  });

  it("returns null when decode throws", async () => {
    decodeMock.mockRejectedValue(new Error("Invalid token"));

    const result = await decodeSessionToken("bad-token", false);
    expect(result).toBeNull();
  });

  it("defaults email to empty string when missing", async () => {
    decodeMock.mockResolvedValue({ id: "u1", name: "Test" });

    const result = await decodeSessionToken("token", false);
    expect(result?.email).toBe("");
  });

  it("defaults name to empty string when missing", async () => {
    decodeMock.mockResolvedValue({ id: "u1", email: "e@x.com" });

    const result = await decodeSessionToken("token", false);
    expect(result?.name).toBe("");
  });
});
