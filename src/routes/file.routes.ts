import { OpenAPIHono } from '@hono/zod-openapi';
import * as fileController from '../controllers/file.controller';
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
  createdAt: z.string(),
  width: z.number().optional(),
  height: z.number().optional(),
  thumbnailId: z.string().optional(),
  variants: z.record(z.string()).optional()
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
  processImage: z.boolean().optional(),
  generateThumbnail: z.boolean().optional(),
  thumbnailSize: z.object({
    width: z.number(),
    height: z.number()
  }).optional(),
  imageVariants: z.array(z.object({
    name: z.string(),
    options: z.object({
      resize: z.object({
        width: z.number().optional(),
        height: z.number().optional(),
        fit: z.enum(['cover', 'contain', 'fill', 'inside', 'outside']).optional()
      }).optional(),
      format: z.enum(['jpeg', 'png', 'webp', 'avif']).optional(),
      quality: z.number().optional(),
      blur: z.number().optional(),
      sharpen: z.number().optional(),
      grayscale: z.boolean().optional(),
      rotate: z.number().optional()
    })
  })).optional()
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

// Get storage information - requires 'files:read' permission
router.get(
  '/info',
  permissionMiddleware(fileConfig.permissions.read),
  cacheMiddleware({ ttl: 60, prefix: 'file:storage:info:' }),
  fileController.getStorageInfo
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