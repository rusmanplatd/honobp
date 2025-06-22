#!/bin/bash

# Check if .env file exists
if [ ! -f .env ]; then
  echo "Error: .env file not found!"
  echo "Please create a .env file based on .env.example"
  exit 1
fi

# Load environment variables
source .env

echo "Starting database initialization..."

# Generate migrations
echo "Generating database migrations..."
bun run db:generate

# Run migrations
echo "Running database migrations..."
bun run db:migrate

# Seed database
echo "Seeding database with initial data..."
bun run db:seed

echo "Database initialization completed successfully!" 