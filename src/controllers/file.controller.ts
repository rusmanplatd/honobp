import { Context } from 'hono';
import { FileMetadata, FileUploadOptions, fileService } from '../services/file.service';
import { logger } from '../utils/observability';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';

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
        options.userId = user.id;
      }
      
      if (tenant?.id) {
        options.tenantId = tenant.id;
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
      
      // Get file
      const result = await fileService.getFile(id);
      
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
      const result = await fileService.getFile(id);
      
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
      
      // Delete file
      const success = await fileService.deleteFile(id);
      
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
        options.userId = user.id;
      }
      
      if (tenant?.id) {
        options.tenantId = tenant.id;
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
}

// Export singleton instance
export const fileController = new FileController(); 