import { describe, it, expect } from "vitest";
import { evaluateAchievements, type AwardContext } from "./award-engine";

function ctx(overrides: Partial<AwardContext> = {}): AwardContext {
  return {
    gameMode: "1v1",
    scoreLimit: 5,
    isWinner: true,
    opponentBestScore: 3,
    rounds: [],
    mySide: "left",
    totals: { wins: 1, matches: 1 },
    lastResults: [true],
    unlocked: new Set(),
    ...overrides,
  };
}

describe("evaluateAchievements (#264)", () => {
  it("awards first-win on a win", () => {
    expect(evaluateAchievements(ctx())).toContain("first-win");
  });

  it("does not award first-win on a loss", () => {
    expect(evaluateAchievements(ctx({ isWinner: false }))).not.toContain("first-win");
  });

  it("never re-awards unlocked achievements", () => {
    const result = evaluateAchievements(ctx({ unlocked: new Set(["first-win"]) }));
    expect(result).not.toContain("first-win");
  });

  it("awards wins-10 and wins-50 at their thresholds", () => {
    expect(evaluateAchievements(ctx({ totals: { wins: 10, matches: 20 } }))).toContain("wins-10");
    expect(evaluateAchievements(ctx({ totals: { wins: 9, matches: 20 } }))).not.toContain("wins-10");
    expect(evaluateAchievements(ctx({ totals: { wins: 50, matches: 80 } }))).toContain("wins-50");
  });

  it("awards matches-100 regardless of result", () => {
    const result = evaluateAchievements(
      ctx({ isWinner: false, totals: { wins: 30, matches: 100 } }),
    );
    expect(result).toContain("matches-100");
  });

  it("awards flawless only for shutout wins outside polygon", () => {
    expect(evaluateAchievements(ctx({ opponentBestScore: 0 }))).toContain("flawless");
    expect(evaluateAchievements(ctx({ opponentBestScore: 1 }))).not.toContain("flawless");
    expect(
      evaluateAchievements(ctx({ opponentBestScore: 0, gameMode: "polygon" })),
    ).not.toContain("flawless");
    expect(
      evaluateAchievements(ctx({ opponentBestScore: 0, isWinner: false })),
    ).not.toContain("flawless");
  });

  it("awards marathon for wins at score limit 21", () => {
    expect(evaluateAchievements(ctx({ scoreLimit: 21 }))).toContain("marathon");
    expect(evaluateAchievements(ctx({ scoreLimit: 11 }))).not.toContain("marathon");
  });

  it("awards streak-5 only for five straight wins", () => {
    expect(
      evaluateAchievements(ctx({ lastResults: [true, true, true, true, true] })),
    ).toContain("streak-5");
    expect(
      evaluateAchievements(ctx({ lastResults: [true, true, false, true, true] })),
    ).not.toContain("streak-5");
    expect(evaluateAchievements(ctx({ lastResults: [true, true, true] }))).not.toContain(
      "streak-5",
    );
  });

  it("awards comeback after trailing 0:3", () => {
    const rounds = [
      { scorerSide: "right" },
      { scorerSide: "right" },
      { scorerSide: "right" },
      { scorerSide: "left" },
      { scorerSide: "left" },
      { scorerSide: "left" },
      { scorerSide: "left" },
    ];
    expect(evaluateAchievements(ctx({ rounds }))).toContain("comeback");
    // Trailing only 0:2 → no comeback
    expect(
      evaluateAchievements(ctx({ rounds: rounds.slice(1) })),
    ).not.toContain("comeback");
    // Lost despite comeback attempt → no comeback
    expect(evaluateAchievements(ctx({ rounds, isWinner: false }))).not.toContain("comeback");
  });

  it("awards polygon achievements", () => {
    expect(
      evaluateAchievements(ctx({ gameMode: "polygon", polygonPlayerCount: 4 })),
    ).toContain("polygon-champ");
    expect(
      evaluateAchievements(ctx({ gameMode: "polygon", polygonPlayerCount: 6 })),
    ).toContain("polygon-crowd");
    expect(
      evaluateAchievements(ctx({ gameMode: "polygon", polygonPlayerCount: 5 })),
    ).not.toContain("polygon-crowd");
  });

  it("awards team-player for 2v2 wins", () => {
    expect(evaluateAchievements(ctx({ gameMode: "2v2" }))).toContain("team-player");
    expect(
      evaluateAchievements(ctx({ gameMode: "2v2", isWinner: false })),
    ).not.toContain("team-player");
  });
});
