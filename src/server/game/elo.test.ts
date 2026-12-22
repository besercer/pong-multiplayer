import { describe, it, expect } from "vitest";
import {
  ELO_K_FACTOR,
  ELO_START_RATING,
  expectedScore,
  ratingDelta,
  applyEloResult,
} from "./elo";

describe("ELO rating (#263, ADR-0015)", () => {
  it("constants match ADR-0015", () => {
    expect(ELO_K_FACTOR).toBe(32);
    expect(ELO_START_RATING).toBe(1200);
  });

  it("expected score is 0.5 for equal ratings", () => {
    expect(expectedScore(1200, 1200)).toBeCloseTo(0.5);
  });

  it("expected score approaches 1 for a much stronger player", () => {
    expect(expectedScore(2000, 1200)).toBeGreaterThan(0.98);
    expect(expectedScore(1200, 2000)).toBeLessThan(0.02);
  });

  it("equal-rating win transfers exactly K/2 points", () => {
    expect(ratingDelta(1200, 1200, 1)).toBe(16);
    expect(ratingDelta(1200, 1200, 0)).toBe(-16);
  });

  it("upset win pays more than expected win", () => {
    const upset = ratingDelta(1200, 1400, 1); // underdog wins
    const expected = ratingDelta(1400, 1200, 1); // favorite wins
    expect(upset).toBeGreaterThan(expected);
    expect(upset).toBeGreaterThan(16);
    expect(expected).toBeLessThan(16);
  });

  it("deltas are bounded by K", () => {
    expect(ratingDelta(0, 3000, 1)).toBeLessThanOrEqual(32);
    expect(ratingDelta(3000, 0, 0)).toBeGreaterThanOrEqual(-32);
  });

  it("applyEloResult returns consistent before/after pairs", () => {
    const result = applyEloResult(1300, 1200);
    expect(result.winnerBefore).toBe(1300);
    expect(result.loserBefore).toBe(1200);
    expect(result.winnerAfter).toBeGreaterThan(1300);
    expect(result.loserAfter).toBeLessThan(1200);
  });

  it("rating exchange is near-symmetric around equal ratings", () => {
    const { winnerBefore, winnerAfter, loserBefore, loserAfter } = applyEloResult(1200, 1200);
    expect(winnerAfter - winnerBefore).toBe(16);
    expect(loserAfter - loserBefore).toBe(-16);
  });
});
