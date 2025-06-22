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
async function setCacheItem(key, value, ttl = 300, namespace = null, tags = []) {
  const path = `/cache${namespace ? `?namespace=${namespace}` : ''}`;
  const body = { key, value, ttl, tags };
  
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
 * Invalidate cache by tag
 */
async function invalidateCacheByTag(tag, namespace = null) {
  const path = `/cache/tag/${tag}${namespace ? `?namespace=${namespace}` : ''}`;
  
  return await apiRequest('DELETE', path);
}

/**
 * Get cache statistics
 */
async function getCacheStats() {
  const path = '/cache/stats';
  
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
  
  // Set a cache item with tags
  console.log('\n1. Setting cache item with tags...');
  const setResult = await setCacheItem(
    'user:123', 
    userData, 
    60, 
    'example', 
    ['users', 'premium']
  );
  console.log('Result:', setResult);
  
  // Get the cache item
  console.log('\n2. Getting cache item...');
  const getResult = await getCacheItem('user:123', 'example');
  console.log('Result:', getResult);
  
  // Get cache statistics
  console.log('\n3. Getting cache statistics...');
  const statsResult = await getCacheStats();
  console.log('Result:', statsResult);
  
  // List cache keys
  console.log('\n4. Listing cache keys...');
  const listResult = await listCacheKeys('user:*', 'example');
  console.log('Result:', listResult);
  
  // Set multiple items with different tags
  console.log('\n5. Setting multiple cache items with tags...');
  await setCacheItem('product:1', { id: 1, name: 'Product 1' }, 60, 'example', ['products', 'featured']);
  await setCacheItem('product:2', { id: 2, name: 'Product 2' }, 60, 'example', ['products']);
  await setCacheItem('product:3', { id: 3, name: 'Product 3' }, 60, 'example', ['products', 'sale']);
  
  // List all products
  console.log('\n6. Listing all product cache keys...');
  const productsResult = await listCacheKeys('product:*', 'example');
  console.log('Result:', productsResult);
  
  // Invalidate by tag
  console.log('\n7. Invalidating cache by "featured" tag...');
  const invalidateResult = await invalidateCacheByTag('featured', 'example');
  console.log('Result:', invalidateResult);
  
  // Verify tag invalidation
  console.log('\n8. Verifying tag invalidation...');
  const verifyFeaturedResult = await getCacheItem('product:1', 'example');
  console.log('Featured product should be gone:', verifyFeaturedResult);
  
  const verifyNormalResult = await getCacheItem('product:2', 'example');
  console.log('Normal product should still exist:', verifyNormalResult);
  
  // Delete cache item
  console.log('\n9. Deleting cache item...');
  const deleteResult = await deleteCacheItem('user:123', 'example');
  console.log('Result:', deleteResult);
  
  // Verify deletion
  console.log('\n10. Verifying deletion...');
  const verifyResult = await getCacheItem('user:123', 'example');
  console.log('Result:', verifyResult);
  
  // Get updated statistics
  console.log('\n11. Getting updated cache statistics...');
  const updatedStatsResult = await getCacheStats();
  console.log('Result:', updatedStatsResult);
  
  // Flush all cache
  console.log('\n12. Flushing all cache...');
  const flushResult = await flushCache('example');
  console.log('Result:', flushResult);
  
  // Verify flush
  console.log('\n13. Verifying flush...');
  const verifyFlushResult = await listCacheKeys('*', 'example');
  console.log('Result:', verifyFlushResult);
}

// Run the example
runExample().catch(error => {
  console.error('Example failed:', error);
}); 