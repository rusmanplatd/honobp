/**
 * Session Management Client Example
 * 
 * Demonstrates the advanced session management features including:
 * - Session analytics and monitoring
 * - Active session management
 * - Security threat detection
 * - Token refresh and rotation
 * - Device fingerprinting
 */

const API_BASE = 'http://localhost:3000';

class SessionManagementClient {
  constructor(accessToken = null) {
    this.accessToken = accessToken;
    this.refreshToken = null;
    this.deviceFingerprint = this.generateDeviceFingerprint();
  }

  /**
   * Generate a simple device fingerprint
   */
  generateDeviceFingerprint() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('Device fingerprint', 2, 2);
    
    const fingerprint = {
      userAgent: navigator.userAgent,
      language: navigator.language,
      platform: navigator.platform,
      screenResolution: `${screen.width}x${screen.height}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      canvas: canvas.toDataURL(),
      webgl: this.getWebGLFingerprint()
    };
    
    return btoa(JSON.stringify(fingerprint));
  }

  /**
   * Get WebGL fingerprint
   */
  getWebGLFingerprint() {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return 'no-webgl';
      
      return gl.getParameter(gl.RENDERER) + '|' + gl.getParameter(gl.VENDOR);
    } catch (e) {
      return 'webgl-error';
    }
  }

  /**
   * Set authentication tokens
   */
  setTokens(accessToken, refreshToken) {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }

  /**
   * Make authenticated API request
   */
  async request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'X-Device-Fingerprint': this.deviceFingerprint,
      ...options.headers
    };

    if (this.accessToken) {
      headers.Authorization = `Bearer ${this.accessToken}`;
    }

    const response = await fetch(url, {
      ...options,
      headers
    });

    // Handle token refresh on 401
    if (response.status === 401 && this.refreshToken && !options.skipRefresh) {
      const refreshed = await this.refreshTokens();
      if (refreshed) {
        // Retry original request with new token
        return this.request(endpoint, { ...options, skipRefresh: true });
      }
    }

    return response;
  }

  /**
   * Login and create session
   */
  async login(email, password) {
    try {
      const response = await this.request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          rememberDevice: true
        })
      });

      const result = await response.json();
      
      if (result.success) {
        this.setTokens(result.accessToken, result.refreshToken);
        console.log('✅ Login successful');
        console.log('📊 User:', result.user);
        
        if (result.requireMFA) {
          console.log('🔐 MFA required:', result.mfaMethods);
          return { requireMFA: true, methods: result.mfaMethods, sessionToken: result.mfaToken };
        }
        
        return { success: true, user: result.user };
      } else {
        console.error('❌ Login failed:', result.message);
        return { success: false, error: result.message };
      }
    } catch (error) {
      console.error('❌ Login error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Refresh session tokens
   */
  async refreshTokens() {
    try {
      if (!this.refreshToken) {
        console.error('❌ No refresh token available');
        return false;
      }

      const response = await this.request('/auth/sessions/refresh', {
        method: 'POST',
        body: JSON.stringify({
          refreshToken: this.refreshToken
        }),
        skipRefresh: true
      });

      const result = await response.json();
      
      if (result.success && result.data) {
        this.setTokens(result.data.accessToken, result.data.refreshToken);
        console.log('🔄 Tokens refreshed successfully');
        return true;
      } else {
        console.error('❌ Token refresh failed:', result.message);
        this.accessToken = null;
        this.refreshToken = null;
        return false;
      }
    } catch (error) {
      console.error('❌ Token refresh error:', error);
      return false;
    }
  }

  /**
   * Get user session analytics
   */
  async getSessionAnalytics() {
    try {
      const response = await this.request('/auth/sessions/analytics');
      const result = await response.json();
      
      if (result.success) {
        console.log('📈 Session Analytics:');
        console.log(`  📱 Total Sessions: ${result.data.totalSessions}`);
        console.log(`  ⏱️  Average Duration: ${Math.round(result.data.averageDuration / 1000 / 60)} minutes`);
        console.log(`  🔒 MFA Verified: ${result.data.mfaVerifiedSessions}`);
        console.log(`  ⚠️  Suspicious: ${result.data.suspiciousSessions}`);
        console.log('  🖥️  Devices:', result.data.sessionsByDevice);
        console.log('  🛡️  Trust Levels:', result.data.sessionsByTrustLevel);
        
        return result.data;
      } else {
        console.error('❌ Failed to get session analytics:', result.message);
        return null;
      }
    } catch (error) {
      console.error('❌ Session analytics error:', error);
      return null;
    }
  }

  /**
   * Get global session analytics (admin only)
   */
  async getGlobalSessionAnalytics() {
    try {
      const response = await this.request('/auth/sessions/analytics/global');
      const result = await response.json();
      
      if (result.success) {
        console.log('🌍 Global Session Analytics:');
        console.log(`  👥 Active Sessions: ${result.data.totalActiveSessions}`);
        console.log(`  👤 Unique Users: ${result.data.uniqueUsers}`);
        console.log(`  📱 Unique Devices: ${result.data.uniqueDevices}`);
        console.log(`  ⏱️  Avg Duration: ${Math.round(result.data.averageSessionDuration / 1000 / 60)} minutes`);
        console.log(`  🚨 High Risk: ${result.data.highRiskSessionsCount}`);
        console.log(`  ⚠️  Suspicious: ${result.data.suspiciousSessionsCount}`);
        console.log('  🛡️  Trust Distribution:', result.data.sessionsByTrustLevel);
        console.log('  💻 Platform Distribution:', result.data.sessionsByPlatform);
        
        return result.data;
      } else {
        console.error('❌ Failed to get global analytics:', result.message);
        return null;
      }
    } catch (error) {
      console.error('❌ Global analytics error:', error);
      return null;
    }
  }

  /**
   * Get active sessions
   */
  async getActiveSessions() {
    try {
      const response = await this.request('/auth/sessions/active');
      const result = await response.json();
      
      if (result.success) {
        console.log('💻 Active Sessions:');
        result.data.sessions.forEach((session, index) => {
          console.log(`  Session ${index + 1}:`);
          console.log(`    🆔 ID: ${session.sessionId}`);
          console.log(`    💻 Platform: ${session.deviceInfo.platform || 'Unknown'}`);
          console.log(`    🌐 Browser: ${session.deviceInfo.browser || 'Unknown'}`);
          console.log(`    📱 Mobile: ${session.deviceInfo.isMobile ? 'Yes' : 'No'}`);
          console.log(`    🌍 Location: ${session.deviceInfo.location?.city || 'Unknown'}, ${session.deviceInfo.location?.country || 'Unknown'}`);
          console.log(`    🛡️  Trust: ${session.securityContext.trustLevel} (Risk: ${session.securityContext.riskScore})`);
          console.log(`    🔐 MFA: ${session.securityContext.mfaVerified ? 'Verified' : 'Not verified'}`);
          console.log(`    📅 Created: ${new Date(session.createdAt).toLocaleString()}`);
          console.log(`    ⏰ Last Activity: ${new Date(session.lastActivity).toLocaleString()}`);
          console.log('');
        });
        
        return result.data.sessions;
      } else {
        console.error('❌ Failed to get active sessions:', result.message);
        return null;
      }
    } catch (error) {
      console.error('❌ Active sessions error:', error);
      return null;
    }
  }

  /**
   * Terminate a specific session
   */
  async terminateSession(sessionId) {
    try {
      const response = await this.request(`/auth/sessions/${sessionId}`, {
        method: 'DELETE'
      });
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ Session ${sessionId} terminated successfully`);
        return true;
      } else {
        console.error('❌ Failed to terminate session:', result.message);
        return false;
      }
    } catch (error) {
      console.error('❌ Session termination error:', error);
      return false;
    }
  }

  /**
   * Terminate all other sessions
   */
  async terminateAllOtherSessions() {
    try {
      const response = await this.request('/auth/sessions/terminate-others', {
        method: 'DELETE'
      });
      
      const result = await response.json();
      
      if (result.success) {
        console.log(`✅ ${result.data.terminatedCount} sessions terminated successfully`);
        return result.data.terminatedCount;
      } else {
        console.error('❌ Failed to terminate sessions:', result.message);
        return 0;
      }
    } catch (error) {
      console.error('❌ Session termination error:', error);
      return 0;
    }
  }

  /**
   * Detect suspicious activity
   */
  async detectSuspiciousActivity() {
    try {
      const response = await this.request('/auth/sessions/security/suspicious-activity');
      const result = await response.json();
      
      if (result.success) {
        if (result.data.alerts.length === 0) {
          console.log('✅ No suspicious activity detected');
        } else {
          console.log('⚠️  Suspicious Activity Detected:');
          result.data.alerts.forEach((alert, index) => {
            console.log(`  Alert ${index + 1}:`);
            console.log(`    🚨 Type: ${alert.type}`);
            console.log(`    ⚡ Severity: ${alert.severity}`);
            console.log(`    📝 Description: ${alert.description}`);
            console.log(`    📊 Data:`, alert.data);
            console.log('');
          });
        }
        
        return result.data.alerts;
      } else {
        console.error('❌ Failed to detect suspicious activity:', result.message);
        return null;
      }
    } catch (error) {
      console.error('❌ Suspicious activity detection error:', error);
      return null;
    }
  }

  /**
   * Monitor session health
   */
  async monitorSessionHealth() {
    console.log('🔍 Starting session health monitoring...');
    
    // Get current session analytics
    await this.getSessionAnalytics();
    
    // Check for suspicious activity
    await this.detectSuspiciousActivity();
    
    // Get active sessions
    const sessions = await this.getActiveSessions();
    
    if (sessions) {
      // Analyze session patterns
      const highRiskSessions = sessions.filter(s => s.securityContext.riskScore > 70);
      const unverifiedMfaSessions = sessions.filter(s => !s.securityContext.mfaVerified);
      const suspiciousSessions = sessions.filter(s => s.securityContext.suspiciousActivity);
      
      if (highRiskSessions.length > 0) {
        console.log(`🚨 ${highRiskSessions.length} high-risk sessions detected`);
      }
      
      if (unverifiedMfaSessions.length > 0) {
        console.log(`🔐 ${unverifiedMfaSessions.length} sessions without MFA verification`);
      }
      
      if (suspiciousSessions.length > 0) {
        console.log(`⚠️  ${suspiciousSessions.length} suspicious sessions detected`);
      }
    }
  }

  /**
   * Demonstrate session management features
   */
  async demonstrateFeatures() {
    console.log('🚀 Session Management Demo Starting...\n');
    
    // 1. Session Analytics
    console.log('1️⃣  Getting Session Analytics...');
    await this.getSessionAnalytics();
    console.log('');
    
    // 2. Active Sessions
    console.log('2️⃣  Getting Active Sessions...');
    const sessions = await this.getActiveSessions();
    console.log('');
    
    // 3. Security Monitoring
    console.log('3️⃣  Checking for Suspicious Activity...');
    await this.detectSuspiciousActivity();
    console.log('');
    
    // 4. Token Refresh
    console.log('4️⃣  Testing Token Refresh...');
    const refreshed = await this.refreshTokens();
    if (refreshed) {
      console.log('✅ Token refresh successful');
    }
    console.log('');
    
    // 5. Global Analytics (if admin)
    console.log('5️⃣  Getting Global Analytics (admin only)...');
    await this.getGlobalSessionAnalytics();
    console.log('');
    
    // 6. Session Health Monitoring
    console.log('6️⃣  Running Session Health Check...');
    await this.monitorSessionHealth();
    console.log('');
    
    console.log('✅ Session Management Demo Complete!');
  }

  /**
   * Security best practices demonstration
   */
  async demonstrateSecurityFeatures() {
    console.log('🔒 Security Features Demo Starting...\n');
    
    // 1. Device Fingerprinting
    console.log('1️⃣  Device Fingerprinting:');
    console.log(`   📱 Fingerprint: ${this.deviceFingerprint.substring(0, 32)}...`);
    console.log('');
    
    // 2. Token Rotation
    console.log('2️⃣  Token Security:');
    console.log('   🔄 Automatic token rotation enabled');
    console.log('   ⏰ Access tokens expire in 15 minutes');
    console.log('   🔑 Refresh tokens expire in 7 days');
    console.log('');
    
    // 3. Session Limits
    console.log('3️⃣  Session Management:');
    console.log('   📊 Maximum 5 concurrent sessions per user');
    console.log('   🧹 Automatic cleanup of expired sessions');
    console.log('   🔒 Device-based session validation');
    console.log('');
    
    // 4. Risk Analysis
    console.log('4️⃣  Risk Analysis:');
    console.log('   🌍 Geographic anomaly detection');
    console.log('   ⏰ Time-based pattern analysis');
    console.log('   🆕 New device detection');
    console.log('   🚨 Suspicious activity flagging');
    console.log('');
    
    // 5. Real-time Monitoring
    console.log('5️⃣  Real-time Monitoring:');
    await this.detectSuspiciousActivity();
    console.log('');
    
    console.log('✅ Security Features Demo Complete!');
  }
}

// Example usage
async function runSessionManagementDemo() {
  const client = new SessionManagementClient();
  
  // Example login (replace with actual credentials)
  console.log('🔐 Attempting login...');
  const loginResult = await client.login('user@example.com', 'password123');
  
  if (loginResult.success) {
    // Run feature demonstrations
    await client.demonstrateFeatures();
    await client.demonstrateSecurityFeatures();
    
    // Example of terminating other sessions
    console.log('🧹 Cleaning up other sessions...');
    const terminatedCount = await client.terminateAllOtherSessions();
    console.log(`✅ Terminated ${terminatedCount} other sessions`);
    
  } else if (loginResult.requireMFA) {
    console.log('🔐 MFA verification required');
    console.log('Available methods:', loginResult.methods);
    // In a real app, you would prompt for MFA code here
  } else {
    console.log('❌ Login failed, cannot demonstrate session features');
  }
}

// Auto-run demo if in browser
if (typeof window !== 'undefined') {
  window.SessionManagementClient = SessionManagementClient;
  window.runSessionManagementDemo = runSessionManagementDemo;
  
  // Add demo button to page
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.createElement('button');
    button.textContent = 'Run Session Management Demo';
    button.onclick = runSessionManagementDemo;
    button.style.cssText = 'padding: 10px 20px; font-size: 16px; margin: 20px;';
    document.body.appendChild(button);
  });
}

// Export for Node.js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SessionManagementClient, runSessionManagementDemo };
} 