import { User, Tenant } from '../db/schema';
import { JWTPayload } from 'jose';

type Variables = {
  user: User;
  userId: number;
  tenantId: number;
  tenant: Tenant;
  jwtPayload: JWTPayload;
};

declare module 'hono' {
  interface ContextVariableMap {
    user: User;
    userId: number;
    tenantId: number;
    tenant: Tenant;
    jwtPayload: JWTPayload;
  }
} 