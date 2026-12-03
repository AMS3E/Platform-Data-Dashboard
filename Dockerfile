# syntax=docker/dockerfile:1
# Production image for the Next.js frontend (standalone output, non-root, port 3000).

ARG NODE_VERSION=24.22.3

FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:${NODE_VERSION}-alpine AS builder
WORKDIR /app
# Where the backend API listens. next.config.ts bakes it into the /api/* forwarding at build time.
# Default: the backend in the Dokploy Compose service (network alias pdd-backend on dokploy-network, port 8080), so
# Dokploy needs no BACKEND_URL setting. The local Compose stacks pass their own value (http://backend:8080).
ARG BACKEND_URL=http://pdd-backend:8080
ENV BACKEND_URL=${BACKEND_URL} \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:${NODE_VERSION}-alpine AS runner
WORKDIR /app
# The same address at runtime, for requests the server itself makes (an environment variable still overrides it).
ARG BACKEND_URL=http://pdd-backend:8080
ENV BACKEND_URL=${BACKEND_URL} \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
USER nextjs
EXPOSE 3000
# Node fetch without following redirects: the app redirects other loopback names (127.0.0.1) to PUBLIC_BASE_URL,
# and a redirect still proves the server is up.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/login',{redirect:'manual'}).then(r=>process.exit(r.status<400?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
