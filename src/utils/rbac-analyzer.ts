/**
 * RBAC Analyzer Utility
 *
 * Provides advanced analysis capabilities for role-based access control,
 * including security analysis, permission optimization, and compliance checking.
 */

import { db } from "../db";
import {
  roles,
  permissions,
  rolePermissions,
  userRoles,
  users,
  tenants,
  userTenants,
} from "../db/schema";
import { eq, and, sql, inArray, isNull, ne } from "drizzle-orm";
import { logger } from "./observability";

export interface RoleAnalysis {
  roleId: string;
  roleName: string;
  userCount: number;
  permissionCount: number;
  riskScore: number;
  redundancyScore: number;
  utilizationScore: number;
  recommendations: string[];
}

export interface PermissionAnalysis {
  permissionId: string;
  permissionName: string;
  roleCount: number;
  userCount: number;
  riskLevel: "low" | "medium" | "high" | "critical";
  usageFrequency: number;
  recommendations: string[];
}

export interface SecurityReport {
  overallScore: number;
  riskFactors: Array<{
    factor: string;
    severity: "low" | "medium" | "high" | "critical";
    description: string;
    recommendation: string;
  }>;
  permissionConflicts: Array<{
    type: "redundant" | "conflicting" | "excessive";
    description: string;
    affectedRoles: string[];
    affectedUsers: string[];
  }>;
  complianceIssues: Array<{
    standard: string;
    issue: string;
    severity: string;
    remediation: string;
  }>;
}

export interface TenantSecurityAnalysis {
  tenantId: string;
  tenantName: string;
  securityScore: number;
  vulnerabilities: Array<{
    type: string;
    severity: "low" | "medium" | "high" | "critical";
    description: string;
    count: number;
  }>;
  recommendations: string[];
}

/**
 * Analyze roles for security, redundancy, and optimization opportunities
 */
export async function analyzeRoles(tenantId?: string): Promise<RoleAnalysis[]> {
  try {
    let roleQuery = db
      .select({
        role: roles,
        userCount: sql<number>`count(distinct ${userRoles.userId})`,
        permissionCount: sql<number>`count(distinct ${rolePermissions.permissionId})`,
      })
      .from(roles)
      .leftJoin(userRoles, eq(roles.id, userRoles.roleId))
      .leftJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
      .groupBy(
        roles.id,
        roles.name,
        roles.description,
        roles.tenantId,
        roles.createdAt,
        roles.updatedAt,
        roles.createdBy,
        roles.updatedBy,
      );

    if (tenantId) {
      roleQuery = roleQuery.where(eq(roles.tenantId, tenantId));
    }

    const roleData = await roleQuery;

    const analysis: RoleAnalysis[] = [];

    for (const roleInfo of roleData) {
      const riskScore = await calculateRoleRiskScore(roleInfo.role.id);
      const redundancyScore = await calculateRoleRedundancyScore(
        roleInfo.role.id,
        tenantId,
      );
      const utilizationScore = calculateRoleUtilizationScore(
        roleInfo.userCount,
        roleInfo.permissionCount,
      );
      const recommendations = await generateRoleRecommendations(
        roleInfo.role.id,
        riskScore,
        redundancyScore,
        utilizationScore,
      );

      analysis.push({
        roleId: roleInfo.role.id,
        roleName: roleInfo.role.name,
        userCount: roleInfo.userCount || 0,
        permissionCount: roleInfo.permissionCount || 0,
        riskScore,
        redundancyScore,
        utilizationScore,
        recommendations,
      });
    }

    return analysis;
  } catch (error) {
    logger.error("Error analyzing roles:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return [];
  }
}

/**
 * Analyze permissions for usage patterns and security implications
 */
export async function analyzePermissions(
  tenantId?: string,
): Promise<PermissionAnalysis[]> {
  try {
    let permissionQuery = db
      .select({
        permission: permissions,
        roleCount: sql<number>`count(distinct ${rolePermissions.roleId})`,
        userCount: sql<number>`count(distinct ${userRoles.userId})`,
      })
      .from(permissions)
      .leftJoin(
        rolePermissions,
        eq(permissions.id, rolePermissions.permissionId),
      )
      .leftJoin(userRoles, eq(rolePermissions.roleId, userRoles.roleId))
      .groupBy(
        permissions.id,
        permissions.name,
        permissions.description,
        permissions.tenantId,
        permissions.createdAt,
        permissions.updatedAt,
        permissions.createdBy,
        permissions.updatedBy,
      );

    if (tenantId) {
      permissionQuery = permissionQuery.where(
        eq(permissions.tenantId, tenantId),
      );
    }

    const permissionData = await permissionQuery;

    const analysis: PermissionAnalysis[] = [];

    for (const permInfo of permissionData) {
      const riskLevel = calculatePermissionRiskLevel(
        permInfo.permission.name,
        permInfo.userCount,
      );
      const usageFrequency = calculatePermissionUsageFrequency(
        permInfo.roleCount,
        permInfo.userCount,
      );
      const recommendations = generatePermissionRecommendations(
        permInfo.permission.name,
        riskLevel,
        usageFrequency,
      );

      analysis.push({
        permissionId: permInfo.permission.id,
        permissionName: permInfo.permission.name,
        roleCount: permInfo.roleCount || 0,
        userCount: permInfo.userCount || 0,
        riskLevel,
        usageFrequency,
        recommendations,
      });
    }

    return analysis;
  } catch (error) {
    logger.error("Error analyzing permissions:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return [];
  }
}

/**
 * Generate comprehensive security report
 */
export async function generateSecurityReport(
  tenantId?: string,
): Promise<SecurityReport> {
  try {
    const roleAnalysis = await analyzeRoles(tenantId);
    const permissionAnalysis = await analyzePermissions(tenantId);

    const riskFactors = await identifyRiskFactors(tenantId);
    const permissionConflicts = await detectPermissionConflicts(tenantId);
    const complianceIssues = await checkCompliance(tenantId);

    // Calculate overall security score
    const overallScore = calculateOverallSecurityScore(
      roleAnalysis,
      permissionAnalysis,
      riskFactors,
    );

    return {
      overallScore,
      riskFactors,
      permissionConflicts,
      complianceIssues,
    };
  } catch (error) {
    logger.error("Error generating security report:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return {
      overallScore: 0,
      riskFactors: [],
      permissionConflicts: [],
      complianceIssues: [],
    };
  }
}

/**
 * Analyze tenant security posture
 */
export async function analyzeTenantSecurity(
  tenantId: string,
): Promise<TenantSecurityAnalysis> {
  try {
    const tenant = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!tenant) {
      throw new Error("Tenant not found");
    }

    const vulnerabilities = await identifyTenantVulnerabilities(tenantId);
    const securityScore = calculateTenantSecurityScore(vulnerabilities);
    const recommendations =
      generateTenantSecurityRecommendations(vulnerabilities);

    return {
      tenantId,
      tenantName: tenant.name,
      securityScore,
      vulnerabilities,
      recommendations,
    };
  } catch (error) {
    logger.error("Error analyzing tenant security:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return {
      tenantId,
      tenantName: "Unknown",
      securityScore: 0,
      vulnerabilities: [],
      recommendations: [],
    };
  }
}

// Helper functions

async function calculateRoleRiskScore(roleId: string): Promise<number> {
  // Get role permissions
  const rolePerms = await db
    .select({ permission: permissions })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(rolePermissions.roleId, roleId));

  let riskScore = 0;

  for (const perm of rolePerms) {
    // High-risk permissions
    if (
      perm.permission.name.includes("delete") ||
      perm.permission.name.includes("admin")
    ) {
      riskScore += 30;
    } else if (
      perm.permission.name.includes("manage") ||
      perm.permission.name.includes("create")
    ) {
      riskScore += 20;
    } else if (
      perm.permission.name.includes("update") ||
      perm.permission.name.includes("edit")
    ) {
      riskScore += 10;
    } else {
      riskScore += 5;
    }
  }

  return Math.min(riskScore, 100);
}

async function calculateRoleRedundancyScore(
  roleId: string,
  tenantId?: string,
): Promise<number> {
  // Get all roles with similar permissions
  const rolePerms = await db
    .select({ permissionId: rolePermissions.permissionId })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, roleId));

  const permissionIds = rolePerms.map((rp) => rp.permissionId);

  if (permissionIds.length === 0) return 0;

  // Find roles with overlapping permissions
  let similarRolesQuery = db
    .select({
      roleId: rolePermissions.roleId,
      overlapCount: sql<number>`count(*)`,
    })
    .from(rolePermissions)
    .where(
      and(
        inArray(rolePermissions.permissionId, permissionIds),
        ne(rolePermissions.roleId, roleId),
      ),
    )
    .groupBy(rolePermissions.roleId);

  if (tenantId) {
    similarRolesQuery = similarRolesQuery
      .innerJoin(roles, eq(rolePermissions.roleId, roles.id))
      .where(eq(roles.tenantId, tenantId));
  }

  const similarRoles = await similarRolesQuery;

  const maxOverlap = Math.max(...similarRoles.map((sr) => sr.overlapCount), 0);
  return Math.min((maxOverlap / permissionIds.length) * 100, 100);
}

function calculateRoleUtilizationScore(
  userCount: number,
  permissionCount: number,
): number {
  if (permissionCount === 0) return 0;

  // Ideal ratio: 1-10 users per role, 5-20 permissions per role
  const userRatio = Math.min(userCount / 5, 1) * 50;
  const permissionRatio = Math.min(permissionCount / 10, 1) * 50;

  return userRatio + permissionRatio;
}

async function generateRoleRecommendations(
  roleId: string,
  riskScore: number,
  redundancyScore: number,
  utilizationScore: number,
): Promise<string[]> {
  const recommendations: string[] = [];

  if (riskScore > 70) {
    recommendations.push(
      "Consider splitting this high-risk role into multiple roles with more specific permissions",
    );
  }

  if (redundancyScore > 60) {
    recommendations.push(
      "This role has significant permission overlap with other roles - consider consolidation",
    );
  }

  if (utilizationScore < 30) {
    recommendations.push(
      "This role appears underutilized - consider removing or combining with other roles",
    );
  }

  // Check for unused role
  const userCount = await db
    .select({ count: sql<number>`count(*)` })
    .from(userRoles)
    .where(eq(userRoles.roleId, roleId))
    .then((result) => result[0]?.count || 0);

  if (userCount === 0) {
    recommendations.push(
      "This role is not assigned to any users - consider removing it",
    );
  }

  return recommendations;
}

function calculatePermissionRiskLevel(
  permissionName: string,
  userCount: number,
): "low" | "medium" | "high" | "critical" {
  const criticalKeywords = ["delete", "admin", "superuser", "root"];
  const highKeywords = ["manage", "create", "modify", "execute"];
  const mediumKeywords = ["update", "edit", "write"];

  const lowerName = permissionName.toLowerCase();

  if (criticalKeywords.some((keyword) => lowerName.includes(keyword))) {
    return userCount > 10 ? "critical" : "high";
  }

  if (highKeywords.some((keyword) => lowerName.includes(keyword))) {
    return userCount > 20 ? "high" : "medium";
  }

  if (mediumKeywords.some((keyword) => lowerName.includes(keyword))) {
    return userCount > 50 ? "medium" : "low";
  }

  return "low";
}

function calculatePermissionUsageFrequency(
  roleCount: number,
  userCount: number,
): number {
  // Frequency based on how many roles and users have this permission
  return Math.min(roleCount * 10 + userCount * 2, 100);
}

function generatePermissionRecommendations(
  permissionName: string,
  riskLevel: "low" | "medium" | "high" | "critical",
  usageFrequency: number,
): string[] {
  const recommendations: string[] = [];

  if (riskLevel === "critical" && usageFrequency > 70) {
    recommendations.push(
      "Critical permission with high usage - implement additional monitoring and approval workflows",
    );
  }

  if (riskLevel === "high" && usageFrequency > 80) {
    recommendations.push(
      "High-risk permission with very high usage - consider breaking down into more specific permissions",
    );
  }

  if (usageFrequency < 10) {
    recommendations.push(
      "Low usage permission - consider removing if not essential",
    );
  }

  return recommendations;
}

async function identifyRiskFactors(
  tenantId?: string,
): Promise<SecurityReport["riskFactors"]> {
  const riskFactors: SecurityReport["riskFactors"] = [];

  // Check for overprivileged users
  let overprivilegedQuery = db
    .select({
      userId: userRoles.userId,
      roleCount: sql<number>`count(*)`,
    })
    .from(userRoles)
    .groupBy(userRoles.userId)
    .having(sql`count(*) > 5`);

  if (tenantId) {
    overprivilegedQuery = overprivilegedQuery
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(roles.tenantId, tenantId));
  }

  const overprivileged = await overprivilegedQuery;

  if (overprivileged.length > 0) {
    riskFactors.push({
      factor: "Overprivileged Users",
      severity: "high",
      description: `${overprivileged.length} users have more than 5 roles assigned`,
      recommendation:
        "Review user role assignments and consolidate where possible",
    });
  }

  // Check for admin permissions
  let adminPermsQuery = db
    .select({ count: sql<number>`count(*)` })
    .from(permissions)
    .where(
      sql`lower(${permissions.name}) like '%admin%' OR lower(${permissions.name}) like '%delete%'`,
    );

  if (tenantId) {
    adminPermsQuery = adminPermsQuery.where(eq(permissions.tenantId, tenantId));
  }

  const adminPermsResult = await adminPermsQuery;
  const adminPermsCount = adminPermsResult[0]?.count || 0;

  if (adminPermsCount > 10) {
    riskFactors.push({
      factor: "Excessive Administrative Permissions",
      severity: "medium",
      description: `${adminPermsCount} administrative permissions detected`,
      recommendation: "Review and consolidate administrative permissions",
    });
  }

  return riskFactors;
}

async function detectPermissionConflicts(
  tenantId?: string,
): Promise<SecurityReport["permissionConflicts"]> {
  const conflicts: SecurityReport["permissionConflicts"] = [];

  // Find roles with conflicting permissions (e.g., both read and delete)
  let conflictQuery = db
    .select({
      roleId: roles.id,
      roleName: roles.name,
      permissions: sql<string>`string_agg(${permissions.name}, ',')`,
    })
    .from(roles)
    .innerJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .groupBy(roles.id, roles.name);

  if (tenantId) {
    conflictQuery = conflictQuery.where(eq(roles.tenantId, tenantId));
  }

  const rolePerms = await conflictQuery;

  for (const role of rolePerms) {
    const permList = role.permissions.split(",");
    const hasRead = permList.some(
      (p) =>
        p.toLowerCase().includes("read") || p.toLowerCase().includes("view"),
    );
    const hasDelete = permList.some((p) => p.toLowerCase().includes("delete"));

    if (hasRead && hasDelete && permList.length > 10) {
      conflicts.push({
        type: "excessive",
        description: `Role ${role.roleName} has both read and delete permissions with ${permList.length} total permissions`,
        affectedRoles: [role.roleName],
        affectedUsers: [], // Would need additional query to get users
      });
    }
  }

  return conflicts;
}

async function checkCompliance(
  tenantId?: string,
): Promise<SecurityReport["complianceIssues"]> {
  const issues: SecurityReport["complianceIssues"] = [];

  // Check for principle of least privilege violations
  let highPrivilegeQuery = db
    .select({
      userId: userRoles.userId,
      permissionCount: sql<number>`count(distinct ${rolePermissions.permissionId})`,
    })
    .from(userRoles)
    .innerJoin(rolePermissions, eq(userRoles.roleId, rolePermissions.roleId))
    .groupBy(userRoles.userId)
    .having(sql`count(distinct ${rolePermissions.permissionId}) > 20`);

  if (tenantId) {
    highPrivilegeQuery = highPrivilegeQuery
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(roles.tenantId, tenantId));
  }

  const highPrivilegeUsers = await highPrivilegeQuery;

  if (highPrivilegeUsers.length > 0) {
    issues.push({
      standard: "Principle of Least Privilege",
      issue: `${highPrivilegeUsers.length} users have more than 20 permissions`,
      severity: "medium",
      remediation: "Review user permissions and remove unnecessary access",
    });
  }

  return issues;
}

function calculateOverallSecurityScore(
  roleAnalysis: RoleAnalysis[],
  permissionAnalysis: PermissionAnalysis[],
  riskFactors: SecurityReport["riskFactors"],
): number {
  let score = 100;

  // Deduct points for high-risk roles
  const highRiskRoles = roleAnalysis.filter((r) => r.riskScore > 70);
  score -= highRiskRoles.length * 5;

  // Deduct points for critical permissions
  const criticalPerms = permissionAnalysis.filter(
    (p) => p.riskLevel === "critical",
  );
  score -= criticalPerms.length * 10;

  // Deduct points for risk factors
  for (const factor of riskFactors) {
    switch (factor.severity) {
      case "critical":
        score -= 20;
        break;
      case "high":
        score -= 15;
        break;
      case "medium":
        score -= 10;
        break;
      case "low":
        score -= 5;
        break;
    }
  }

  return Math.max(score, 0);
}

async function identifyTenantVulnerabilities(
  tenantId: string,
): Promise<TenantSecurityAnalysis["vulnerabilities"]> {
  const vulnerabilities: TenantSecurityAnalysis["vulnerabilities"] = [];

  // Check for inactive users with active roles
  const inactiveUsersWithRoles = await db
    .select({ count: sql<number>`count(distinct ${userRoles.userId})` })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .innerJoin(userTenants, eq(users.id, userTenants.userId))
    .where(and(eq(userTenants.tenantId, tenantId), eq(users.active, false)));

  const inactiveCount = inactiveUsersWithRoles[0]?.count || 0;

  if (inactiveCount > 0) {
    vulnerabilities.push({
      type: "Inactive Users with Active Roles",
      severity: "medium",
      description: "Inactive users still have role assignments",
      count: inactiveCount,
    });
  }

  // Check for roles without users
  const emptyRoles = await db
    .select({ count: sql<number>`count(*)` })
    .from(roles)
    .leftJoin(userRoles, eq(roles.id, userRoles.roleId))
    .where(and(eq(roles.tenantId, tenantId), isNull(userRoles.roleId)));

  const emptyRolesCount = emptyRoles[0]?.count || 0;

  if (emptyRolesCount > 0) {
    vulnerabilities.push({
      type: "Unused Roles",
      severity: "low",
      description: "Roles exist without any assigned users",
      count: emptyRolesCount,
    });
  }

  return vulnerabilities;
}

function calculateTenantSecurityScore(
  vulnerabilities: TenantSecurityAnalysis["vulnerabilities"],
): number {
  let score = 100;

  for (const vuln of vulnerabilities) {
    const impact =
      vuln.count *
      (vuln.severity === "critical"
        ? 5
        : vuln.severity === "high"
          ? 3
          : vuln.severity === "medium"
            ? 2
            : 1);
    score -= impact;
  }

  return Math.max(score, 0);
}

function generateTenantSecurityRecommendations(
  vulnerabilities: TenantSecurityAnalysis["vulnerabilities"],
): string[] {
  const recommendations: string[] = [];

  for (const vuln of vulnerabilities) {
    switch (vuln.type) {
      case "Inactive Users with Active Roles":
        recommendations.push("Remove role assignments from inactive users");
        break;
      case "Unused Roles":
        recommendations.push(
          "Review and remove unused roles to reduce attack surface",
        );
        break;
    }
  }

  if (recommendations.length === 0) {
    recommendations.push(
      "Security posture is good - continue regular monitoring",
    );
  }

  return recommendations;
}

/**
 * String similarity calculation using Levenshtein distance
 */
export function calculateSimilarity(str1: string, str2: string): number {
  const matrix = Array(str2.length + 1)
    .fill(null)
    .map(() => Array(str1.length + 1).fill(null));

  for (let i = 0; i <= str1.length; i++) {
    matrix[0][i] = i;
  }

  for (let j = 0; j <= str2.length; j++) {
    matrix[j][0] = j;
  }

  for (let j = 1; j <= str2.length; j++) {
    for (let i = 1; i <= str1.length; i++) {
      const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[j][i] = Math.min(
        matrix[j][i - 1] + 1,
        matrix[j - 1][i] + 1,
        matrix[j - 1][i - 1] + indicator,
      );
    }
  }

  const maxLength = Math.max(str1.length, str2.length);
  return (maxLength - matrix[str2.length][str1.length]) / maxLength;
}

/**
 * Find similar roles based on name and permissions
 */
export async function findSimilarRoles(tenantId?: string): Promise<
  Array<{
    role1: string;
    role2: string;
    similarity: number;
    type: "name" | "permissions" | "both";
  }>
> {
  try {
    let rolesQuery = db
      .select({
        id: roles.id,
        name: roles.name,
      })
      .from(roles);

    if (tenantId) {
      rolesQuery = rolesQuery.where(eq(roles.tenantId, tenantId));
    }

    const rolesList = await rolesQuery;
    const similarities: Array<{
      role1: string;
      role2: string;
      similarity: number;
      type: "name" | "permissions" | "both";
    }> = [];

    // Compare role names
    for (let i = 0; i < rolesList.length; i++) {
      for (let j = i + 1; j < rolesList.length; j++) {
        const nameSimilarity = calculateSimilarity(
          rolesList[i].name,
          rolesList[j].name,
        );

        if (nameSimilarity > 0.7) {
          similarities.push({
            role1: rolesList[i].name,
            role2: rolesList[j].name,
            similarity: nameSimilarity,
            type: "name",
          });
        }
      }
    }

    return similarities;
  } catch (error) {
    logger.error("Error finding similar roles:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return [];
  }
}
