import { describe, expect, it, beforeEach, afterEach, mock } from 'bun:test';
import { getCache, RedisCache, MemoryCache } from '../utils/cache';
import { cacheMiddleware } from '../middlewares/cache';
import { cacheService } from '../services/cache.service';

describe('Cache System', () => {
  describe('Memory Cache', () => {
    let cache: MemoryCache;
    
    beforeEach(() => {
      cache = new MemoryCache('test:');
    });
    
    afterEach(async () => {
      await cache.flush();
    });
    
    it('should set and get a value', async () => {
      const key = 'test-key';
      const value = { name: 'Test', value: 123 };
      
      await cache.set(key, value);
      const result = await cache.get<typeof value>(key);
      
      expect(result).toEqual(value);
    });
    
    it('should respect TTL', async () => {
      const key = 'test-key-ttl';
      const value = 'test-value';
      
      // Set with 1 second TTL
      await cache.set(key, value, 1);
      
      // Value should exist immediately
      let result = await cache.get<string>(key);
      expect(result).toEqual(value);
      
      // Wait for TTL to expire
      await new Promise(resolve => setTimeout(resolve, 1100));
      
      // Value should be gone
      result = await cache.get<string>(key);
      expect(result).toBeNull();
    });
    
    it('should delete a value', async () => {
      const key = 'test-key-delete';
      const value = 'test-value';
      
      await cache.set(key, value);
      await cache.del(key);
      
      const result = await cache.get<string>(key);
      expect(result).toBeNull();
    });
    
    it('should list keys matching a pattern', async () => {
      await cache.set('user:1', { id: 1 });
      await cache.set('user:2', { id: 2 });
      await cache.set('product:1', { id: 1 });
      
      const userKeys = await cache.keys('user:*');
      expect(userKeys).toContain('user:1');
      expect(userKeys).toContain('user:2');
      expect(userKeys).not.toContain('product:1');
    });
    
    it('should flush all values', async () => {
      await cache.set('key1', 'value1');
      await cache.set('key2', 'value2');
      
      await cache.flush();
      
      const result1 = await cache.get<string>('key1');
      const result2 = await cache.get<string>('key2');
      
      expect(result1).toBeNull();
      expect(result2).toBeNull();
    });
    
    it('should support tag-based invalidation', async () => {
      await cache.set('product:1', { id: 1 }, 60, ['products', 'featured']);
      await cache.set('product:2', { id: 2 }, 60, ['products']);
      await cache.set('product:3', { id: 3 }, 60, ['products', 'sale']);
      
      // Invalidate featured products
      const count = await cache.invalidateByTag('featured');
      
      expect(count).toEqual(1);
      
      // Featured product should be gone
      const product1 = await cache.get('product:1');
      expect(product1).toBeNull();
      
      // Other products should still exist
      const product2 = await cache.get('product:2');
      expect(product2).not.toBeNull();
      
      const product3 = await cache.get('product:3');
      expect(product3).not.toBeNull();
    });
    
    it('should track cache statistics', async () => {
      // Initial stats should have zeros
      let stats = cache.getStats();
      expect(stats.hits).toEqual(0);
      expect(stats.misses).toEqual(0);
      
      // Create a miss
      await cache.get('non-existent');
      stats = cache.getStats();
      expect(stats.misses).toEqual(1);
      
      // Create a hit
      await cache.set('test-key', 'test-value');
      await cache.get('test-key');
      stats = cache.getStats();
      expect(stats.hits).toEqual(1);
      
      // Check hit rate
      expect(stats.hitRate).toEqual(0.5); // 1 hit, 1 miss = 50%
    });
  });
  
  describe('Cache Service', () => {
    beforeEach(async () => {
      // Clear all caches
      const users = cacheService.getNamespaceCache('users');
      const products = cacheService.getNamespaceCache('products');
      
      await users.flush();
      await products.flush();
    });
    
    it('should use namespace-specific cache', async () => {
      // Set in users namespace
      await cacheService.set('users', 'user:1', { id: 1, name: 'User 1' });
      
      // Set in products namespace
      await cacheService.set('products', 'product:1', { id: 1, name: 'Product 1' });
      
      // Get from users namespace
      const user = await cacheService.get('users', 'user:1');
      expect(user).toEqual({ id: 1, name: 'User 1' });
      
      // Get from products namespace
      const product = await cacheService.get('products', 'product:1');
      expect(product).toEqual({ id: 1, name: 'Product 1' });
    });
    
    it('should invalidate by tag across namespaces', async () => {
      // Set items with the same tag in different namespaces
      await cacheService.set('users', 'user:1', { id: 1, role: 'admin' }, 60);
      await cacheService.set('products', 'product:1', { id: 1, restricted: true }, 60);
      
      // Add tag manually (since we can't pass tags directly to cacheService.set)
      const usersCache = cacheService.getNamespaceCache('users');
      const productsCache = cacheService.getNamespaceCache('products');
      
      await usersCache.set('user:2', { id: 2, role: 'admin' }, 60, ['admin']);
      await productsCache.set('product:2', { id: 2, restricted: true }, 60, ['admin']);
      
      // Invalidate by tag
      const count = await cacheService.invalidateByTag('admin');
      
      // Should have invalidated 2 items
      expect(count).toEqual(2);
      
      // Items should be gone
      const user2 = await cacheService.get('users', 'user:2');
      const product2 = await cacheService.get('products', 'product:2');
      
      expect(user2).toBeNull();
      expect(product2).toBeNull();
      
      // Other items should still exist
      const user1 = await cacheService.get('users', 'user:1');
      const product1 = await cacheService.get('products', 'product:1');
      
      expect(user1).not.toBeNull();
      expect(product1).not.toBeNull();
    });
  });
  
  describe('Cache Middleware', () => {
    it('should cache responses', async () => {
      // Mock context and next function
      const c = {
        req: {
          method: 'GET',
          url: 'http://example.com/test',
          header: () => null
        },
        res: {
          status: 200,
          headers: new Map(),
          text: () => 'test response'
        },
        header: mock(() => {}),
        body: mock(() => {}),
        json: mock(() => {}),
        text: mock(() => {}),
        clone: () => c
      };
      
      const next = mock(() => Promise.resolve());
      
      // Create cache middleware
      const middleware = cacheMiddleware({ ttl: 60 });
      
      // First call should miss cache
      await middleware(c as any, next);
      
      // Next function should have been called once
      expect(next).toHaveBeenCalledTimes(1);
      
      // Reset mock
      next.mockClear();
      
      // Second call should hit cache
      await middleware(c as any, next);
      
      // Next function should not have been called again
      expect(next).toHaveBeenCalledTimes(0);
      
      // Header should indicate cache hit
      expect(c.header).toHaveBeenCalledWith('X-Cache', 'HIT');
    });
  });
}); 