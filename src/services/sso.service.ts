import { db } from '../db';
import { ssoProviders, users, oauthStates } from '../db/schema';
import { eq, and, lt } from 'drizzle-orm';
import { generateToken } from '../utils/jwt';
import { TenantService } from './tenant.service';
import { UserService } from './user.service';
import { generateOAuthState, generateAuthorizationUrl, exchangeCodeForToken, fetchUserProfile, extractUserInfo } from '../utils/oauth';

const tenantService = new TenantService();
const userService = new UserService();

export class SSOService {
  /**
   * Get all SSO providers for a tenant
   */
  async getProvidersByTenantId(tenantId: number) {
    return await db.select().from(ssoProviders)
      .where(and(
        eq(ssoProviders.tenantId, tenantId),
        eq(ssoProviders.active, true)
      ));
  }

  /**
   * Get SSO provider by ID
   */
  async getProviderById(id: number) {
    const result = await db.select().from(ssoProviders).where(eq(ssoProviders.id, id));
    return result[0] || null;
  }

  /**
   * Get SSO provider by tenant and provider name
   */
  async getProviderByName(tenantId: number, provider: string) {
    const result = await db.select().from(ssoProviders).where(
      and(
        eq(ssoProviders.tenantId, tenantId),
        eq(ssoProviders.provider, provider),
        eq(ssoProviders.active, true)
      )
    );
    return result[0] || null;
  }

  /**
   * Create a new SSO provider
   */
  async createProvider(data: {
    tenantId: number;
    name: string;
    provider: string;
    clientId: string;
    clientSecret: string;
    configJson?: string;
  }) {
    const result = await db.insert(ssoProviders).values({
      ...data,
      configJson: data.configJson || '{}',
    }).returning();
    
    return result[0];
  }

  /**
   * Update an SSO provider
   */
  async updateProvider(id: number, data: Partial<{
    name: string;
    clientId: string;
    clientSecret: string;
    configJson: string;
    active: boolean;
  }>) {
    const result = await db.update(ssoProviders)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(ssoProviders.id, id))
      .returning();
    
    return result[0] || null;
  }

  /**
   * Delete an SSO provider
   */
  async deleteProvider(id: number) {
    const result = await db.delete(ssoProviders)
      .where(eq(ssoProviders.id, id))
      .returning();
    
    return result[0] || null;
  }

  /**
   * Find user by external ID and provider
   */
  async findUserByExternalId(externalId: string, provider: string, tenantId: number) {
    const result = await db.select().from(users).where(
      and(
        eq(users.externalId, externalId),
        eq(users.externalProvider, provider),
        eq(users.tenantId, tenantId)
      )
    );
    
    return result[0] || null;
  }

  /**
   * Handle SSO authentication
   */
  async handleSSOAuth(
    tenantId: number,
    provider: string,
    externalId: string,
    email: string,
    name: string,
    profileData: Record<string, any> = {}
  ) {
    // Check if user already exists
    let user = await this.findUserByExternalId(externalId, provider, tenantId);
    
    if (!user) {
      // Check if user exists with the same email but different provider
      const existingUser = await userService.getUserByEmail(email, tenantId);
      
      if (existingUser && existingUser.tenantId === tenantId) {
        // Link external account to existing user
        const updatedUser = await userService.updateUser(existingUser.id, {
          externalId,
          externalProvider: provider,
        });
        
        if (updatedUser) {
          user = updatedUser;
        } else {
          throw new Error('Failed to update existing user');
        }
      } else {
        // Create new user
        const newUser = await userService.createUser({
          name,
          email,
          tenantId,
          externalId,
          externalProvider: provider,
          // No password for SSO users
        });
        
        if (!newUser) {
          throw new Error('Failed to create new user');
        }
        
        user = newUser;
        
        // Assign default roles based on tenant settings
        const tenantSettings = await tenantService.getTenantSettings(tenantId);
        if (tenantSettings && tenantSettings.defaultRoleId) {
          await userService.assignRoleToUser(user.id, tenantSettings.defaultRoleId);
        }
      }
    }
    
    if (!user) {
      throw new Error('Failed to create or find user');
    }
    
    // Generate JWT token
    const token = await generateToken(user.id, user.email);
    
    return { user, token };
  }

  /**
   * Get provider configuration
   */
  async getProviderConfig(providerId: number) {
    const provider = await this.getProviderById(providerId);
    if (!provider) return null;
    
    try {
      const config = JSON.parse(provider.configJson || '{}');
      return {
        ...provider,
        config,
      };
    } catch (error) {
      return provider;
    }
  }

  /**
   * Generate OAuth authorization URL
   */
  async generateAuthorizationUrl(
    tenantId: number, 
    providerId: number, 
    redirectUrl: string
  ) {
    const provider = await this.getProviderById(providerId);
    if (!provider || provider.tenantId !== tenantId) {
      throw new Error('Provider not found or does not belong to tenant');
    }
    
    // Parse provider config
    const configJson = provider.configJson || '{}';
    const config = JSON.parse(configJson);
    
    // Get authorization endpoint
    const authorizationEndpoint = config.authorizationEndpoint;
    if (!authorizationEndpoint) {
      throw new Error('Authorization endpoint not configured for provider');
    }
    
    // Generate state parameter for CSRF protection
    const state = generateOAuthState();
    
    // Store state in database
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 10); // State expires in 10 minutes
    
    await db.insert(oauthStates).values({
      state,
      tenantId,
      providerId,
      redirectUrl,
      expiresAt,
    });
    
    // Generate authorization URL
    const scope = config.scope || 'openid profile email';
    const responseType = config.responseType || 'code';
    const additionalParams = config.additionalParams || {};
    
    const appRedirectUri = config.redirectUri;
    
    return generateAuthorizationUrl(
      authorizationEndpoint,
      provider.clientId,
      appRedirectUri,
      scope,
      state,
      responseType,
      additionalParams
    );
  }

  /**
   * Handle OAuth callback
   */
  async handleOAuthCallback(
    code: string,
    state: string
  ) {
    // Validate state parameter
    const stateRecord = await this.getAndValidateState(state);
    if (!stateRecord) {
      throw new Error('Invalid or expired state parameter');
    }
    
    const { tenantId, providerId, redirectUrl } = stateRecord;
    
    // Get provider
    const provider = await this.getProviderById(providerId);
    if (!provider) {
      throw new Error('Provider not found');
    }
    
    // Parse provider config
    const configJson = provider.configJson || '{}';
    const config = JSON.parse(configJson);
    
    // Get token endpoint
    const tokenEndpoint = config.tokenEndpoint;
    if (!tokenEndpoint) {
      throw new Error('Token endpoint not configured for provider');
    }
    
    // Exchange code for token
    const appRedirectUri = config.redirectUri;
    const tokenResponse = await exchangeCodeForToken(
      tokenEndpoint,
      provider.clientId,
      provider.clientSecret,
      code,
      appRedirectUri
    );
    
    // Get user info endpoint
    const userInfoEndpoint = config.userInfoEndpoint;
    if (!userInfoEndpoint) {
      throw new Error('User info endpoint not configured for provider');
    }
    
    // Fetch user profile
    const userProfile = await fetchUserProfile(
      userInfoEndpoint,
      tokenResponse.access_token
    );
    
    // Extract user information
    const attributeMappings = config.attributeMappings || {};
    const userInfo = extractUserInfo(
      userProfile,
      provider.provider,
      attributeMappings
    );
    
    // Handle SSO authentication
    const authResult = await this.handleSSOAuth(
      tenantId,
      provider.provider,
      userInfo.externalId,
      userInfo.email,
      userInfo.name,
      userInfo.profileData
    );
    
    // Clean up used state
    await this.deleteState(state);
    
    return {
      ...authResult,
      redirectUrl,
    };
  }

  /**
   * Get and validate OAuth state
   */
  async getAndValidateState(state: string) {
    // Delete expired states
    await db.delete(oauthStates)
      .where(lt(oauthStates.expiresAt, new Date()));
    
    // Find valid state
    const result = await db.select().from(oauthStates)
      .where(eq(oauthStates.state, state));
    
    return result[0] || null;
  }

  /**
   * Delete OAuth state
   */
  async deleteState(state: string) {
    await db.delete(oauthStates)
      .where(eq(oauthStates.state, state));
  }
} 