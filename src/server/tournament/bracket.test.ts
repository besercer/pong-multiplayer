import { describe, it, expect } from "vitest";
import {
  createBracket,
  recordResult,
  champion,
  readyMatches,
  totalRounds,
  isTournamentSize,
  type BracketParticipant,
} from "./bracket";

function participants(count: number): BracketParticipant[] {
  return Array.from({ length: count }, (_, i) => ({
    playerId: `p${i + 1}`,
    displayName: `Player ${i + 1}`,
    seed: i + 1,
  }));
}

describe("createBracket (#270)", () => {
  it("builds a 4-player bracket: 2 ready + 1 pending final", () => {
    const bracket = createBracket(participants(4), 4);
    expect(bracket).toHaveLength(3);
    expect(readyMatches(bracket)).toHaveLength(2);
    expect(bracket.find((m) => m.round === 2)!.status).toBe("pending");
  });

  it("builds an 8-player bracket: 4 + 2 + 1 matches", () => {
    const bracket = createBracket(participants(8), 8);
    expect(bracket).toHaveLength(7);
    expect(bracket.filter((m) => m.round === 1)).toHaveLength(4);
    expect(bracket.filter((m) => m.round === 2)).toHaveLength(2);
    expect(bracket.filter((m) => m.round === 3)).toHaveLength(1);
  });

  it("pairs adjacent seeds in round 1", () => {
    const bracket = createBracket(participants(4), 4);
    const first = bracket.find((m) => m.round === 1 && m.slot === 0)!;
    expect(first.p1).toBe("p1");
    expect(first.p2).toBe("p2");
  });

  it("rejects wrong participant counts", () => {
    expect(() => createBracket(participants(3), 4)).toThrow();
  });

  it("validates tournament sizes", () => {
    expect(isTournamentSize(4)).toBe(true);
    expect(isTournamentSize(8)).toBe(true);
    expect(isTournamentSize(6)).toBe(false);
    expect(totalRounds(8)).toBe(3);
  });
});

describe("recordResult (#270)", () => {
  it("advances winners and readies the next round when both slots fill", () => {
    const bracket = createBracket(participants(4), 4);

    recordResult(bracket, 1, 0, "p1");
    const final = bracket.find((m) => m.round === 2)!;
    expect(final.p1).toBe("p1");
    expect(final.status).toBe("pending"); // p2 side still open

    recordResult(bracket, 1, 1, "p4");
    expect(final.p2).toBe("p4");
    expect(final.status).toBe("ready");
  });

  it("is idempotent — the first recorded result wins", () => {
    const bracket = createBracket(participants(4), 4);
    recordResult(bracket, 1, 0, "p1");
    recordResult(bracket, 1, 0, "p2");
    expect(bracket.find((m) => m.round === 1 && m.slot === 0)!.winnerId).toBe("p1");
  });

  it("supports walkovers", () => {
    const bracket = createBracket(participants(4), 4);
    const match = recordResult(bracket, 1, 0, "p2", "walkover");
    expect(match.status).toBe("walkover");
    expect(bracket.find((m) => m.round === 2)!.p1).toBe("p2");
  });

  it("crowns a champion after the final", () => {
    const bracket = createBracket(participants(4), 4);
    expect(champion(bracket, 4)).toBeNull();
    recordResult(bracket, 1, 0, "p1");
    recordResult(bracket, 1, 1, "p3");
    recordResult(bracket, 2, 0, "p3");
    expect(champion(bracket, 4)).toBe("p3");
  });

  it("runs a full 8-player tournament to completion", () => {
    const bracket = createBracket(participants(8), 8);
    for (const match of bracket.filter((m) => m.round === 1)) {
      recordResult(bracket, 1, match.slot, match.p1!);
    }
    for (const match of bracket.filter((m) => m.round === 2)) {
      recordResult(bracket, 2, match.slot, match.p1!);
    }
    const final = bracket.find((m) => m.round === 3)!;
    expect(final.status).toBe("ready");
    recordResult(bracket, 3, 0, final.p2!);
    expect(champion(bracket, 8)).toBe(final.p2);
  });
});
