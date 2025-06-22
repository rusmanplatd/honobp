import type { Context } from 'hono';
import { SSOService } from '../services/sso.service';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { logger } from '../utils/observability';

const ssoService = new SSOService();
const tenantService = new TenantService();

// Validation schemas
const ssoProviderSchema = z.object({
  name: z.string().min(3).max(50),
  provider: z.string().min(3).max(50),
  clientId: z.string().min(3).max(255),
  clientSecret: z.string().min(3).max(255),
  configJson: z.string().optional(),
  isOidc: z.boolean().optional(),
  issuerUrl: z.string().url().optional(),
  supportedFlows: z.array(z.string()).optional(),
});

const ssoAuthSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  email: z.string().email(),
  name: z.string(),
  profileData: z.record(z.any()).optional(),
});

const oauthInitSchema = z.object({
  providerId: z.number(),
  redirectUrl: z.string().url(),
});

const oauthCallbackSchema = z.object({
  code: z.string(),
  state: z.string(),
});

const implicitCallbackSchema = z.object({
  state: z.string(),
  access_token: z.string(),
  id_token: z.string().optional(),
});

const deviceFlowInitSchema = z.object({
  providerId: z.number(),
  scope: z.string().optional(),
});

const deviceFlowCheckSchema = z.object({
  userCode: z.string(),
});

const oidcDiscoverySchema = z.object({
  issuerUrl: z.string().url(),
});

const tokenRevokeSchema = z.object({
  token: z.string(),
  tokenType: z.enum(['access_token', 'refresh_token']).optional(),
});

const tokenRefreshSchema = z.object({
  refreshToken: z.string(),
});

const supportedFlowsSchema = z.object({
  flows: z.array(z.string()),
});

// Routes
