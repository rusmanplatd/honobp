# Hono BP

## Caching System

Hono BP includes a robust caching system that can significantly improve performance by storing frequently accessed data. The caching system supports both Redis and in-memory implementations.

### Features

- **Redis-based caching**: Uses Redis for distributed caching across multiple instances
- **Fallback to in-memory caching**: Automatically falls back to in-memory cache if Redis is unavailable
- **Configurable TTL**: Set custom time-to-live for cached items
- **Namespace support**: Organize cached data with namespaces
- **Cache middleware**: Easily add caching to any route
- **Cache management API**: REST API for managing cached data

### Configuration

Configure the caching system using the following environment variables:

```
# Cache settings
CACHE_ENABLED=true
CACHE_TTL=300
CACHE_PREFIX=honobp:
REDIS_URL=redis://localhost:6379
```

### Usage

#### Using Cache Middleware

```typescript
import { cacheMiddleware } from '../middlewares/cache';

// Apply cache middleware to a route
app.get('/api/data', 
  cacheMiddleware({ ttl: 60, prefix: 'data:' }), 
  (c) => {
    // This handler will only be called on cache miss
    return c.json({ data: 'example' });
  }
);
```

#### Direct Cache Access

```typescript
import { getCache } from '../utils/cache';

// Get cache instance
const cache = getCache('namespace');

// Store data in cache
await cache.set('key', { data: 'value' }, 300); // TTL in seconds

// Retrieve data from cache
const data = await cache.get('key');

// Delete cache item
await cache.del('key');

// Flush all cache items
await cache.flush();
```

#### Cache Management API

The following endpoints are available for cache management:

- `GET /api/cache/:key` - Get a cached item by key
- `POST /api/cache` - Set a cache item
- `DELETE /api/cache/:key` - Delete a cached item
- `GET /api/cache/keys` - List all cache keys matching a pattern
- `DELETE /api/cache` - Flush all cache items

These endpoints require the `cache:admin` permission.

### Implementation Details

The caching system provides two implementations:

1. **RedisCache**: Uses Redis for distributed caching
2. **MemoryCache**: Uses in-memory Map for local caching

The system automatically selects the appropriate implementation based on Redis availability.

