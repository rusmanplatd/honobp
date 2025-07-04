import { z } from "zod";

// Validation schemas
export const ssoProviderSchema = z.object({
  name: z.string().min(3).max(50),
  provider: z.string().min(3).max(50),
  clientId: z.string().min(3).max(255),
  clientSecret: z.string().min(3).max(255),
  configJson: z.string().optional(),
  isOidc: z.boolean().optional(),
  issuerUrl: z.string().url().optional(),
  supportedFlows: z.array(z.string()).optional(),
});

export const ssoAuthSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  email: z.string().email(),
  name: z.string(),
  profileData: z.record(z.any()).optional(),
});

export const oauthInitSchema = z.object({
  providerId: z.string(),
  redirectUrl: z.string().url(),
});

export const oauthCallbackSchema = z.object({
  code: z.string(),
  state: z.string(),
});

export const implicitCallbackSchema = z.object({
  state: z.string(),
  access_token: z.string(),
  id_token: z.string().optional(),
});

export const deviceFlowInitSchema = z.object({
  providerId: z.string(),
  scope: z.string().optional(),
});

export const deviceFlowCheckSchema = z.object({
  userCode: z.string(),
});

export const oidcDiscoverySchema = z.object({
  issuerUrl: z.string().url(),
});

export const tokenRevokeSchema = z.object({
  token: z.string(),
  tokenType: z.enum(["access_token", "refresh_token"]).optional(),
});

export const tokenRefreshSchema = z.object({
  refreshToken: z.string(),
});

export const supportedFlowsSchema = z.object({
  flows: z.array(z.string()),
});

// Response schemas
export const ssoProviderResponseSchema = z.object({
  success: z.boolean(),
  provider: z.object({
    Id: z.string(),
    name: z.string(),
    provider: z.string(),
    clientId: z.string(),
    configJson: z.string().nullable(),
    isOidc: z.boolean(),
    issuerUrl: z.string().nullable(),
    supportedFlows: z.array(z.string()).nullable(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  }),
});

export const ssoProvidersResponseSchema = z.object({
  success: z.boolean(),
  providers: z.array(
    z.object({
      Id: z.string(),
      name: z.string(),
      provider: z.string(),
      clientId: z.string(),
      isOidc: z.boolean(),
      issuerUrl: z.string().nullable(),
      supportedFlows: z.array(z.string()).nullable(),
    }),
  ),
});

export const oauthInitResponseSchema = z.object({
  success: z.boolean(),
  authorizationUrl: z.string().url(),
});

export const oauthCallbackResponseSchema = z.object({
  success: z.boolean(),
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  idToken: z.string().optional(),
  expiresIn: z.number().optional(),
  tokenType: z.string().optional(),
});

export const deviceFlowInitResponseSchema = z.object({
  success: z.boolean(),
  deviceCode: z.string(),
  userCode: z.string(),
  verificationUrl: z.string().url(),
  expiresIn: z.number(),
  interval: z.number(),
});

export const deviceFlowCheckResponseSchema = z.object({
  success: z.boolean(),
  status: z.enum(["pending", "complete", "expired"]),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  idToken: z.string().optional(),
  expiresIn: z.number().optional(),
});

export const tokenRevokeResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const tokenRefreshResponseSchema = z.object({
  success: z.boolean(),
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  idToken: z.string().optional(),
  expiresIn: z.number().optional(),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});
