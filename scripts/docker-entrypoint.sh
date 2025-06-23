#!/bin/sh
set -e

# Docker entrypoint script for HonoBP application
# Handles database migrations, health checks, and graceful startup

echo "🚀 Starting HonoBP application..."

# Function to wait for database
wait_for_db() {
    echo "⏳ Waiting for database connection..."
    
    max_attempts=30
    attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if bun run scripts/check-db-connection.ts; then
            echo "✅ Database connection established"
            return 0
        fi
        
        echo "🔄 Attempt $attempt/$max_attempts: Database not ready, waiting 2 seconds..."
        sleep 2
        attempt=$((attempt + 1))
    done
    
    echo "❌ Failed to connect to database after $max_attempts attempts"
    exit 1
}

# Function to run database migrations
run_migrations() {
    echo "🔄 Running database migrations..."
    
    if bun run db:migrate; then
        echo "✅ Database migrations completed successfully"
    else
        echo "❌ Database migrations failed"
        exit 1
    fi
}

# Function to run database seeding (only in development)
run_seeding() {
    if [ "$NODE_ENV" = "development" ] || [ "$SEED_DATABASE" = "true" ]; then
        echo "🌱 Running database seeding..."
        
        if bun run db:seed; then
            echo "✅ Database seeding completed successfully"
        else
            echo "⚠️ Database seeding failed (non-critical)"
        fi
    fi
}

# Function to verify application health
verify_health() {
    echo "🔍 Verifying application health..."
    
    max_attempts=10
    attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -f http://localhost:${PORT:-3000}/health >/dev/null 2>&1; then
            echo "✅ Application health check passed"
            return 0
        fi
        
        echo "🔄 Attempt $attempt/$max_attempts: Health check failed, waiting 3 seconds..."
        sleep 3
        attempt=$((attempt + 1))
    done
    
    echo "⚠️ Health check failed after $max_attempts attempts (continuing anyway)"
}

# Function to handle graceful shutdown
graceful_shutdown() {
    echo "🛑 Received shutdown signal, gracefully stopping application..."
    
    # Send SIGTERM to the application process
    if [ -n "$APP_PID" ]; then
        kill -TERM "$APP_PID" 2>/dev/null || true
        
        # Wait for the process to exit gracefully
        timeout=30
        while [ $timeout -gt 0 ] && kill -0 "$APP_PID" 2>/dev/null; do
            sleep 1
            timeout=$((timeout - 1))
        done
        
        # Force kill if still running
        if kill -0 "$APP_PID" 2>/dev/null; then
            echo "⚠️ Application didn't exit gracefully, force killing..."
            kill -KILL "$APP_PID" 2>/dev/null || true
        fi
    fi
    
    echo "✅ Application stopped"
    exit 0
}

# Set up signal handlers for graceful shutdown
trap graceful_shutdown SIGTERM SIGINT

# Main execution
main() {
    # Set default values
    export NODE_ENV=${NODE_ENV:-production}
    export PORT=${PORT:-3000}
    export HOST=${HOST:-0.0.0.0}
    
    echo "📋 Environment: $NODE_ENV"
    echo "📋 Port: $PORT"
    echo "📋 Host: $HOST"
    
    # Wait for database to be ready
    if [ "$SKIP_DB_WAIT" != "true" ]; then
        wait_for_db
    fi
    
    # Run database migrations
    if [ "$SKIP_MIGRATIONS" != "true" ]; then
        run_migrations
    fi
    
    # Run database seeding if needed
    if [ "$SKIP_SEEDING" != "true" ]; then
        run_seeding
    fi
    
    # Start the application
    echo "🚀 Starting application server..."
    
    if [ "$NODE_ENV" = "development" ]; then
        # Development mode with hot reload
        bun run dev &
        APP_PID=$!
    else
        # Production mode
        bun run start &
        APP_PID=$!
    fi
    
    # Wait a moment for the application to start
    sleep 5
    
    # Verify application health (non-blocking)
    if [ "$SKIP_HEALTH_CHECK" != "true" ]; then
        verify_health &
    fi
    
    echo "✅ Application started successfully (PID: $APP_PID)"
    echo "🌐 Application available at http://$HOST:$PORT"
    
    # Wait for the application process
    wait $APP_PID
}

# Run main function
main "$@" 