import { db } from "./index";
import {
  users,
  roles,
  permissions,
  userRoles,
  rolePermissions,
  userPermissions,
  tenants,
  userTenants,
  ssoProviders,
} from "./schema";
import { hash } from "bcryptjs";
import { logger } from "../utils/observability";

/**
 * Seed the database with initial data
 */
export async function seed() {
  logger.info("Seeding database...");

  // Create default tenant
  const [defaultTenant] = await db
    .insert(tenants)
    .values({
      name: "Default Tenant",
      domain: "localhost",
      settings: JSON.stringify({
        theme: "light",
        allowRegistration: true,
      }),
    })
    .returning();

  // Create a second tenant for testing
  const [secondTenant] = await db
    .insert(tenants)
    .values({
      name: "Second Tenant",
      domain: "second.localhost",
      settings: JSON.stringify({
        theme: "dark",
        allowRegistration: false,
      }),
    })
    .returning();

  // Create admin user for default tenant
  const adminPassword = await hash("admin123", 10);
  const [adminUser] = await db
    .insert(users)
    .values({
      name: "Admin User",
      email: "admin@example.com",
      password: adminPassword,
    })
    .returning();

  // Create regular user for default tenant
  const userPassword = await hash("user123", 10);
  const [regularUser] = await db
    .insert(users)
    .values({
      name: "Regular User",
      email: "user@example.com",
      password: userPassword,
    })
    .returning();

  // Create admin user for second tenant
  const secondAdminPassword = await hash("admin123", 10);
  const [secondAdminUser] = await db
    .insert(users)
    .values({
      name: "Second Admin",
      email: "admin@second.com",
      password: secondAdminPassword,
    })
    .returning();

  if (
    !defaultTenant ||
    !secondTenant ||
    !adminUser ||
    !regularUser ||
    !secondAdminUser
  ) {
    throw new Error("Failed to create required entities");
  }

  // Create user-tenant relationships
  await db.insert(userTenants).values([
    { tenantId: defaultTenant.id, userId: adminUser.id, isPrimary: true },
    { tenantId: defaultTenant.id, userId: regularUser.id, isPrimary: true },
    { tenantId: secondTenant.id, userId: secondAdminUser.id, isPrimary: true },
  ]);

  // Create roles for default tenant
  const [adminRole] = await db
    .insert(roles)
    .values({
      name: "admin",
      description: "Administrator with all privileges",
      tenantId: defaultTenant.id,
    })
    .returning();

  const [userRole] = await db
    .insert(roles)
    .values({
      name: "user",
      description: "Regular user with limited privileges",
      tenantId: defaultTenant.id,
    })
    .returning();

  const [managerRole] = await db
    .insert(roles)
    .values({
      name: "manager",
      description: "Manager with elevated privileges",
      tenantId: defaultTenant.id,
    })
    .returning();

  // Create roles for second tenant
  const [secondAdminRole] = await db
    .insert(roles)
    .values({
      name: "admin",
      description: "Administrator with all privileges",
      tenantId: secondTenant.id,
    })
    .returning();

  const [secondUserRole] = await db
    .insert(roles)
    .values({
      name: "user",
      description: "Regular user with limited privileges",
      tenantId: secondTenant.id,
    })
    .returning();

  // Create permissions for default tenant
  const defaultPermissions = await db
    .insert(permissions)
    .values([
      {
        name: "manage-users",
        description: "Create, update, and delete users",
        tenantId: defaultTenant.id,
      },
      {
        name: "view-users",
        description: "View user details",
        tenantId: defaultTenant.id,
      },
      {
        name: "manage-roles",
        description: "Create, update, and delete roles",
        tenantId: defaultTenant.id,
      },
      {
        name: "view-roles",
        description: "View role details",
        tenantId: defaultTenant.id,
      },
      {
        name: "manage-permissions",
        description: "Manage permissions",
        tenantId: defaultTenant.id,
      },
      {
        name: "view-permissions",
        description: "View permissions",
        tenantId: defaultTenant.id,
      },
      {
        name: "create-content",
        description: "Create content",
        tenantId: defaultTenant.id,
      },
      {
        name: "edit-content",
        description: "Edit content",
        tenantId: defaultTenant.id,
      },
      {
        name: "delete-content",
        description: "Delete content",
        tenantId: defaultTenant.id,
      },
      {
        name: "view-content",
        description: "View content",
        tenantId: defaultTenant.id,
      },
      {
        name: "manage-tenants",
        description: "Manage tenants",
        tenantId: defaultTenant.id,
      },
      {
        name: "manage-sso",
        description: "Manage SSO providers",
        tenantId: defaultTenant.id,
      },
    ])
    .returning();

  // Create permissions for second tenant
  const secondPermissions = await db
    .insert(permissions)
    .values([
      {
        name: "manage-users",
        description: "Create, update, and delete users",
        tenantId: secondTenant.id,
      },
      {
        name: "view-users",
        description: "View user details",
        tenantId: secondTenant.id,
      },
      {
        name: "manage-roles",
        description: "Create, update, and delete roles",
        tenantId: secondTenant.id,
      },
      {
        name: "view-roles",
        description: "View role details",
        tenantId: secondTenant.id,
      },
      {
        name: "manage-permissions",
        description: "Manage permissions",
        tenantId: secondTenant.id,
      },
      {
        name: "view-permissions",
        description: "View permissions",
        tenantId: secondTenant.id,
      },
      {
        name: "create-content",
        description: "Create content",
        tenantId: secondTenant.id,
      },
      {
        name: "edit-content",
        description: "Edit content",
        tenantId: secondTenant.id,
      },
      {
        name: "delete-content",
        description: "Delete content",
        tenantId: secondTenant.id,
      },
      {
        name: "view-content",
        description: "View content",
        tenantId: secondTenant.id,
      },
      {
        name: "manage-tenants",
        description: "Manage tenants",
        tenantId: secondTenant.id,
      },
      {
        name: "manage-sso",
        description: "Manage SSO providers",
        tenantId: secondTenant.id,
      },
    ])
    .returning();

  // Map permissions by name for default tenant
  const defaultPermissionMap = defaultPermissions.reduce(
    (acc, perm) => {
      acc[perm.name] = perm;
      return acc;
    },
    {} as Record<string, typeof permissions.$inferSelect>,
  );

  // Map permissions by name for second tenant
  const secondPermissionMap = secondPermissions.reduce(
    (acc, perm) => {
      acc[perm.name] = perm;
      return acc;
    },
    {} as Record<string, typeof permissions.$inferSelect>,
  );

  // Assign roles to users for default tenant
  await db.insert(userRoles).values([
    { userId: adminUser.id, roleId: adminRole.id },
    { userId: regularUser.id, roleId: userRole.id },
  ]);

  // Assign roles to users for second tenant
  await db
    .insert(userRoles)
    .values([{ userId: secondAdminUser.id, roleId: secondAdminRole.id }]);

  // Assign permissions to admin role for default tenant
  await db.insert(rolePermissions).values(
    defaultPermissions.map((permission) => ({
      roleId: adminRole.id,
      permissionId: permission.id,
    })),
  );

  // Assign permissions to user role for default tenant
  await db.insert(rolePermissions).values([
    {
      roleId: userRole.id,
      permissionId: defaultPermissionMap["view-users"].id,
    },
    {
      roleId: userRole.id,
      permissionId: defaultPermissionMap["view-roles"].id,
    },
    {
      roleId: userRole.id,
      permissionId: defaultPermissionMap["view-permissions"].id,
    },
    {
      roleId: userRole.id,
      permissionId: defaultPermissionMap["view-content"].id,
    },
    {
      roleId: userRole.id,
      permissionId: defaultPermissionMap["create-content"].id,
    },
  ]);

  // Assign permissions to manager role for default tenant
  await db.insert(rolePermissions).values([
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["view-users"].id,
    },
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["manage-users"].id,
    },
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["view-roles"].id,
    },
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["view-permissions"].id,
    },
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["view-content"].id,
    },
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["create-content"].id,
    },
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["edit-content"].id,
    },
    {
      roleId: managerRole.id,
      permissionId: defaultPermissionMap["delete-content"].id,
    },
  ]);

  // Assign permissions to admin role for second tenant
  await db.insert(rolePermissions).values(
    secondPermissions.map((permission) => ({
      roleId: secondAdminRole.id,
      permissionId: permission.id,
    })),
  );

  // Assign direct permissions to regular user (override role permissions)
  await db.insert(userPermissions).values([
    {
      userId: regularUser.id,
      permissionId: defaultPermissionMap["edit-content"].id,
    },
  ]);

  // Create SSO providers for default tenant
  await db.insert(ssoProviders).values([
    {
      tenantId: defaultTenant.id,
      name: "Google",
      provider: "google",
      clientId: "google-client-id",
      clientSecret: "google-client-secret",
      configJson: JSON.stringify({
        authorizationUrl: "https://accounts.google.com/o/oauth2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v3/userinfo",
        scope: "email profile",
        callbackUrl: "http://localhost:3000/api/auth/callback/google",
      }),
      active: true,
    },
    {
      tenantId: defaultTenant.id,
      name: "GitHub",
      provider: "github",
      clientId: "github-client-id",
      clientSecret: "github-client-secret",
      configJson: JSON.stringify({
        authorizationUrl: "https://github.com/login/oauth/authorize",
        tokenUrl: "https://github.com/login/oauth/access_token",
        userInfoUrl: "https://api.github.com/user",
        scope: "user:email",
        callbackUrl: "http://localhost:3000/api/auth/callback/github",
      }),
      active: true,
    },
  ]);

  // Update tenant settings with default role ID
  await db
    .update(tenants)
    .set({
      settings: JSON.stringify({
        theme: "light",
        allowRegistration: true,
        defaultRoleId: userRole.id,
      }),
    })
    .where(tenants.id === defaultTenant.id);

  await db
    .update(tenants)
    .set({
      settings: JSON.stringify({
        theme: "dark",
        allowRegistration: false,
        defaultRoleId: secondUserRole.id,
      }),
    })
    .where(tenants.id === secondTenant.id);

  logger.info("Database seeded successfully!");
}

/**
 * Run the seed function
 */
if (require.main === module) {
  seed()
    .then(() => {
      logger.info("Seed completed successfully");
      process.exit(0);
    })
    .catch((error) => {
      logger.error("Error seeding database:", { error });
      process.exit(1);
    });
}
