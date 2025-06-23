# Database Management Scripts

This directory contains scripts for managing the database in the Hono Backend Project.

## Database Schema Scripts

- `generate-drizzle-migration.ts` - Generate a new Drizzle migration based on schema changes
- `apply-migrations.ts` - Apply all pending Drizzle migrations
- `update-schema.ts` - Update the schema definitions in the codebase
- `verify-drizzle-schema.ts` - Verify that the Drizzle schema is working correctly

## Database Maintenance Scripts

- `backup-db.ts` - Create a backup of the database
- `restore-db.ts` - Restore the database from a backup
- `analyze-db-performance.ts` - Analyze database performance and suggest optimizations
- `db-maintenance.ts` - Perform database maintenance tasks (vacuum, analyze, reindex)

## Usage

All scripts can be run using the npm scripts defined in `package.json`:

```bash
# Generate a new migration
npm run db:generate-migration

# Apply migrations
npm run db:migrate

# Update schema
npm run db:update-schema

# Verify schema
npm run db:verify-schema

# Create a database backup
npm run db:backup

# Restore from a backup (uses most recent backup by default)
npm run db:restore

# Restore from a specific backup
npm run db:restore -- /path/to/backup.sql

# Analyze database performance
npm run db:analyze

# Run database maintenance (vacuum and analyze)
npm run db:maintenance

# Run maintenance with specific options
npm run db:maintenance -- --vacuum --no-analyze --reindex --tables=users,roles
```

## Database Maintenance Options

The `db-maintenance.ts` script supports several options:

- `--vacuum` - Run VACUUM (default: true)
- `--no-vacuum` - Skip VACUUM
- `--analyze` - Run ANALYZE (default: true)
- `--no-analyze` - Skip ANALYZE
- `--reindex` - Run REINDEX (default: false)
- `--full` - Run VACUUM FULL instead of regular VACUUM (default: false)
- `--tables=table1,table2` - Specify tables to process (default: all tables)

Examples:

```bash
# Run vacuum only
npm run db:maintenance -- --vacuum --no-analyze

# Run analyze only
npm run db:maintenance -- --analyze --no-vacuum

# Run vacuum, analyze, and reindex
npm run db:maintenance -- --reindex

# Run full vacuum (more intensive, requires exclusive lock)
npm run db:maintenance -- --full

# Run maintenance on specific tables
npm run db:maintenance -- --tables users,notifications,roles
```

## Database Performance Analysis

The `analyze-db-performance.ts` script checks for:

- Missing indexes on tables with high sequential scans
- Unused indexes that might be slowing down write operations
- Slow queries that might need optimization
- Table bloat that might require vacuum

It provides recommendations for optimizing database performance based on the analysis.

## Backup and Restore

The backup script creates a SQL dump of the database and stores it in the `backups` directory with a timestamp. It also creates a JSON metadata file with information about the backup.

The restore script can restore the database from a backup file. If no backup file is specified, it will use the most recent backup in the `backups` directory. 