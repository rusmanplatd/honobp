import type { Context } from 'hono';
import * as fileService from '../services/file.service';
import type { FileMetadata, FileUploadOptions, ImageProcessingOptions, ImageVariant } from '../services/file.service';
import { logger } from '../utils/observability';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { fileConfig } from '../config/file';

// Validation schemas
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

const fileIdSchema = z.object({
  id: z.string().min(1),
});

const variantNameSchema = z.object({
  variant: z.string().min(1),
});

const searchByTagsSchema = z.object({
  tags: z.array(z.string()).min(1),
});

const presignedUrlSchema = z.object({
  expiresIn: z.number().optional(),
});

// Response schemas for OpenAPI documentation
export const fileMetadataSchema = z.object({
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

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional()
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  error: z.string().optional()
});

export const fileUploadResponseSchema = z.object({
  success: z.boolean(),
  file: fileMetadataSchema
});

export const fileMetadataResponseSchema = z.object({
  success: z.boolean(),
  metadata: fileMetadataSchema
});

export const fileSearchResponseSchema = z.object({
  success: z.boolean(),
  files: z.array(fileMetadataSchema)
});

export const presignedUrlResponseSchema = z.object({
  success: z.boolean(),
  url: z.string(),
  expiresIn: z.number()
});

export const storageInfoResponseSchema = z.object({
  success: z.boolean(),
  storageType: z.string(),
  totalFiles: z.number(),
  totalSize: z.number(),
  bucket: z.string().optional()
});

/**
 * Upload a file
 */
export async function uploadFile(c: Context): Promise<Response> {
  try {
    const formData = await c.req.formData();
    const file = formData.get('file');
    
    if (!file || !(file instanceof File)) {
      return c.json({ error: 'No file provided' }, 400);
    }
    
    // Get upload options from form data
    const optionsData = formData.get('options');
    let options: FileUploadOptions = {};
    
    if (optionsData && typeof optionsData === 'string') {
      try {
        options = JSON.parse(optionsData);
        // Validate options
        const validatedOptions = uploadOptionsSchema.safeParse(options);
        if (!validatedOptions.success) {
          return c.json({ 
            error: 'Invalid options', 
            details: validatedOptions.error.errors 
          }, 400);
        }
        options = validatedOptions.data;
      } catch (e) {
        return c.json({ error: 'Invalid options format' }, 400);
      }
    }
    
    // Add user and tenant context if available
    const user = c.get('user');
    const tenant = c.get('tenant');
    
    if (user?.id) {
      options.userId = String(user.id);
    }
    
    if (tenant?.id) {
      options.tenantId = String(tenant.id);
    }
    
    // Upload file
    const metadata = await fileService.uploadFile(
      file,
      file.name,
      options
    );
    
    return c.json({ 
      success: true, 
      file: metadata 
    }, 201);
  } catch (error) {
    logger.error('File upload error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to upload file',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Get a file by ID
 */
export async function getFile(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();
    
    // Validate ID
    const validatedParams = fileIdSchema.safeParse({ id });
    if (!validatedParams.success) {
      return c.json({ error: 'Invalid file ID' }, 400);
    }
    
    // Check if user has access to this specific file
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    
    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        'files:read',
        tenantId
      );
      
      if (!hasAccess) {
        return c.json({ error: 'Access denied to this file' }, 403);
      }
    }
    
    // Get file
    const result = await fileService.getFile(id || '');
    
    if (!result) {
      return c.json({ error: 'File not found' }, 404);
    }
    
    const { data, metadata } = result;
    
    // Return file as download or inline based on query param
    const disposition = c.req.query('inline') === 'true' 
      ? 'inline' 
      : 'attachment';
    
    return new Response(data, {
      headers: {
        'Content-Type': metadata.mimeType,
        'Content-Disposition': `${disposition}; filename="${encodeURIComponent(metadata.originalName)}"`,
        'Content-Length': metadata.size.toString(),
        'Cache-Control': 'max-age=3600',
      },
    });
  } catch (error) {
    logger.error('File retrieval error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to retrieve file',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Get file metadata
 */
export async function getFileMetadata(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();
    
    // Validate ID
    const validatedParams = fileIdSchema.safeParse({ id });
    if (!validatedParams.success) {
      return c.json({ error: 'Invalid file ID' }, 400);
    }
    
    // Get file
    const result = await fileService.getFile(id || '');
    
    if (!result) {
      return c.json({ error: 'File not found' }, 404);
    }
    
    // Return metadata only
    return c.json({ 
      success: true, 
      metadata: result.metadata 
    });
  } catch (error) {
    logger.error('File metadata retrieval error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to retrieve file metadata',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Delete a file
 */
export async function deleteFile(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();
    
    // Validate ID
    const validatedParams = fileIdSchema.safeParse({ id });
    if (!validatedParams.success) {
      return c.json({ error: 'Invalid file ID' }, 400);
    }
    
    // Check if user has access to delete this specific file
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    
    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        'files:delete',
        tenantId
      );
      
      if (!hasAccess) {
        return c.json({ error: 'Access denied to delete this file' }, 403);
      }
    }
    
    // Delete file
    const success = await fileService.deleteFile(id || '');
    
    if (!success) {
      return c.json({ error: 'File not found or could not be deleted' }, 404);
    }
    
    return c.json({ success: true });
  } catch (error) {
    logger.error('File deletion error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to delete file',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Search files by tags
 */
export async function searchFilesByTags(c: Context): Promise<Response> {
  try {
    // Validate request body
    const body = await c.req.json();
    const validatedBody = searchByTagsSchema.safeParse(body);
    
    if (!validatedBody.success) {
      return c.json({ 
        error: 'Invalid request body', 
        details: validatedBody.error.errors 
      }, 400);
    }
    
    const { tags } = validatedBody.data;
    
    // Get user and tenant context for filtering
    const user = c.get('user');
    const tenant = c.get('tenant');
    
    const options: { userId?: string; tenantId?: string } = {};
    
    // Only filter by user if requested in query
    if (c.req.query('onlyMine') === 'true' && user?.id) {
      options.userId = String(user.id);
    }
    
    // Always filter by tenant for security
    if (tenant?.id) {
      options.tenantId = String(tenant.id);
    }
    
    // Search files
    const files = await fileService.findFilesByTags(tags, options);
    
    return c.json({ 
      success: true, 
      count: files.length,
      files 
    });
  } catch (error) {
    logger.error('File search error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to search files',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Generate a presigned URL for direct file access
 */
export async function getPresignedUrl(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();
    
    // Validate ID
    const validatedParams = fileIdSchema.safeParse({ id });
    if (!validatedParams.success) {
      return c.json({ error: 'Invalid file ID' }, 400);
    }
    
    // Check if user has access to this file
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    
    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        'files:read',
        tenantId
      );
      
      if (!hasAccess) {
        return c.json({ error: 'Access denied to this file' }, 403);
      }
    }
    
    // Get expiration time from request body
    const body = await c.req.json().catch(() => ({}));
    const validatedBody = presignedUrlSchema.safeParse(body);
    
    if (!validatedBody.success) {
      return c.json({ 
        error: 'Invalid request body', 
        details: validatedBody.error.errors 
      }, 400);
    }
    
    const { expiresIn } = validatedBody.data || {};
    
    // Generate presigned URL
    const url = await fileService.getPresignedUrl(id || '', expiresIn);
    
    if (!url) {
      return c.json({ 
        error: 'Failed to generate presigned URL or not supported by storage provider' 
      }, 400);
    }
    
    return c.json({ 
      success: true, 
      url,
      expiresIn: expiresIn || 3600
    });
  } catch (error) {
    logger.error('Presigned URL generation error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to generate presigned URL',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Get storage information and statistics
 */
export async function getStorageInfo(c: Context): Promise<Response> {
  try {
    // This would typically gather stats from the storage provider
    // For now, we'll just return basic configuration info
    
    // Check if user has admin access
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    
    if (user?.id) {
      const hasAccess = await fileService.checkFileAccess(
        'system', // Special ID for system-level operations
        user.id,
        'files:admin',
        tenantId
      );
      
      if (!hasAccess) {
        return c.json({ error: 'Access denied. Admin privileges required.' }, 403);
      }
    }
    
    // Get all file keys to calculate stats
    const fileKeys = await fileService.getAllFileKeys();
    let totalSize = 0;
    let fileCount = 0;
    
    // Calculate stats
    for (const key of fileKeys) {
      const fileId = key.replace('file:', '');
      const metadata = await fileService.getFileMetadata(fileId);
      
      if (metadata) {
        totalSize += metadata.size;
        fileCount++;
      }
    }
    
    return c.json({
      success: true,
      storageType: fileConfig.storageType,
      fileCount,
      totalSize,
      averageSize: fileCount > 0 ? Math.round(totalSize / fileCount) : 0,
      config: {
        maxSize: fileConfig.maxSize,
        deduplicate: fileConfig.deduplicate,
      }
    });
  } catch (error) {
    logger.error('Storage info retrieval error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to retrieve storage information',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Get a file thumbnail
 */
export async function getFileThumbnail(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();
    
    // Validate ID
    const validatedParams = fileIdSchema.safeParse({ id });
    if (!validatedParams.success) {
      return c.json({ error: 'Invalid file ID' }, 400);
    }
    
    // Check if user has access to this specific file
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    
    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        'files:read',
        tenantId
      );
      
      if (!hasAccess) {
        return c.json({ error: 'Access denied to this file' }, 403);
      }
    }
    
    // Get file thumbnail
    const result = await fileService.getFileThumbnail(id || '');
    
    if (!result) {
      return c.json({ error: 'Thumbnail not found' }, 404);
    }
    
    const { data, metadata } = result;
    
    // Return thumbnail
    return new Response(data, {
      headers: {
        'Content-Type': metadata.mimeType,
        'Content-Disposition': `inline; filename="thumb_${encodeURIComponent(metadata.originalName)}"`,
        'Content-Length': metadata.size.toString(),
        'Cache-Control': 'max-age=86400', // Cache thumbnails for 24 hours
      },
    });
  } catch (error) {
    logger.error('Thumbnail retrieval error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to retrieve thumbnail',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

/**
 * Get a file variant
 */
export async function getFileVariant(c: Context): Promise<Response> {
  try {
    const { id, variant } = c.req.param();
    
    // Validate ID and variant
    const validatedId = fileIdSchema.safeParse({ id });
    const validatedVariant = variantNameSchema.safeParse({ variant });
    
    if (!validatedId.success || !validatedVariant.success) {
      return c.json({ error: 'Invalid file ID or variant name' }, 400);
    }
    
    // Check if user has access to this specific file
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    
    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        'files:read',
        tenantId
      );
      
      if (!hasAccess) {
        return c.json({ error: 'Access denied to this file' }, 403);
      }
    }
    
    // Get file variant
    const result = await fileService.getFileVariant(id || '', variant || '');
    
    if (!result) {
      return c.json({ error: 'Variant not found' }, 404);
    }
    
    const { data, metadata } = result;
    
    // Return variant
    return new Response(data, {
      headers: {
        'Content-Type': metadata.mimeType,
        'Content-Disposition': `inline; filename="${variant}_${encodeURIComponent(metadata.originalName)}"`,
        'Content-Length': metadata.size.toString(),
        'Cache-Control': 'max-age=86400', // Cache variants for 24 hours
      },
    });
  } catch (error) {
    logger.error('Variant retrieval error', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
    
    return c.json({ 
      error: 'Failed to retrieve variant',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
}

// Export existing schemas for use in routes
export { uploadOptionsSchema, searchByTagsSchema, presignedUrlSchema }; 