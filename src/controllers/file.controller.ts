import type { Context } from 'hono';
import { fileService } from '../services/file.service';
import type { FileMetadata, FileUploadOptions } from '../services/file.service';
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
});

const fileIdSchema = z.object({
  id: z.string().min(1),
});

const searchByTagsSchema = z.object({
  tags: z.array(z.string()).min(1),
});

const presignedUrlSchema = z.object({
  expiresIn: z.number().optional(),
});

/**
 * File controller for handling file operations
 */
export class FileController {
  /**
   * Upload a file
   */
  async uploadFile(c: Context): Promise<Response> {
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
  async getFile(c: Context): Promise<Response> {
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
          'files:read' as 'files:read' | 'files:write' | 'files:delete',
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
  async getFileMetadata(c: Context): Promise<Response> {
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
  async deleteFile(c: Context): Promise<Response> {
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
          'files:delete' as 'files:read' | 'files:write' | 'files:delete',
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
  async searchFilesByTags(c: Context): Promise<Response> {
    try {
      const body = await c.req.json();
      
      // Validate request body
      const validatedBody = searchByTagsSchema.safeParse(body);
      if (!validatedBody.success) {
        return c.json({ 
          error: 'Invalid request body', 
          details: validatedBody.error.errors 
        }, 400);
      }
      
      const { tags } = validatedBody.data;
      
      // Get user and tenant context if available
      const user = c.get('user');
      const tenant = c.get('tenant');
      
      const options: { userId?: string; tenantId?: string } = {};
      
      if (user?.id) {
        options.userId = String(user.id);
      }
      
      if (tenant?.id) {
        options.tenantId = String(tenant.id);
      }
      
      // Search files
      const files = await fileService.findFilesByTags(tags, options);
      
      return c.json({ 
        success: true, 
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
  async getPresignedUrl(c: Context): Promise<Response> {
    try {
      // Only available for S3 storage
      if (fileConfig.storageType !== 's3') {
        return c.json({ 
          error: 'Presigned URLs are only available with S3 storage' 
        }, 400);
      }
      
      const { id } = c.req.param();
      
      // Validate ID
      const validatedParams = fileIdSchema.safeParse({ id });
      if (!validatedParams.success) {
        return c.json({ error: 'Invalid file ID' }, 400);
      }
      
      // Get request body for expiration time
      let expiresIn = 3600; // Default: 1 hour
      
      try {
        const body = await c.req.json();
        const validatedBody = presignedUrlSchema.safeParse(body);
        
        if (validatedBody.success && validatedBody.data.expiresIn) {
          expiresIn = validatedBody.data.expiresIn;
        }
      } catch (e) {
        // Use default if body parsing fails
      }
      
      // Generate presigned URL
      const url = await fileService.getPresignedUrl(id || '', expiresIn);
      
      if (!url) {
        return c.json({ error: 'Failed to generate presigned URL' }, 500);
      }
      
      return c.json({ 
        success: true, 
        url,
        expiresIn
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
   * Get storage information
   */
  async getStorageInfo(c: Context): Promise<Response> {
    try {
      // Get total files and size from cache
      const keys = await fileService.getAllFileKeys();
      let totalSize = 0;
      
      // Calculate total size
      for (const key of keys) {
        const metadata = await fileService.getFileMetadata(key);
        if (metadata) {
          totalSize += metadata.size;
        }
      }
      
      // Return storage information
      return c.json({
        success: true,
        storageType: fileConfig.storageType,
        totalFiles: keys.length,
        totalSize,
        ...(fileConfig.storageType === 's3' ? { bucket: fileConfig.s3.bucket } : {})
      });
    } catch (error) {
      logger.error('Storage info error', { 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      
      return c.json({ 
        error: 'Failed to get storage information',
        message: error instanceof Error ? error.message : 'Unknown error'
      }, 500);
    }
  }
}

// Export controller instance
export const fileController = new FileController(); 