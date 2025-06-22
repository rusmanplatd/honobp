/**
 * Cache Client Example
 * 
 * This example demonstrates how to use the cache API to store, retrieve, and manage cached data.
 * 
 * Usage:
 * bun examples/cache-client.js
 */

// Configuration
const API_URL = 'http://localhost:3000/api/cache';
const METRICS_URL = 'http://localhost:3000/api/metrics';
const AUTH_TOKEN = 'YOUR_AUTH_TOKEN'; // Replace with a valid token

// Helper function for making API requests
async function apiRequest(endpoint, method = 'GET', body = null, baseUrl = API_URL) {
  const url = `${baseUrl}${endpoint}`;
  const headers = {
    'Authorization': `Bearer ${AUTH_TOKEN}`,
    'Content-Type': 'application/json',
  };

  const options = {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  };

  try {
    const response = await fetch(url, options);
    
    // Handle different response types
    const contentType = response.headers.get('content-type');
    let data;
    
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }
    
    if (!response.ok) {
      throw new Error(`API error: ${typeof data === 'object' ? data.message : response.statusText}`);
    }
    
    return data;
  } catch (error) {
    console.error(`Error making request to ${url}:`, error.message);
    throw error;
  }
}

// Example functions
async function setItem(key, value, ttl = 300, tags = []) {
  console.log(`Setting cache item: ${key}`);
  const result = await apiRequest('/', 'POST', { key, value, ttl, tags });
  console.log('Result:', result);
  return result;
}

async function getItem(key) {
  console.log(`Getting cache item: ${key}`);
  const result = await apiRequest(`/${key}`);
  console.log('Result:', result);
  return result;
}

async function deleteItem(key) {
  console.log(`Deleting cache item: ${key}`);
  const result = await apiRequest(`/${key}`, 'DELETE');
  console.log('Result:', result);
  return result;
}

async function listKeys(pattern = '*') {
  console.log(`Listing cache keys with pattern: ${pattern}`);
  const result = await apiRequest(`/keys?pattern=${encodeURIComponent(pattern)}`);
  console.log('Result:', result);
  return result;
}

async function getStats() {
  console.log('Getting cache statistics');
  const result = await apiRequest('/stats');
  console.log('Result:', result);
  return result;
}

async function getCacheMetrics() {
  console.log('Getting cache metrics');
  const result = await apiRequest('/cache', 'GET', null, METRICS_URL);
  console.log('Result:', result);
  return result;
}

async function invalidateByTag(tag) {
  console.log(`Invalidating cache by tag: ${tag}`);
  const result = await apiRequest(`/tag/${tag}`, 'DELETE');
  console.log('Result:', result);
  return result;
}

async function flushCache() {
  console.log('Flushing cache');
  const result = await apiRequest('/', 'DELETE');
  console.log('Result:', result);
  return result;
}

async function viewCacheDashboard() {
  console.log('Opening cache dashboard in browser');
  console.log(`Dashboard URL: ${API_URL}/dashboard`);
  // On platforms that support it, open the browser
  try {
    const { exec } = require('child_process');
    const cmd = process.platform === 'win32' ? 'start' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    exec(`${cmd} ${API_URL}/dashboard`);
  } catch (error) {
    console.log('Could not open browser automatically. Please open the URL manually.');
  }
}

// Run the example
async function runExample() {
  try {
    console.log('=== Cache Client Example ===\n');
    
    // Set some cache items
    await setItem('user:123', { id: 123, name: 'John Doe', email: 'john@example.com' }, 300, ['users', 'active']);
    await setItem('user:456', { id: 456, name: 'Jane Smith', email: 'jane@example.com' }, 300, ['users', 'active']);
    await setItem('product:789', { id: 789, name: 'Awesome Product', price: 99.99 }, 600, ['products']);
    
    // Get the items
    await getItem('user:123');
    await getItem('product:789');
    
    // List keys
    await listKeys('user:*');
    
    // Get stats
    await getStats();
    
    // Get metrics
    await getCacheMetrics();
    
    // Invalidate by tag
    await invalidateByTag('users');
    
    // Verify invalidation
    try {
      await getItem('user:123'); // Should be gone
    } catch (error) {
      console.log('Expected error: Item was invalidated');
    }
    
    // Product should still be there
    await getItem('product:789');
    
    // Delete specific item
    await deleteItem('product:789');
    
    // Flush everything
    await flushCache();
    
    // View dashboard
    await viewCacheDashboard();
    
    console.log('\n=== Example completed ===');
  } catch (error) {
    console.error('Example failed:', error);
  }
}

// Run the example
runExample(); 