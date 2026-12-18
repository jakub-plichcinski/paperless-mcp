# Multi-stage build for paperless-mcp
# Stage 1: Build TypeScript
# Stage 2: Minimal runtime image

FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.build.json tsconfig.json ./
COPY src/ src/

RUN npm run build

# Runtime stage
FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist/ dist/

# Non-root user
RUN addgroup -g 1001 -S mcp && \
    adduser -S mcp -u 1001 -G mcp
USER mcp

# Default port (overridable via PORT env)
EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3002/health || exit 1

ENV PORT=3002

CMD ["node", "dist/server.js"]
