# ADR-0001: Next.js 15 App Router as Full-Stack Framework

**Status:** Accepted
**Date:** 2026-02-25
**Deciders:** Project Lead, Software Architect
**Scope:** Epic #1 (Foundation), all subsequent Epics

## Context

We need a framework that supports:
- Server-side rendering for initial page loads (SEO for landing page)
- API routes for REST endpoints (auth, rooms, profile)
- Static pages where possible (login, register forms)
- TypeScript strict mode throughout
- Co-location of frontend and backend code in one repository
- Custom server support for WebSocket (ws) integration

The project is a real-time multiplayer Pong game with lobby, auth, and profile features. The team is one developer working with AI assistance.

## Decision

**Use Next.js 15 with App Router** as the primary application framework.

### Key Configuration
- **Router:** App Router (`src/app/`) — not Pages Router
- **Rendering:** Server Components by default, `"use client"` only when needed
- **API:** Route Handlers (`src/app/api/`) for REST endpoints
- **Custom Server:** `src/server/index.ts` for WebSocket server (ws) running alongside Next.js
- **TypeScript:** Strict mode, no `any`, no unsafe casts
- **Output:** Standalone build for Docker (`output: 'standalone'` in next.config)

### Project Structure
```
src/
├── app/              # Pages + API routes (App Router)
├── components/       # React components
├── lib/              # Shared business logic
├── server/           # Custom WebSocket server
├── styles/           # Global styles + tokens
└── types/            # Shared TypeScript types
```

## Alternatives Considered

### Remix
- **Pros:** Excellent data loading patterns, nested routes
- **Cons:** Less mature ecosystem, no native WebSocket support, would need separate WS server anyway. Smaller community for game-related use cases
- **Rejected:** Next.js has better ecosystem support and Docker/standalone build

### Vite + Express
- **Pros:** Full control, lightweight, fast HMR
- **Cons:** No SSR out of the box, manual routing, more boilerplate. Would need to set up SSR, code splitting, and API routing manually
- **Rejected:** Too much infrastructure code for a solo project

### Astro + Solid/React
- **Pros:** Islands architecture, excellent performance
- **Cons:** Primarily static-site focused, real-time features require workarounds. Less suited for highly interactive SPAs
- **Rejected:** Game UI needs full client interactivity, not islands

## Consequences

### Positive
- Single codebase for frontend + backend — simpler deployment
- Built-in TypeScript, ESLint, image optimization
- `output: 'standalone'` produces minimal Docker images
- Large ecosystem: NextAuth.js, Prisma adapter, shadcn/ui all first-class
- Server Components reduce client JS bundle size

### Negative
- Custom server needed for WebSocket (Next.js doesn't natively support persistent WS)
- App Router is newer — some libraries may lag behind
- Server Components add complexity (understanding what runs where)

### Risks
- **WebSocket + Next.js:** Custom server must run alongside Next.js. This is well-documented but adds deployment complexity. Mitigated by keeping WS server in separate `src/server/` directory with clear boundary
- **Bundle size:** Canvas game rendering code must be client-side. Mitigate with `dynamic(() => import(...))` for game components
