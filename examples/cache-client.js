/**
 * Example cache client for Hono BP
 * 
 * This example demonstrates how to use the cache API endpoints.
 * 
 * Usage: 
 *   bun examples/cache-client.js
 */

const API_URL = 'http://localhost:3000/api';
const API_TOKEN = 'your_api_token_here'; // Replace with a valid token

// Example data
const userData = {
  id: 123,
  name: 'John Doe',
  email: 'john@example.com',
  roles: ['user'],
  createdAt: new Date().toISOString()
};

/**
 * Make an API request
 */
async function apiRequest(method, path, body = null) {
  const url = `${API_URL}${path}`;
  const headers = {
    'Authorization': `Bearer ${API_TOKEN}`,
    'Content-Type': 'application/json'
  };
  
  const options = {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  };
  
  console.log(`${method} ${url}`);
  
  try {
    const response = await fetch(url, options);
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(`API Error: ${data.message || response.statusText}`);
    }
    
    return data;
  } catch (error) {
    console.error('Request failed:', error.message);
    return null;
  }
}

/**
 * Set a cache item
 */
async function setCacheItem(key, value, ttl = 300, namespace = null) {
  const path = `/cache${namespace ? `?namespace=${namespace}` : ''}`;
  const body = { key, value, ttl };
  
  return await apiRequest('POST', path, body);
}

/**
 * Get a cache item
 */
async function getCacheItem(key, namespace = null) {
  const path = `/cache/${key}${namespace ? `?namespace=${namespace}` : ''}`;
  
  return await apiRequest('GET', path);
}

/**
 * Delete a cache item
 */
async function deleteCacheItem(key, namespace = null) {
  const path = `/cache/${key}${namespace ? `?namespace=${namespace}` : ''}`;
  
  return await apiRequest('DELETE', path);
}

/**
 * List cache keys by pattern
 */
async function listCacheKeys(pattern = '*', namespace = null) {
  const path = `/cache/keys?pattern=${pattern}${namespace ? `&namespace=${namespace}` : ''}`;
  
  return await apiRequest('GET', path);
}

/**
 * Flush all cache
 */
async function flushCache(namespace = null) {
  const path = `/cache${namespace ? `?namespace=${namespace}` : ''}`;
  
  return await apiRequest('DELETE', path);
}

/**
 * Run the example
 */
async function runExample() {
  console.log('=== Cache Client Example ===');
  
  // Set a cache item
  console.log('\n1. Setting cache item...');
  const setResult = await setCacheItem('user:123', userData, 60, 'example');
  console.log('Result:', setResult);
  
  // Get the cache item
  console.log('\n2. Getting cache item...');
  const getResult = await getCacheItem('user:123', 'example');
  console.log('Result:', getResult);
  
  // List cache keys
  console.log('\n3. Listing cache keys...');
  const listResult = await listCacheKeys('user:*', 'example');
  console.log('Result:', listResult);
  
  // Delete cache item
  console.log('\n4. Deleting cache item...');
  const deleteResult = await deleteCacheItem('user:123', 'example');
  console.log('Result:', deleteResult);
  
  // Verify deletion
  console.log('\n5. Verifying deletion...');
  const verifyResult = await getCacheItem('user:123', 'example');
  console.log('Result:', verifyResult);
  
  // Set multiple items
  console.log('\n6. Setting multiple cache items...');
  await setCacheItem('product:1', { id: 1, name: 'Product 1' }, 60, 'example');
  await setCacheItem('product:2', { id: 2, name: 'Product 2' }, 60, 'example');
  await setCacheItem('product:3', { id: 3, name: 'Product 3' }, 60, 'example');
  
  // List all products
  console.log('\n7. Listing all product cache keys...');
  const productsResult = await listCacheKeys('product:*', 'example');
  console.log('Result:', productsResult);
  
  // Flush all cache
  console.log('\n8. Flushing all cache...');
  const flushResult = await flushCache('example');
  console.log('Result:', flushResult);
  
  // Verify flush
  console.log('\n9. Verifying flush...');
  const verifyFlushResult = await listCacheKeys('*', 'example');
  console.log('Result:', verifyFlushResult);
}

// Run the example
runExample().catch(error => {
  console.error('Example failed:', error);
}); 