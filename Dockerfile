# Multi-stage Dockerfile for HonoBP Application
# Optimized for production with security best practices

# Stage 1: Build stage
FROM oven/bun:1.0-alpine AS builder

# Set working directory
WORKDIR /app

# Create non-root user for build
RUN addgroup -g 1001 -S nodejs && \
    adduser -S bun -u 1001 -G nodejs

# Copy package files
COPY package.json bun.lockb ./

# Install dependencies
RUN bun install --frozen-lockfile --production

# Copy source code
COPY . .

# Build the application
RUN bun run build

# Stage 2: Production stage
FROM oven/bun:1.0-alpine AS runner

# Install security updates and required packages
RUN apk update && \
    apk upgrade && \
    apk add --no-cache \
    ca-certificates \
    curl \
    dumb-init \
    tzdata && \
    rm -rf /var/cache/apk/*

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S bun -u 1001 -G nodejs

# Set working directory
WORKDIR /app

# Create necessary directories with proper permissions
RUN mkdir -p /app/uploads /app/logs && \
    chown -R bun:nodejs /app

# Copy built application from builder stage
COPY --from=builder --chown=bun:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=bun:nodejs /app/dist ./dist
COPY --from=builder --chown=bun:nodejs /app/package.json ./
COPY --from=builder --chown=bun:nodejs /app/public ./public
COPY --from=builder --chown=bun:nodejs /app/drizzle ./drizzle

# Copy startup script
COPY --chown=bun:nodejs scripts/docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

# Security: Remove unnecessary packages and clean up
RUN rm -rf /tmp/* /var/tmp/* /usr/share/man /usr/share/doc

# Switch to non-root user
USER bun

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:3000/health || exit 1

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["./docker-entrypoint.sh"]

# Labels for metadata
LABEL org.opencontainers.image.title="HonoBP"
LABEL org.opencontainers.image.description="Multi-tenant authentication and authorization platform"
LABEL org.opencontainers.image.vendor="HonoBP Team"
LABEL org.opencontainers.image.licenses="MIT"
LABEL org.opencontainers.image.source="https://github.com/rusmanplatd/honobp"