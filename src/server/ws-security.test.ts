import { describe, it, expect } from "vitest";
import {
  isOriginAllowed,
  checkConnectionLimit,
  checkMessageRate,
  releaseConnectionSlot,
} from "./ws-security";

// ─── isOriginAllowed ──────────────────────────────────────────

describe("isOriginAllowed", () => {
  const allowed = ["https://example.com", "https://other.com", "http://localhost:3000"];

  it("allows origin in the allowed list", () => {
    expect(isOriginAllowed("https://example.com", allowed)).toBe(true);
  });

  it("allows another origin in the list", () => {
    expect(isOriginAllowed("http://localhost:3000", allowed)).toBe(true);
  });

  it("rejects origin not in the allowed list", () => {
    expect(isOriginAllowed("https://evil.com", allowed)).toBe(false);
  });

  it("allows undefined origin (server-to-server / non-browser)", () => {
    expect(isOriginAllowed(undefined, allowed)).toBe(true);
  });

  it("rejects with empty allowed origins", () => {
    expect(isOriginAllowed("https://example.com", [])).toBe(false);
  });

  it("rejects partial match (substring)", () => {
    expect(isOriginAllowed("https://example.com.evil", allowed)).toBe(false);
  });

  it("is case-sensitive", () => {
    expect(isOriginAllowed("HTTPS://EXAMPLE.COM", allowed)).toBe(false);
  });
});

// ─── checkConnectionLimit ─────────────────────────────────────

describe("checkConnectionLimit", () => {
  it("allows connection when under limit", () => {
    const map = new Map([["1.2.3.4", 3]]);
    expect(checkConnectionLimit("1.2.3.4", map, 5)).toBe(true);
  });

  it("allows connection at one below limit", () => {
    const map = new Map([["1.2.3.4", 4]]);
    expect(checkConnectionLimit("1.2.3.4", map, 5)).toBe(true);
  });

  it("rejects connection at limit", () => {
    const map = new Map([["1.2.3.4", 5]]);
    expect(checkConnectionLimit("1.2.3.4", map, 5)).toBe(false);
  });

  it("rejects connection over limit", () => {
    const map = new Map([["1.2.3.4", 10]]);
    expect(checkConnectionLimit("1.2.3.4", map, 5)).toBe(false);
  });

  it("allows first connection from new IP", () => {
    const map = new Map<string, number>();
    expect(checkConnectionLimit("5.6.7.8", map, 5)).toBe(true);
  });

  it("does not modify the map", () => {
    const map = new Map([["1.2.3.4", 3]]);
    checkConnectionLimit("1.2.3.4", map, 5);
    expect(map.get("1.2.3.4")).toBe(3);
  });
});

// ─── checkMessageRate ─────────────────────────────────────────

describe("checkMessageRate", () => {
  it("allows messages under the rate limit", () => {
    const timestamps = Array.from({ length: 119 }, (_, i) => 1000 + i);
    expect(checkMessageRate(timestamps, 120, 1500)).toBe(true);
  });

  it("rejects messages at the rate limit", () => {
    const timestamps = Array.from({ length: 120 }, (_, i) => 1000 + i);
    expect(checkMessageRate(timestamps, 120, 1500)).toBe(false);
  });

  it("cleans up timestamps older than 1 second", () => {
    const timestamps = [100, 200, 300, 1500, 1600];
    const result = checkMessageRate(timestamps, 120, 2000);
    expect(result).toBe(true);
    // Old timestamps (100, 200, 300) should be removed
    expect(timestamps).toEqual([1500, 1600]);
  });

  it("allows messages when all timestamps are old", () => {
    const timestamps = Array.from({ length: 200 }, (_, i) => i);
    expect(checkMessageRate(timestamps, 120, 5000)).toBe(true);
    expect(timestamps.length).toBe(0);
  });

  it("works with empty timestamp array", () => {
    const timestamps: number[] = [];
    expect(checkMessageRate(timestamps, 120, 1000)).toBe(true);
  });

  it("respects the maxRate parameter", () => {
    const timestamps = [900, 910, 920];
    expect(checkMessageRate(timestamps, 3, 1000)).toBe(false);
    expect(checkMessageRate([900, 910], 3, 1000)).toBe(true);
  });

  it("uses Date.now() when now is not provided", () => {
    const timestamps: number[] = [];
    // Should not throw and should return true for empty
    expect(checkMessageRate(timestamps, 120)).toBe(true);
  });
});

describe("releaseConnectionSlot (#251)", () => {
  it("decrements the count for an IP with multiple connections", () => {
    const connections = new Map([["1.2.3.4", 3]]);
    releaseConnectionSlot("1.2.3.4", connections);
    expect(connections.get("1.2.3.4")).toBe(2);
  });

  it("removes the entry when the last connection is released", () => {
    const connections = new Map([["1.2.3.4", 1]]);
    releaseConnectionSlot("1.2.3.4", connections);
    expect(connections.has("1.2.3.4")).toBe(false);
  });

  it("is safe for unknown IPs", () => {
    const connections = new Map<string, number>();
    releaseConnectionSlot("9.9.9.9", connections);
    expect(connections.size).toBe(0);
  });

  it("release after limit frees a slot for a new connection", () => {
    const connections = new Map<string, number>([["1.2.3.4", 5]]);
    expect(checkConnectionLimit("1.2.3.4", connections, 5)).toBe(false);
    releaseConnectionSlot("1.2.3.4", connections);
    expect(checkConnectionLimit("1.2.3.4", connections, 5)).toBe(true);
  });
});
