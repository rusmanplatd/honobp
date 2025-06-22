/**
 * Generate OpenAPI documentation
 * 
 * This script generates a static OpenAPI documentation file from the current API schema.
 */

import { join } from 'path';
import { collectOpenAPIRoutes } from './swagger';
import { logger } from './observability';
import { mkdir } from 'fs/promises';
import { write, file } from 'bun';
import { spawnSync } from 'bun';

// Output directory
const OUTPUT_DIR = join(process.cwd(), 'public', 'docs');
const OUTPUT_FILE = join(OUTPUT_DIR, 'openapi.json');

// Ensure output directory exists
try {
  spawnSync(['mkdir', '-p', OUTPUT_DIR]);
} catch (error) {
  logger.error('Failed to create output directory', {
    error: error instanceof Error ? error.message : 'Unknown error',
  });
}

// Ensure swagger-ui directory exists
const SWAGGER_UI_DIR = join(OUTPUT_DIR, 'swagger-ui');
try {
  spawnSync(['mkdir', '-p', SWAGGER_UI_DIR]);
} catch (error) {
  logger.error('Failed to create swagger-ui directory', {
    error: error instanceof Error ? error.message : 'Unknown error',
  });
}

// Copy Swagger UI files
try {
  const cssSource = join(process.cwd(), 'public', 'swagger-ui', 'swagger-ui.css');
  const jsSource = join(process.cwd(), 'public', 'swagger-ui', 'swagger-ui-bundle.js');
  
  const cssTarget = join(SWAGGER_UI_DIR, 'swagger-ui.css');
  const jsTarget = join(SWAGGER_UI_DIR, 'swagger-ui-bundle.js');
  
  const cssFile = file(cssSource);
  const jsFile = file(jsSource);
  
  if (await cssFile.exists()) {
    await write(cssTarget, await cssFile.arrayBuffer());
  }
  
  if (await jsFile.exists()) {
    await write(jsTarget, await jsFile.arrayBuffer());
  }
  
  console.log('Swagger UI files copied to docs directory');
} catch (error) {
  console.error('Failed to copy Swagger UI files:', error);
  logger.error('Failed to copy Swagger UI files', {
    error: error instanceof Error ? error.message : 'Unknown error',
  });
}

// Generate OpenAPI documentation
async function generateDocs() {
  try {
    // Collect all OpenAPI routes
    console.log('Collecting OpenAPI routes...');
    const completeSwaggerDoc = await collectOpenAPIRoutes();
    
    // Write the OpenAPI specification to a file
    await write(OUTPUT_FILE, JSON.stringify(completeSwaggerDoc, null, 2));
    
    console.log(`OpenAPI documentation generated at ${OUTPUT_FILE}`);
    logger.info('OpenAPI documentation generated', { 
      outputFile: OUTPUT_FILE 
    });
    // Exit successfully after completion
    process.exit(0);
  } catch (error) {
    console.error('Failed to generate OpenAPI documentation:', error);
    logger.error('Failed to generate OpenAPI documentation', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    process.exit(1);
  }
}

// Generate HTML documentation
try {
  const htmlPath = join(OUTPUT_DIR, 'index.html');
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>API Documentation</title>
  <link rel="stylesheet" href="/docs/swagger-ui/swagger-ui.css">
  <style>
    body {
      margin: 0;
      padding: 0;
    }
    #swagger-ui {
      max-width: 1460px;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/docs/swagger-ui/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function() {
      SwaggerUIBundle({
        url: "/docs/openapi.json",
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [
          SwaggerUIBundle.presets.apis
        ],
        layout: "BaseLayout",
        docExpansion: "list",
        defaultModelsExpandDepth: 1,
        defaultModelExpandDepth: 1,
        displayRequestDuration: true,
        filter: true,
      });
    };
  </script>
</body>
</html>
  `;
  
  await write(htmlPath, html);
  
  console.log(`HTML documentation generated at ${htmlPath}`);
  logger.info('HTML documentation generated', { 
    outputFile: htmlPath 
  });
} catch (error) {
  console.error('Failed to generate HTML documentation:', error);
  logger.error('Failed to generate HTML documentation', {
    error: error instanceof Error ? error.message : 'Unknown error',
  });
}

// Execute the async function
generateDocs().catch(error => {
  console.error('Error in generateDocs:', error);
  process.exit(1);
}); 