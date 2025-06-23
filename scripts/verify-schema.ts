import { db } from '../src/db';
import { sql } from 'drizzle-orm';
import { logger } from '../src/utils/observability';

// Define interfaces for type safety
interface TableColumn {
  name: string;
  type: string;
  length: number | null;
  isPrimaryKey: boolean;
}

interface TableInfo {
  name: string;
  columns: TableColumn[];
  primaryKey: {
    name: string;
    type: string;
    length: number | null;
  } | null;
}

interface CompositePKTable {
  name: string;
  primaryKeyColumns: string;
}

async function verifySchema() {
  try {
    logger.info('Verifying database schema...');
    
    // Query to get table information
    const tableQuery = `
      SELECT 
        t.table_name, 
        c.column_name,
        c.data_type,
        c.character_maximum_length,
        tc.constraint_type
      FROM 
        information_schema.tables t
      JOIN 
        information_schema.columns c
        ON t.table_name = c.table_name
      LEFT JOIN
        information_schema.constraint_column_usage ccu
        ON c.column_name = ccu.column_name AND c.table_name = ccu.table_name
      LEFT JOIN
        information_schema.table_constraints tc
        ON ccu.constraint_name = tc.constraint_name AND tc.constraint_type = 'PRIMARY KEY'
      WHERE 
        t.table_schema = 'public'
        AND t.table_type = 'BASE TABLE'
      ORDER BY 
        t.table_name, c.ordinal_position;
    `;
    
    // Execute query using raw SQL through pg pool
    const { Pool } = await import('pg');
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL || 'postgresql://postgres:Your_Strong_P455word@localhost:5432/honobp',
    });
    
    const result = await pool.query(tableQuery);
    
    // Process results
    const tables = new Map<string, TableInfo>();
    
    // Group columns by table
    for (const row of result.rows) {
      if (!tables.has(row.table_name)) {
        tables.set(row.table_name, {
          name: row.table_name,
          columns: [],
          primaryKey: null
        });
      }
      
      const table = tables.get(row.table_name)!;
      table.columns.push({
        name: row.column_name,
        type: row.data_type,
        length: row.character_maximum_length,
        isPrimaryKey: row.constraint_type === 'PRIMARY KEY'
      });
      
      if (row.constraint_type === 'PRIMARY KEY') {
        table.primaryKey = {
          name: row.column_name,
          type: row.data_type,
          length: row.character_maximum_length
        };
      }
    }
    
    // Count tables with ULID primary keys
    let ulidCount = 0;
    let nonUlidCount = 0;
    let tablesWithoutPK = 0;
    const compositePKTables: CompositePKTable[] = [];
    
    logger.info('\nTables with primary key details:');
    logger.info('--------------------------------');
    
    // Process each table
    for (const [tableName, table] of tables.entries()) {
      // Check if table has a primary key
      if (table.primaryKey) {
        // Check if primary key is a VARCHAR(26) which is likely a ULID
        const isUlid = 
          table.primaryKey.type === 'character varying' && 
          table.primaryKey.length === 26;
        
        if (isUlid) {
          ulidCount++;
        } else {
          nonUlidCount++;
        }
        
        logger.info(`Table: ${tableName}`);
        logger.info(`  Primary Key: ${table.primaryKey.name}`);
        logger.info(`  Data Type: ${table.primaryKey.type}${table.primaryKey.length ? `(${table.primaryKey.length})` : ''}`);
        logger.info(`  Is ULID: ${isUlid ? 'Yes' : 'No'}`);
        logger.info('');
      } else {
        // Check if it might be a composite primary key table
        const pkColumns = table.columns.filter(col => col.isPrimaryKey);
        if (pkColumns.length > 1) {
          compositePKTables.push({
            name: tableName,
            primaryKeyColumns: pkColumns.map(col => col.name).join(', ')
          });
        } else {
          tablesWithoutPK++;
          logger.info(`Table: ${tableName}`);
          logger.info(`  No primary key found`);
          logger.info('');
        }
      }
    }
    
    logger.info(`\nSummary:`);
    logger.info(`  Tables with ULID primary keys: ${ulidCount}`);
    logger.info(`  Tables with non-ULID primary keys: ${nonUlidCount}`);
    logger.info(`  Tables without primary keys: ${tablesWithoutPK}`);
    
    if (compositePKTables.length > 0) {
      logger.info(`\nTables with composite primary keys:`);
      logger.info('--------------------------------');
      for (const table of compositePKTables) {
        logger.info(`Table: ${table.name}`);
        logger.info(`  Primary Key Columns: ${table.primaryKeyColumns}`);
        logger.info('');
      }
    }
    
    // Close the pool
    await pool.end();
    
  } catch (error) {
    logger.error('Error verifying schema:', { error });
  }
}

verifySchema().then(() => {
  logger.info('Schema verification complete');
  process.exit(0);
}).catch(err => {
  logger.error('Schema verification failed:', { error: err });
  process.exit(1);
}); 