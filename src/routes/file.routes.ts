import { OpenAPIHono } from '@hono/zod-openapi';
import { fileController } from '../controllers/file.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { cacheMiddleware } from '../middlewares/cache';
import { fileConfig } from '../config/file';
import { z } from 'zod';

// Create router
const router = new OpenAPIHono();

// Apply middleware
router.use('*', authMiddleware);

// Define response schemas for reuse
const fileMetadataSchema = z.object({
  id: z.string(),
  filename: z.string(),
  path: z.string(),
  size: z.number(),
  mimeType: z.string(),
  metadata: z.record(z.any()).optional(),
  createdAt: z.string()
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional()
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  error: z.string().optional()
});

const fileUploadResponseSchema = z.object({
  success: z.boolean(),
  file: fileMetadataSchema
});

const fileMetadataResponseSchema = z.object({
  success: z.boolean(),
  metadata: fileMetadataSchema
});

const fileSearchResponseSchema = z.object({
  success: z.boolean(),
  files: z.array(fileMetadataSchema)
});

const presignedUrlResponseSchema = z.object({
  success: z.boolean(),
  url: z.string(),
  expiresIn: z.number()
});

const storageInfoResponseSchema = z.object({
  success: z.boolean(),
  storageType: z.string(),
  totalFiles: z.number(),
  totalSize: z.number(),
  bucket: z.string().optional()
});

const uploadOptionsSchema = z.object({
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
  ttl: z.number().optional(),
  deduplicateByHash: z.boolean().optional(),
  maxSizeBytes: z.number().optional(),
  validateMimeType: z.array(z.string()).optional(),
});

const searchByTagsSchema = z.object({
  tags: z.array(z.string()).min(1),
});

const presignedUrlSchema = z.object({
  expiresIn: z.number().optional(),
});

// File upload - requires 'files:upload' permission
router.post(
  '/',
  permissionMiddleware(fileConfig.permissions.upload),
  fileController.uploadFile.bind(fileController)
);

// Get file - requires 'files:read' permission
router.get(
  '/:id',
  permissionMiddleware(fileConfig.permissions.read),
  fileController.getFile.bind(fileController)
);

// Get file metadata - requires 'files:read' permission
// Apply cache middleware to improve performance
router.get(
  '/:id/metadata',
  permissionMiddleware(fileConfig.permissions.read),
  cacheMiddleware({ ttl: fileConfig.metadataCacheTtl, prefix: 'file:metadata:' }),
  fileController.getFileMetadata.bind(fileController)
);

// Get presigned URL for direct access (S3 only) - requires 'files:read' permission
router.post(
  '/:id/presigned-url',
  permissionMiddleware(fileConfig.permissions.read),
  fileController.getPresignedUrl.bind(fileController)
);

// Get storage information - requires 'files:read' permission
router.get(
  '/info',
  permissionMiddleware(fileConfig.permissions.read),
  cacheMiddleware({ ttl: 60, prefix: 'file:storage:info:' }),
  fileController.getStorageInfo.bind(fileController)
);

// Delete file - requires 'files:delete' permission
router.delete(
  '/:id',
  permissionMiddleware(fileConfig.permissions.delete),
  fileController.deleteFile.bind(fileController)
);

// Search files by tags - requires 'files:read' permission
router.post(
  '/search/tags',
  permissionMiddleware(fileConfig.permissions.read),
  fileController.searchFilesByTags.bind(fileController)
);

export default router; 