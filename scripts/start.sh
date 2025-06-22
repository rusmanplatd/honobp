#!/bin/bash

# Check if .env file exists
if [ ! -f .env ]; then
  echo "Error: .env file not found!"
  echo "Please create a .env file based on .env.example"
  exit 1
fi

# Load environment variables
source .env

# Check if running in development mode
if [ "$NODE_ENV" = "development" ]; then
  echo "Starting server in development mode..."
  bun run dev
else
  echo "Starting server in production mode..."
  bun run start
fi 