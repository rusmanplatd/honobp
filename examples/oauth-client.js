/**
 * OAuth 2.0 / OIDC Example Client
 * 
 * This is a simple example of how to implement an OAuth 2.0 / OIDC client
 * that interacts with the API's SSO endpoints.
 */

// Configuration
const API_BASE_URL = 'http://localhost:3000/api';
const PROVIDER_ID = 1; // Replace with your provider ID
const REDIRECT_URI = 'http://localhost:8080/callback';

/**
 * Initiates the OAuth 2.0 / OIDC authorization flow
 */
async function initiateOAuthFlow() {
  try {
    const response = await fetch(`${API_BASE_URL}/sso/oauth/init`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        providerId: PROVIDER_ID,
        redirectUrl: REDIRECT_URI,
      }),
    });

    const data = await response.json();
    
    if (!data.success || !data.data.authUrl) {
      console.error('Failed to initialize OAuth flow:', data);
      return;
    }
    
    // Redirect the user to the authorization URL
    window.location.href = data.data.authUrl;
  } catch (error) {
    console.error('Error initiating OAuth flow:', error);
  }
}

/**
 * Handles the OAuth 2.0 / OIDC callback
 * @param {string} code - The authorization code from the callback URL
 * @param {string} state - The state parameter from the callback URL
 */
async function handleOAuthCallback(code, state) {
  try {
    const response = await fetch(`${API_BASE_URL}/sso/oauth/callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code, state }),
    });

    const data = await response.json();
    
    if (!data.success) {
      console.error('OAuth callback failed:', data);
      return;
    }
    
    // Store the authentication token
    localStorage.setItem('authToken', data.data.token);
    
    // Get user information
    const user = data.data.user;
    console.log('Authenticated user:', user);
    
    // Redirect to the specified URL or a default page
    window.location.href = data.data.redirectUrl || '/dashboard';
  } catch (error) {
    console.error('Error handling OAuth callback:', error);
  }
}

/**
 * Parses the current URL for OAuth callback parameters
 */
function parseCallbackUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  const code = urlParams.get('code');
  const state = urlParams.get('state');
  
  if (code && state) {
    handleOAuthCallback(code, state);
  }
}

/**
 * Logs the user out
 * @param {number} providerId - The ID of the SSO provider
 */
async function logout(providerId) {
  try {
    // Get the authentication token
    const token = localStorage.getItem('authToken');
    
    if (!token) {
      console.error('No authentication token found');
      return;
    }
    
    // Call the logout endpoint
    const response = await fetch(`${API_BASE_URL}/sso/logout/${providerId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    const data = await response.json();
    
    if (!data.success) {
      console.error('Logout failed:', data);
      return;
    }
    
    // Clear the authentication token
    localStorage.removeItem('authToken');
    
    // Redirect to the logout URL if provided
    if (data.data.logoutUrl) {
      window.location.href = data.data.logoutUrl;
    } else {
      // Otherwise redirect to the login page
      window.location.href = '/login';
    }
  } catch (error) {
    console.error('Error logging out:', error);
  }
}

// Example usage in a web application:
document.addEventListener('DOMContentLoaded', () => {
  // Check if we're on the callback page
  if (window.location.pathname === '/callback') {
    parseCallbackUrl();
  }
  
  // Add event listeners for login/logout buttons
  const loginButton = document.getElementById('login-button');
  if (loginButton) {
    loginButton.addEventListener('click', initiateOAuthFlow);
  }
  
  const logoutButton = document.getElementById('logout-button');
  if (logoutButton) {
    logoutButton.addEventListener('click', () => logout(PROVIDER_ID));
  }
});

// For Node.js environments (if not running in browser)
if (typeof window === 'undefined') {
  module.exports = {
    initiateOAuthFlow,
    handleOAuthCallback,
    logout,
  };
} 