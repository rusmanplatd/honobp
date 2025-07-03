#!/usr/bin/env bun

import { ServiceService } from '../src/services/service.service';
import { ProjectService } from '../src/services/project.service';
import { TenantFeatureService } from '../src/services/tenant-feature.service';
import { logger } from '../src/utils/observability';

const serviceService = new ServiceService();
const projectService = new ProjectService();
const tenantFeatureService = new TenantFeatureService();

// Mock tenant ID (you would need to use a real tenant ID from your database)
const MOCK_TENANT_ID = '01JGQE8FVNP8X9Y2Z3A4B5C6D7';

async function testServicesAndProjects() {
  try {
    logger.info('Starting services and projects test...');

    // Test 1: Create default services
    logger.info('Test 1: Creating default services...');
    await serviceService.seedDefaultServices(MOCK_TENANT_ID);
    
    // Test 2: Get all services
    logger.info('Test 2: Getting all services...');
    const services = await serviceService.getServices(MOCK_TENANT_ID);
    logger.info(`Found ${services.length} services`);
    
    if (services.length > 0) {
      logger.info('First service:', {
        name: services[0].name,
        category: services[0].category,
        description: services[0].description
      });
    }

    // Test 3: Get service categories
    logger.info('Test 3: Getting service categories...');
    const categories = await serviceService.getServiceCategories(MOCK_TENANT_ID);
    logger.info('Categories:', categories);

    // Test 4: Create a test project
    logger.info('Test 4: Creating a test project...');
    const project = await projectService.createProject(MOCK_TENANT_ID, {
      name: 'Test Project',
      description: 'A test project for demonstrating the system',
      imageUrl: 'https://example.com/project-image.jpg',
      imageAlt: 'Test project image',
      status: 'active',
      priority: 1,
      tags: ['test', 'demo'],
      metadata: { type: 'demo' },
      serviceIds: services.slice(0, 2).map(s => s.id) // Link first 2 services
    });

    if (project) {
      logger.info('Project created:', {
        id: project.id,
        name: project.name,
        status: project.status
      });
    }

    // Test 5: Get all projects
    logger.info('Test 5: Getting all projects...');
    const projects = await projectService.getProjects(MOCK_TENANT_ID, {
      includeImages: true
    });
    logger.info(`Found ${projects.length} projects`);

    // Test 6: Get projects with services
    logger.info('Test 6: Getting projects with services...');
    const projectsWithServices = await projectService.getProjectsWithServices(MOCK_TENANT_ID);
    if (projectsWithServices.length > 0) {
      logger.info('First project with services:', {
        name: projectsWithServices[0].name,
        serviceCount: projectsWithServices[0].services.length,
        services: projectsWithServices[0].services.map(s => s.name)
      });
    }

    // Test 7: Test feature flag for project images
    logger.info('Test 7: Testing project images feature flag...');
    
    // Check initial status
    const initialStatus = await projectService.isProjectImagesEnabled(MOCK_TENANT_ID);
    logger.info('Initial project images feature status:', initialStatus);

    // Disable images
    await projectService.toggleProjectImagesFeature(MOCK_TENANT_ID, false);
    const disabledStatus = await projectService.isProjectImagesEnabled(MOCK_TENANT_ID);
    logger.info('After disabling:', disabledStatus);

    // Get projects with images disabled
    const projectsWithoutImages = await projectService.getProjects(MOCK_TENANT_ID, {
      includeImages: true
    });
    if (projectsWithoutImages.length > 0) {
      logger.info('Project images when feature disabled:', {
        imageUrl: projectsWithoutImages[0].imageUrl,
        imageAlt: projectsWithoutImages[0].imageAlt
      });
    }

    // Re-enable images
    await projectService.toggleProjectImagesFeature(MOCK_TENANT_ID, true);
    const enabledStatus = await projectService.isProjectImagesEnabled(MOCK_TENANT_ID);
    logger.info('After re-enabling:', enabledStatus);

    // Get projects with images enabled
    const projectsWithImages = await projectService.getProjects(MOCK_TENANT_ID, {
      includeImages: true
    });
    if (projectsWithImages.length > 0) {
      logger.info('Project images when feature enabled:', {
        imageUrl: projectsWithImages[0].imageUrl,
        imageAlt: projectsWithImages[0].imageAlt
      });
    }

    logger.info('All tests completed successfully!');

  } catch (error) {
    logger.error('Test failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exit(1);
  }
}

// Run the test
testServicesAndProjects().then(() => {
  logger.info('Test script completed');
  process.exit(0);
}).catch((error) => {
  logger.error('Test script failed', { error });
  process.exit(1);
}); 