# Drizzle Schema Migration Guide

This guide explains how to work with the updated Drizzle schema in the Hono Backend Project.

## Overview

The database schema has been updated to use Drizzle ORM with the following key changes:

1. ID fields have been converted from `number` to `string` (char(26)) types
2. ULID is used for ID generation instead of auto-incrementing numbers
3. All database operations now use Drizzle's native query builder methods
4. Improved error handling and logging throughout the codebase

## Available Scripts

The following npm scripts are available for working with the database:

- `npm run db:generate-migration` - Generate a new Drizzle migration based on schema changes
- `npm run db:migrate` - Apply all pending Drizzle migrations
- `npm run db:update-schema` - Update the schema definitions in the codebase
- `npm run db:verify-schema` - Verify that the Drizzle schema is working correctly
- `npm run db:backup` - Create a backup of the database
- `npm run db:restore` - Restore the database from a backup
- `npm run db:analyze` - Analyze database performance and suggest optimizations
- `npm run db:maintenance` - Perform database maintenance tasks (vacuum, analyze, reindex)
- `npm run db:seed` - Seed the database with initial data
- `npm run db:init` - Initialize the database (create tables, run migrations, etc.)

### Database Maintenance

The `db:maintenance` script supports several options:

```bash
# Run vacuum and analyze on all tables (default)
npm run db:maintenance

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

### Database Performance Analysis

The `db:analyze` script checks for:

- Missing indexes on tables with high sequential scans
- Unused indexes that might be slowing down write operations
- Slow queries that might need optimization
- Table bloat that might require vacuum

## Working with the Schema

### Database Connection

The database connection is managed in `src/db/index.ts`. It creates a Drizzle instance that can be imported and used throughout the codebase:

```typescript
import { db } from '../db';
```

### Querying Data

Use Drizzle's query builder to query data:

```typescript
// Find many records
const users = await db.query.users.findMany({
  where: eq(users.active, true),
  limit: 10,
  offset: 0
});

// Find a single record
const user = await db.query.users.findFirst({
  where: eq(users.id, userId)
});

// Select specific columns
const userEmails = await db.query.users.findMany({
  columns: {
    id: true,
    email: true
  }
});
```

### Inserting Data

Use Drizzle's insert method to insert data:

```typescript
// Insert a single record
const [result] = await db.insert(users)
  .values({
    name: 'John Doe',
    email: 'john@example.com',
    active: true
  })
  .returning({ id: users.id });

const userId = result?.id;

// Insert multiple records
await db.insert(users)
  .values([
    { name: 'User 1', email: 'user1@example.com' },
    { name: 'User 2', email: 'user2@example.com' }
  ]);
```

### Updating Data

Use Drizzle's update method to update data:

```typescript
await db.update(users)
  .set({ 
    name: 'Updated Name',
    updatedAt: new Date()
  })
  .where(eq(users.id, userId));
```

### Deleting Data

Use Drizzle's delete method to delete data:

```typescript
await db.delete(users)
  .where(eq(users.id, userId));
```

### Transactions

Use Drizzle's transaction method for atomic operations:

```typescript
await db.transaction(async (tx) => {
  // Operations within this callback are part of the transaction
  await tx.insert(users).values({ name: 'New User', email: 'new@example.com' });
  await tx.update(stats).set({ userCount: sql`${stats.userCount} + 1` });
});
```

## Error Handling

All database operations should be wrapped in try/catch blocks with proper error logging:

```typescript
try {
  const result = await db.query.users.findMany();
  return result;
} catch (error) {
  logger.error('Failed to get users', {
    error: error instanceof Error ? error.message : 'Unknown error'
  });
  return [];
}
```

## Best Practices

1. Always use Drizzle's query builder methods instead of raw SQL
2. Process large datasets in smaller batches to avoid memory issues
3. Use proper error handling and logging for all database operations
4. Include appropriate indexes for frequently queried fields
5. Use transactions for operations that need to be atomic
6. Regularly run database maintenance tasks (`npm run db:maintenance`)
7. Monitor database performance with the analysis tool (`npm run db:analyze`)
8. Create regular backups of your database (`npm run db:backup`)

## Troubleshooting

If you encounter issues with the database schema:

1. Run `npm run db:verify-schema` to check if the schema is working correctly
2. Check the logs for any error messages
3. Ensure that the database connection is properly configured in `.env`
4. Verify that all migrations have been applied with `npm run db:migrate`
5. Run `npm run db:analyze` to identify potential performance issues 