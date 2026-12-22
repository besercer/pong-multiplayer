import type { PolygonPlayerState } from "@/types/game";

/**
 * Derive the local player's current side index from live game state.
 *
 * Side indices are re-assigned when the polygon reshapes after an
 * elimination — the index received on join goes stale (#275). Falls back
 * to the join-time index while the game state carries no players yet
 * (waiting room). Returns null once the player is eliminated so canvas
 * highlight and input projection detach.
 */
export function deriveMySideIndex(
  players: PolygonPlayerState[],
  myPlayerId: string,
  joinSideIndex: number | null,
): number | null {
  const me = players.find((p) => p.playerId === myPlayerId);
  if (!me) return joinSideIndex;
  return me.eliminated ? null : me.sideIndex;
}

/** True once the local player is eliminated from the running game. */
export function isEliminated(players: PolygonPlayerState[], myPlayerId: string): boolean {
  return players.some((p) => p.playerId === myPlayerId && p.eliminated);
}
