#!/usr/bin/env bun
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { env } from '../src/config/env';
import { logger } from '../src/utils/observability';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

// Function to extract table names from migration file
function extractTableNamesFromMigration(migrationFilePath: string): string[] {
  try {
    const content = readFileSync(migrationFilePath, 'utf8');
    const tableRegex = /CREATE TABLE "([^"]+)"/g;
    const tables: string[] = [];
    let match;
    
    while ((match = tableRegex.exec(content)) !== null) {
      tables.push(match[1]);
    }
    
    return tables;
  } catch (error) {
    logger.error('Error extracting table names from migration:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return [];
  }
}

// Function to extract table names from schema file
function extractTableNamesFromSchema(schemaFilePath: string): string[] {
  try {
    const content = readFileSync(schemaFilePath, 'utf8');
    const tableRegex = /export const (\w+) = pgTable\('([^']+)'/g;
    const tables: string[] = [];
    let match;
    
    while ((match = tableRegex.exec(content)) !== null) {
      tables.push(match[2]);
    }
    
    return tables;
  } catch (error) {
    logger.error('Error extracting table names from schema:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    return [];
  }
}

// Function to extract column definitions from migration file for a specific table
function extractColumnsFromMigration(migrationFilePath: string, tableName: string): Record<string, any> {
  try {
    const content = readFileSync(migrationFilePath, 'utf8');
    
    // Find the CREATE TABLE statement for this table
    const tableRegex = new RegExp(`CREATE TABLE "${tableName}" \\(([\\s\\S]*?)\\);`, 'i');
    const tableMatch = tableRegex.exec(content);
    
    if (!tableMatch || !tableMatch[1]) {
      logger.warn(`Could not find table definition for ${tableName} in migration file`);
      return {};
    }
    
    const columnDefinitions = tableMatch[1].trim().split(',\n');
    const columns: Record<string, string> = {};
    
    // Parse each column definition
    for (const columnDef of columnDefinitions) {
      // Skip primary key, foreign key, and other constraints
      if (columnDef.trim().startsWith('PRIMARY KEY') || 
          columnDef.trim().startsWith('FOREIGN KEY') || 
          columnDef.trim().startsWith('CONSTRAINT') ||
          columnDef.trim().startsWith('created_at') ||
          columnDef.trim().startsWith('updated_at') ||
          columnDef.trim().startsWith('deleted_at') ||
          columnDef.trim().startsWith('id ') ||
          columnDef.trim().startsWith('tenant_id ')) {
        continue;
      }
      
      // Extract column name and type
      const columnMatch = /^\s*"?([^"]+)"?\s+([^,\s]+)(?:\s*\(([^)]+)\))?(.*)$/i.exec(columnDef.trim());
      if (columnMatch) {
        const [, name, type, size, constraints] = columnMatch;
        
        // Convert SQL types to Drizzle types
        let drizzleType = '';
        const isNullable = !constraints.includes('NOT NULL');
        
        switch (type.toLowerCase()) {
          case 'varchar':
          case 'character':
          case 'text':
            drizzleType = size ? `varchar('${name}', { length: ${size} })` : `text('${name}')`;
            break;
          case 'integer':
          case 'int':
            drizzleType = `integer('${name}')`;
            break;
          case 'bigint':
            drizzleType = `bigint('${name}')`;
            break;
          case 'boolean':
            drizzleType = `boolean('${name}')`;
            break;
          case 'timestamp':
            drizzleType = `timestamp('${name}')`;
            break;
          case 'date':
            drizzleType = `date('${name}')`;
            break;
          case 'json':
          case 'jsonb':
            drizzleType = `json('${name}')`;
            break;
          case 'uuid':
            drizzleType = `uuid('${name}')`;
            break;
          case 'char':
            drizzleType = `char('${name}', { length: ${size} })`;
            break;
          default:
            drizzleType = `text('${name}')`;
            logger.warn(`Unknown column type ${type} for ${name}, defaulting to text`);
        }
        
        // Add nullable if needed
        if (isNullable) {
          columns[name] = `${drizzleType}.nullable()`;
        } else {
          columns[name] = drizzleType;
        }
      }
    }
    
    return columns;
  } catch (error) {
    logger.error('Error extracting column definitions from migration:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tableName
    });
    return {};
  }
}

// Main function
async function updateSchema() {
  const migrationFilePath = join(process.cwd(), 'drizzle', '0000_slippery_starjammers.sql');
  const schemaFilePath = join(process.cwd(), 'src', 'db', 'schema.ts');
  
  // Extract table names
  const migrationTables = extractTableNamesFromMigration(migrationFilePath);
  const schemaTables = extractTableNamesFromSchema(schemaFilePath);
  
  // Find missing tables
  const missingTables = migrationTables.filter(table => !schemaTables.includes(table));
  
  if (missingTables.length === 0) {
    logger.info('No missing tables found. Schema is up to date.');
    return;
  }
  
  logger.info(`Found ${missingTables.length} missing tables:`, { missingTables });
  
  // Generate schema code for missing tables
  const missingTablesCode = missingTables.map(tableName => {
    const camelCaseName = tableName
      .replace(/_([a-z])/g, (_, letter) => letter.toUpperCase())
      .replace(/^([A-Z])/, (_, letter) => letter.toLowerCase());
    
    return `
// ${tableName} table
export const ${camelCaseName} = pgTable('${tableName}', {
  id: char('id', { length: 26 }).primaryKey().$defaultFn(generateUlid),
  tenantId: char('tenant_id', { length: 26 }).references(() => tenants.id, { onDelete: 'cascade' }),
  // Extract column definitions from migration file for this table
  ...extractColumnsFromMigration(migrationFilePath, tableName),
  ...addAuditFields(),
});

// Define ${tableName} type
export type ${camelCaseName.charAt(0).toUpperCase() + camelCaseName.slice(1)} = typeof ${camelCaseName}.$inferSelect;
export type New${camelCaseName.charAt(0).toUpperCase() + camelCaseName.slice(1)} = typeof ${camelCaseName}.$inferInsert;
`;
  }).join('\n');
  
  // Read current schema file
  const schemaContent = readFileSync(schemaFilePath, 'utf8');
  
  // Append missing tables to the end of the file
  const updatedSchemaContent = schemaContent + '\n' + missingTablesCode;
  
  // Write updated schema file
  writeFileSync(schemaFilePath, updatedSchemaContent);
  
  logger.info('Schema file updated with missing tables.');
  logger.warn('Please review the generated column definitions for the new tables.');
}

// Run the update
updateSchema().catch(error => {
  logger.error('Error updating schema:', {
    error: error instanceof Error ? error.message : 'Unknown error',
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
});

// Run the script if executed directly
if (require.main === module) {
  updateSchema()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 