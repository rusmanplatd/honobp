FROM oven/bun:1.1.0-alpine as base

WORKDIR /app

# Install dependencies
FROM base AS dependencies
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Build the application
FROM dependencies AS build
COPY . .
RUN bun run build

# Production image
FROM base AS production
ENV NODE_ENV=production

# Copy built files and dependencies
COPY --from=dependencies /app/node_modules /app/node_modules
COPY --from=build /app/dist /app/dist
COPY package.json ./

# Copy necessary files
COPY drizzle /app/drizzle
COPY src/db/migrate.ts /app/src/db/migrate.ts
COPY src/db/seed.ts /app/src/db/seed.ts

# Copy scripts
COPY scripts /app/scripts
RUN chmod +x /app/scripts/*.sh

# Expose port
EXPOSE 3000

# Set entrypoint
CMD ["bun", "run", "start"]