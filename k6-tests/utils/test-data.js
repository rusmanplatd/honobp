/**
 * Test data generator utility for k6 tests
 * Provides various data types and fixtures for testing
 */

import { config } from './config.js';
import { randomString, randomIntBetween, randomItem } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js';

// Counter for unique IDs
let counter = 0;

/**
 * Generate unique ID
 */
function generateId() {
  return `${config.testData.prefixes.user}${Date.now()}-${++counter}`;
}

/**
 * Generate random string
 */
function generateRandomString(length = 8) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Generate random email
 */
function generateEmail(prefix = 'user') {
  return `${config.testData.prefixes.user}${prefix}-${generateRandomString(6)}@example.com`;
}

/**
 * Generate random name
 */
function generateName() {
  const firstNames = ['John', 'Jane', 'Bob', 'Alice', 'Charlie', 'Diana', 'Eve', 'Frank', 'Grace', 'Henry'];
  const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez'];
  
  const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
  const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
  
  return `${firstName} ${lastName}`;
}

/**
 * Generate random phone number
 */
function generatePhoneNumber() {
  const areaCode = Math.floor(Math.random() * 900) + 100;
  const exchange = Math.floor(Math.random() * 900) + 100;
  const number = Math.floor(Math.random() * 9000) + 1000;
  
  return `+1${areaCode}${exchange}${number}`;
}

/**
 * Generate random address
 */
function generateAddress() {
  const streetNumbers = Math.floor(Math.random() * 9999) + 1;
  const streetNames = ['Main St', 'Oak Ave', 'Pine Rd', 'Elm St', 'Maple Ave', 'Cedar Ln', 'Park Blvd', 'First St', 'Second Ave', 'Third St'];
  const cities = ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'Philadelphia', 'San Antonio', 'San Diego', 'Dallas', 'San Jose'];
  const states = ['NY', 'CA', 'IL', 'TX', 'AZ', 'PA', 'TX', 'CA', 'TX', 'CA'];
  const zipCodes = Math.floor(Math.random() * 90000) + 10000;
  
  const streetName = streetNames[Math.floor(Math.random() * streetNames.length)];
  const city = cities[Math.floor(Math.random() * cities.length)];
  const state = states[Math.floor(Math.random() * states.length)];
  
  return {
    street: `${streetNumbers} ${streetName}`,
    city: city,
    state: state,
    zipCode: zipCodes.toString(),
    country: 'US'
  };
}

/**
 * Generate user data
 */
export function generateUser(overrides = {}) {
  const id = generateId();
  const name = generateName();
  const email = generateEmail('user');
  
  return {
    id: id,
    name: name,
    email: email,
    password: 'StrongPassword123!',
    phone: generatePhoneNumber(),
    address: generateAddress(),
    isActive: true,
    emailVerified: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate admin user data
 */
export function generateAdminUser(overrides = {}) {
  return generateUser({
    name: 'Admin User',
    email: generateEmail('admin'),
    roles: ['admin'],
    isActive: true,
    emailVerified: true,
    ...overrides
  });
}

/**
 * Generate tenant data
 */
export function generateTenant(overrides = {}) {
  const id = generateId();
  const name = `Test Tenant ${generateRandomString(4)}`;
  const domain = `${config.testData.prefixes.tenant}${generateRandomString(6)}.example.com`;
  
  return {
    id: id,
    name: name,
    domain: domain,
    description: `Test tenant for ${name}`,
    status: 'active',
    settings: {
      features: {
        multiTenancy: true,
        sso: false,
        mfa: true,
        webauthn: false
      },
      limits: {
        users: 100,
        projects: 50,
        services: 200
      }
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate project data
 */
export function generateProject(overrides = {}) {
  const id = generateId();
  const name = `Test Project ${generateRandomString(4)}`;
  const projectTypes = ['web', 'mobile', 'api', 'desktop', 'iot'];
  const statuses = ['active', 'inactive', 'archived'];
  
  return {
    id: id,
    name: name,
    description: `Test project for ${name}`,
    type: projectTypes[Math.floor(Math.random() * projectTypes.length)],
    status: statuses[Math.floor(Math.random() * statuses.length)],
    settings: {
      visibility: 'private',
      features: {
        notifications: true,
        analytics: false,
        monitoring: true
      }
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate service data
 */
export function generateService(overrides = {}) {
  const id = generateId();
  const name = `Test Service ${generateRandomString(4)}`;
  const categories = ['api', 'database', 'cache', 'queue', 'storage', 'notification'];
  const statuses = ['active', 'inactive', 'maintenance'];
  
  return {
    id: id,
    name: name,
    description: `Test service for ${name}`,
    category: categories[Math.floor(Math.random() * categories.length)],
    status: statuses[Math.floor(Math.random() * statuses.length)],
    version: '1.0.0',
    endpoint: `https://api.example.com/services/${id}`,
    settings: {
      timeout: 30000,
      retries: 3,
      healthCheck: true
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate role data
 */
export function generateRole(overrides = {}) {
  const id = generateId();
  const roleNames = ['viewer', 'editor', 'admin', 'owner', 'guest'];
  const name = roleNames[Math.floor(Math.random() * roleNames.length)];
  
  return {
    id: id,
    name: `${config.testData.prefix}${name}-${generateRandomString(4)}`,
    description: `Test role for ${name}`,
    permissions: [
      `${name}.read`,
      `${name}.write`,
      `${name}.delete`
    ],
    isSystem: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate permission data
 */
export function generatePermission(overrides = {}) {
  const id = generateId();
  const resources = ['users', 'projects', 'services', 'tenants', 'roles'];
  const actions = ['read', 'write', 'delete', 'admin'];
  
  const resource = resources[Math.floor(Math.random() * resources.length)];
  const action = actions[Math.floor(Math.random() * actions.length)];
  
  return {
    id: id,
    name: `${resource}.${action}`,
    description: `Permission to ${action} ${resource}`,
    resource: resource,
    action: action,
    isSystem: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate notification data
 */
export function generateNotification(overrides = {}) {
  const id = generateId();
  const types = ['info', 'warning', 'error', 'success'];
  const channels = ['email', 'sms', 'push', 'webhook'];
  
  return {
    id: id,
    title: `Test Notification ${generateRandomString(4)}`,
    message: `This is a test notification message generated at ${new Date().toISOString()}`,
    type: types[Math.floor(Math.random() * types.length)],
    channel: channels[Math.floor(Math.random() * channels.length)],
    read: false,
    data: {
      source: 'k6-test',
      priority: 'normal',
      category: 'system'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate file data
 */
export function generateFile(overrides = {}) {
  const id = generateId();
  const fileTypes = ['jpg', 'png', 'pdf', 'txt', 'doc', 'docx', 'csv', 'json'];
  const fileType = fileTypes[Math.floor(Math.random() * fileTypes.length)];
  const fileName = `test-file-${generateRandomString(6)}.${fileType}`;
  
  return {
    id: id,
    name: fileName,
    originalName: fileName,
    mimeType: getMimeType(fileType),
    size: Math.floor(Math.random() * 1000000) + 1000, // 1KB to 1MB
    path: `/uploads/${id}/${fileName}`,
    url: `${config.baseUrl}/api/files/${id}`,
    metadata: {
      uploadedBy: 'k6-test',
      tags: ['test', 'k6'],
      description: 'Test file uploaded by k6'
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate cache key data
 */
export function generateCacheKey(overrides = {}) {
  const id = generateId();
  const prefixes = ['user', 'session', 'data', 'config', 'temp'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  
  return {
    key: `${config.testData.prefix}${prefix}:${id}`,
    value: {
      data: `Test cache data for ${id}`,
      timestamp: new Date().toISOString(),
      metadata: {
        source: 'k6-test',
        type: prefix
      }
    },
    ttl: Math.floor(Math.random() * 3600) + 300, // 5 minutes to 1 hour
    ...overrides
  };
}

/**
 * Generate job data
 */
export function generateJob(overrides = {}) {
  const id = generateId();
  const jobTypes = ['email', 'report', 'backup', 'cleanup', 'sync'];
  const priorities = ['low', 'normal', 'high', 'critical'];
  const statuses = ['pending', 'running', 'completed', 'failed'];
  
  return {
    id: id,
    name: `Test Job ${generateRandomString(4)}`,
    type: jobTypes[Math.floor(Math.random() * jobTypes.length)],
    priority: priorities[Math.floor(Math.random() * priorities.length)],
    status: statuses[Math.floor(Math.random() * statuses.length)],
    data: {
      source: 'k6-test',
      parameters: {
        timeout: 30000,
        retries: 3
      }
    },
    scheduledAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate MFA setup data
 */
export function generateMFASetup(overrides = {}) {
  const methods = ['totp', 'sms', 'email', 'backup'];
  
  return {
    method: methods[Math.floor(Math.random() * methods.length)],
    secret: generateRandomString(32),
    backupCodes: Array.from({ length: 10 }, () => generateRandomString(8)),
    verified: false,
    createdAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate WebAuthn credential data
 */
export function generateWebAuthnCredential(overrides = {}) {
  const id = generateId();
  
  return {
    id: id,
    name: `Test Credential ${generateRandomString(4)}`,
    credentialId: generateRandomString(64),
    publicKey: generateRandomString(128),
    counter: 0,
    transports: ['usb', 'nfc', 'ble', 'internal'],
    createdAt: new Date().toISOString(),
    lastUsed: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Generate bulk data
 */
export function generateBulkData(type, count = 10, overrides = {}) {
  const generators = {
    users: generateUser,
    tenants: generateTenant,
    projects: generateProject,
    services: generateService,
    roles: generateRole,
    permissions: generatePermission,
    notifications: generateNotification,
    files: generateFile,
    cacheKeys: generateCacheKey,
    jobs: generateJob
  };
  
  const generator = generators[type];
  if (!generator) {
    throw new Error(`Unknown data type: ${type}`);
  }
  
  return Array.from({ length: count }, () => generator(overrides));
}

/**
 * Generate test scenario data
 */
export function generateScenarioData(scenario) {
  switch (scenario) {
    case 'auth':
      return {
        users: generateBulkData('users', 5),
        credentials: Array.from({ length: 3 }, () => ({
          email: generateEmail('auth'),
          password: 'TestPassword123!'
        }))
      };
      
    case 'user_management':
      return {
        users: generateBulkData('users', 20),
        roles: generateBulkData('roles', 5),
        permissions: generateBulkData('permissions', 10)
      };
      
    case 'tenant_management':
      return {
        tenants: generateBulkData('tenants', 10),
        users: generateBulkData('users', 30)
      };
      
    case 'project_management':
      return {
        projects: generateBulkData('projects', 15),
        services: generateBulkData('services', 25)
      };
      
    case 'notification_system':
      return {
        notifications: generateBulkData('notifications', 50),
        templates: Array.from({ length: 5 }, () => ({
          name: `Template ${generateRandomString(4)}`,
          subject: `Test Subject ${generateRandomString(6)}`,
          body: `Test email body content ${generateRandomString(20)}`
        }))
      };
      
    case 'file_management':
      return {
        files: generateBulkData('files', 20)
      };
      
    case 'cache_testing':
      return {
        cacheKeys: generateBulkData('cacheKeys', 100)
      };
      
    case 'job_processing':
      return {
        jobs: generateBulkData('jobs', 30)
      };
      
    default:
      return {
        users: generateBulkData('users', 10),
        tenants: generateBulkData('tenants', 3),
        projects: generateBulkData('projects', 5),
        services: generateBulkData('services', 8)
      };
  }
}

/**
 * Helper function to get MIME type
 */
function getMimeType(extension) {
  const mimeTypes = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    pdf: 'application/pdf',
    txt: 'text/plain',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    csv: 'text/csv',
    json: 'application/json',
    xml: 'application/xml',
    zip: 'application/zip'
  };
  
  return mimeTypes[extension] || 'application/octet-stream';
}

/**
 * Generate realistic test file content
 */
export function generateFileContent(type = 'text') {
  switch (type) {
    case 'text':
      return `This is a test file generated by k6 at ${new Date().toISOString()}\n` +
             `Content: ${generateRandomString(100)}\n` +
             `Test data for performance testing.`;
             
    case 'json':
      return JSON.stringify({
        id: generateId(),
        name: `Test Data ${generateRandomString(6)}`,
        timestamp: new Date().toISOString(),
        data: {
          value: generateRandomString(50),
          number: Math.floor(Math.random() * 1000),
          boolean: Math.random() > 0.5
        }
      }, null, 2);
      
    case 'csv':
      return [
        'id,name,email,created_at',
        ...Array.from({ length: 10 }, () => {
          const user = generateUser();
          return `${user.id},${user.name},${user.email},${user.createdAt}`;
        })
      ].join('\n');
      
    default:
      return generateRandomString(500);
  }
}

// Test data generators for various entity types
export const generateTestData = {
  // Generate a test user
  user: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      name: `Test User ${id}`,
      email: `testuser${id}@example.com`,
      password: `TestPass123!${id}`,
      firstName: `Test${id}`,
      lastName: `User${id}`,
      phone: `+1${randomIntBetween(1000000000, 9999999999)}`,
      dateOfBirth: '1990-01-01',
      isActive: true,
      emailVerified: true,
      profile: {
        bio: `Test user bio for ${id}`,
        avatar: null,
        timezone: 'America/New_York',
        language: 'en',
        theme: 'light'
      }
    };
  },

  // Generate an admin user
  adminUser: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      name: `Admin User ${id}`,
      email: `admin${id}@example.com`,
      password: `AdminPass123!${id}`,
      firstName: `Admin${id}`,
      lastName: `User${id}`,
      phone: `+1${randomIntBetween(1000000000, 9999999999)}`,
      isActive: true,
      emailVerified: true,
      role: 'admin',
      permissions: ['users:read', 'users:write', 'users:delete', 'admin:access']
    };
  },

  // Generate a tenant
  tenant: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      name: `Test Tenant ${id}`,
      slug: `test-tenant-${id}`,
      description: `Test tenant description for ${id}`,
      domain: `tenant${id}.example.com`,
      settings: {
        allowUserRegistration: true,
        requireEmailVerification: true,
        maxUsers: 100,
        features: {
          mfa: true,
          sso: false,
          fileUpload: true,
          notifications: true
        }
      },
      isActive: true,
      plan: 'standard',
      billingEmail: `billing${id}@example.com`
    };
  },

  // Generate a project
  project: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      name: `Test Project ${id}`,
      description: `Test project description for ${id}`,
      slug: `test-project-${id}`,
      status: randomItem(['active', 'inactive', 'archived']),
      visibility: randomItem(['public', 'private', 'internal']),
      tags: [`tag1-${id}`, `tag2-${id}`, 'test'],
      settings: {
        allowImages: true,
        maxFileSize: 10485760,
        allowedFileTypes: ['jpg', 'png', 'pdf', 'txt']
      },
      metadata: {
        createdBy: 'test-user',
        category: 'test',
        priority: randomItem(['low', 'medium', 'high'])
      }
    };
  },

  // Generate a service
  service: (suffix = null, projectId = null) => {
    const id = suffix || randomString(8);
    return {
      name: `Test Service ${id}`,
      description: `Test service description for ${id}`,
      type: randomItem(['web', 'api', 'database', 'cache', 'queue']),
      status: randomItem(['running', 'stopped', 'error', 'deploying']),
      version: '1.0.0',
      port: randomIntBetween(3000, 9999),
      projectId: projectId || `project-${randomString(8)}`,
      environment: randomItem(['development', 'staging', 'production']),
      configuration: {
        cpu: randomItem(['0.5', '1', '2', '4']),
        memory: randomItem(['512MB', '1GB', '2GB', '4GB']),
        replicas: randomIntBetween(1, 5),
        autoScale: randomItem([true, false])
      },
      healthCheck: {
        enabled: true,
        path: '/health',
        interval: 30,
        timeout: 5,
        retries: 3
      }
    };
  },

  // Generate a role
  role: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      name: `Test Role ${id}`,
      description: `Test role description for ${id}`,
      permissions: [
        'users:read',
        'projects:read',
        'services:read',
        `custom:${id}`
      ],
      isSystem: false,
      isActive: true,
      metadata: {
        createdBy: 'test-user',
        category: 'test'
      }
    };
  },

  // Generate a permission
  permission: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      name: `test:${id}`,
      description: `Test permission for ${id}`,
      resource: `test-resource-${id}`,
      action: randomItem(['read', 'write', 'delete', 'admin']),
      scope: randomItem(['global', 'tenant', 'project', 'user']),
      isSystem: false,
      metadata: {
        category: 'test',
        priority: randomIntBetween(1, 10)
      }
    };
  },

  // Generate a notification
  notification: (suffix = null, userId = null) => {
    const id = suffix || randomString(8);
    return {
      title: `Test Notification ${id}`,
      message: `This is a test notification message for ${id}`,
      type: randomItem(['info', 'warning', 'error', 'success']),
      priority: randomItem(['low', 'medium', 'high', 'urgent']),
      userId: userId || `user-${randomString(8)}`,
      data: {
        action: randomItem(['click', 'view', 'dismiss']),
        url: `/test/${id}`,
        metadata: {
          source: 'test-suite',
          category: 'test'
        }
      },
      channels: ['in-app', 'email'],
      scheduledAt: null,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() // 7 days from now
    };
  },

  // Generate file upload data
  file: (suffix = null) => {
    const id = suffix || randomString(8);
    const fileTypes = [
      { name: 'test-image.jpg', type: 'image/jpeg', size: 1024 * 100 },
      { name: 'test-document.pdf', type: 'application/pdf', size: 1024 * 500 },
      { name: 'test-data.csv', type: 'text/csv', size: 1024 * 50 },
      { name: 'test-config.txt', type: 'text/plain', size: 1024 * 10 }
    ];
    
    const fileType = randomItem(fileTypes);
    return {
      name: `${id}-${fileType.name}`,
      type: fileType.type,
      size: fileType.size,
      content: generateFileContent(fileType.type, fileType.size),
      metadata: {
        uploadedBy: 'test-user',
        category: 'test',
        tags: [`test-${id}`, 'k6-test']
      }
    };
  },

  // Generate cache data
  cache: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      key: `test:cache:${id}`,
      value: {
        data: `Test cache data for ${id}`,
        timestamp: Date.now(),
        metadata: {
          type: 'test',
          category: 'k6-test'
        }
      },
      ttl: randomIntBetween(300, 3600), // 5 minutes to 1 hour
      tags: [`test-${id}`, 'cache-test'],
      namespace: 'test'
    };
  },

  // Generate job data
  job: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      name: `test-job-${id}`,
      type: randomItem(['email', 'data-processing', 'cleanup', 'report']),
      priority: randomIntBetween(1, 10),
      data: {
        testId: id,
        message: `Test job data for ${id}`,
        metadata: {
          source: 'k6-test',
          category: 'test'
        }
      },
      options: {
        attempts: 3,
        delay: 1000,
        backoff: 'exponential'
      },
      queue: 'default',
      scheduledAt: null
    };
  },

  // Generate user preferences
  userPreferences: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      theme: randomItem(['light', 'dark', 'auto']),
      language: randomItem(['en', 'es', 'fr', 'de']),
      timezone: randomItem(['America/New_York', 'Europe/London', 'Asia/Tokyo']),
      notifications: {
        email: randomItem([true, false]),
        push: randomItem([true, false]),
        inApp: true,
        frequency: randomItem(['immediate', 'daily', 'weekly'])
      },
      privacy: {
        showProfile: randomItem([true, false]),
        showActivity: randomItem([true, false]),
        allowMessages: randomItem([true, false])
      },
      dashboard: {
        layout: randomItem(['grid', 'list', 'cards']),
        itemsPerPage: randomIntBetween(10, 50),
        showTutorials: randomItem([true, false])
      },
      testSettings: {
        testId: id,
        customValue: `test-value-${id}`
      }
    };
  },

  // Generate tenant features
  tenantFeatures: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      features: {
        [`test-feature-${id}`]: {
          enabled: randomItem([true, false]),
          config: {
            maxItems: randomIntBetween(10, 100),
            allowCustom: randomItem([true, false])
          }
        },
        'mfa': {
          enabled: randomItem([true, false]),
          methods: ['totp', 'sms', 'email']
        },
        'sso': {
          enabled: randomItem([true, false]),
          providers: ['google', 'github']
        },
        'fileUpload': {
          enabled: true,
          maxSize: 10485760,
          allowedTypes: ['jpg', 'png', 'pdf', 'txt']
        }
      },
      metadata: {
        updatedBy: 'test-user',
        category: 'test'
      }
    };
  },

  // Generate web push subscription
  webPushSubscription: (suffix = null) => {
    const id = suffix || randomString(8);
    return {
      endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
      keys: {
        p256dh: randomString(87),
        auth: randomString(22)
      },
      userAgent: 'k6-test-agent',
      metadata: {
        testId: id,
        source: 'k6-test'
      }
    };
  },

  // Generate bulk data arrays
  bulkUsers: (count = 10) => {
    const users = [];
    for (let i = 0; i < count; i++) {
      users.push(generateTestData.user(`bulk${i}`));
    }
    return users;
  },

  bulkProjects: (count = 5) => {
    const projects = [];
    for (let i = 0; i < count; i++) {
      projects.push(generateTestData.project(`bulk${i}`));
    }
    return projects;
  },

  bulkServices: (count = 5, projectId = null) => {
    const services = [];
    for (let i = 0; i < count; i++) {
      services.push(generateTestData.service(`bulk${i}`, projectId));
    }
    return services;
  },

  bulkNotifications: (count = 20, userId = null) => {
    const notifications = [];
    for (let i = 0; i < count; i++) {
      notifications.push(generateTestData.notification(`bulk${i}`, userId));
    }
    return notifications;
  },

  bulkJobs: (count = 10) => {
    const jobs = [];
    for (let i = 0; i < count; i++) {
      jobs.push(generateTestData.job(`bulk${i}`));
    }
    return jobs;
  },

  // Generate test data for specific scenarios
  scenarioData: {
    smoke: {
      userCount: 1,
      projectCount: 1,
      serviceCount: 1,
      notificationCount: 5
    },
    load: {
      userCount: 10,
      projectCount: 5,
      serviceCount: 10,
      notificationCount: 50
    },
    stress: {
      userCount: 50,
      projectCount: 20,
      serviceCount: 50,
      notificationCount: 200
    },
    volume: {
      userCount: 100,
      projectCount: 50,
      serviceCount: 100,
      notificationCount: 1000
    }
  },

  // Generate data for specific test scenario
  forScenario: (scenario = 'default') => {
    const config = generateTestData.scenarioData[scenario] || generateTestData.scenarioData.load;
    
    return {
      users: generateTestData.bulkUsers(config.userCount),
      projects: generateTestData.bulkProjects(config.projectCount),
      services: generateTestData.bulkServices(config.serviceCount),
      notifications: generateTestData.bulkNotifications(config.notificationCount),
      jobs: generateTestData.bulkJobs(Math.ceil(config.userCount / 2))
    };
  }
};

// Helper function to generate file content
function generateFileContent(mimeType, size) {
  if (mimeType.startsWith('text/')) {
    // Generate text content
    const words = ['test', 'data', 'content', 'file', 'k6', 'load', 'performance', 'api'];
    let content = '';
    while (content.length < size) {
      content += randomItem(words) + ' ';
    }
    return content.substring(0, size);
  } else if (mimeType.startsWith('image/')) {
    // Generate dummy image data (base64 encoded)
    return generateDummyImageData(size);
  } else {
    // Generate binary-like content
    let content = '';
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    for (let i = 0; i < size; i++) {
      content += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return content;
  }
}

// Generate dummy image data
function generateDummyImageData(size) {
  // This is a minimal base64 encoded 1x1 pixel PNG
  const base64Header = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  
  if (size <= base64Header.length) {
    return base64Header.substring(0, size);
  }
  
  // Repeat the pattern to reach desired size
  let content = base64Header;
  while (content.length < size) {
    content += base64Header;
  }
  
  return content.substring(0, size);
}

// Utility functions for test data manipulation
export const testDataUtils = {
  // Create unique identifier
  createId: (prefix = 'test') => `${prefix}-${randomString(8)}-${Date.now()}`,
  
  // Create timestamp
  createTimestamp: (offsetDays = 0) => {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);
    return date.toISOString();
  },
  
  // Create email with domain
  createEmail: (name, domain = 'example.com') => `${name}@${domain}`,
  
  // Create phone number
  createPhone: (countryCode = '+1') => `${countryCode}${randomIntBetween(1000000000, 9999999999)}`,
  
  // Create URL
  createUrl: (path = '', domain = 'example.com') => `https://${domain}${path}`,
  
  // Create slug from name
  createSlug: (name) => name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
  
  // Validate test data
  validateUser: (user) => {
    return user.name && user.email && user.password && user.email.includes('@');
  },
  
  validateProject: (project) => {
    return project.name && project.description && project.slug;
  },
  
  validateService: (service) => {
    return service.name && service.type && service.status;
  },
  
  // Clean test data (remove sensitive info for logging)
  cleanForLogging: (data) => {
    const cleaned = { ...data };
    if (cleaned.password) cleaned.password = '***';
    if (cleaned.token) cleaned.token = '***';
    if (cleaned.refreshToken) cleaned.refreshToken = '***';
    if (cleaned.keys) cleaned.keys = '***';
    return cleaned;
  }
};

// Export default for backward compatibility
export default generateTestData; 