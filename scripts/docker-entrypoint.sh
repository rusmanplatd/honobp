#!/bin/sh
set -e

# Wait for database to be ready
echo "Waiting for database to be ready..."
/app/scripts/wait-for-it.sh db:5432 -t 60

# Initialize database
echo "Initializing database..."
bun run db:init

# Start application
echo "Starting application..."
exec "$@" 