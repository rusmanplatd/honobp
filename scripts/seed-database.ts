import { db, schema } from "../src/db";
import { hashPassword } from "../src/utils/auth";
import { generateUlid } from "../src/utils/ulid";
import { logger } from "../src/utils/observability";
import { faker } from "@faker-js/faker";

// Seeder configuration
const SEEDER_CONFIG = {
  tenants: 3,
  usersPerTenant: 10,
  rolesPerTenant: 5,
  permissionsPerTenant: 15,
  servicesPerTenant: 8,
  projectsPerTenant: 5,
  notificationTemplatesPerTenant: 6,
  notificationsPerUser: 3,
  sessionsPerUser: 2,
  devicesPerUser: 2,
  auditLogsPerTenant: 20,
};

// Sample data generators
const sampleTenants = [
  {
    name: "Acme Corporation",
    domain: "acme.com",
    tier: "enterprise",
    plan: "premium",
    industry: "Technology",
    size: "large",
    region: "North America",
  },
  {
    name: "TechStart Inc",
    domain: "techstart.io",
    tier: "professional",
    plan: "standard",
    industry: "Software",
    size: "medium",
    region: "Europe",
  },
  {
    name: "Local Business",
    domain: "localbiz.com",
    tier: "free",
    plan: "basic",
    industry: "Retail",
    size: "small",
    region: "Asia",
  },
];

const sampleRoles = [
  { name: "Super Admin", description: "Full system access" },
  { name: "Admin", description: "Administrative access" },
  { name: "Manager", description: "Management access" },
  { name: "User", description: "Standard user access" },
  { name: "Viewer", description: "Read-only access" },
];

const samplePermissions = [
  { name: "users.create", description: "Create users" },
  { name: "users.read", description: "Read users" },
  { name: "users.update", description: "Update users" },
  { name: "users.delete", description: "Delete users" },
  { name: "roles.create", description: "Create roles" },
  { name: "roles.read", description: "Read roles" },
  { name: "roles.update", description: "Update roles" },
  { name: "roles.delete", description: "Delete roles" },
  { name: "projects.create", description: "Create projects" },
  { name: "projects.read", description: "Read projects" },
  { name: "projects.update", description: "Update projects" },
  { name: "projects.delete", description: "Delete projects" },
  { name: "services.create", description: "Create services" },
  { name: "services.read", description: "Read services" },
  { name: "services.update", description: "Update services" },
];

const sampleServices = [
  { name: "Authentication", category: "security", icon: "shield", color: "#3B82F6" },
  { name: "User Management", category: "admin", icon: "users", color: "#10B981" },
  { name: "File Storage", category: "storage", icon: "folder", color: "#F59E0B" },
  { name: "Notifications", category: "communication", icon: "bell", color: "#EF4444" },
  { name: "Analytics", category: "insights", icon: "chart", color: "#8B5CF6" },
  { name: "API Gateway", category: "infrastructure", icon: "network", color: "#06B6D4" },
  { name: "Database", category: "infrastructure", icon: "database", color: "#84CC16" },
  { name: "Monitoring", category: "observability", icon: "activity", color: "#F97316" },
];

const sampleProjects = [
  { name: "Website Redesign", description: "Complete redesign of company website" },
  { name: "Mobile App", description: "Native mobile application development" },
  { name: "API v2", description: "Next generation API development" },
  { name: "Data Migration", description: "Legacy system data migration" },
  { name: "Security Audit", description: "Comprehensive security review" },
];

const sampleNotificationTemplates = [
  {
    name: "Welcome Email",
    subject: "Welcome to {{tenant.name}}!",
    content: "Hello {{user.name}}, welcome to our platform!",
    type: "email",
    category: "onboarding",
  },
  {
    name: "Password Reset",
    subject: "Reset Your Password",
    content: "Click here to reset your password: {{resetLink}}",
    type: "email",
    category: "security",
  },
  {
    name: "New Project Created",
    subject: "New Project: {{project.name}}",
    content: "A new project has been created: {{project.name}}",
    type: "in-app",
    category: "project",
  },
  {
    name: "Task Assigned",
    subject: "Task Assigned to You",
    content: "You have been assigned a new task: {{task.name}}",
    type: "push",
    category: "task",
  },
  {
    name: "System Maintenance",
    subject: "Scheduled Maintenance",
    content: "System maintenance is scheduled for {{maintenanceDate}}",
    type: "sms",
    category: "system",
  },
  {
    name: "Invoice Generated",
    subject: "Your Invoice is Ready",
    content: "Invoice #{{invoice.number}} has been generated",
    type: "email",
    category: "billing",
  },
];

/**
 * Clear all data from tables in the correct order (reverse dependency order)
 */
async function clearDatabase() {
  logger.info("Clearing existing data...");
  
  try {
    // Clear tables in reverse dependency order
    await db.delete(schema.projectServices);
    await db.delete(schema.projects);
    await db.delete(schema.services);
    await db.delete(schema.userPreferences);
    await db.delete(schema.notificationWebsocketDevices);
    await db.delete(schema.notificationPreferences);
    await db.delete(schema.notificationDeliveries);
    await db.delete(schema.notifications);
    await db.delete(schema.notificationTemplates);
    await db.delete(schema.auditLogs);
    await db.delete(schema.userDevices);
    await db.delete(schema.userSessions);
    await db.delete(schema.refreshTokens);
    await db.delete(schema.webauthnChallenges);
    await db.delete(schema.webauthnCredentials);
    await db.delete(schema.mfaVerificationCodes);
    await db.delete(schema.smsDevices);
    await db.delete(schema.totpDevices);
    await db.delete(schema.mfaSettings);
    await db.delete(schema.oauthDeviceCodes);
    await db.delete(schema.oauthStates);
    await db.delete(schema.ssoProviders);
    await db.delete(schema.passwordResetTokens);
    await db.delete(schema.userPermissions);
    await db.delete(schema.userRoles);
    await db.delete(schema.rolePermissions);
    await db.delete(schema.permissions);
    await db.delete(schema.roles);
    await db.delete(schema.tenantFeatureFlags);
    await db.delete(schema.userTenants);
    await db.delete(schema.users);
    await db.delete(schema.tenants);
    
    logger.info("Database cleared successfully");
  } catch (error) {
    logger.error("Error clearing database:", error);
    throw error;
  }
}

/**
 * Seed tenants
 */
async function seedTenants() {
  logger.info("Seeding tenants...");
  
  const tenantData = sampleTenants.map((tenant) => ({
    id: generateUlid(),
    name: tenant.name,
    domain: tenant.domain,
    settings: JSON.stringify({
      theme: "light",
      branding: {
        logo: faker.image.url(),
        primaryColor: faker.color.rgb(),
      },
    }),
    status: "active",
    metadata: {
      description: faker.company.catchPhrase(),
      website: faker.internet.url(),
      phone: faker.phone.number(),
    },
    branding: {
      logo: faker.image.url(),
      primaryColor: faker.color.rgb(),
      secondaryColor: faker.color.rgb(),
    },
    usageQuota: faker.number.int({ min: 1000, max: 10000 }),
    usageCount: faker.number.int({ min: 0, max: 500 }),
    tier: tenant.tier,
    plan: tenant.plan,
    industry: tenant.industry,
    size: tenant.size,
    region: tenant.region,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  
  const insertedTenants = await db.insert(schema.tenants).values(tenantData).returning();
  logger.info(`Seeded ${insertedTenants.length} tenants`);
  
  return insertedTenants;
}

/**
 * Seed users for each tenant
 */
async function seedUsers(tenantList: any[]) {
  logger.info("Seeding users...");
  
  const allUsers = [];
  
  for (const tenant of tenantList) {
    const userData = [];
    
    // Create admin user for each tenant
    userData.push({
      id: generateUlid(),
      name: "Admin User",
      email: `admin@${tenant.domain}`,
      password: await hashPassword("admin123"),
      emailVerified: true,
      active: true,
      title: "System Administrator",
      bio: "System administrator with full access",
      phone: faker.phone.number(),
      location: faker.location.city(),
      socialLinks: {
        linkedin: faker.internet.url(),
        twitter: faker.internet.url(),
      },
      skills: ["Management", "Leadership", "System Administration"],
      preferredLanguage: "en",
      preferredTimezone: "UTC",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    
    // Create regular users
    for (let i = 0; i < SEEDER_CONFIG.usersPerTenant - 1; i++) {
      userData.push({
        id: generateUlid(),
        name: faker.person.fullName(),
        email: faker.internet.email({ provider: tenant.domain }),
        password: await hashPassword("password123"),
        emailVerified: faker.datatype.boolean(),
        active: true,
        title: faker.person.jobTitle(),
        bio: faker.person.bio(),
        phone: faker.phone.number(),
        location: faker.location.city(),
        socialLinks: {
          linkedin: faker.internet.url(),
          twitter: faker.internet.url(),
        },
        skills: Array.from({ length: faker.number.int({ min: 2, max: 5 }) }, () =>
          faker.person.jobArea()
        ),
        preferredLanguage: faker.helpers.arrayElement(["en", "es", "fr", "de"]),
        preferredTimezone: faker.location.timeZone(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
    
    const insertedUsers = await db.insert(schema.users).values(userData).returning();
    allUsers.push(...insertedUsers);
    
    // Create user-tenant relationships
    const userTenantData = insertedUsers.map((user, index) => ({
      tenantId: tenant.id,
      userId: user.id,
      isPrimary: index === 0, // First user (admin) is primary
      displayName: tenant.name,
      status: "active",
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    
    await db.insert(schema.userTenants).values(userTenantData);
    
    logger.info(`Seeded ${insertedUsers.length} users for tenant ${tenant.name}`);
  }
  
  return allUsers;
}

/**
 * Seed roles and permissions
 */
async function seedRolesAndPermissions(tenantList: any[]) {
  logger.info("Seeding roles and permissions...");
  
  const allRoles = [];
  const allPermissions = [];
  
  for (const tenant of tenantList) {
    // Create permissions
    const permissionData = samplePermissions.map((perm) => ({
      id: generateUlid(),
      tenantId: tenant.id,
      name: perm.name,
      description: perm.description,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    
    const insertedPermissions = await db.insert(schema.permissions).values(permissionData).returning();
    allPermissions.push(...insertedPermissions);
    
    // Create roles
    const roleData = sampleRoles.map((role) => ({
      id: generateUlid(),
      tenantId: tenant.id,
      name: role.name,
      description: role.description,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    
    const insertedRoles = await db.insert(schema.roles).values(roleData).returning();
    allRoles.push(...insertedRoles);
    
    // Create role-permission relationships
    const rolePermissionData = [];
    for (const role of insertedRoles) {
      const permissionCount = role.name === "Super Admin" ? insertedPermissions.length :
                            role.name === "Admin" ? Math.floor(insertedPermissions.length * 0.8) :
                            role.name === "Manager" ? Math.floor(insertedPermissions.length * 0.6) :
                            role.name === "User" ? Math.floor(insertedPermissions.length * 0.4) :
                            Math.floor(insertedPermissions.length * 0.2);
      
      const selectedPermissions = faker.helpers.arrayElements(insertedPermissions, permissionCount);
      
      for (const permission of selectedPermissions) {
        rolePermissionData.push({
          tenantId: tenant.id,
          roleId: role.id,
          permissionId: permission.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
    
    await db.insert(schema.rolePermissions).values(rolePermissionData);
    
    logger.info(`Seeded ${insertedRoles.length} roles and ${insertedPermissions.length} permissions for tenant ${tenant.name}`);
  }
  
  return { allRoles, allPermissions };
}

/**
 * Assign roles to users
 */
async function assignRolesToUsers(tenantList: any[], userList: any[], roleList: any[]) {
  logger.info("Assigning roles to users...");
  
  const userRoleData = [];
  
  for (const tenant of tenantList) {
    const tenantUsers = userList.filter(u => u.email.endsWith(`@${tenant.domain}`));
    const tenantRoles = roleList.filter(r => r.tenantId === tenant.id);
    
    for (const user of tenantUsers) {
      // Admin user gets Super Admin role
      if (user.email.startsWith("admin@")) {
        const superAdminRole = tenantRoles.find(r => r.name === "Super Admin");
        if (superAdminRole) {
          userRoleData.push({
            tenantId: tenant.id,
            userId: user.id,
            roleId: superAdminRole.id,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      } else {
        // Regular users get random roles
        const randomRoles = faker.helpers.arrayElements(
          tenantRoles.filter(r => r.name !== "Super Admin"),
          faker.number.int({ min: 1, max: 2 })
        );
        
        for (const role of randomRoles) {
          userRoleData.push({
            tenantId: tenant.id,
            userId: user.id,
            roleId: role.id,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }
    }
  }
  
  await db.insert(schema.userRoles).values(userRoleData);
  logger.info(`Assigned roles to ${userRoleData.length} user-role relationships`);
}

/**
 * Seed services and projects
 */
async function seedServicesAndProjects(tenantList: any[]) {
  logger.info("Seeding services and projects...");
  
  const allServices = [];
  const allProjects = [];
  
  for (const tenant of tenantList) {
    // Create services
    const serviceData = sampleServices.map((service, index) => ({
      id: generateUlid(),
      tenantId: tenant.id,
      name: service.name,
      description: `${service.name} service for ${tenant.name}`,
      category: service.category,
      icon: service.icon,
      color: service.color,
      status: "active",
      metadata: {
        version: faker.system.semver(),
        endpoint: faker.internet.url(),
      },
      order: index,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    
    const insertedServices = await db.insert(schema.services).values(serviceData).returning();
    allServices.push(...insertedServices);
    
    // Create projects
    const projectData = sampleProjects.map((project, index) => ({
      id: generateUlid(),
      tenantId: tenant.id,
      name: project.name,
      description: project.description,
      imageUrl: faker.image.url(),
      imageAlt: `${project.name} project image`,
      status: faker.helpers.arrayElement(["active", "completed", "on-hold"]),
      priority: faker.number.int({ min: 1, max: 5 }),
      startDate: faker.date.past(),
      endDate: faker.date.future(),
      tags: faker.helpers.arrayElements(
        ["web", "mobile", "api", "database", "security", "ui/ux", "backend", "frontend"],
        faker.number.int({ min: 2, max: 4 })
      ),
      metadata: {
        budget: faker.number.int({ min: 10000, max: 100000 }),
        team_size: faker.number.int({ min: 3, max: 15 }),
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    
    const insertedProjects = await db.insert(schema.projects).values(projectData).returning();
    allProjects.push(...insertedProjects);
    
    // Create project-service relationships
    const projectServiceData = [];
    for (const project of insertedProjects) {
      const selectedServices = faker.helpers.arrayElements(
        insertedServices,
        faker.number.int({ min: 2, max: 5 })
      );
      
      for (const service of selectedServices) {
        projectServiceData.push({
          projectId: project.id,
          serviceId: service.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
    
    await db.insert(schema.projectServices).values(projectServiceData);
    
    logger.info(`Seeded ${insertedServices.length} services and ${insertedProjects.length} projects for tenant ${tenant.name}`);
  }
  
  return { allServices, allProjects };
}

/**
 * Seed notification system
 */
async function seedNotificationSystem(tenantList: any[], userList: any[]) {
  logger.info("Seeding notification system...");
  
  for (const tenant of tenantList) {
    // Create notification templates
    const templateData = sampleNotificationTemplates.map((template) => ({
      id: generateUlid(),
      tenantId: tenant.id,
      name: template.name,
      subject: template.subject,
      content: template.content, // Use 'content' field from template
      type: template.type,
      category: template.category,
      active: true,
      variables: [], // Add variables field
      isSystem: false, // Add isSystem field
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    
    const insertedTemplates = await db.insert(schema.notificationTemplates).values(templateData).returning();
    
    // Get tenant users
    const tenantUsers = userList.filter(u => u.email.endsWith(`@${tenant.domain}`));
    
    // Create notification channels for users
    const channelData = [];
    for (const user of tenantUsers) {
      const channels = ["email", "in-app", "push", "sms"];
      for (const channel of channels) {
        channelData.push({
          id: generateUlid(),
          tenantId: tenant.id,
          userId: user.id,
          channel,
          enabled: faker.datatype.boolean(),
          configuration: {
            endpoint: channel === "push" ? faker.internet.url() : undefined,
            phone: channel === "sms" ? faker.phone.number() : undefined,
          },
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
    
    await db.insert(schema.notificationChannels).values(channelData);
    
    // Create notification preferences
    const preferenceData = [];
    for (const user of tenantUsers) {
      const categories = ["security", "marketing", "updates", "project", "task", "system"];
      for (const category of categories) {
        preferenceData.push({
          id: generateUlid(),
          tenantId: tenant.id,
          userId: user.id,
          category,
          channels: faker.helpers.arrayElements(["email", "in-app", "push"], 
            faker.number.int({ min: 1, max: 3 })
          ),
          enabled: faker.datatype.boolean(),
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
    
    await db.insert(schema.notificationPreferences).values(preferenceData);
    
    // Create sample notifications
    const notificationData = [];
    for (const user of tenantUsers) {
      for (let i = 0; i < SEEDER_CONFIG.notificationsPerUser; i++) {
        const template = faker.helpers.arrayElement(insertedTemplates);
        notificationData.push({
          id: generateUlid(),
          tenantId: tenant.id,
          userId: user.id,
          templateId: template.id,
          title: template.subject.replace(/\{\{.*?\}\}/g, faker.lorem.words(2)),
          content: template.content.replace(/\{\{.*?\}\}/g, faker.lorem.sentence()),
          type: faker.helpers.arrayElement(["info", "warning", "error", "success"]),
          status: faker.helpers.arrayElement(["unread", "read"]),
          isRead: faker.datatype.boolean(),
          metadata: {
            source: "system",
            priority: faker.helpers.arrayElement(["low", "medium", "high"]),
          },
          readAt: faker.datatype.boolean() ? faker.date.recent() : null,
          expiresAt: faker.date.future(),
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
    
    await db.insert(schema.notifications).values(notificationData);
    
    logger.info(`Seeded notification system for tenant ${tenant.name}`);
  }
}

/**
 * Seed user preferences
 */
async function seedUserPreferences(tenantList: any[], userList: any[]) {
  logger.info("Seeding user preferences...");
  
  const preferenceData = [];
  
  for (const tenant of tenantList) {
    const tenantUsers = userList.filter(u => u.email.endsWith(`@${tenant.domain}`));
    
    for (const user of tenantUsers) {
      preferenceData.push({
        id: generateUlid(),
        tenantId: tenant.id,
        userId: user.id,
        theme: faker.helpers.arrayElement(["light", "dark", "auto"]),
        language: faker.helpers.arrayElement(["en", "es", "fr", "de"]),
        timezone: faker.location.timeZone(),
        dateFormat: faker.helpers.arrayElement(["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY"]),
        timeFormat: faker.helpers.arrayElement(["HH:mm:ss", "hh:mm:ss A"]),
        defaultTenantId: tenant.id,
        notifications: {
          email: faker.datatype.boolean(),
          push: faker.datatype.boolean(),
          sms: faker.datatype.boolean(),
        },
        accessibility: {
          highContrast: faker.datatype.boolean(),
          largeText: faker.datatype.boolean(),
          screenReader: faker.datatype.boolean(),
        },
        customSettings: {
          dashboard: {
            layout: faker.helpers.arrayElement(["grid", "list", "card"]),
            itemsPerPage: faker.number.int({ min: 10, max: 50 }),
          },
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
  }
  
  await db.insert(schema.userPreferences).values(preferenceData);
  logger.info(`Seeded ${preferenceData.length} user preferences`);
}

/**
 * Seed tenant feature flags
 */
async function seedTenantFeatureFlags(tenantList: any[]) {
  logger.info("Seeding tenant feature flags...");
  
  const featureFlags = [
    "advanced_analytics",
    "custom_branding",
    "sso_integration",
    "api_access",
    "mobile_app",
    "webhook_support",
    "advanced_security",
    "custom_domains",
    "priority_support",
    "data_export",
  ];
  
  const featureFlagData = [];
  
  for (const tenant of tenantList) {
    for (const feature of featureFlags) {
      // Enterprise tier gets all features, others get random subset
      const enabled = tenant.tier === "enterprise" ? true : faker.datatype.boolean();
      
      featureFlagData.push({
        id: generateUlid(),
        tenantId: tenant.id,
        featureKey: feature,
        enabled,
        config: {
          rolloutPercentage: enabled ? 100 : 0,
          environment: "production",
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
  }
  
  await db.insert(schema.tenantFeatureFlags).values(featureFlagData);
  logger.info(`Seeded ${featureFlagData.length} tenant feature flags`);
}

/**
 * Main seeder function
 */
export async function runSeeder() {
  try {
    logger.info("Starting database seeding...");
    
    // Clear existing data
    await clearDatabase();
    
    // Seed in dependency order
    const tenantList = await seedTenants();
    const userList = await seedUsers(tenantList);
    const { allRoles, allPermissions } = await seedRolesAndPermissions(tenantList);
    await assignRolesToUsers(tenantList, userList, allRoles);
    await seedTenantFeatureFlags(tenantList);
    await seedServicesAndProjects(tenantList);
    await seedNotificationSystem(tenantList, userList);
    await seedUserPreferences(tenantList, userList);
    
    logger.info("Database seeding completed successfully!");
    
    // Print summary
    logger.info("\n=== SEEDING SUMMARY ===");
    logger.info(`Tenants: ${tenantList.length}`);
    logger.info(`Users: ${userList.length}`);
    logger.info(`Roles: ${allRoles.length}`);
    logger.info(`Permissions: ${allPermissions.length}`);
    logger.info("========================\n");
    
  } catch (error) {
    logger.error("Database seeding failed:", error);
    throw error;
  }
}

// Run seeder if this file is executed directly
if (import.meta.main) {
  runSeeder()
    .then(() => {
      logger.info("Seeding completed successfully");
      process.exit(0);
    })
    .catch((error) => {
      logger.error("Seeding failed:", error);
      process.exit(1);
    });
} 