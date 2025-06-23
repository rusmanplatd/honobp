import { User, Tenant } from '../db/schema';
import { JWTPayload } from 'jose';

type Variables = {
  user: User;
  userId: string;
  tenantId: string;
  tenant: Tenant;
  jwtPayload: JWTPayload;
};

declare module 'hono' {
  interface ContextVariableMap {
    // User context
    user: {
      id: string;
      email: string;
      name: string;
      tenantIds: string[];
      roles?: string[];
      permissions?: string[];
      metadata?: Record<string, any>;
      isAdmin?: boolean;
    };
    
    // Tenant context
    tenantId: string;
    tenant: Tenant;
    
    // Request tracking
    requestId: string;
    startTime: number;
    
    // Authentication
    accessToken?: string;
    refreshToken?: string;
    tokenPayload?: {
      sub: string;
      iss?: string;
      aud?: string;
      exp?: number;
      iat?: number;
      jti?: string;
      tenantId?: string;
      scope?: string;
      [key: string]: any;
    };
    
    // Permission context
    permissionContext?: {
      resourceId?: string;
      resourceType?: string;
      action?: string;
      attributes?: Record<string, any>;
    };
    
    // Feature flags
    featureFlags?: Record<string, boolean>;
    
    // Request metadata
    metadata?: Record<string, any>;
  }
} 