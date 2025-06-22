/**
 * Generate OpenAPI documentation
 * 
 * This script generates a static OpenAPI documentation file from the current API schema.
 */

import fs from 'node:fs';
import path from 'node:path';
import { collectOpenAPIRoutes } from './swagger';
import { logger } from './observability';

// Output directory
const OUTPUT_DIR = path.join(process.cwd(), 'public', 'docs');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'openapi.json');

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// Ensure swagger-ui directory exists
const SWAGGER_UI_DIR = path.join(OUTPUT_DIR, 'swagger-ui');
if (!fs.existsSync(SWAGGER_UI_DIR)) {
  fs.mkdirSync(SWAGGER_UI_DIR, { recursive: true });
}

// Copy Swagger UI files
try {
  const cssSource = path.join(process.cwd(), 'public', 'swagger-ui', 'swagger-ui.css');
  const jsSource = path.join(process.cwd(), 'public', 'swagger-ui', 'swagger-ui-bundle.js');
  
  const cssTarget = path.join(SWAGGER_UI_DIR, 'swagger-ui.css');
  const jsTarget = path.join(SWAGGER_UI_DIR, 'swagger-ui-bundle.js');
  
  fs.copyFileSync(cssSource, cssTarget);
  fs.copyFileSync(jsSource, jsTarget);
  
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
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(completeSwaggerDoc, null, 2));
    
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
  const htmlPath = path.join(OUTPUT_DIR, 'index.html');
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
  
  fs.writeFileSync(htmlPath, html);
  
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