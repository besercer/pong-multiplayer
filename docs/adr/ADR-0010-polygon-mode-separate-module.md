# ADR-0010: Polygon Mode as Separate Module (No Inheritance)

**Status:** Accepted
**Date:** 2026-02-25 (Sprint 14)
**Deciders:** Project Lead, Game Engineer
**Scope:** Epic #103 (Everyone vs Everyone Polygon Mode)

## Context

Adding a 3-8 player "everyone vs everyone" mode where players defend edges of a regular polygon. The existing `GameRoom` class handles 1v1 and 2v2 with rectangular field physics (ball bounces off top/bottom walls, scores left/right).

Polygon mode is fundamentally different:
- N-sided polygon geometry instead of a rectangle
- Ball collides with polygon edges, not walls
- Each player owns one edge (not left/right sides)
- Elimination mechanic (players removed when they reach score threshold)
- Polygon reshapes dynamically as players are eliminated
- No "left" vs "right" — all players are equal

## Decision

**Create `PolygonGameRoom` as a separate class in `src/server/game/polygon/`.** No inheritance from `GameRoom`, no shared base class.

- `PolygonGameRoom` — standalone class with its own tick loop, player management, scoring
- `PolygonAiPlayer` — separate AI with edge trajectory prediction
- `geometry.ts` — polygon vertex generation, reshape, player redistribution
- `physics.ts` — ball-edge collision, paddle-on-edge collision
- `AnyGameRoom = GameRoom | PolygonGameRoom` — union type with `gameMode` discriminant
- `RoomManager` uses `gameMode` for type narrowing

## Consequences

- **Positive:** No forced abstraction — each mode has clean, focused code
- **Positive:** No risk of breaking rectangular mode when modifying polygon mode
- **Positive:** Union type with discriminant enables type-safe handling in RoomManager
- **Negative:** Some code duplication (rematch voting, spectator management, broadcasting)
- **Negative:** New features (e.g., spectators) must be implemented in both classes

## Alternatives Considered

1. **Inheritance (BaseGameRoom → GameRoom, PolygonGameRoom)** — rejected: shared base would be bloated with conditionals, physics are too different
2. **Generics (GameRoom\<TState\>)** — rejected: state shapes are incompatible, generic constraints would be complex
3. **Composition (GameRoom delegates to PhysicsEngine)** — considered but deferred: adds indirection for only 2 modes

## Addendum (2026-07-29, #260)

Die bewusste Code-Duplikation zwischen `GameRoom` und `PolygonGameRoom` hat in
der Praxis eine Grenze gezeigt: Die unabhängigen Kopien der Rematch-Voting-Logik
sind divergiert — der Fix "restarted-Event cancelt Room-Cleanup" erreichte nur
die Rect-Variante, wodurch Polygon-Rematches 5s nach Spielende zerstört wurden (#249).

**Entscheidung:** Die Rematch-Voting-State-Machine (Votes, 15s-Fenster,
Accept/Decline/Timeout, Status-Broadcast) ist in `src/server/game/rematch-manager.ts`
extrahiert und wird von beiden Room-Klassen genutzt. Die Kernaussage dieses ADRs
bleibt unverändert: Physik, Tick-Loop und Geometrie bleiben getrennt — geteilt wird
nur identische, physikfreie Lifecycle-Logik.
