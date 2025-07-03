/**
 * Cache Client Example
 * 
 * This example demonstrates how to use the cache API to store, retrieve, and manage cached data.
 * 
 * Usage:
 * bun examples/cache-client.js
 */

// Configuration
const API_BASE = 'http://localhost:3000/api';
const METRICS_URL = 'http://localhost:3000/api/metrics';

// Example user credentials (you'll need to register first)
const credentials = {
  email: 'admin@example.com',
  password: 'Password123!'
};

let authToken = null;

// Login to get auth token
async function login() {
  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(credentials)
    });
    
    const data = await response.json();
    
    if (data.success) {
      authToken = data.accessToken;
      console.log('✅ Login successful');
      return true;
    } else {
      console.error('❌ Login failed:', data.message);
      return false;
    }
  } catch (error) {
    console.error('❌ Login error:', error.message);
    return false;
  }
}

// Helper function to make authenticated requests
async function apiRequest(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(authToken && { 'Authorization': `Bearer ${authToken}` }),
    ...options.headers
  };
  
  return fetch(url, {
    ...options,
    headers
  });
}

// Example functions
async function setItem(key, value, ttl = 300, tags = []) {
  console.log(`Setting cache item: ${key}`);
  const result = await apiRequest(`${API_BASE}/cache`, {
    method: 'POST',
    body: JSON.stringify({ key, value, ttl, tags })
  });
  const responseData = await result.json();
  console.log('Result:', responseData);
  return responseData;
}

async function getItem(key) {
  console.log(`Getting cache item: ${key}`);
  const result = await apiRequest(`${API_BASE}/cache/${key}`);
  const responseData = await result.json();
  console.log('Result:', responseData);
  return responseData;
}

async function deleteItem(key) {
  console.log(`Deleting cache item: ${key}`);
  const result = await apiRequest(`${API_BASE}/cache/${key}`, {
    method: 'DELETE'
  });
  const responseData = await result.json();
  console.log('Result:', responseData);
  return responseData;
}

async function listKeys(pattern = '*') {
  console.log(`Listing cache keys with pattern: ${pattern}`);
  const result = await apiRequest(`${API_BASE}/cache/keys?pattern=${encodeURIComponent(pattern)}`);
  const responseData = await result.json();
  console.log('Result:', responseData);
  return responseData;
}

async function getStats() {
  console.log('Getting cache statistics');
  const result = await apiRequest(`${API_BASE}/cache/stats`);
  const responseData = await result.json();
  console.log('Result:', responseData);
  return responseData;
}

async function getCacheMetrics() {
  console.log('Getting cache metrics');
  const result = await apiRequest('/cache', 'GET', null, METRICS_URL);
  console.log('Result:', result);
  return result;
}

async function invalidateByTag(tag) {
  console.log(`Invalidating cache by tag: ${tag}`);
  const result = await apiRequest(`${API_BASE}/cache/tag/${tag}`, {
    method: 'DELETE'
  });
  const responseData = await result.json();
  console.log('Result:', responseData);
  return responseData;
}

async function flushCache() {
  console.log('Flushing cache');
  const result = await apiRequest(`${API_BASE}/cache`, {
    method: 'DELETE'
  });
  const responseData = await result.json();
  console.log('Result:', responseData);
  return responseData;
}

async function viewCacheDashboard() {
  console.log('Opening cache dashboard in browser');
  console.log(`Dashboard URL: ${API_BASE}/dashboard`);
  // On platforms that support it, open the browser
  try {
    const { exec } = require('child_process');
    const cmd = process.platform === 'win32' ? 'start' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    exec(`${cmd} ${API_BASE}/dashboard`);
  } catch (error) {
    console.log('Could not open browser automatically. Please open the URL manually.');
  }
}

// Cache Operations
async function demonstrateCacheOperations() {
  console.log('\n📦 Cache Operations Demo');
  console.log('========================');
  
  // Set cache items
  console.log('\n1. Setting cache items...');
  const cacheItems = [
    { key: 'user:123', value: { id: 123, name: 'John Doe', email: 'john@example.com' }, ttl: 3600, tags: ['users', 'active'] },
    { key: 'user:456', value: { id: 456, name: 'Jane Smith', email: 'jane@example.com' }, ttl: 3600, tags: ['users', 'active'] },
    { key: 'config:app', value: { theme: 'dark', language: 'en' }, ttl: 7200, tags: ['config', 'system'] }
  ];
  
  for (const item of cacheItems) {
    const response = await apiRequest(`${API_BASE}/cache`, {
      method: 'POST',
      body: JSON.stringify(item)
    });
    
    const result = await response.json();
    console.log(`   ${result.success ? '✅' : '❌'} Set ${item.key}: ${result.message || result.success}`);
  }
  
  // Get cache items
  console.log('\n2. Getting cache items...');
  for (const item of cacheItems) {
    const response = await apiRequest(`${API_BASE}/cache/${item.key}`);
    const result = await response.json();
    
    if (result.success) {
      console.log(`   ✅ Get ${item.key}:`, result.data);
    } else {
      console.log(`   ❌ Get ${item.key}: ${result.message}`);
    }
  }
  
  // List cache keys
  console.log('\n3. Listing cache keys...');
  const response = await apiRequest(`${API_BASE}/cache/keys?pattern=user:*`);
  const result = await response.json();
  
  if (result.success) {
    console.log(`   ✅ Found ${result.data.length} user keys:`, result.data);
  } else {
    console.log(`   ❌ Failed to list keys: ${result.message}`);
  }
  
  // Get cache stats
  console.log('\n4. Getting cache statistics...');
  const statsResponse = await apiRequest(`${API_BASE}/cache/stats`);
  const statsResult = await statsResponse.json();
  
  if (statsResult.success) {
    console.log('   ✅ Cache stats:', statsResult.data);
  } else {
    console.log(`   ❌ Failed to get stats: ${statsResult.message}`);
  }
}

// Cache Warming Operations (NEW!)
async function demonstrateCacheWarming() {
  console.log('\n🔥 Cache Warming Demo (NEW!)');
  console.log('=============================');
  
  // Get current warming stats
  console.log('\n1. Getting current warming statistics...');
  let response = await apiRequest(`${API_BASE}/cache/warming/stats`);
  let result = await response.json();
  
  if (result.success) {
    console.log('   ✅ Current warming stats:', result.data);
  } else {
    console.log(`   ❌ Failed to get warming stats: ${result.message}`);
  }
  
  // Start cache warming
  console.log('\n2. Starting intelligent cache warming...');
  response = await apiRequest(`${API_BASE}/cache/warming/start`, {
    method: 'POST'
  });
  result = await response.json();
  
  if (result.success) {
    console.log('   ✅ Cache warming started:', result.message);
    console.log('   📊 Warming stats:', result.data);
  } else {
    console.log(`   ❌ Failed to start warming: ${result.message}`);
  }
  
  // Wait a moment and check stats again
  console.log('\n3. Checking warming progress...');
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  response = await apiRequest(`${API_BASE}/cache/warming/stats`);
  result = await response.json();
  
  if (result.success) {
    console.log('   ✅ Updated warming stats:', result.data);
    
    if (result.data.warmingHistory && result.data.warmingHistory.length > 0) {
      console.log('   📈 Recent warming activity:');
      result.data.warmingHistory.slice(-3).forEach(entry => {
        console.log(`      - ${entry.pattern}: ${entry.count} items in ${entry.duration}ms`);
      });
    }
  }
  
  // Manually trigger warming for a specific pattern
  console.log('\n4. Manually triggering warming for auth pattern...');
  response = await apiRequest(`${API_BASE}/cache/warming/trigger/auth:*`, {
    method: 'POST'
  });
  result = await response.json();
  
  if (result.success) {
    console.log(`   ✅ ${result.message}`);
  } else {
    console.log(`   ❌ Failed to trigger warming: ${result.message}`);
  }
  
  // Stop cache warming
  console.log('\n5. Stopping cache warming...');
  response = await apiRequest(`${API_BASE}/cache/warming/stop`, {
    method: 'POST'
  });
  result = await response.json();
  
  if (result.success) {
    console.log('   ✅ Cache warming stopped:', result.message);
    console.log('   📊 Final stats:', result.data);
  } else {
    console.log(`   ❌ Failed to stop warming: ${result.message}`);
  }
}

// Cache Invalidation Demo
async function demonstrateCacheInvalidation() {
  console.log('\n🗑️  Cache Invalidation Demo');
  console.log('===========================');
  
  // Invalidate by tag
  console.log('\n1. Invalidating cache by tag "users"...');
  const response = await apiRequest(`${API_BASE}/cache/tag/users`, {
    method: 'DELETE'
  });
  const result = await response.json();
  
  if (result.success) {
    console.log(`   ✅ Invalidated ${result.data.count} items with tag "users"`);
  } else {
    console.log(`   ❌ Failed to invalidate: ${result.message}`);
  }
  
  // Verify items are gone
  console.log('\n2. Verifying cache invalidation...');
  const checkResponse = await apiRequest(`${API_BASE}/cache/user:123`);
  const checkResult = await checkResponse.json();
  
  if (!checkResult.success && checkResponse.status === 404) {
    console.log('   ✅ Cache invalidation successful - user:123 not found');
  } else {
    console.log('   ❌ Cache invalidation may have failed - item still exists');
  }
}

// Performance Testing
async function performanceTest() {
  console.log('\n⚡ Performance Test');
  console.log('==================');
  
  const testCount = 50;
  console.log(`\nTesting ${testCount} cache operations...`);
  
  // Set operations
  const startTime = Date.now();
  const promises = [];
  
  for (let i = 0; i < testCount; i++) {
    const promise = apiRequest(`${API_BASE}/cache`, {
      method: 'POST',
      body: JSON.stringify({
        key: `perf:test:${i}`,
        value: { index: i, timestamp: Date.now(), data: 'test data'.repeat(10) },
        ttl: 300,
        tags: ['performance', 'test']
      })
    });
    promises.push(promise);
  }
  
  await Promise.all(promises);
  const setTime = Date.now() - startTime;
  
  // Get operations
  const getStartTime = Date.now();
  const getPromises = [];
  
  for (let i = 0; i < testCount; i++) {
    const promise = apiRequest(`${API_BASE}/cache/perf:test:${i}`);
    getPromises.push(promise);
  }
  
  const getResults = await Promise.all(getPromises);
  const getTime = Date.now() - getStartTime;
  
  const successfulGets = getResults.filter(r => r.status === 200).length;
  
  console.log(`   ✅ Set ${testCount} items in ${setTime}ms (${(setTime/testCount).toFixed(2)}ms avg)`);
  console.log(`   ✅ Got ${successfulGets}/${testCount} items in ${getTime}ms (${(getTime/testCount).toFixed(2)}ms avg)`);
  
  // Clean up test data
  await apiRequest(`${API_BASE}/cache/tag/test`, {
    method: 'DELETE'
  });
  console.log('   🧹 Cleaned up test data');
}

// Main demo function
async function runDemo() {
  console.log('🚀 HonoBP Cache System Demo');
  console.log('===========================');
  console.log('This demo showcases the cache system including the new warming features.\n');
  
  // Login first
  const loginSuccess = await login();
  if (!loginSuccess) {
    console.log('\n❌ Cannot proceed without authentication. Please check your credentials.');
    return;
  }
  
  try {
    // Run all demonstrations
    await demonstrateCacheOperations();
    await demonstrateCacheWarming();
    await demonstrateCacheInvalidation();
    await performanceTest();
    
    console.log('\n🎉 Demo completed successfully!');
    console.log('\nKey improvements in cache warming:');
    console.log('• Intelligent warming strategies based on data type');
    console.log('• Automatic warming in production environment');
    console.log('• Manual warming triggers for specific patterns');
    console.log('• Detailed warming statistics and history');
    console.log('• Background warming with minimal performance impact');
    
  } catch (error) {
    console.error('\n❌ Demo failed:', error.message);
  }
}

// Run the demo
if (require.main === module) {
  runDemo().catch(console.error);
}

module.exports = {
  login,
  demonstrateCacheOperations,
  demonstrateCacheWarming,
  demonstrateCacheInvalidation,
  performanceTest
}; 