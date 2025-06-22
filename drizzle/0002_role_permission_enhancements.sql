-- Create conditional permissions table
CREATE TABLE IF NOT EXISTS conditional_permissions (
  id SERIAL PRIMARY KEY,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  condition JSONB NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create permission policies table
CREATE TABLE IF NOT EXISTS permission_policies (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  tenant_id INTEGER REFERENCES tenants(id) ON DELETE CASCADE,
  active BOOLEAN DEFAULT TRUE,
  priority INTEGER DEFAULT 0,
  rules JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create role policy assignments table
CREATE TABLE IF NOT EXISTS role_policy_assignments (
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  policy_id INTEGER NOT NULL REFERENCES permission_policies(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, policy_id)
);

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_conditional_permissions_role_id ON conditional_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_conditional_permissions_permission_id ON conditional_permissions(permission_id);
CREATE INDEX IF NOT EXISTS idx_permission_policies_tenant_id ON permission_policies(tenant_id);
CREATE INDEX IF NOT EXISTS idx_permission_policies_active ON permission_policies(active);
CREATE INDEX IF NOT EXISTS idx_role_policy_assignments_role_id ON role_policy_assignments(role_id);
CREATE INDEX IF NOT EXISTS idx_role_policy_assignments_policy_id ON role_policy_assignments(policy_id);

-- Add a unique constraint on policy name per tenant
CREATE UNIQUE INDEX IF NOT EXISTS idx_permission_policies_name_tenant_id 
ON permission_policies(name, COALESCE(tenant_id, 0));

-- Add a unique constraint on conditional permissions
CREATE UNIQUE INDEX IF NOT EXISTS idx_conditional_permissions_role_permission
ON conditional_permissions(role_id, permission_id); 