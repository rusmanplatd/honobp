import { db } from '../db';
import { users, roles, permissions, rolePermissions, userRoles, userPermissions, roleInheritance } from '../db/schema';
import { eq, and, sql, inArray, desc, asc } from 'drizzle-orm';
import { logger } from './observability';

export interface RoleAnalysis {
  role: {
    id: string;
    name: string;
    description: string | null;
    tenantId: string | null;
  };
  userCount: number;
  activeUserCount: number;
  permissionCount: number;
  inheritanceDepth: number;
  lastAssigned?: Date;
  riskScore: number;
}

export interface PermissionAnalysis {
  permission: {
    id: string;
    name: string;
    description: string | null;
    tenantId: string | null;
  };
  roleCount: number;
  userCount: number;
  lastUsed?: Date;
  riskLevel: 'low' | 'medium' | 'high';
  redundancy: number;
}

export interface SecurityReport {
  summary: {
    totalRoles: number;
    totalPermissions: number;
    totalUsers: number;
    averagePermissionsPerRole: number;
    averageRolesPerUser: number;
    overPrivilegedRoles: number;
    underUtilizedPermissions: number;
    riskScore: number;
  };
  roleAnalysis: RoleAnalysis[];
  permissionAnalysis: PermissionAnalysis[];
  recommendations: string[];
  conflicts: Array<{
    type: 'duplicate_role' | 'conflicting_permissions' | 'excessive_privileges';
    description: string;
    severity: 'low' | 'medium' | 'high';
    affected: string[];
  }>;
}

/**
 * Analyze roles for a tenant or globally
 */
export async function analyzeRoles(tenantId?: string): Promise<RoleAnalysis[]> {
  try {
    // Get all roles
    const rolesQuery = tenantId 
      ? db.select().from(roles).where(eq(roles.tenantId, tenantId))
      : db.select().from(roles);
    
    const allRoles = await rolesQuery;
    
    const roleAnalyses: RoleAnalysis[] = [];
    
    for (const role of allRoles) {
      // Get user count for this role
      const [userCountResult] = await db
        .select({ count: sql<number>`count(*)` })
        .from(userRoles)
        .where(eq(userRoles.roleId, role.id));
      
      // Get active user count
      const [activeUserCountResult] = await db
        .select({ count: sql<number>`count(*)` })
        .from(userRoles)
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(
          and(
            eq(userRoles.roleId, role.id),
            eq(users.active, true)
          )
        );
      
      // Get permission count
      const [permissionCountResult] = await db
        .select({ count: sql<number>`count(*)` })
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, role.id));
      
      // Calculate inheritance depth
      const inheritanceDepth = await calculateInheritanceDepth(role.id);
      
      // Get last assignment date
      const [lastAssignmentResult] = await db
        .select({ lastAssigned: userRoles.grantedAt })
        .from(userRoles)
        .where(eq(userRoles.roleId, role.id))
        .orderBy(desc(userRoles.grantedAt))
        .limit(1);
      
      // Calculate risk score
      const riskScore = calculateRoleRiskScore({
        userCount: userCountResult?.count || 0,
        permissionCount: permissionCountResult?.count || 0,
        inheritanceDepth,
        lastAssigned: lastAssignmentResult?.lastAssigned
      });
      
      roleAnalyses.push({
        role: {
          id: role.id,
          name: role.name,
          description: role.description,
          tenantId: role.tenantId
        },
        userCount: userCountResult?.count || 0,
        activeUserCount: activeUserCountResult?.count || 0,
        permissionCount: permissionCountResult?.count || 0,
        inheritanceDepth,
        lastAssigned: lastAssignmentResult?.lastAssigned,
        riskScore
      });
    }
    
    return roleAnalyses.sort((a, b) => b.riskScore - a.riskScore);
  } catch (error) {
    logger.error('Error analyzing roles:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    throw error;
  }
}

/**
 * Analyze permissions for a tenant or globally
 */
export async function analyzePermissions(tenantId?: string): Promise<PermissionAnalysis[]> {
  try {
    // Get all permissions
    const permissionsQuery = tenantId 
      ? db.select().from(permissions).where(eq(permissions.tenantId, tenantId))
      : db.select().from(permissions);
    
    const allPermissions = await permissionsQuery;
    
    const permissionAnalyses: PermissionAnalysis[] = [];
    
    for (const permission of allPermissions) {
      // Get role count for this permission
      const [roleCountResult] = await db
        .select({ count: sql<number>`count(*)` })
        .from(rolePermissions)
        .where(eq(rolePermissions.permissionId, permission.id));
      
      // Get user count (direct + through roles)
      const [directUserCountResult] = await db
        .select({ count: sql<number>`count(*)` })
        .from(userPermissions)
        .where(eq(userPermissions.permissionId, permission.id));
      
      const [roleUserCountResult] = await db
        .select({ count: sql<number>`count(distinct ${userRoles.userId})` })
        .from(rolePermissions)
        .innerJoin(userRoles, eq(rolePermissions.roleId, userRoles.roleId))
        .where(eq(rolePermissions.permissionId, permission.id));
      
      const totalUserCount = (directUserCountResult?.count || 0) + (roleUserCountResult?.count || 0);
      
      // Calculate redundancy (how many similar permissions exist)
      const redundancy = await calculatePermissionRedundancy(permission.name, tenantId);
      
      // Determine risk level
      const riskLevel = determinePermissionRiskLevel(permission.name, roleCountResult?.count || 0);
      
      permissionAnalyses.push({
        permission: {
          id: permission.id,
          name: permission.name,
          description: permission.description,
          tenantId: permission.tenantId
        },
        roleCount: roleCountResult?.count || 0,
        userCount: totalUserCount,
        riskLevel,
        redundancy
      });
    }
    
    return permissionAnalyses.sort((a, b) => {
      const riskOrder = { high: 3, medium: 2, low: 1 };
      return riskOrder[b.riskLevel] - riskOrder[a.riskLevel];
    });
  } catch (error) {
    logger.error('Error analyzing permissions:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    throw error;
  }
}

/**
 * Generate comprehensive security report
 */
export async function generateSecurityReport(tenantId?: string): Promise<SecurityReport> {
  try {
    const roleAnalyses = await analyzeRoles(tenantId);
    const permissionAnalyses = await analyzePermissions(tenantId);
    
    // Calculate summary statistics
    const totalRoles = roleAnalyses.length;
    const totalPermissions = permissionAnalyses.length;
    const totalUsers = await getTotalUserCount(tenantId);
    
    const averagePermissionsPerRole = totalRoles > 0 
      ? roleAnalyses.reduce((sum, r) => sum + r.permissionCount, 0) / totalRoles 
      : 0;
    
    const averageRolesPerUser = totalUsers > 0 
      ? roleAnalyses.reduce((sum, r) => sum + r.userCount, 0) / totalUsers 
      : 0;
    
    const overPrivilegedRoles = roleAnalyses.filter(r => r.riskScore > 70).length;
    const underUtilizedPermissions = permissionAnalyses.filter(p => p.userCount === 0).length;
    
    const overallRiskScore = calculateOverallRiskScore(roleAnalyses, permissionAnalyses);
    
    // Generate recommendations
    const recommendations = generateRecommendations(roleAnalyses, permissionAnalyses);
    
    // Detect conflicts
    const conflicts = await detectConflicts(roleAnalyses, permissionAnalyses, tenantId);
    
    return {
      summary: {
        totalRoles,
        totalPermissions,
        totalUsers,
        averagePermissionsPerRole: Math.round(averagePermissionsPerRole * 100) / 100,
        averageRolesPerUser: Math.round(averageRolesPerUser * 100) / 100,
        overPrivilegedRoles,
        underUtilizedPermissions,
        riskScore: Math.round(overallRiskScore)
      },
      roleAnalysis: roleAnalyses,
      permissionAnalysis: permissionAnalyses,
      recommendations,
      conflicts
    };
  } catch (error) {
    logger.error('Error generating security report:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    throw error;
  }
}

/**
 * Calculate inheritance depth for a role
 */
async function calculateInheritanceDepth(roleId: string): Promise<number> {
  const visited = new Set<string>();
  
  async function getDepth(currentRoleId: string): Promise<number> {
    if (visited.has(currentRoleId)) {
      return 0; // Circular reference protection
    }
    
    visited.add(currentRoleId);
    
    const parentRoles = await db
      .select()
      .from(roleInheritance)
      .where(eq(roleInheritance.childRoleId, currentRoleId));
    
    if (parentRoles.length === 0) {
      return 0;
    }
    
    const depths = await Promise.all(
      parentRoles.map(pr => getDepth(pr.parentRoleId))
    );
    
    return Math.max(...depths) + 1;
  }
  
  return getDepth(roleId);
}

/**
 * Calculate risk score for a role
 */
function calculateRoleRiskScore(params: {
  userCount: number;
  permissionCount: number;
  inheritanceDepth: number;
  lastAssigned?: Date;
}): number {
  let score = 0;
  
  // High user count increases risk
  if (params.userCount > 50) score += 30;
  else if (params.userCount > 10) score += 15;
  
  // High permission count increases risk
  if (params.permissionCount > 20) score += 25;
  else if (params.permissionCount > 10) score += 15;
  
  // Deep inheritance increases complexity risk
  if (params.inheritanceDepth > 3) score += 20;
  else if (params.inheritanceDepth > 1) score += 10;
  
  // Unused roles are risky
  if (params.userCount === 0) score += 15;
  
  // Recently assigned roles might need review
  if (params.lastAssigned) {
    const daysSinceAssignment = (Date.now() - params.lastAssigned.getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceAssignment < 7) score += 10;
  }
  
  return Math.min(score, 100);
}

/**
 * Calculate permission redundancy using string similarity
 */
async function calculatePermissionRedundancy(permissionName: string, tenantId?: string): Promise<number> {
  const permissionsQuery = tenantId 
    ? db.select().from(permissions).where(eq(permissions.tenantId, tenantId))
    : db.select().from(permissions);
  
  const allPermissions = await permissionsQuery;
  
  let redundantCount = 0;
  
  for (const permission of allPermissions) {
    if (permission.name !== permissionName) {
      const similarity = calculateStringSimilarity(permissionName, permission.name);
      if (similarity > 0.7) {
        redundantCount++;
      }
    }
  }
  
  return redundantCount;
}

/**
 * Calculate string similarity using Levenshtein distance
 */
function calculateStringSimilarity(str1: string, str2: string): number {
  const len1 = str1.length;
  const len2 = str2.length;
  
  if (len1 === 0) return len2 === 0 ? 1 : 0;
  if (len2 === 0) return 0;
  
  const matrix: number[][] = [];
  
  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  
  const distance = matrix[len1][len2];
  const maxLength = Math.max(len1, len2);
  
  return 1 - distance / maxLength;
}

/**
 * Determine permission risk level
 */
function determinePermissionRiskLevel(permissionName: string, roleCount: number): 'low' | 'medium' | 'high' {
  const highRiskPatterns = ['admin', 'delete', 'manage', 'super', 'root', 'all'];
  const mediumRiskPatterns = ['create', 'update', 'modify', 'write'];
  
  const name = permissionName.toLowerCase();
  
  if (highRiskPatterns.some(pattern => name.includes(pattern))) {
    return 'high';
  }
  
  if (mediumRiskPatterns.some(pattern => name.includes(pattern)) || roleCount > 5) {
    return 'medium';
  }
  
  return 'low';
}

/**
 * Get total user count
 */
async function getTotalUserCount(tenantId?: string): Promise<number> {
  if (tenantId) {
    const [result] = await db
      .select({ count: sql<number>`count(distinct ${users.id})` })
      .from(users)
      .innerJoin(userRoles, eq(users.id, userRoles.userId))
      .where(eq(userRoles.tenantId, tenantId));
    
    return result?.count || 0;
  } else {
    const [result] = await db
      .select({ count: sql<number>`count(*)` })
      .from(users);
    
    return result?.count || 0;
  }
}

/**
 * Calculate overall risk score
 */
function calculateOverallRiskScore(roleAnalyses: RoleAnalysis[], permissionAnalyses: PermissionAnalysis[]): number {
  const avgRoleRisk = roleAnalyses.length > 0 
    ? roleAnalyses.reduce((sum, r) => sum + r.riskScore, 0) / roleAnalyses.length 
    : 0;
  
  const highRiskPermissions = permissionAnalyses.filter(p => p.riskLevel === 'high').length;
  const permissionRiskFactor = permissionAnalyses.length > 0 
    ? (highRiskPermissions / permissionAnalyses.length) * 100 
    : 0;
  
  return (avgRoleRisk + permissionRiskFactor) / 2;
}

/**
 * Generate security recommendations
 */
function generateRecommendations(roleAnalyses: RoleAnalysis[], permissionAnalyses: PermissionAnalysis[]): string[] {
  const recommendations: string[] = [];
  
  // Role-based recommendations
  const unusedRoles = roleAnalyses.filter(r => r.userCount === 0);
  if (unusedRoles.length > 0) {
    recommendations.push(`Consider removing ${unusedRoles.length} unused role(s): ${unusedRoles.map(r => r.role.name).join(', ')}`);
  }
  
  const overPrivilegedRoles = roleAnalyses.filter(r => r.riskScore > 80);
  if (overPrivilegedRoles.length > 0) {
    recommendations.push(`Review ${overPrivilegedRoles.length} high-risk role(s) for excessive privileges`);
  }
  
  // Permission-based recommendations
  const unusedPermissions = permissionAnalyses.filter(p => p.userCount === 0);
  if (unusedPermissions.length > 0) {
    recommendations.push(`Consider removing ${unusedPermissions.length} unused permission(s)`);
  }
  
  const redundantPermissions = permissionAnalyses.filter(p => p.redundancy > 2);
  if (redundantPermissions.length > 0) {
    recommendations.push(`Consolidate ${redundantPermissions.length} potentially redundant permission(s)`);
  }
  
  // General recommendations
  const avgPermissionsPerRole = roleAnalyses.length > 0 
    ? roleAnalyses.reduce((sum, r) => sum + r.permissionCount, 0) / roleAnalyses.length 
    : 0;
  
  if (avgPermissionsPerRole > 15) {
    recommendations.push('Consider breaking down roles with many permissions into smaller, more focused roles');
  }
  
  return recommendations;
}

/**
 * Detect security conflicts
 */
async function detectConflicts(
  roleAnalyses: RoleAnalysis[], 
  permissionAnalyses: PermissionAnalysis[], 
  tenantId?: string
): Promise<SecurityReport['conflicts']> {
  const conflicts: SecurityReport['conflicts'] = [];
  
  // Detect duplicate roles (similar names)
  for (let i = 0; i < roleAnalyses.length; i++) {
    for (let j = i + 1; j < roleAnalyses.length; j++) {
      const similarity = calculateStringSimilarity(
        roleAnalyses[i].role.name,
        roleAnalyses[j].role.name
      );
      
      if (similarity > 0.8) {
        conflicts.push({
          type: 'duplicate_role',
          description: `Roles "${roleAnalyses[i].role.name}" and "${roleAnalyses[j].role.name}" have similar names`,
          severity: 'medium',
          affected: [roleAnalyses[i].role.id, roleAnalyses[j].role.id]
        });
      }
    }
  }
  
  // Detect excessive privileges
  const excessiveRoles = roleAnalyses.filter(r => r.permissionCount > 25);
  for (const role of excessiveRoles) {
    conflicts.push({
      type: 'excessive_privileges',
      description: `Role "${role.role.name}" has ${role.permissionCount} permissions, which may be excessive`,
      severity: role.permissionCount > 50 ? 'high' : 'medium',
      affected: [role.role.id]
    });
  }
  
  return conflicts;
} 