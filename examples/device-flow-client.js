/**
 * Device Flow Example Client
 * 
 * This example demonstrates how to use the OAuth 2.0 Device Flow with honobp.
 * The Device Flow is useful for devices with limited input capabilities or without
 * a browser, such as IoT devices, CLI applications, or smart TVs.
 * 
 * Usage:
 * 1. Run this script
 * 2. Follow the instructions to visit the verification URL and enter the user code
 * 3. The script will poll for authentication status and display the result
 */

const BASE_URL = 'http://localhost:3000/api';
const TENANT_ID = 1; // Replace with your tenant ID
const PROVIDER_ID = 1; // Replace with your provider ID

// Utility function to make API requests
async function apiRequest(endpoint, method = 'GET', body = null) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Tenant-ID': TENANT_ID
  };

  const options = {
    method,
    headers
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, options);
  return await response.json();
}

// Initialize device flow
async function initializeDeviceFlow() {
  console.log('Initializing device flow...');
  
  const response = await apiRequest('/sso/device/init', 'POST', {
    providerId: PROVIDER_ID,
    scope: 'openid profile email'
  });
  
  if (!response.success) {
    console.error('Failed to initialize device flow:', response.message);
    process.exit(1);
  }
  
  return response.data;
}

// Poll for device flow status
async function pollDeviceFlowStatus(userCode, interval = 5000) {
  console.log('Polling for authentication status...');
  
  let isAuthenticated = false;
  let slowDown = false;
  let result = null;
  
  while (!isAuthenticated) {
    // Wait for the polling interval
    await new Promise(resolve => setTimeout(resolve, slowDown ? interval * 2 : interval));
    
    const response = await apiRequest('/sso/device/check', 'POST', {
      userCode
    });
    
    if (!response.success) {
      console.error('Error checking device flow status:', response.message);
      process.exit(1);
    }
    
    if (response.data.status === 'authorized') {
      isAuthenticated = true;
      result = response.data;
    } else if (response.data.slowDown) {
      slowDown = true;
      console.log('Slowing down polling rate...');
    } else {
      process.stdout.write('.');
    }
  }
  
  return result;
}

// Main function
async function main() {
  try {
    // Initialize device flow
    const deviceFlow = await initializeDeviceFlow();
    
    console.log('\n========== Device Flow Authentication ==========');
    console.log(`\nPlease visit: ${deviceFlow.verificationUri}`);
    console.log(`And enter code: ${deviceFlow.userCode}`);
    
    if (deviceFlow.verificationUriComplete) {
      console.log(`\nOr visit this URL directly: ${deviceFlow.verificationUriComplete}`);
    }
    
    console.log('\nWaiting for authentication...');
    
    // Poll for authentication status
    const result = await pollDeviceFlowStatus(deviceFlow.userCode, deviceFlow.interval * 1000);
    
    console.log('\n\nAuthentication successful!');
    console.log('User:', result.user.name, `(${result.user.email})`);
    console.log('Token:', result.token.substring(0, 20) + '...');
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run the example
main(); 