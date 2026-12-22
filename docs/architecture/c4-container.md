# C4 Container Diagram (Level 2)

Container diagram showing the internal structure of the Pong Multiplayer system.

```mermaid
C4Container
    title Pong Multiplayer — Container Diagram

    Person(player, "Player")

    System_Boundary(pong, "Pong Multiplayer") {
        Container(nextjs, "Next.js App", "TypeScript, Next.js 16", "Server Components, API Routes,<br/>static pages, auth (NextAuth v5).<br/>Port 3000")
        Container(wsserver, "WebSocket Server", "TypeScript, ws", "Game rooms, 60 Hz tick loop,<br/>real-time state sync, matchmaking.<br/>Port 3001")
    }

    SystemDb_Ext(postgres, "PostgreSQL 16", "Users, matches,<br/>rounds, players")
    SystemDb_Ext(redis, "Redis 7", "Anonymous sessions,<br/>rate limiting")

    Rel(player, nextjs, "HTTPS", "Pages, API calls")
    Rel(player, wsserver, "WebSocket", "Game state, lobby, chat")
    Rel(nextjs, postgres, "SQL", "Prisma ORM (pg adapter)")
    Rel(nextjs, redis, "Redis", "Session lookup, rate limits")
    Rel(wsserver, postgres, "SQL", "Match persistence")
    Rel(wsserver, redis, "Redis", "Anonymous session auth")
```

## Containers

### Next.js App (Port 3000)

| Responsibility | Details |
|----------------|---------|
| **Pages** | Landing, Lobby, Game, Profile, Leaderboard, Auth (Login/Register) |
| **API Routes** | `/api/auth/*` (NextAuth + register + anonymous), `/api/leaderboard`, `/api/profile`, `/api/health` |
| **Auth** | NextAuth v5 Credentials Provider, JWT sessions, bcrypt password hashing |
| **Rendering** | Server Components (default), Client Components for interactivity |
| **Styling** | Tailwind CSS 4, shadcn/ui, dark-mode-only |

### WebSocket Server (Port 3001)

| Responsibility | Details |
|----------------|---------|
| **Game Rooms** | `GameRoom` (1v1, 2v2, AI) and `PolygonGameRoom` (3-8 players) |
| **Tick Loop** | 60 Hz server-authoritative physics, collision, scoring |
| **Auth** | JWT decode from cookie (shared `NEXTAUTH_SECRET`), Redis anonymous fallback |
| **Security** | Origin validation, per-IP connection limit (5), message rate limit (120/s), max payload 1 KB |
| **Matchmaking** | Quick-match queue with auto-pairing |
| **Lifecycle** | Heartbeat (30s ping/pong), 5s reconnect grace for SPA navigation |

## Communication Protocols

| From | To | Protocol | Purpose |
|------|----|----------|---------|
| Browser | Next.js | HTTPS | Page loads, API calls, auth |
| Browser | WS Server | WebSocket | Real-time game state, lobby, chat |
| Next.js | PostgreSQL | SQL (pg Pool) | User CRUD, leaderboard queries |
| Next.js | Redis | Redis | Anonymous sessions, rate limiting |
| WS Server | PostgreSQL | SQL (pg Pool) | Match result persistence |
| WS Server | Redis | Redis | Anonymous session lookup |

## Deployment (Docker Compose)

```
docker-compose.yml
├── app        (Next.js + WS Server)  → Port 3000, 3001
├── postgres   (PostgreSQL 16)        → Port 5432
└── redis      (Redis 7)              → Port 6379
```
