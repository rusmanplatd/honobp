import { db, schema, closeDatabase } from '../src/db';
import { logger } from '../src/utils/observability';
import { sql } from 'drizzle-orm';

/**
 * Check database connection and schema
 */
async function checkDbConnection() {
  logger.info('Checking database connection and schema...');
  
  try {
    // Get all table names from the schema
    const tableNames = Object.keys(schema)
      .filter(key => typeof schema[key] === 'object' && schema[key]?.name)
      .map(key => ({
        variableName: key,
        tableName: schema[key].name,
        table: schema[key]
      }));
    
    logger.info(`Found ${tableNames.length} tables in schema`);
    
    // Check each table
    for (const { variableName, tableName, table } of tableNames) {
      try {
        // Try to query the table
        const count = await db.select({ count: sql`count(*)` }).from(table);
        logger.info(`✅ Table ${tableName} (${variableName}) is accessible - Row count: ${count[0].count}`);
      } catch (error) {
        logger.error(`❌ Error accessing table ${tableName} (${variableName}):`, {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
      }
    }
    
    logger.info('Database connection check completed');
  } catch (error) {
    logger.error('Error checking database connection:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
  } finally {
    // Close the database connection
    await closeDatabase();
  }
}

// Run the check
checkDbConnection().catch(error => {
  logger.error('Unexpected error:', {
    error: error instanceof Error ? error.message : 'Unknown error',
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
}); 