import { describe, it, expect } from "vitest";
import robots from "./robots";

describe("robots", () => {
  it("returns robots config with rules", () => {
    const config = robots();
    expect(config.rules).toBeDefined();
  });

  it("allows public routes", () => {
    const config = robots();
    const rules = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(rules?.allow).toContain("/");
    expect(rules?.allow).toContain("/lobby");
    expect(rules?.allow).toContain("/leaderboard");
  });

  it("disallows auth and game routes", () => {
    const config = robots();
    const rules = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    const disallow = rules?.disallow;
    expect(disallow).toContain("/login");
    expect(disallow).toContain("/register");
    expect(disallow).toContain("/game/");
    expect(disallow).toContain("/api/");
  });

  it("includes sitemap URL", () => {
    const config = robots();
    expect(config.sitemap).toContain("/sitemap.xml");
  });
});
