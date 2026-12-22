import { describe, it, expect } from "vitest";
import { deriveMySideIndex, isEliminated } from "./polygon-client-helpers";
import type { PolygonPlayerState } from "@/types/game";

function makePlayer(overrides: Partial<PolygonPlayerState> = {}): PolygonPlayerState {
  return {
    playerId: "p1",
    displayName: "P1",
    sideIndex: 0,
    paddlePos: 0.5,
    paddleLength: 0.25,
    goalsConceded: 0,
    eliminated: false,
    paddleColor: "#f0f0f0",
    ...overrides,
  };
}

describe("deriveMySideIndex (#275)", () => {
  it("falls back to the join-time index while state has no players", () => {
    expect(deriveMySideIndex([], "p1", 2)).toBe(2);
  });

  it("returns the live side index from game state", () => {
    const players = [makePlayer({ playerId: "p1", sideIndex: 3 })];
    expect(deriveMySideIndex(players, "p1", 0)).toBe(3);
  });

  it("tracks re-assigned side index after a polygon reshape", () => {
    // joined at side 4, reshape moved the player to side 1
    const players = [makePlayer({ playerId: "p1", sideIndex: 1 })];
    expect(deriveMySideIndex(players, "p1", 4)).toBe(1);
  });

  it("returns null once the player is eliminated", () => {
    const players = [makePlayer({ playerId: "p1", sideIndex: 2, eliminated: true })];
    expect(deriveMySideIndex(players, "p1", 2)).toBeNull();
  });
});

describe("isEliminated (#275)", () => {
  it("is false while the player is active", () => {
    expect(isEliminated([makePlayer()], "p1")).toBe(false);
  });

  it("is true after elimination", () => {
    expect(isEliminated([makePlayer({ eliminated: true })], "p1")).toBe(true);
  });

  it("is false for unknown players", () => {
    expect(isEliminated([makePlayer()], "someone-else")).toBe(false);
  });
});
