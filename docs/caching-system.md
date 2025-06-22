# Caching System

The Hono BP caching system provides a flexible and efficient way to cache data in your application. This document explains how to use and configure the caching system.

## Overview

The caching system consists of several components:

1. **Cache Interface**: Defines the core caching operations
2. **Cache Implementations**: Redis and in-memory implementations
3. **Cache Middleware**: For easy integration with routes
4. **Cache Management API**: For managing cached data
5. **Cache Service**: Higher-level API for cache operations
6. **Cache Monitoring**: Metrics and monitoring for cache performance
7. **Cache Configuration**: Centralized configuration for cache settings

## Configuration

The caching system can be configured using the following environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `CACHE_ENABLED` | Enable or disable caching | `true` |
| `CACHE_TTL` | Default time-to-live in seconds | `300` |
| `CACHE_PREFIX` | Prefix for all cache keys | `honobp:` |
| `REDIS_URL` | Redis connection URL | `redis://localhost:6379` |

## Cache Interface

The core `Cache` interface provides the following methods:

```typescript
interface Cache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number, tags?: string[]): Promise<void>;
  del(key: string): Promise<void>;
  flush(): Promise<void>;
  keys(pattern: string): Promise<string[]>;
  invalidateByTag(tag: string): Promise<number>;
  getStats(): CacheStats;
}
```

## Cache Implementations

### Redis Cache

The `RedisCache` implementation uses Redis as a backing store, which is ideal for distributed applications with multiple instances.

```typescript
import { getCache } from '../utils/cache';

const cache = getCache('users');
await cache.set('user:123', userData, 3600, ['users', 'premium']); // Cache for 1 hour with tags
```

### Memory Cache

The `MemoryCache` implementation stores data in memory, which is suitable for single-instance applications or as a fallback when Redis is unavailable.

## Cache Service

The cache service provides a higher-level API for cache operations with additional features:

```typescript
import { cacheService } from '../services/cache.service';

// Store data in a namespace with automatic TTL and tags
await cacheService.set('users', 'user:123', userData);

// Retrieve data from a namespace
const user = await cacheService.get('users', 'user:123');

// Invalidate by namespace and pattern
await cacheService.invalidate('users', 'user:*');

// Invalidate by tag across all namespaces
await cacheService.invalidateByTag('premium');

// Invalidate using predefined rules for operations
await cacheService.invalidateOperation('userUpdate');

// Get cache statistics
const stats = cacheService.getStats();
```

## Cache Middleware

The cache middleware allows you to easily cache the responses of your routes:

```typescript
import { cacheMiddleware } from '../middlewares/cache';

// Apply cache middleware with custom options
app.get('/api/data', 
  cacheMiddleware({ 
    ttl: 60,                // Cache for 60 seconds
    prefix: 'data:',        // Use custom prefix
    methods: ['GET'],       // Only cache GET requests
    tags: ['api', 'data'],  // Add tags for invalidation
    varyByHeaders: ['Authorization', 'X-Tenant-ID'], // Vary cache by headers
    varyByQuery: ['filter', 'sort'], // Vary cache by query params
    staleWhileRevalidate: true, // Serve stale content while revalidating
    condition: (c) => c.req.query('cacheable') !== 'false', // Conditional caching
  }),
  (c) => {
    // This handler will only be called on cache miss
    return c.json({ data: 'example' });
  }
);
```

### Middleware Options

| Option | Description | Default |
|--------|-------------|---------|
| `ttl` | Time-to-live in seconds | `60` |
| `prefix` | Cache key prefix | `route:` |
| `methods` | HTTP methods to cache | `['GET']` |
| `tags` | Tags for cache invalidation | `[]` |
| `getKey` | Custom key generator function | `(c) => { return \`${c.req.method}:${url.pathname}${url.search}\`; }` |
| `condition` | Function to determine if response should be cached | `() => true` |
| `varyByHeaders` | Headers to include in cache key | `[]` |
| `varyByQuery` | Query parameters to include in cache key | `[]` |
| `staleWhileRevalidate` | Serve stale content while revalidating | `false` |
| `staleIfError` | Serve stale content on error | `true` |

### Tag-based Invalidation

You can invalidate cache entries by tag:

```typescript
import { invalidateCacheByTag } from '../middlewares/cache';

app.post('/api/users', async (c) => {
  // Create user logic
  
  // Invalidate all cache entries with 'users' tag
  return invalidateCacheByTag('users')(c);
});
```

### Cache Statistics

You can get cache statistics in your routes:

```typescript
import { cacheStats } from '../middlewares/cache';

app.get('/api/cache/stats', cacheStats, (c) => {
  const stats = c.get('cacheStats');
  return c.json(stats);
});
```

## Cache Monitoring

The cache monitoring system provides metrics and monitoring for cache performance:

```typescript
import { cacheMonitor } from '../utils/cache-monitor';

// Get cache statistics
const stats = cacheMonitor.getStats();
console.log(`Cache hit ratio: ${stats.hitRatio}`);
```

### Metrics

The following metrics are available:

- **Cache Hits**: Number of cache hits
- **Cache Misses**: Number of cache misses
- **Cache Operations**: Number of cache operations (set, delete, etc.)
- **Cache Errors**: Number of cache errors
- **Cache Size**: Number of items in cache
- **Cache Hit Ratio**: Ratio of hits to total requests
- **Cache Latency**: Latency of cache operations

## Cache Configuration

The cache configuration system provides a centralized way to configure cache settings:

```typescript
import { cacheConfig } from '../config/cache';

// Access cache configuration
const usersCacheTtl = cacheConfig.strategies.namespaces.users.ttl;

// Define route-specific cache settings
const routeConfig = cacheConfig.strategies.routes.users;
```

### Predefined Cache Strategies

The cache configuration includes predefined strategies for common routes:

```typescript
// Apply predefined strategy to a route
app.get('/api/users', cacheMiddleware(cacheConfig.strategies.routes['users:read']), (c) => {
  // Handler
});
```

### Cache Invalidation Rules

The cache configuration includes predefined invalidation rules for common operations:

```typescript
// Invalidate cache using predefined rules
await cacheService.invalidateOperation('userUpdate');
```

## Cache Management API

The caching system includes a REST API for managing cached data:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/cache/:key` | GET | Get a cached item by key |
| `/api/cache` | POST | Set a cache item |
| `/api/cache/:key` | DELETE | Delete a cached item |
| `/api/cache/keys` | GET | List all cache keys matching a pattern |
| `/api/cache/tag/:tag` | GET | Get items by tag |
| `/api/cache/tag/:tag` | DELETE | Invalidate cache by tag |
| `/api/cache/stats` | GET | Get cache statistics |
| `/api/cache` | DELETE | Flush all cache items |

## Cache Events

The cache system emits events that you can listen to:

```typescript
import { cacheEvents, CacheEventType } from '../utils/cache';

// Listen for cache hit events
cacheEvents.on(CacheEventType.HIT, (data) => {
  console.log(`Cache hit: ${data.key}`);
});

// Listen for cache miss events
cacheEvents.on(CacheEventType.MISS, (data) => {
  console.log(`Cache miss: ${data.key}`);
});
```

Available events:

- `HIT`: Emitted when a cache hit occurs
- `MISS`: Emitted when a cache miss occurs
- `SET`: Emitted when an item is stored in cache
- `DELETE`: Emitted when an item is deleted from cache
- `FLUSH`: Emitted when the cache is flushed
- `ERROR`: Emitted when a cache error occurs
- `INVALIDATE_TAG`: Emitted when items are invalidated by tag

## Best Practices

1. **Use namespaces**: Organize your cached data with namespaces to avoid key collisions
2. **Set appropriate TTLs**: Use shorter TTLs for frequently changing data
3. **Use tags for invalidation**: Tag related cache entries for easy invalidation
4. **Monitor cache performance**: Use the monitoring system to track cache performance
5. **Configure cache strategies**: Use the cache configuration system to define cache strategies
6. **Use stale-while-revalidate**: Serve stale content while revalidating for better performance
7. **Vary cache by context**: Use `varyByHeaders` and `varyByQuery` to cache different versions
8. **Handle cache failures gracefully**: Always have fallback mechanisms when cache is unavailable 