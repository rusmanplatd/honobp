import { Hono } from 'hono';
import * as cacheController from '../controllers/cache.controller';
import { permissionMiddleware } from '../middlewares/permission';

// Create router
const router = new Hono();

// Apply permission middleware to all routes
router.use('*', permissionMiddleware('cache:admin'));

// Define routes
router.get('/keys', cacheController.validators.listCacheKeys, cacheController.listCacheKeys);
router.get('/stats', cacheController.getCacheStats);
router.get('/tag/:tag', cacheController.validators.invalidateCacheByTag, cacheController.invalidateCacheByTag);
router.get('/:key', cacheController.validators.getCacheItem, cacheController.getCacheItem);
router.post('/', cacheController.validators.setCacheItem, cacheController.setCacheItem);
router.delete('/tag/:tag', cacheController.validators.invalidateCacheByTag, cacheController.invalidateCacheByTag);
router.delete('/:key', cacheController.validators.deleteCacheItem, cacheController.deleteCacheItem);
router.delete('/', cacheController.flushCache);

export default router; 