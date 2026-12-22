# ADR-0003: Custom WebSocket Server (ws) alongside Next.js

**Status:** Accepted
**Date:** 2026-02-25
**Deciders:** Software Architect, Game Engineer
**Scope:** Epic #1 (Foundation, Story #14), Epic #4 (Game Engine), Epic #5 (Lobby), Epic #7 (Chat)

## Context

The game requires persistent bidirectional communication for:
1. **Game state sync** — Server sends authoritative game state at 30 Hz, clients send input
2. **Lobby updates** — Real-time room creation, player joins, game starts
3. **In-game chat** — Text messages between two players during a match

HTTP long-polling or Server-Sent Events are insufficient for the game loop's low-latency, bidirectional requirements.

## Decision

**Run a custom WebSocket server using the `ws` library (Node.js) on a separate port (3001) alongside the Next.js HTTP server (port 3000).**

### Architecture
```
┌──────────────────────────────────────────────────────┐
│                 Docker Container: app                  │
│                                                        │
│  ┌─────────────────────┐  ┌─────────────────────────┐ │
│  │  Next.js Server     │  │  WebSocket Server (ws)  │ │
│  │  Port 3000 (HTTP)   │  │  Port 3001 (WS)         │ │
│  │                     │  │                          │ │
│  │  - Pages (SSR/SSG)  │  │  - Game loop (30 Hz)    │ │
│  │  - API Routes       │  │  - Lobby channel         │ │
│  │  - Static assets    │  │  - Chat messages         │ │
│  │                     │  │  - Connection management  │ │
│  └─────────────────────┘  └─────────────────────────┘ │
│           │                         │                   │
│           └────────┬────────────────┘                   │
│                    │ Shared modules                      │
│                    │ (types, auth, game logic)           │
│                    ▼                                     │
│           ┌─────────────────┐                           │
│           │  src/lib/        │                           │
│           │  Shared Code     │                           │
│           └─────────────────┘                           │
└──────────────────────────────────────────────────────┘
```

### Server Entry Point
```
src/server/index.ts
├── Creates HTTP server (Next.js handler)
├── Creates WebSocket server (ws) on port 3001
├── Shares auth validation (cookie parsing → getPlayerSession)
└── Game loop runs as setInterval(tick, 1000/30)
```

### Channel Architecture
```
WebSocket Server
├── /lobby          # Lobby updates (room CRUD events)
├── /game/:roomId   # Game state sync per room
└── /chat/:roomId   # In-game chat per room
```

Channels are logical — multiplexed over a single WS connection per client. Channel routing is based on message `type` prefix.

### Authentication
- WS handshake: parse cookies from HTTP Upgrade request headers
- Validate NextAuth JWT OR Redis anonymous session
- Attach `PlayerSession` to ws connection object
- Reject connection with 401 if neither session is valid
- No tokens in query strings (URL-logged, referer-leaked)

## Alternatives Considered

### Socket.io
- **Pros:** Built-in rooms/namespaces, auto-reconnect, fallback to polling
- **Cons:** Heavier bundle (~45kB client), opinionated protocol (not raw WS), overhead for simple game protocol. Auto-features we don't need
- **Rejected:** ws is lightweight, game protocol is custom anyway. Client reconnect logic is simple to implement

### Next.js Edge Runtime + WebSocket
- **Pros:** No separate server, integrated
- **Cons:** Edge Runtime doesn't support persistent WebSocket connections in self-hosted mode. Vercel-specific feature
- **Rejected:** Docker-only constraint, need persistent connections

### Server-Sent Events (SSE) + POST
- **Pros:** Simpler, HTTP-based, works through proxies easily
- **Cons:** Not truly bidirectional. Client → server requires separate POST requests. Latency overhead for game input at 60 FPS input rate
- **Rejected:** Game loop requires low-latency bidirectional communication

### WebRTC (Peer-to-Peer)
- **Pros:** Lowest latency (direct peer connection), UDP support
- **Cons:** Complex signaling, NAT traversal (STUN/TURN), not server-authoritative. Would compromise anti-cheat model
- **Rejected:** Server-authoritative design requires server in the loop

## Consequences

### Positive
- Minimal overhead: `ws` is the lightest Node.js WebSocket library
- Full control over game protocol — binary/JSON, custom framing
- Same process shares auth logic, types, and game state with Next.js
- Single Docker container for both HTTP and WS

### Negative
- Two ports to expose in Docker (3000 HTTP, 3001 WS)
- Custom reconnect logic needed (no Socket.io auto-reconnect)
- Load balancing requires sticky sessions or Redis pub/sub for multi-instance (post-MVP)

### Scaling Considerations (Post-MVP)
- Single instance handles ~500-1000 concurrent WS connections
- For scaling: Redis pub/sub to coordinate game state across instances
- Sticky sessions (IP hash) for WebSocket connections behind load balancer
- This is out of scope for MVP (single Docker instance)
