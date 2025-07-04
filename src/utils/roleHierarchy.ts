import * as roleService from "../services/role.service";
import type { Role } from "../db/schema";

/**
 * Generate a hierarchical structure of roles for visualization
 */
export async function generateRoleHierarchy(): Promise<any> {
  // Get all roles
  const allRoles = await roleService.getAllRoles();

  // Create a map of roles by ID for quick lookup
  const rolesMap = new Map<string, Role & { children: string[] }>();

  // Initialize the map with all roles
  for (const role of allRoles) {
    rolesMap.set(role.id, { ...role, children: [] });
  }

  // Build the hierarchy
  for (const role of allRoles) {
    // Get parent roles for this role
    const parentRoles = await roleService.getInheritedRoles(role.id);

    // Add this role as a child to each parent
    for (const parent of parentRoles) {
      const parentWithChildren = rolesMap.get(parent.id);
      if (parentWithChildren) {
        parentWithChildren.children.push(role.id);
      }
    }
  }

  // Find root roles (those that don't inherit from any other role)
  const rootRoles: string[] = [];
  for (const [id, role] of rolesMap.entries()) {
    const parentRoles = await roleService.getInheritedRoles(id);
    if (parentRoles.length === 0) {
      rootRoles.push(id);
    }
  }

  // Build the tree structure
  const buildTree = (roleId: string): any => {
    const role = rolesMap.get(roleId);
    if (!role) return null;

    return {
      id: role.id,
      name: role.name,
      description: role.description,
      children: role.children
        .map((childId) => buildTree(childId))
        .filter(Boolean),
    };
  };

  return rootRoles.map((rootId) => buildTree(rootId)).filter(Boolean);
}

/**
 * Generate a Mermaid diagram string for role hierarchy
 */
export async function generateRoleMermaidDiagram(): Promise<string> {
  // Get all roles
  const allRoles = await roleService.getAllRoles();

  let diagram = "flowchart TD\n";

  // Add nodes for all roles
  for (const role of allRoles) {
    diagram += `  role${role.id}["${role.name}"]\n`;
  }

  // Add connections
  for (const role of allRoles) {
    const parentRoles = await roleService.getInheritedRoles(role.id);

    for (const parent of parentRoles) {
      diagram += `  role${parent.id} --> role${role.id}\n`;
    }
  }

  return diagram;
}

/**
 * Generate a list of roles with their permissions and inheritance
 */
export async function generateRolesList(): Promise<any[]> {
  // Get all roles
  const allRoles = await roleService.getAllRoles();

  const result = [];

  for (const role of allRoles) {
    // Get role details
    const roleDetails = await roleService.getRoleById(role.id);

    if (roleDetails) {
      // Get inherited roles
      const inheritedRoles = await roleService.getInheritedRoles(role.id);

      // Get roles that inherit from this role
      const inheritingRoles = await roleService.getRolesInheritingFrom(role.id);

      result.push({
        ...roleDetails,
        inheritedRoles: inheritedRoles.map((r) => ({ id: r.id, name: r.name })),
        inheritingRoles: inheritingRoles.map((r) => ({
          id: r.id,
          name: r.name,
        })),
      });
    }
  }

  return result;
}

/**
 * Get role hierarchy - alias for generateRoleHierarchy
 */
export async function getRoleHierarchy(): Promise<any> {
  return await generateRoleHierarchy();
}

/**
 * Generate role hierarchy diagram - alias for generateRoleMermaidDiagram
 */
export async function generateRoleHierarchyDiagram(): Promise<string> {
  return await generateRoleMermaidDiagram();
}
