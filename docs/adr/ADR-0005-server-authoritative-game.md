# ADR-0005: Server-Authoritative Game Architecture

**Status:** Accepted
**Date:** 2026-02-25
**Deciders:** Software Architect, Game Engineer
**Scope:** Epic #4 (Game Engine), Epic #5 (Lobby)

## Context

Pong is a competitive 1v1 game. Without server authority, clients could:
- Manipulate ball position, score, or paddle speed
- Report false game results
- Move paddles faster than allowed

We need an architecture where the server is the single source of truth for game state, while clients render smoothly despite network latency.

## Decision

**Server-authoritative game state with client-side prediction and server reconciliation.**

### Server Responsibilities
- **Game loop** at 30 Hz (33.3ms per tick)
- **Physics simulation**: ball movement, collisions, scoring
- **Input processing**: validate and apply player inputs
- **State broadcast**: send authoritative state to both clients every tick
- **Score tracking**: detect goals, manage game-over condition

### Client Responsibilities
- **Rendering** at 60 FPS (requestAnimationFrame)
- **Input capture**: keyboard events → send to server
- **Local prediction**: apply own paddle input immediately (no wait for server)
- **Reconciliation**: when server state arrives, correct local prediction
- **Interpolation**: smooth rendering of opponent's paddle between server updates

### Game Loop (Server)
```
Every 33.3ms (30 Hz):
  1. Read input queue (buffered player inputs since last tick)
  2. Validate inputs (direction, rate)
  3. Apply paddle movements
  4. Update ball position (velocity * deltaTime)
  5. Check collisions (walls, paddles)
  6. Handle scoring (ball past left/right edge)
  7. Increment tick counter
  8. Broadcast GameState to both players
```

### Client-Side Prediction Flow
```
1. Player presses ↑
2. Client: send { type: 'input', direction: 'up', tick: 142 }
3. Client: immediately move own paddle up (prediction)
4. Server: receives input, processes at next tick
5. Server: broadcasts authoritative state (tick: 143)
6. Client: receives state, compares own paddle position
7. Client: if mismatch → snap to server position (reconciliation)
```

### State Synchronization
- Server → Client: full GameState every tick (30 Hz)
- Client → Server: input events only (on change, not every frame)
- No delta compression in MVP (state is small: ~200 bytes)

### Normalized Coordinates
All game positions use 0-1 normalized coordinates:
- Ball: `x: 0-1`, `y: 0-1`
- Paddles: `y: 0-1` (x is fixed at edges)
- Client scales to canvas size during rendering

## Alternatives Considered

### Client-Authoritative (Trust Client)
- **Pros:** Zero latency for local player, simpler server
- **Cons:** Trivially cheatable. Any client can report false positions/scores
- **Rejected:** Competitive game requires anti-cheat

### Lockstep (Deterministic)
- **Pros:** Minimal bandwidth (only inputs synced), perfect consistency
- **Cons:** Both clients must wait for each other's input every frame. Latency = slowest player's RTT. Unplayable above ~50ms
- **Rejected:** Latency requirement is 150ms RTT — lockstep would be unplayable

### Rollback Netcode (GGPO-style)
- **Pros:** Best responsiveness for fighting games, handles latency well
- **Cons:** Requires deterministic simulation, complex rollback logic, state snapshots. Over-engineered for Pong
- **Rejected:** Complexity far exceeds what Pong needs. Server-auth + prediction is sufficient

## Consequences

### Positive
- Cheat-proof: server validates all state transitions
- Consistent: both players see the same game outcome
- Scalable: game logic runs server-side, thin clients
- Auditable: server can log all game events for match results

### Negative
- Latency: minimum one-way trip for input to take effect (mitigated by prediction)
- Server load: 30 Hz tick per active game room
- Reconciliation snapping: visible correction if prediction diverges significantly

### Performance Budget
| Metric | Budget |
|--------|--------|
| Server tick rate | 30 Hz (33.3ms per tick) |
| Client render rate | 60 FPS (16.6ms per frame) |
| State broadcast size | ≤ 500 bytes per tick |
| Input message size | ≤ 100 bytes |
| Max playable RTT | 150ms |
| Max concurrent rooms | 100 (single instance) |
