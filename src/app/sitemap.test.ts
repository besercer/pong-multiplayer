import { describe, it, expect } from "vitest";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("returns an array of routes", () => {
    const entries = sitemap();
    expect(Array.isArray(entries)).toBe(true);
    expect(entries.length).toBeGreaterThan(0);
  });

  it("includes the homepage at priority 1", () => {
    const entries = sitemap();
    const home = entries.find((e) => e.url.endsWith("/") || !e.url.includes("/", e.url.indexOf("//") + 2));
    expect(home).toBeDefined();
    expect(home?.priority).toBe(1);
  });

  it("includes lobby, leaderboard, and privacy", () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.includes("/lobby"))).toBe(true);
    expect(urls.some((u) => u.includes("/leaderboard"))).toBe(true);
    expect(urls.some((u) => u.includes("/privacy"))).toBe(true);
  });

  it("does not include auth or game routes", () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.includes("/login"))).toBe(false);
    expect(urls.some((u) => u.includes("/register"))).toBe(false);
    expect(urls.some((u) => u.includes("/game"))).toBe(false);
  });
});
