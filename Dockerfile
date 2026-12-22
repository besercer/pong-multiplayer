# ─── Stage 1: Dependencies ───────────────────────────────────
FROM node:22-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./
COPY prisma ./prisma/

RUN npm ci --ignore-scripts && \
    npx prisma generate

# ─── Stage: Migrator (full deps for prisma migrate deploy) ──
FROM deps AS migrator

COPY prisma.config.ts ./
CMD ["npx", "prisma", "migrate", "deploy"]

# ─── Stage 2: Build ──────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/src/generated ./src/generated
COPY . .

# Build-time env vars (non-secret, required for Next.js static analysis)
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# WebSocket URL baked into Next.js client bundle (build-time)
ARG NEXT_PUBLIC_WS_URL=ws://localhost:3001
ENV NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL

# Build Next.js app + bundle WebSocket server
RUN npm run build && npm run build:server

# ─── Stage 3: Production Runtime ─────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Security: run as non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy only what's needed for production
# Ensure public dir exists (may be empty if no static assets)
RUN mkdir -p ./public
COPY --from=builder /app/public/ ./public/
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy Prisma generated client for runtime (Next.js API routes)
COPY --from=deps /app/src/generated ./src/generated

# Copy bundled WebSocket server (single file, all deps included)
COPY --from=builder --chown=nextjs:nodejs /app/dist/server.js ./dist/server.js

# Copy entrypoint script
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

USER nextjs

EXPOSE 3000 3001

ENV PORT=3000
ENV WS_PORT=3001
ENV HOSTNAME="0.0.0.0"

ENTRYPOINT ["./docker-entrypoint.sh"]
