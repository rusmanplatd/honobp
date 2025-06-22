import { db } from '../db';
import { ssoProviders, users, oauthStates } from '../db/schema';
import { eq, and, lt, sql } from 'drizzle-orm';
import { generateToken } from '../utils/jwt';
import { TenantService } from './tenant.service';
import { UserService } from './user.service';
import { 
  generateOAuthState, 
  generateAuthorizationUrl, 
  exchangeCodeForToken, 
  fetchUserProfile, 
  extractUserInfo,
  discoverOIDCEndpoints,
  generatePKCE,
  validateIdToken
} from '../utils/oauth';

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
    isOidc?: boolean;
    issuerUrl?: string;
  }) {
    // If this is an OIDC provider and an issuer URL is provided, discover endpoints
    if (data.isOidc && data.issuerUrl) {
      try {
        const discoveryData = await discoverOIDCEndpoints(data.issuerUrl);
        
        // Insert with discovered endpoints
        const result = await db.insert(ssoProviders).values({
          ...data,
          configJson: data.configJson || '{}',
          isOidc: true,
          discoveryUrl: `${data.issuerUrl}/.well-known/openid-configuration`,
          authorizationEndpoint: discoveryData.authorization_endpoint,
          tokenEndpoint: discoveryData.token_endpoint,
          userInfoEndpoint: discoveryData.userinfo_endpoint,
          jwksUri: discoveryData.jwks_uri,
          endSessionEndpoint: discoveryData.end_session_endpoint,
        }).returning();
        
        return result[0];
      } catch (error) {
        console.error('Failed to discover OIDC endpoints:', error);
        // Fall back to manual configuration
      }
    }
    
    // Standard insert without discovery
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
    isOidc: boolean;
    issuerUrl: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    userInfoEndpoint: string;
    jwksUri: string;
    endSessionEndpoint: string;
  }>) {
    // If this is being updated to an OIDC provider and an issuer URL is provided, discover endpoints
    if (data.isOidc && data.issuerUrl) {
      try {
        const discoveryData = await discoverOIDCEndpoints(data.issuerUrl);
        
        // Update with discovered endpoints
        const result = await db.update(ssoProviders)
          .set({
            ...data,
            discoveryUrl: `${data.issuerUrl}/.well-known/openid-configuration`,
            authorizationEndpoint: discoveryData.authorization_endpoint,
            tokenEndpoint: discoveryData.token_endpoint,
            userInfoEndpoint: discoveryData.userinfo_endpoint,
            jwksUri: discoveryData.jwks_uri,
            endSessionEndpoint: discoveryData.end_session_endpoint,
            updatedAt: new Date(),
          })
          .where(eq(ssoProviders.id, id))
          .returning();
        
        return result[0] || null;
      } catch (error) {
        console.error('Failed to discover OIDC endpoints:', error);
        // Fall back to manual update
      }
    }
    
    // Standard update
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
        eq(users.externalProvider, provider)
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
      const existingUser = await userService.getUserByEmail(email);
      
      if (existingUser) {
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
          externalId,
          externalProvider: provider,
          // No password for SSO users
          emailVerified: true, // Email is verified by the IdP
        });
        
        if (!newUser) {
          throw new Error('Failed to create new user');
        }
        
        user = newUser;
        
        // Add user to tenant
        if (user) {
          await userService.addUserToTenant(user.id, tenantId);
        
          // Assign default roles based on tenant settings
          const tenantSettings = await tenantService.getTenantSettings(tenantId);
          if (tenantSettings && tenantSettings.defaultRoleId) {
            await userService.assignRoleToUser(user.id, tenantSettings.defaultRoleId);
          }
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
    
    // Get authorization endpoint - prefer direct field over config
    const authorizationEndpoint = provider.authorizationEndpoint || config.authorizationEndpoint;
    if (!authorizationEndpoint) {
      throw new Error('Authorization endpoint not configured for provider');
    }
    
    // Generate state parameter for CSRF protection
    const state = generateOAuthState();
    
    // Generate PKCE code verifier and challenge if OIDC
    let codeVerifier = null;
    let additionalParams: Record<string, string> = config.additionalParams || {};
    
    // For OIDC, add nonce and PKCE
    if (provider.isOidc) {
      // Generate nonce for OIDC
      const nonce = generateOAuthState();
      additionalParams.nonce = nonce;
      
      // Generate PKCE for OIDC
      const pkce = await generatePKCE();
      codeVerifier = pkce.codeVerifier;
      additionalParams.code_challenge = pkce.codeChallenge;
      additionalParams.code_challenge_method = 'S256';
    }
    
    // Store state in database
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 10); // State expires in 10 minutes
    
    await db.insert(oauthStates).values({
      state,
      tenantId,
      providerId,
      redirectUrl,
      codeVerifier,
      nonce: additionalParams.nonce,
      expiresAt,
    });
    
    // Generate authorization URL
    const scope = config.scope || (provider.isOidc ? 'openid profile email' : 'profile email');
    const responseType = config.responseType || 'code';
    
    // Use configured redirect URI or fallback
    const appRedirectUri = config.redirectUri || redirectUrl;
    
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
    
    const { tenantId, providerId, redirectUrl, codeVerifier, nonce } = stateRecord;
    
    // Get provider
    const provider = await this.getProviderById(providerId);
    if (!provider) {
      throw new Error('Provider not found');
    }
    
    // Parse provider config
    const configJson = provider.configJson || '{}';
    const config = JSON.parse(configJson);
    
    // Get token endpoint - prefer direct field over config
    const tokenEndpoint = provider.tokenEndpoint || config.tokenEndpoint;
    if (!tokenEndpoint) {
      throw new Error('Token endpoint not configured for provider');
    }
    
    // Prepare additional parameters for token exchange
    const additionalParams: Record<string, string> = {};
    if (codeVerifier) {
      additionalParams.code_verifier = codeVerifier;
    }
    
    // Exchange code for token
    const appRedirectUri = config.redirectUri || redirectUrl;
    const tokenResponse = await exchangeCodeForToken(
      tokenEndpoint,
      provider.clientId,
      provider.clientSecret,
      code,
      appRedirectUri,
      additionalParams
    );
    
    // For OIDC, validate the ID token
    if (provider.isOidc && tokenResponse.id_token) {
      try {
        const jwksUri = provider.jwksUri || config.jwksUri;
        const issuer = provider.issuerUrl || config.issuer;
        
        if (!jwksUri || !issuer) {
          console.warn('Missing JWKS URI or issuer for OIDC token validation');
        } else {
          // Validate the ID token
          const idTokenPayload = await validateIdToken(
            tokenResponse.id_token,
            jwksUri,
            provider.clientId,
            issuer
          );
          
          // Verify nonce if provided
          if (nonce && idTokenPayload.nonce !== nonce) {
            throw new Error('Invalid nonce in ID token');
          }
          
          // Extract user info from ID token
          const userInfo = extractUserInfo(
            idTokenPayload,
            provider.provider,
            config.attributeMappings || {}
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
      } catch (error) {
        console.error('Error validating ID token:', error);
        // Fall back to userinfo endpoint
      }
    }
    
    // Get user info endpoint - prefer direct field over config
    const userInfoEndpoint = provider.userInfoEndpoint || config.userInfoEndpoint;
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
    const now = new Date();
    const result = await db.select().from(oauthStates).where(
      and(
        eq(oauthStates.state, state),
        sql`${oauthStates.expiresAt} > ${now}`
      )
    );
    
    return result[0] || null;
  }

  /**
   * Delete OAuth state
   */
  async deleteState(state: string) {
    await db.delete(oauthStates).where(eq(oauthStates.state, state));
  }
  
  /**
   * Discover and update provider endpoints from OIDC discovery URL
   */
  async discoverAndUpdateProviderEndpoints(providerId: number) {
    const provider = await this.getProviderById(providerId);
    if (!provider || !provider.isOidc || !provider.issuerUrl) {
      throw new Error('Provider is not an OIDC provider or missing issuer URL');
    }
    
    try {
      const discoveryData = await discoverOIDCEndpoints(provider.issuerUrl);
      
      // Update provider with discovered endpoints
      await this.updateProvider(providerId, {
        authorizationEndpoint: discoveryData.authorization_endpoint,
        tokenEndpoint: discoveryData.token_endpoint,
        userInfoEndpoint: discoveryData.userinfo_endpoint,
        jwksUri: discoveryData.jwks_uri,
        endSessionEndpoint: discoveryData.end_session_endpoint,
      });
      
      return true;
    } catch (error) {
      console.error('Failed to discover OIDC endpoints:', error);
      throw new Error(`Failed to discover OIDC endpoints: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  
  /**
   * Handle OIDC logout
   */
  async handleLogout(userId: number, providerId: number) {
    const provider = await this.getProviderById(providerId);
    if (!provider || !provider.isOidc) {
      // For non-OIDC providers, just return null
      return null;
    }
    
    // Get the end session endpoint
    const endSessionEndpoint = provider.endSessionEndpoint;
    if (!endSessionEndpoint) {
      return null;
    }
    
    // Create logout URL
    const logoutUrl = new URL(endSessionEndpoint);
    
    // Parse provider config
    const configJson = provider.configJson || '{}';
    const config = JSON.parse(configJson);
    
    // Add post_logout_redirect_uri if configured
    if (config.postLogoutRedirectUri) {
      logoutUrl.searchParams.append('post_logout_redirect_uri', config.postLogoutRedirectUri);
    }
    
    return logoutUrl.toString();
  }
} 