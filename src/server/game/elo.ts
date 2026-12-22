// ─── ELO Rating (ADR-0015) ───────────────────────────────────
// Classic ELO, K=32, start 1200. Rated: 1v1 human-vs-human between
// registered players only.

export const ELO_K_FACTOR = 32;
export const ELO_START_RATING = 1200;

/** Expected score for a player against an opponent (0..1). */
export function expectedScore(ownRating: number, opponentRating: number): number {
  return 1 / (1 + Math.pow(10, (opponentRating - ownRating) / 400));
}

/**
 * Rating delta for one player. `score` is 1 for a win, 0 for a loss.
 * The loser's delta is the negation when computed with score 0 —
 * deltas are symmetric only for equal ratings, so both sides compute
 * their own delta from the same pre-match ratings.
 */
export function ratingDelta(ownRating: number, opponentRating: number, score: 0 | 1): number {
  return Math.round(ELO_K_FACTOR * (score - expectedScore(ownRating, opponentRating)));
}

export interface EloUpdate {
  winnerBefore: number;
  winnerAfter: number;
  loserBefore: number;
  loserAfter: number;
}

/** Apply one rated result to a winner/loser rating pair. */
export function applyEloResult(winnerRating: number, loserRating: number): EloUpdate {
  const winnerAfter = winnerRating + ratingDelta(winnerRating, loserRating, 1);
  const loserAfter = loserRating + ratingDelta(loserRating, winnerRating, 0);
  return {
    winnerBefore: winnerRating,
    winnerAfter,
    loserBefore: loserRating,
    loserAfter,
  };
}
