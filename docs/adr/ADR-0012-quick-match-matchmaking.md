# ADR-0012: Quick Match / Matchmaking Architecture

**Status:** Accepted
**Date:** 2026-02-25 (Sprint 17)
**Deciders:** Project Lead, Game Engineer
**Scope:** Epic #138 (Quick Match & Game Juice)

## Context

Players want to start a game quickly without browsing the lobby. The "Quick Match" feature needs to:
- Match two players who both want a quick game
- Create a room automatically when a pair is found
- Handle cancellation if no match is found within a timeout
- Work alongside the existing lobby (manual room creation)

## Decision

**In-memory `Matchmaker` class** with a simple queue on the WebSocket server.

- `Matchmaker` maintains a queue of waiting players
- When 2+ players are queued, auto-pair and create a `GameRoom`
- Queue entry: `{ client, gameMode, preferences }`
- Cancellation: player can leave queue, or disconnect removes them
- No ELO, no skill-based matching — first-come-first-served pairing
- No persistence — queue lives in memory, lost on server restart

## Consequences

- **Positive:** Simple implementation — no external service, no database queries
- **Positive:** Low latency — in-memory matching is instant
- **Positive:** Works alongside lobby — players choose Quick Match OR manual room
- **Negative:** No skill-based matching — beginners can face experienced players
- **Negative:** No cross-server matching — queue is per-server-instance
- **Negative:** Queue lost on restart — acceptable for a game with short sessions

## Alternatives Considered

1. **Redis-backed queue** — rejected: adds complexity for single-server deployment, no benefit
2. **ELO/MMR matching** — deferred: not enough concurrent players to justify skill brackets
3. **Room auto-join (join first available room)** — rejected: less fair than dedicated queue
