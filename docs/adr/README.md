# Architecture Decision Records (ADRs)

ADRs document significant technical decisions. Created by `/architecture`.

**Format:** `ADR-NNNN-title.md` — Use the template from the Software Architect skill.

## Index

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| [ADR-0001](ADR-0001-nextjs-fullstack-framework.md) | Next.js 15 App Router as Full-Stack Framework | Accepted | 2026-02-25 |
| [ADR-0002](ADR-0002-dual-auth-nextauth-anonymous.md) | Dual Authentication — NextAuth.js + Redis Anonymous Sessions | Accepted | 2026-02-25 |
| [ADR-0003](ADR-0003-websocket-server-ws.md) | Custom WebSocket Server (ws) alongside Next.js | Accepted | 2026-02-25 |
| [ADR-0004](ADR-0004-design-system-tailwind-shadcn.md) | Design System — Tailwind CSS + shadcn/ui + OKLCH Tokens | Accepted | 2026-02-25 |
| [ADR-0005](ADR-0005-server-authoritative-game.md) | Server-Authoritative Game Architecture | Accepted | 2026-02-25 |
| [ADR-0006](ADR-0006-docker-compose-deployment.md) | Docker Compose Self-Hosted Deployment | Accepted | 2026-02-25 |
| [ADR-0007](ADR-0007-mcp-server-evaluation.md) | MCP Server Evaluation | Accepted | 2026-03-08 |
| [ADR-0008](ADR-0008-dark-mode-only.md) | Dark-Mode-Only Design (No Light Mode) | Accepted | 2026-02-25 |
| [ADR-0009](ADR-0009-procedural-audio.md) | Procedural Audio via Web Audio API | Accepted | 2026-02-25 |
| [ADR-0010](ADR-0010-polygon-mode-separate-module.md) | Polygon Mode as Separate Module | Accepted | 2026-02-25 |
| [ADR-0011](ADR-0011-next-intl-i18n.md) | next-intl for Internationalization | Accepted | 2026-02-25 |
| [ADR-0012](ADR-0012-quick-match-matchmaking.md) | Quick Match / Matchmaking Architecture | Accepted | 2026-02-25 |
| [ADR-0013](ADR-0013-client-side-prediction.md) | Client-Side Prediction and Reconciliation | Accepted | 2026-02-25 |

## How to add a new ADR

1. Copy the template from the Software Architect skill
2. Number sequentially: `ADR-NNNN-descriptive-slug.md`
3. Set status to `Proposed`
4. After review: change status to `Accepted`
5. Update this index table

```bash
ls docs/adr/ADR-*.md   # List all ADRs
```
