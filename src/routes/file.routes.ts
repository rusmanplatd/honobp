import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as fileController from '../controllers/file.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { cacheMiddleware } from '../middlewares/cache';
import { fileConfig } from '../config/file';
import { z } from 'zod';
import {
  // Import schemas from controller
  fileMetadataSchema,
  successResponseSchema,
  errorResponseSchema,
  fileUploadResponseSchema,
  fileMetadataResponseSchema,
  fileSearchResponseSchema,
  presignedUrlResponseSchema,
  storageInfoResponseSchema,
  uploadOptionsSchema,
  searchByTagsSchema,
  presignedUrlSchema
} from '../controllers/file.controller';

// Create router
const router = new OpenAPIHono();

// Apply middleware
router.use('*', authMiddleware);

// Get storage information - OpenAPI documented endpoint
router.openapi(
  createRoute({
    method: 'get',
    path: '/info',
    tags: ['Files'],
    summary: 'Get storage information',
    description: 'Get information about the storage system',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Storage information',
        content: {
          'application/json': {
            schema: storageInfoResponseSchema
          }
        }
      }
    }
  }),
  fileController.getStorageInfo
);

// File upload - requires 'files:upload' permission
router.post(
  '/',
  permissionMiddleware(fileConfig.permissions.upload),
  fileController.uploadFile
);

// Get file - requires 'files:read' permission
router.get(
  '/:id',
  permissionMiddleware(fileConfig.permissions.read),
  fileController.getFile
);

// Get file metadata - requires 'files:read' permission
// Apply cache middleware to improve performance
router.get(
  '/:id/metadata',
  permissionMiddleware(fileConfig.permissions.read),
  cacheMiddleware({ ttl: fileConfig.metadataCacheTtl, prefix: 'file:metadata:' }),
  fileController.getFileMetadata
);

// Get file thumbnail - requires 'files:read' permission
// Apply cache middleware to improve performance
router.get(
  '/:id/thumbnail',
  permissionMiddleware(fileConfig.permissions.read),
  cacheMiddleware({ ttl: fileConfig.metadataCacheTtl * 2, prefix: 'file:thumbnail:' }),
  fileController.getFileThumbnail
);

// Get file variant - requires 'files:read' permission
// Apply cache middleware to improve performance
router.get(
  '/:id/variant/:variant',
  permissionMiddleware(fileConfig.permissions.read),
  cacheMiddleware({ ttl: fileConfig.metadataCacheTtl * 2, prefix: 'file:variant:' }),
  fileController.getFileVariant
);

// Get presigned URL for direct access (S3 only) - requires 'files:read' permission
router.post(
  '/:id/presigned-url',
  permissionMiddleware(fileConfig.permissions.read),
  fileController.getPresignedUrl
);

// Delete file - requires 'files:delete' permission
router.delete(
  '/:id',
  permissionMiddleware(fileConfig.permissions.delete),
  fileController.deleteFile
);

// Search files by tags - requires 'files:read' permission
router.post(
  '/search/tags',
  permissionMiddleware(fileConfig.permissions.read),
  fileController.searchFilesByTags
);

export default router; 