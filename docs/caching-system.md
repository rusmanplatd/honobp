# Caching System

The Hono BP caching system provides a flexible and efficient way to cache data in your application. This document explains how to use and configure the caching system.

## Overview

The caching system consists of several components:

1. **Cache Interface**: Defines the core caching operations
2. **Cache Implementations**: Redis and in-memory implementations
3. **Cache Middleware**: For easy integration with routes
4. **Cache Management API**: For managing cached data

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
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  flush(): Promise<void>;
  keys(pattern: string): Promise<string[]>;
}
```

## Cache Implementations

### Redis Cache

The `RedisCache` implementation uses Redis as a backing store, which is ideal for distributed applications with multiple instances.

```typescript
import { getCache } from '../utils/cache';

const cache = getCache('users');
await cache.set('user:123', userData, 3600); // Cache for 1 hour
```

### Memory Cache

The `MemoryCache` implementation stores data in memory, which is suitable for single-instance applications or as a fallback when Redis is unavailable.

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
    getKey: (c) => {        // Custom key generator
      return `custom:${c.req.path}`;
    }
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
| `getKey` | Custom key generator function | `(c) => { return \`${c.req.method}:${url.pathname}${url.search}\`; }` |

### Bypass Cache

To bypass the cache for specific routes:

```typescript
import { bypassCache } from '../middlewares/cache';

app.get('/api/fresh-data', bypassCache, (c) => {
  // This handler will always be called
  return c.json({ data: 'fresh' });
});
```

### Clear Cache

To clear cache for specific patterns:

```typescript
import { clearCache } from '../middlewares/cache';

app.post('/api/invalidate', clearCache('user:*'), (c) => {
  // This will clear all cache keys matching 'user:*'
  return c.json({ success: true });
});
```

## Cache Management API

The caching system includes a REST API for managing cached data:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/cache/:key` | GET | Get a cached item by key |
| `/api/cache` | POST | Set a cache item |
| `/api/cache/:key` | DELETE | Delete a cached item |
| `/api/cache/keys` | GET | List all cache keys matching a pattern |
| `/api/cache` | DELETE | Flush all cache items |

### Examples

#### Get a cached item

```
GET /api/cache/user:123?namespace=users
```

#### Set a cache item

```
POST /api/cache?namespace=users
Content-Type: application/json

{
  "key": "user:123",
  "value": { "id": 123, "name": "John Doe" },
  "ttl": 3600
}
```

#### Delete a cached item

```
DELETE /api/cache/user:123?namespace=users
```

#### List cache keys

```
GET /api/cache/keys?pattern=user:*&namespace=users
```

#### Flush all cache

```
DELETE /api/cache?namespace=users
```

## Best Practices

1. **Use namespaces**: Organize your cached data with namespaces to avoid key collisions
2. **Set appropriate TTLs**: Use shorter TTLs for frequently changing data
3. **Cache validation**: Consider implementing cache validation mechanisms for critical data
4. **Monitor cache usage**: Keep track of cache hit/miss rates to optimize performance
5. **Handle cache failures gracefully**: Always have fallback mechanisms when cache is unavailable 