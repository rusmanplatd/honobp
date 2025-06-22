#!/usr/bin/env bun

import fs from 'fs';
import path from 'path';

const CONTROLLERS_DIR = path.join(process.cwd(), 'src', 'controllers');
const ROUTES_DIR = path.join(process.cwd(), 'src', 'routes');

/**
 * Get all controller files
 */
function getControllerFiles(): string[] {
  return fs.readdirSync(CONTROLLERS_DIR)
    .filter(file => file.endsWith('.controller.ts'));
}

/**
 * Process a controller file to extract route definitions
 */
function processControllerFile(controllerFile: string): void {
  const controllerPath = path.join(CONTROLLERS_DIR, controllerFile);
  const controllerContent = fs.readFileSync(controllerPath, 'utf-8');
  
  // Extract controller name (e.g., 'user' from 'user.controller.ts')
  const controllerName = controllerFile.replace('.controller.ts', '');
  
  // Check if the controller has route definitions
  const routeVarName = `${controllerName}Routes`;
  const routeRegex = new RegExp(`export const ${routeVarName} = new OpenAPIHono\\(\\)([\\s\\S]*?)(?=export|$)`, 'g');
  const routeMatches = controllerContent.match(routeRegex);
  
  if (!routeMatches) {
    console.log(`No route definitions found in ${controllerFile}`);
    return;
  }
  
  // Extract the route definitions
  const routeDefinitions = routeMatches[0];
  
  // Create a new controller file without the route definitions
  let newControllerContent = controllerContent.replace(routeRegex, '');
  
  // Remove OpenAPIHono import if not used elsewhere
  if (!newControllerContent.includes('OpenAPIHono') && !newControllerContent.includes('createRoute')) {
    newControllerContent = newControllerContent.replace(/import.*OpenAPIHono.*from.*hono-zod-openapi.*;\n/, '');
  }
  
  // Write the updated controller file
  fs.writeFileSync(controllerPath, newControllerContent);
  console.log(`Updated ${controllerFile}`);
  
  // Now update the corresponding route file
  const routeFile = `${controllerName}.routes.ts`;
  const routePath = path.join(ROUTES_DIR, routeFile);
  
  if (!fs.existsSync(routePath)) {
    console.log(`Route file ${routeFile} does not exist, skipping`);
    return;
  }
  
  const routeContent = fs.readFileSync(routePath, 'utf-8');
  
  // Check if the route file already imports the controller functions
  const importRegex = new RegExp(`import.*from.*controllers/${controllerName}.controller`, 'g');
  const importMatch = routeContent.match(importRegex);
  
  // Extract exported functions from controller
  const exportedFunctions = extractExportedFunctions(newControllerContent);
  
  // Create a new route file with the route definitions
  let newRouteContent = routeContent;
  
  // Replace the import statement
  if (importMatch) {
    const importStatement = `import { ${exportedFunctions.join(', ')} } from '../controllers/${controllerName}.controller';`;
    newRouteContent = newRouteContent.replace(importRegex, importStatement);
  } else {
    const importStatement = `import { ${exportedFunctions.join(', ')} } from '../controllers/${controllerName}.controller';`;
    newRouteContent = importStatement + '\n' + newRouteContent;
  }
  
  // Replace the route mounting
  const mountRegex = new RegExp(`app.route\\('/', .*${routeVarName}\\);`, 'g');
  
  // Create simple route handlers
  const simpleRoutes = createSimpleRoutes(exportedFunctions, controllerName);
  
  if (newRouteContent.match(mountRegex)) {
    newRouteContent = newRouteContent.replace(mountRegex, `app.route('/', ${simpleRoutes});`);
  } else {
    // Add the route mounting before the export
    newRouteContent = newRouteContent.replace(
      'export default app;',
      `// Define routes\nconst ${routeVarName} = ${simpleRoutes};\n\n// Mount routes\napp.route('/', ${routeVarName});\n\nexport default app;`
    );
  }
  
  // Write the updated route file
  fs.writeFileSync(routePath, newRouteContent);
  console.log(`Updated ${routeFile}`);
}

/**
 * Extract exported functions from controller content
 */
function extractExportedFunctions(controllerContent: string): string[] {
  const exportRegex = /export (async )?function (\w+)/g;
  const exportMatches = [...controllerContent.matchAll(exportRegex)];
  
  return exportMatches.map(match => match[2]).filter((name): name is string => name !== undefined);
}

/**
 * Create simple route handlers based on function names
 */
function createSimpleRoutes(functionNames: string[], controllerName: string): string {
  const routeVarName = `${controllerName}Routes`;
  
  // Create a new OpenAPIHono instance
  let routes = `new OpenAPIHono()\n`;
  
  // Add route handlers based on function names
  functionNames.forEach(funcName => {
    if (funcName.startsWith('get')) {
      const path = funcName === 'getAll' ? '/' : `/:id`;
      routes += `  .get('${path}', ${funcName})\n`;
    } else if (funcName.startsWith('create')) {
      routes += `  .post('/', ${funcName})\n`;
    } else if (funcName.startsWith('update')) {
      routes += `  .put('/:id', ${funcName})\n`;
    } else if (funcName.startsWith('delete')) {
      routes += `  .delete('/:id', ${funcName})\n`;
    }
  });
  
  return routes;
}

/**
 * Main function
 */
function main(): void {
  console.log('Separating routes from controllers...');
  
  const controllerFiles = getControllerFiles();
  controllerFiles.forEach(processControllerFile);
  
  console.log('Done!');
}

main(); 