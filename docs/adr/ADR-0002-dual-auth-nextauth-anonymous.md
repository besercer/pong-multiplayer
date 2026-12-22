# ADR-0002: Dual Authentication — NextAuth.js Credentials + Redis Anonymous Sessions

**Status:** Accepted
**Date:** 2026-02-25
**Deciders:** Software Architect, Security Engineer
**Scope:** Epic #2 (Auth), Stories #15-#21

## Context

The game supports two player types:
1. **Registered players** — E-Mail/password accounts with profiles and match history
2. **Anonymous players** — Instant play with no registration, ephemeral sessions

Both types must be able to join lobbies, create rooms, and play matches. Only registered players get persistent profiles and stats.

We need a session system that:
- Handles both auth types through a unified `PlayerSession` interface
- Uses secure, httpOnly cookies (no localStorage tokens)
- Works with WebSocket handshake authentication
- Is self-hosted (Docker-only constraint, no external auth providers)

## Decision

**Use NextAuth.js v5 with Credentials Provider for registered users, plus a custom Redis-based session system for anonymous users.**

### Registered Users (NextAuth.js)
- **Provider:** Credentials (email + password)
- **Session strategy:** JWT (signed with NEXTAUTH_SECRET, HS256)
- **Token lifetime:** 24 hours
- **Cookie:** `next-auth.session-token` — httpOnly, Secure, SameSite=Lax
- **Password hashing:** bcryptjs (cost factor 12, pure JS for Docker compat)
- **Storage:** PostgreSQL via Prisma (`users` table)

### Anonymous Users (Custom)
- **Session ID:** UUID v4 (crypto.randomUUID(), 122 bits entropy) — secret, only in the cookie and Redis
- **Player ID:** separate UUID v4 — public, sent to other players; must never equal the session ID
- **Cookie:** `pong-anon-session` — httpOnly, Secure, SameSite=Lax
- **Storage:** Redis with 24h TTL (auto-cleanup)
- **Display name:** Auto-generated `Guest-XXXX` (4 random hex chars)

### Unified Session Interface
```typescript
interface PlayerSession {
  id: string;            // CUID (registered) or UUID (anonymous)
  displayName: string;
  email?: string;        // only registered
  isAnonymous: boolean;
}

// Single function resolves both session types
function getPlayerSession(req: Request): Promise<PlayerSession | null>
```

### Session Resolution Order
1. Check NextAuth JWT cookie → if valid → registered PlayerSession
2. Check `pong-anon-session` cookie → if valid in Redis → anonymous PlayerSession
3. Neither → null (unauthenticated)

## Alternatives Considered

### Supabase Auth
- **Pros:** Built-in email/password, social logins, row-level security
- **Cons:** External dependency violates Docker-only constraint. Would require Supabase instance or self-hosted GoTrue
- **Rejected:** Docker-only deployment constraint

### Custom JWT Implementation (no NextAuth)
- **Pros:** Full control, no framework dependency
- **Cons:** Must implement CSRF protection, session rotation, cookie management, callback handling manually. Large security surface
- **Rejected:** NextAuth provides battle-tested session management

### Single Session System (Both types in one)
- **Pros:** Simpler code, one session table
- **Cons:** Anonymous sessions would pollute the users table. PostgreSQL writes for every anonymous visitor. Harder to clean up ephemeral sessions
- **Rejected:** Redis TTL auto-cleanup is better for ephemeral anonymous sessions

### Passport.js
- **Pros:** Mature, many strategies, flexible
- **Cons:** Express-centric, requires more glue code with Next.js App Router. No built-in JWT session management
- **Rejected:** NextAuth.js is purpose-built for Next.js

## Consequences

### Positive
- Anonymous users get instant play — zero friction entry
- Registered users get secure, standard auth flow
- Unified `getPlayerSession()` abstracts both types for all downstream code
- Redis TTL auto-cleans anonymous sessions — no cron jobs needed
- WebSocket auth: both cookie types validated on WS handshake

### Negative
- Two session systems to maintain (NextAuth + custom Redis)
- Anonymous-to-registered upgrade (destroy anon cookie, create NextAuth session) is a custom flow
- Must test both auth paths for every protected feature

### Security Controls
| Control | Implementation | Story |
|---------|---------------|-------|
| Password hashing | bcryptjs, cost 12 | #17 |
| Rate limiting (login) | 5/min/IP | #19 |
| Rate limiting (register) | 3/hour/IP | #18 |
| Timing-safe comparison | Always run bcrypt.compare | #19 |
| No password in response | Prisma select without passwordHash | #18 |
| Generic error messages | "Invalid email or password" | #19 |
| CSRF | NextAuth built-in CSRF token | #16 |
| Cookie security | httpOnly, Secure, SameSite=Lax | #16, #20 |
