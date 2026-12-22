# ADR-0006: Docker Compose Self-Hosted Deployment

**Status:** Accepted
**Date:** 2026-02-25
**Deciders:** Software Architect, DevOps Engineer
**Scope:** Epic #1 (Foundation, Story #12), Epic #8 (Production Readiness)

## Context

Project constraint: Docker-only deployment, no cloud provider lock-in. The application consists of:
- Next.js application (HTTP on port 3000)
- WebSocket server (ws on port 3001)
- PostgreSQL database
- Redis cache/session store

Must work identically in development and production with minimal configuration.

## Decision

**Use Docker Compose with three services: `app` (Next.js + WS), `db` (PostgreSQL), `redis` (Redis). Single `docker-compose.yml` for dev, separate `docker-compose.prod.yml` override for production.**

### Service Architecture
```
docker-compose.yml (dev)
├── app
│   ├── Build: Dockerfile (multi-stage)
│   ├── Ports: 3000 (HTTP), 3001 (WS)
│   ├── Depends: db, redis
│   ├── Volumes: ./src → /app/src (hot reload)
│   └── Env: .env.local
├── db
│   ├── Image: postgres:16-alpine
│   ├── Port: 5432
│   ├── Volume: pgdata (persistent)
│   └── Healthcheck: pg_isready
└── redis
    ├── Image: redis:7-alpine
    ├── Port: 6379
    └── Healthcheck: redis-cli ping
```

### Dockerfile Strategy (Multi-Stage)
```dockerfile
# Stage 1: Dependencies
FROM node:20-alpine AS deps
# Install production dependencies only

# Stage 2: Build
FROM node:20-alpine AS builder
# Build Next.js (output: standalone)

# Stage 3: Production
FROM node:20-alpine AS production
# Copy standalone output + public + static
# Run with node server.js
```

### Environment Configuration
| Env Var | Dev | Prod |
|---------|-----|------|
| `NODE_ENV` | development | production |
| `DATABASE_URL` | postgresql://pong:pong@db:5432/pong | Strong password |
| `NEXTAUTH_SECRET` | dev-secret-min-32-chars | openssl rand -base64 32 |
| `NEXTAUTH_URL` | http://localhost:3000 | https://domain.com |
| `REDIS_URL` | redis://redis:6379 | redis://:password@redis:6379 |

### Network
- Internal Docker network for service-to-service communication
- Only `app` ports exposed to host (3000, 3001)
- `db` and `redis` not exposed externally in production

## Alternatives Considered

### Kubernetes (K8s)
- **Pros:** Auto-scaling, rolling updates, service mesh, production-grade
- **Cons:** Massive overhead for a single-instance game server. Requires K8s cluster setup, Helm charts, ingress controllers. Over-engineered for MVP
- **Rejected:** Docker Compose is sufficient for single-instance deployment

### Fly.io / Railway / Render
- **Pros:** Zero-ops deployment, auto-scaling, managed databases
- **Cons:** Cloud provider lock-in (violates constraint). WebSocket support varies. Cost for persistent PostgreSQL + Redis
- **Rejected:** Docker-only constraint

### Bare Metal (No Containers)
- **Pros:** No Docker overhead, maximum performance
- **Cons:** "Works on my machine" problems, manual dependency management, no reproducibility
- **Rejected:** Docker ensures consistent environments

### Separate Containers for Next.js and WebSocket
- **Pros:** Independent scaling, clearer separation
- **Cons:** Inter-container communication adds latency. Shared state (game rooms) would need Redis pub/sub. Over-complex for MVP
- **Rejected:** Single container is simpler, shared memory for game state

## Consequences

### Positive
- `docker compose up` starts entire stack — zero manual setup
- Reproducible across dev, CI, and production environments
- PostgreSQL data persists via Docker volumes
- Alpine images keep container sizes small (~150MB app image)
- No cloud vendor lock-in — runs on any Docker host

### Negative
- Single instance: no horizontal scaling in MVP (acceptable for ~100 concurrent games)
- Docker overhead vs bare metal (~5% performance impact, negligible)
- Must manage Docker host (updates, monitoring, backups)

### Production Hardening (Sprint 4)
- Health checks on all services
- `restart: unless-stopped` for auto-recovery
- Resource limits (memory, CPU) per container
- Volume backups for PostgreSQL data
- Log rotation configuration
- Reverse proxy (Traefik/nginx) for TLS termination (post-MVP)
