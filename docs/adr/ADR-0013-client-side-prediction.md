# ADR-0013: Client-Side Prediction and Reconciliation

**Status:** Accepted
**Date:** 2026-02-25 (Sprint 5/17)
**Deciders:** Project Lead, Game Engineer
**Scope:** Game netcode, input handling

## Context

Server-authoritative game state means the server is the source of truth for ball position, paddle positions, and scoring. Without client-side prediction, players experience input lag equal to their round-trip time (RTT) — at 100ms RTT, paddle movement feels noticeably delayed.

The game targets playability up to 150ms RTT.

## Decision

**Client-side prediction for paddle movement, server reconciliation for corrections.**

- **Paddle prediction:** Client immediately moves the local paddle on input, sends input to server
- **Server authority:** Server processes inputs at 60 Hz tick rate, broadcasts authoritative state
- **Reconciliation:** Client compares predicted paddle position with server state, snaps if delta exceeds threshold
- **Ball rendering:** Client interpolates between server state updates for smooth ball movement
- **No prediction for ball:** Ball trajectory is server-only to prevent desync exploits
- **Input buffering:** Client sends input direction (up/down/none + sprint flag), server applies at next tick

## Consequences

- **Positive:** Paddle feels responsive regardless of latency (up to ~150ms RTT)
- **Positive:** Server remains authoritative — no client-side cheating on ball or scoring
- **Positive:** Simple implementation — only paddle position is predicted, not ball physics
- **Negative:** Visible snapping if server correction is large (rare at < 150ms RTT)
- **Negative:** Ball position has inherent display latency (one tick behind server)
- **Negative:** 2v2 mode shows teammate paddles with latency (acceptable for non-critical visual)

## Alternatives Considered

1. **No prediction (pure server authority)** — rejected: unplayable above 50ms RTT
2. **Full client prediction (ball + paddles)** — rejected: complex reconciliation, desync risk
3. **Lockstep networking** — rejected: requires all clients to have similar latency, doesn't scale
4. **Rollback netcode (GGPO-style)** — rejected: massive complexity for a Pong game, diminishing returns
