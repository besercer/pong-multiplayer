// ─── Tournament Bracket (PONG-33, ADR-0016) ──────────────────
// Pure single-elimination bracket logic — no I/O, fully unit-tested.

export interface BracketParticipant {
  playerId: string;
  displayName: string;
  seed: number;
}

export type BracketMatchStatus = "pending" | "ready" | "playing" | "done" | "walkover";

export interface BracketMatch {
  round: number; // 1 = first round
  slot: number; // position within the round
  p1: string | null; // playerId
  p2: string | null;
  winnerId: string | null;
  status: BracketMatchStatus;
}

export const TOURNAMENT_SIZES = [4, 8] as const;
export type TournamentSize = (typeof TOURNAMENT_SIZES)[number];

export function isTournamentSize(size: number): size is TournamentSize {
  return (TOURNAMENT_SIZES as readonly number[]).includes(size);
}

export function totalRounds(size: TournamentSize): number {
  return Math.log2(size);
}

/**
 * Build the full bracket for the given participants (length === size).
 * Round 1 is seeded in join order: seed 1 vs 2, 3 vs 4, …
 * Later rounds start as pending with empty player slots.
 */
export function createBracket(participants: BracketParticipant[], size: TournamentSize): BracketMatch[] {
  if (participants.length !== size) {
    throw new Error(`Bracket needs exactly ${size} participants, got ${participants.length}`);
  }

  const sorted = [...participants].sort((a, b) => a.seed - b.seed);
  const matches: BracketMatch[] = [];

  // Round 1: pair adjacent seeds
  for (let slot = 0; slot < size / 2; slot++) {
    matches.push({
      round: 1,
      slot,
      p1: sorted[slot * 2].playerId,
      p2: sorted[slot * 2 + 1].playerId,
      winnerId: null,
      status: "ready",
    });
  }

  // Later rounds: empty
  const rounds = totalRounds(size);
  for (let round = 2; round <= rounds; round++) {
    const count = size / Math.pow(2, round);
    for (let slot = 0; slot < count; slot++) {
      matches.push({ round, slot, p1: null, p2: null, winnerId: null, status: "pending" });
    }
  }

  return matches;
}

function findMatch(bracket: BracketMatch[], round: number, slot: number): BracketMatch | undefined {
  return bracket.find((m) => m.round === round && m.slot === slot);
}

/**
 * Record a match result and advance the winner into the next round.
 * Mutates the bracket in place. Marks the next-round match "ready" once
 * both slots are filled. Returns the updated match.
 */
export function recordResult(
  bracket: BracketMatch[],
  round: number,
  slot: number,
  winnerId: string,
  status: "done" | "walkover" = "done",
): BracketMatch {
  const match = findMatch(bracket, round, slot);
  if (!match) throw new Error(`No bracket match at round ${round}, slot ${slot}`);
  if (match.winnerId) return match; // idempotent — first result wins

  match.winnerId = winnerId;
  match.status = status;

  const next = findMatch(bracket, round + 1, Math.floor(slot / 2));
  if (next) {
    if (slot % 2 === 0) next.p1 = winnerId;
    else next.p2 = winnerId;
    if (next.p1 && next.p2) next.status = "ready";
  }

  return match;
}

/** The champion's playerId once the final is decided, else null. */
export function champion(bracket: BracketMatch[], size: TournamentSize): string | null {
  const final = findMatch(bracket, totalRounds(size), 0);
  return final?.winnerId ?? null;
}

/** All matches that are ready to be played (both players known, not started). */
export function readyMatches(bracket: BracketMatch[]): BracketMatch[] {
  return bracket.filter((m) => m.status === "ready" && m.p1 !== null && m.p2 !== null);
}
