# C4 System Context (Level 1)

System context diagram showing Pong Multiplayer and its external actors.

```mermaid
C4Context
    title Pong Multiplayer — System Context

    Person(player, "Player", "Plays Pong in the browser.<br/>Registered or anonymous.")

    System(pong, "Pong Multiplayer", "Real-time multiplayer Pong game<br/>with lobby, profiles, and leaderboard.")

    System_Ext(browser, "Web Browser", "Chrome, Firefox, Safari, Edge.<br/>HTML5 Canvas rendering, Web Audio API.")
    SystemDb_Ext(postgres, "PostgreSQL 16", "Users, matches, rounds,<br/>match players, password reset tokens.")
    SystemDb_Ext(redis, "Redis 7", "Anonymous sessions,<br/>rate limiting.")

    Rel(player, browser, "Opens URL")
    Rel(browser, pong, "HTTP/S, WebSocket")
    Rel(pong, postgres, "SQL (pg Pool)")
    Rel(pong, redis, "Redis Protocol")
```

## Actors

| Actor | Description |
|-------|-------------|
| **Player** | Human user — registered (email/password) or anonymous (session-based) |

## External Systems

| System | Purpose | Protocol |
|--------|---------|----------|
| **PostgreSQL 16** | Persistent storage: users, match history, leaderboard data | SQL via `pg` Pool + `@prisma/adapter-pg` |
| **Redis 7** | Anonymous session storage, rate limiting | Redis protocol via `ioredis` |
| **Web Browser** | Client runtime: Canvas rendering, Web Audio, WebSocket client | HTTP/S + WS |
