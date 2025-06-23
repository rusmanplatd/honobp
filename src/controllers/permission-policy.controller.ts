import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';
import { db } from '../db';
import { permissionPolicies, rolePolicyAssignments, roles } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import * as permissionService from '../services/permission.service';

// Define schemas for validation and OpenAPI
export const policyRuleSchema = z.object({
  resource: z.string(),
  action: z.string(),
  effect: z.enum(['allow', 'deny']),
  condition: z.record(z.any()).optional(),
});

export const createPolicySchema = z.object({
  name: z.string().min(3).max(100),
  tenantId: z.string().length(26).optional(),
  description: z.string().optional(),
  priority: z.number().optional(),
  rules: z.array(policyRuleSchema).min(1),
});

export const updatePolicySchema = z.object({
  name: z.string().min(3).max(100).optional(),
  description: z.string().optional(),
  active: z.boolean().optional(),
  priority: z.number().optional(),
  rules: z.array(policyRuleSchema).optional(),
});

export const policySchema = z.object({
  id: z.string().length(26),
  tenantId: z.string().length(26).nullable(),
  name: z.string(),
  description: z.string().nullable(),
  active: z.boolean(),
  priority: z.number(),
  rules: z.array(policyRuleSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const policyResponseSchema = z.object({
  success: z.boolean(),
  data: policySchema,
});

export const policiesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(policySchema),
});

export const rolePolicyAssignmentSchema = z.object({
  roleId: z.string().length(26),
  policyId: z.string().length(26),
});

/**
 * Get all permission policies
 */
export async function getAllPolicies(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    
    const policies = await db
      .select()
      .from(permissionPolicies)
      .where(tenantId ? eq(permissionPolicies.tenantId, tenantId) : undefined);
    
    return c.json({
      success: true,
      data: policies,
    });
  } catch (error) {
    logger.error('Error getting all policies:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to get policies' });
  }
}

/**
 * Get permission policy by ID
 */
export async function getPolicyById(c: Context) {
  try {
    const policyId = c.req.param('id');
    
    if (!policyId || policyId.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid policy ID' });
    }
    
    const policy = await db
      .select()
      .from(permissionPolicies)
      .where(eq(permissionPolicies.id, policyId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!policy) {
      throw new HTTPException(404, { message: 'Policy not found' });
    }
    
    return c.json({
      success: true,
      data: policy,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting policy by ID:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to get policy' });
  }
}

/**
 * Create a new permission policy
 */
export async function createPolicy(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, createPolicySchema);
    
    if (!success || !data) {
      return c.json({ success: false, error }, 400);
    }
    
    const policy = await permissionService.createPermissionPolicy(data);
    
    return c.json({
      success: true,
      message: 'Policy created successfully',
      data: policy,
    }, 201);
  } catch (error) {
    logger.error('Error creating policy:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to create policy' });
  }
}

/**
 * Update a permission policy
 */
export async function updatePolicy(c: Context) {
  try {
    const policyId = c.req.param('id');
    
    if (!policyId || policyId.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid policy ID' });
    }
    
    const { success, data, error } = await validateRequest(c, updatePolicySchema);
    
    if (!success || !data) {
      return c.json({ success: false, error }, 400);
    }
    
    // Check if policy exists
    const existingPolicy = await db
      .select()
      .from(permissionPolicies)
      .where(eq(permissionPolicies.id, policyId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!existingPolicy) {
      throw new HTTPException(404, { message: 'Policy not found' });
    }
    
    // Update policy
    const [updatedPolicy] = await db
      .update(permissionPolicies)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(permissionPolicies.id, policyId))
      .returning();
    
    return c.json({
      success: true,
      message: 'Policy updated successfully',
      data: updatedPolicy,
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error updating policy:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to update policy' });
  }
}

/**
 * Delete a permission policy
 */
export async function deletePolicy(c: Context) {
  try {
    const policyId = c.req.param('id');
    
    if (!policyId || policyId.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid policy ID' });
    }
    
    // Check if policy exists
    const existingPolicy = await db
      .select()
      .from(permissionPolicies)
      .where(eq(permissionPolicies.id, policyId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!existingPolicy) {
      throw new HTTPException(404, { message: 'Policy not found' });
    }
    
    // Delete policy
    await db
      .delete(permissionPolicies)
      .where(eq(permissionPolicies.id, policyId));
    
    return c.json({
      success: true,
      message: 'Policy deleted successfully',
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error deleting policy:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to delete policy' });
  }
}

/**
 * Assign a policy to a role
 */
export async function assignPolicyToRole(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, rolePolicyAssignmentSchema);
    
    if (!success || !data) {
      return c.json({ success: false, error }, 400);
    }
    
    const { roleId, policyId } = data;
    
    // Check if both role and policy exist
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!role) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    const policy = await db
      .select()
      .from(permissionPolicies)
      .where(eq(permissionPolicies.id, policyId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!policy) {
      throw new HTTPException(404, { message: 'Policy not found' });
    }
    
    // Check if assignment already exists
    const existingAssignment = await db
      .select()
      .from(rolePolicyAssignments)
      .where(
        and(
          eq(rolePolicyAssignments.roleId, roleId),
          eq(rolePolicyAssignments.policyId, policyId)
        )
      )
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (existingAssignment) {
      return c.json({
        success: true,
        message: 'Policy is already assigned to this role',
      });
    }
    
    // Create assignment
    await permissionService.assignPolicyToRole(roleId, policyId);
    
    return c.json({
      success: true,
      message: 'Policy assigned to role successfully',
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error assigning policy to role:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to assign policy to role' });
  }
}

/**
 * Remove a policy from a role
 */
export async function removePolicyFromRole(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, rolePolicyAssignmentSchema);
    
    if (!success || !data) {
      return c.json({ success: false, error }, 400);
    }
    
    const { roleId, policyId } = data;
    
    // Delete assignment
    await db
      .delete(rolePolicyAssignments)
      .where(
        and(
          eq(rolePolicyAssignments.roleId, roleId),
          eq(rolePolicyAssignments.policyId, policyId)
        )
      );
    
    return c.json({
      success: true,
      message: 'Policy removed from role successfully',
    });
  } catch (error) {
    logger.error('Error removing policy from role:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to remove policy from role' });
  }
}

/**
 * Get all policies assigned to a role
 */
export async function getPoliciesByRoleId(c: Context) {
  try {
    const roleId = c.req.param('roleId');
    
    if (!roleId || roleId.length !== 26) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    // Check if role exists
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!role) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    // Get policies assigned to the role
    const policies = await db
      .select({
        policy: permissionPolicies,
      })
      .from(rolePolicyAssignments)
      .innerJoin(
        permissionPolicies,
        eq(rolePolicyAssignments.policyId, permissionPolicies.id)
      )
      .where(eq(rolePolicyAssignments.roleId, roleId));
    
    return c.json({
      success: true,
      data: policies.map(p => p.policy),
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting policies by role ID:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw new HTTPException(500, { message: 'Failed to get policies' });
  }
} 