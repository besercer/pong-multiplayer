# Performance Budgets

**Date:** 2026-02-25
**Owner:** Software Architect
**Enforcement:** CI checks (where applicable)

## Web Vitals (Client)

| Metric | Budget | Measurement | Enforcement |
|--------|--------|-------------|-------------|
| LCP (Largest Contentful Paint) | ≤ 2.5s | Lighthouse CI | CI gate |
| INP (Interaction to Next Paint) | ≤ 200ms | Lighthouse CI | CI gate |
| CLS (Cumulative Layout Shift) | ≤ 0.1 | Lighthouse CI | CI gate |
| FCP (First Contentful Paint) | ≤ 1.5s | Lighthouse CI | Warning |
| TTFB (Time to First Byte) | ≤ 600ms | Lighthouse CI | Warning |

## Lighthouse CI Scores (CI Gate)

| Category | Min Score | Enforcement | Config |
|----------|-----------|-------------|--------|
| Performance | 80 | CI blocks on failure | `lighthouserc.js` |
| Accessibility | 90 | CI blocks on failure | `lighthouserc.js` |
| Best Practices | 90 | CI blocks on failure | `lighthouserc.js` |
| SEO | 90 | CI blocks on failure | `lighthouserc.js` |

Tested pages: `/` (Landing), `/lobby`, `/leaderboard`

## Bundle Size

| Asset | Budget (gzipped) | Measurement |
|-------|-------------------|-------------|
| Initial JS bundle | ≤ 150kB | `next build` output |
| Initial CSS | ≤ 30kB | `next build` output |
| Game Canvas module (lazy) | ≤ 50kB | Dynamic import chunk |
| Total page weight (lobby) | ≤ 500kB | WebPageTest |
| Total page weight (game) | ≤ 600kB | WebPageTest |
| Font files (Geist variable) | ≤ 120kB | Static asset size |

## API Response Times (p95)

| Endpoint | Budget | Notes |
|----------|--------|-------|
| `GET /api/health` | ≤ 50ms | Simple status check |
| `POST /api/auth/register` | ≤ 500ms | Includes bcrypt hashing (~250ms) |
| `POST /api/auth/login` | ≤ 500ms | Includes bcrypt compare (~250ms) |
| `POST /api/auth/anonymous` | ≤ 100ms | Redis write only |
| `GET /api/auth/session` | ≤ 50ms | JWT decode (no DB) |
| `POST /api/auth/logout` | ≤ 100ms | Cookie clear + optional Redis delete |
| `GET /api/rooms` | ≤ 150ms | DB query with filter |
| `POST /api/rooms` | ≤ 150ms | DB insert |
| `POST /api/rooms/:id/join` | ≤ 150ms | DB update (transaction) |
| `GET /api/profile` | ≤ 200ms | DB query with stats aggregation |
| `GET /api/profile/matches` | ≤ 200ms | DB query with cursor pagination |

## Game Performance

| Metric | Budget | Notes |
|--------|--------|-------|
| Server tick rate | 30 Hz (33.3ms/tick) | Game loop interval |
| Server tick processing | ≤ 5ms | Physics + collision + broadcast |
| Client render rate | 60 FPS (16.6ms/frame) | requestAnimationFrame |
| Client frame budget | ≤ 8ms | Render + prediction (leaves 8ms for browser) |
| State broadcast size | ≤ 500 bytes | Per tick, per client |
| Input message size | ≤ 100 bytes | Client → server |
| Max playable RTT | 150ms | Above this, reconciliation snaps are visible |
| WS connection setup | ≤ 200ms | Handshake + auth validation |

## Resource Limits

| Resource | Budget | Notes |
|----------|--------|-------|
| Max concurrent WS connections | 1000 | Per server instance |
| Max concurrent game rooms | 100 | Per server instance |
| Max messages/sec per connection | 60 | Rate limiting (2x tick rate) |
| Redis memory (anon sessions) | ≤ 50MB | ~100K sessions * 500 bytes |
| PostgreSQL connections (pool) | 20 | Prisma connection pool |
| Docker app container memory | ≤ 512MB | Resource limit |
| Docker app container CPU | 1 core | Resource limit |

## Image & Asset Optimization

| Asset Type | Budget | Format |
|------------|--------|--------|
| Hero/banner images | ≤ 100kB | WebP/AVIF, lazy load |
| Icons (SVG) | ≤ 2kB each | Inline SVG or sprite |
| Avatar placeholder | ≤ 5kB | SVG |

## Monitoring Thresholds (Production)

| Metric | Warning | Critical |
|--------|---------|----------|
| API error rate (5xx) | > 1% | > 5% |
| API p95 latency | > 500ms | > 1000ms |
| WS connection failures | > 5% | > 15% |
| Game tick overrun (>33ms) | > 5% of ticks | > 20% of ticks |
| Memory usage (app) | > 400MB | > 480MB |
| CPU usage (app) | > 70% | > 90% |
