# Pong Multiplayer

> A modern, real-time multiplayer Pong game in the browser. Play 1v1, 2v2, or vs AI. Join instantly as a guest or create an account to track your stats. Lobby system, map themes, in-game chat, and more.

## Quick Start

Requires Node.js 22+ and Docker.

```bash
# Clone & install
git clone https://github.com/besercer/pong-multiplayer.git
cd pong-multiplayer
npm ci

# Configure (the defaults work for local development)
cp .env.example .env
cp .env.example .env.local

# Start PostgreSQL + Redis
docker compose up -d

# Generate the Prisma client and create the schema
npx prisma generate
npx prisma migrate deploy

# Start dev server (Next.js + WebSocket)
npm run dev
```

| Service | URL |
|---------|-----|
| App (HTTP) | http://localhost:3000 |
| WebSocket | ws://localhost:3001 |
| PostgreSQL | localhost:5433 |
| Redis | localhost:6380 |

## Features

- **Instant Play** — No account required. Open the URL and join a game.
- **Quick Match** — One-click matchmaking from lobby or landing page. Choose mode and get matched instantly; AI fills in after 15s.
- **1v1, 2v2 & vs AI** — Classic duels, team play, or train against AI (easy/medium/hard). Empty slots auto-filled on start.
- **Everyone vs Everyone (Polygon Mode)** — 3–8 players compete inside a regular polygon. Each player controls one edge. Concede X goals and you're eliminated; the polygon shrinks until one player remains.
- **Map Themes** — 7 visual themes: Classic, Tennis, Hockey, Table Tennis, Playground, Party, Space
- **Power-Ups (Advanced Mode)** — Toggleable power-up system: Wide Paddle, Shrink Opponent, Speed Ball, Slow Ball, Shield, Multi-Ball, Invert Controls, Curve Ball
- **Audio System** — Procedural SFX and theme-specific background music via Web Audio API (no audio files)
- **Lobby System** — Browse games, create rooms with configurable score limits, map theme, game mode, power-ups toggle
- **Tournaments** — Single-elimination brackets for 4 or 8 players with automatic advancement, walkovers, and a live bracket view
- **Match Replays** — Watch finished matches with play/pause, speed control and scrubbing (30-day retention)
- **ELO Skill Rating** — Registered 1v1 players earn a rating (classic ELO); see it on your profile, per-match deltas in history, and a rating leaderboard sort
- **Achievements** — 11 unlockable achievements with instant toasts and a profile gallery
- **Leaderboard** — Sortable player rankings (wins, win rate, total matches, total score) with game mode filter
- **Rematch System** — Post-game rematch voting with 15-second timeout
- **Spectator Mode** — Watch live matches in progress
- **Real-time Updates** — Lobby and game state synced via WebSocket at 60Hz
- **Accounts & Profiles** — Register with email/password to track wins, losses, and match history
- **Paddle Colors** — Custom paddle color selection in the waiting room
- **Match Stats** — Rally counter, round-by-round breakdown, match summary
- **In-Game Chat** — Send messages to your opponent during a match
- **Password Reset** — Token-based password reset flow with 1-hour expiry and rate limiting
- **Multilingual** — Full German and English UI with live language switching (EN/DE)
- **Mobile-Friendly** — Responsive layout, touch controls, gyroscope tilt input, 44px+ touch targets on all screens
- **Game Juice** — Ball squash/stretch, paddle flash, screen shake, score animations, speed-dependent audio
- **Modern Design** — Dark-first theme with neon accents, color-coded ping indicator, fluid typography
- **Docker Deployment** — Complete docker-compose setup (App + PostgreSQL + Redis)
- **Smart Auth UX** — Landing page adapts to login state; login/register redirect if already signed in; profile shows friendly guard for guests
- **Custom 404** — Styled "Page not found" in Neon Arcade design with navigation back to Lobby or Home

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16, TypeScript (strict), Tailwind CSS 4, shadcn/ui, HTML5 Canvas |
| Backend | Next.js API Routes + Custom WebSocket Server (ws) |
| Database | PostgreSQL 16 via Prisma ORM |
| Auth | NextAuth.js (Credentials + Anonymous Sessions) |
| Realtime | WebSocket (ws) — Game State, Lobby, Chat |
| Cache | Redis 7 (Rate Limiting, Anonymous Sessions) |
| CI/CD | GitHub Actions |
| Deployment | Docker + docker-compose + nginx |
| Testing | Vitest (753 unit tests), Playwright (85 E2E tests) |

## Production Deployment

```bash
# 1. Clone on your server
git clone https://github.com/besercer/pong-multiplayer.git /opt/apps/pong
cd /opt/apps/pong

# 2. Create .env from template
cp .env.production.example .env
# Edit .env — set POSTGRES_PASSWORD, NEXTAUTH_SECRET, NEXTAUTH_URL, NEXT_PUBLIC_WS_URL

# 3. Build & start
docker compose -f docker-compose.prod.yml up -d --build

# 4. Set up nginx reverse proxy (see deploy/nginx-pong.conf)
# 5. Get SSL cert with certbot
```

See `deploy/nginx-pong.conf` for the nginx config template.

## Development

```bash
npm run dev          # Start Next.js + WebSocket dev servers
npm run build        # Production build (Next.js)
npm run build:server # Bundle WebSocket server (esbuild)
npm run test         # Run unit tests (Vitest)
npm run lint         # Lint check (ESLint)
npm run typecheck    # TypeScript strict check
```

## Architecture

```
Browser (Client)              Server (Node.js)
┌──────────────┐              ┌──────────────────┐
│ Next.js App  │── HTTP ─────►│ API Routes       │──► PostgreSQL
│ Canvas Game  │◄─ WebSocket ►│ Game Server (ws) │──► Redis
└──────────────┘              └──────────────────┘
```

- **Server-authoritative**: All game physics run on the server (anti-cheat)
- **Client-side prediction**: Inputs are applied locally for responsiveness
- **60 Hz server tick rate**, 60 FPS client rendering
- **Playable up to 150ms latency**

## Testing

- **753 unit tests** (Vitest) — physics, game room, power-ups, audio, validations, rate limiting, Redis sessions, WS auth, message routing, broadcasting, polygon, room manager, match persistence, helper modules, API integration
- **85 E2E tests** (Playwright; about 16 currently fail because their selectors predate the latest UI, the app itself is not affected) — auth flows, navigation, profile, lobby creation, WS connection resilience, lobby edge cases, game-play flow, quick match, mobile responsive, i18n, touch targets, F5 regression
- **CI pipeline** (GitHub Actions) — lint, typecheck, unit tests, E2E, build, security audit, Lighthouse CI

## License

[MIT](LICENSE)
