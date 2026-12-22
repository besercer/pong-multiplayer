# Architecture Documentation

System architecture diagrams for Pong Multiplayer, created with Mermaid (renders natively on GitHub).

## Diagrams

| Diagram | Description |
|---------|-------------|
| [C4 System Context](c4-context.md) | Level 1 — Pong system, actors, and external dependencies |
| [C4 Container](c4-container.md) | Level 2 — Next.js App, WebSocket Server, PostgreSQL, Redis |
| [ER Diagram](er-diagram.md) | Database schema — User, Match, MatchPlayer, MatchRound, PasswordResetToken |
| [Auth Sequence](auth-sequence.md) | Registration, login, JWT auth, anonymous sessions, password reset |

## Related

- `docs/adr/` — Architecture Decision Records
- `docs/contracts/` — API and WebSocket message contracts
