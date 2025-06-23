import { logger } from '../utils/observability';
import { cacheEvents, CacheEventType } from '../utils/cache';
import { getCache } from '../utils/cache';
import { fileConfig } from '../config/file';
import { nanoid } from 'nanoid';
import crypto from 'crypto';
import { getStorageProvider } from './storage/storage-factory';
import * as permissionService from './permission.service';

/**
 * File metadata interface
 */
export interface FileMetadata {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  hash: string;
  createdAt: Date;
  tenantId?: string;
  userId?: string;
  tags?: string[];
  metadata?: Record<string, any>;
  storageType?: string;
}

/**
 * File upload options
 */
export interface FileUploadOptions {
  tenantId?: string;
  userId?: string;
  tags?: string[];
  metadata?: Record<string, any>;
  ttl?: number; // Time to live in seconds
  deduplicateByHash?: boolean;
  validateMimeType?: string[];
  maxSizeBytes?: number;
}

/**
 * File service for handling file operations
 */
export class FileService {
  private static instance: FileService;
  private cache = getCache(fileConfig.cacheNamespace);
  private storageProvider = getStorageProvider();
  
  private constructor() {
    logger.info('File service initialized', { storageType: fileConfig.storageType });
  }
  
  /**
   * Get singleton instance
   */
  public static getInstance(): FileService {
    if (!FileService.instance) {
      FileService.instance = new FileService();
    }
    return FileService.instance;
  }
  
  /**
   * Upload a file
   * @param file File data (Blob or Buffer)
   * @param filename Original filename
   * @param options Upload options
   * @returns File metadata
   */
  public async uploadFile(
    file: Blob | Buffer,
    filename: string,
    options: FileUploadOptions = {}
  ): Promise<FileMetadata> {
    try {
      // Validate file
      this.validateFile(file, filename, options);
      
      // Generate unique ID
      const fileId = nanoid();
      
      // Calculate file hash for deduplication
      const hash = await this.calculateHash(file);
      
      // Check for duplicate if enabled
      if (options.deduplicateByHash) {
        const existingFile = await this.findFileByHash(hash);
        if (existingFile) {
          logger.info('Found duplicate file by hash', { hash, originalFile: existingFile.id });
          return existingFile;
        }
      }
      
      // Get file size and mime type
      const size = file instanceof Blob ? file.size : file.length;
      const mimeType = file instanceof Blob ? file.type : this.getMimeTypeFromFilename(filename);
      
      // Create metadata
      const metadata: FileMetadata = {
        id: fileId,
        originalName: filename,
        mimeType,
        size,
        hash,
        createdAt: new Date(),
        tenantId: options.tenantId,
        userId: options.userId,
        tags: options.tags,
        metadata: options.metadata,
        storageType: fileConfig.storageType
      };
      
      // Store file using storage provider
      const success = await this.storageProvider.storeFile(fileId, file, {
        contentType: mimeType,
        ...metadata
      });
      
      if (!success) {
        throw new Error('Failed to store file');
      }
      
      // Store metadata in cache
      await this.cache.set(`file:${fileId}`, metadata, options.ttl);
      
      // Store hash reference for deduplication
      await this.cache.set(`file:hash:${hash}`, fileId, options.ttl);
      
      // Emit event
      cacheEvents.emit(CacheEventType.SET, { 
        key: `file:${fileId}`, 
        prefix: 'files',
        tags: options.tags
      });
      
      logger.info('File uploaded successfully', { 
        id: fileId, 
        size, 
        mimeType,
        tenantId: options.tenantId
      });
      
      return metadata;
    } catch (error) {
      logger.error('Failed to upload file', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        filename
      });
      throw error;
    }
  }
  
  /**
   * Get a file by ID
   * @param fileId File ID
   * @returns File data and metadata
   */
  public async getFile(fileId: string): Promise<{ data: Blob; metadata: FileMetadata } | null> {
    try {
      // Get metadata from cache
      const metadata = await this.cache.get<FileMetadata>(`file:${fileId}`);
      
      if (!metadata) {
        logger.warn('File metadata not found', { fileId });
        return null;
      }
      
      // Retrieve file using storage provider
      const data = await this.storageProvider.retrieveFile(fileId);
      
      if (!data) {
        logger.warn('File not found in storage', { fileId });
        return null;
      }
      
      // Emit event
      cacheEvents.emit(CacheEventType.HIT, { 
        key: `file:${fileId}`, 
        prefix: 'files' 
      });
      
      return { data, metadata };
    } catch (error) {
      logger.error('Failed to get file', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId
      });
      return null;
    }
  }
  
  /**
   * Delete a file
   * @param fileId File ID
   * @returns Success status
   */
  public async deleteFile(fileId: string): Promise<boolean> {
    try {
      // Get metadata from cache
      const metadata = await this.cache.get<FileMetadata>(`file:${fileId}`);
      
      if (!metadata) {
        logger.warn('File metadata not found for deletion', { fileId });
        return false;
      }
      
      // Delete file using storage provider
      const success = await this.storageProvider.deleteFile(fileId);
      
      if (!success) {
        logger.warn('Failed to delete file from storage', { fileId });
        return false;
      }
      
      // Delete metadata from cache
      await this.cache.del(`file:${fileId}`);
      
      // Delete hash reference
      if (metadata.hash) {
        await this.cache.del(`file:hash:${metadata.hash}`);
      }
      
      // Emit event
      cacheEvents.emit(CacheEventType.DELETE, { 
        key: `file:${fileId}`, 
        prefix: 'files' 
      });
      
      logger.info('File deleted successfully', { fileId });
      
      return true;
    } catch (error) {
      logger.error('Failed to delete file', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId
      });
      return false;
    }
  }
  
  /**
   * Generate a presigned URL for direct file access (S3 only)
   * @param fileId File ID
   * @param expiresInSeconds URL expiration time in seconds
   * @returns Presigned URL or null if not supported
   */
  public async getPresignedUrl(fileId: string, expiresInSeconds = 3600): Promise<string | null> {
    try {
      // Check if storage provider supports presigned URLs
      if (!this.storageProvider.getPresignedUrl) {
        logger.info('Presigned URLs not supported by current storage provider', { 
          storageType: fileConfig.storageType 
        });
        return null;
      }
      
      // Get metadata from cache to verify file exists
      const metadata = await this.cache.get<FileMetadata>(`file:${fileId}`);
      
      if (!metadata) {
        logger.warn('File metadata not found for presigned URL', { fileId });
        return null;
      }
      
      // Generate presigned URL
      const url = await this.storageProvider.getPresignedUrl(fileId, expiresInSeconds);
      
      if (!url) {
        logger.warn('Failed to generate presigned URL', { fileId });
        return null;
      }
      
      logger.info('Generated presigned URL', { fileId, expiresIn: expiresInSeconds });
      
      return url;
    } catch (error) {
      logger.error('Failed to generate presigned URL', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId
      });
      return null;
    }
  }

  /**
   * Find a file by hash
   * @param hash File hash
   * @returns File metadata or null if not found
   */
  public async findFileByHash(hash: string): Promise<FileMetadata | null> {
    try {
      const fileId = await this.cache.get<string>(`file:hash:${hash}`);
      
      if (!fileId) {
        return null;
      }
      
      const metadata = await this.cache.get<FileMetadata>(`file:${fileId}`);
      
      if (!metadata) {
        // Clean up orphaned hash reference
        await this.cache.del(`file:hash:${hash}`);
        return null;
      }
      
      return metadata;
    } catch (error) {
      logger.error('Failed to find file by hash', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        hash
      });
      return null;
    }
  }
  
  /**
   * Find files by tags
   * @param tags Tags to search for
   * @param options Search options
   * @returns Array of file metadata
   */
  public async findFilesByTags(
    tags: string[], 
    options: { tenantId?: string; userId?: string } = {}
  ): Promise<FileMetadata[]> {
    try {
      // This is a simplified implementation
      // In a real application, you would use a database or search engine
      // to find files by tags more efficiently
      
      // For now, we'll just scan all keys with the 'files' prefix
      const keys = await this.cache.keys('file:*');
      const results: FileMetadata[] = [];
      
      for (const key of keys) {
        if (!key.startsWith('file:') || key.includes('hash:')) {
          continue;
        }
        
        const metadata = await this.cache.get<FileMetadata>(key);
        
        if (!metadata) {
          continue;
        }
        
        // Check if file has all the requested tags
        if (!metadata.tags || !tags.every(tag => metadata.tags?.includes(tag))) {
          continue;
        }
        
        // Filter by tenant if specified
        if (options.tenantId && metadata.tenantId !== options.tenantId) {
          continue;
        }
        
        // Filter by user if specified
        if (options.userId && metadata.userId !== options.userId) {
          continue;
        }
        
        results.push(metadata);
      }
      
      return results;
    } catch (error) {
      logger.error('Failed to find files by tags', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        tags
      });
      return [];
    }
  }
  
  /**
   * Calculate hash of file content
   * @param file File data
   * @returns SHA-256 hash
   */
  private async calculateHash(file: Blob | Buffer): Promise<string> {
    try {
      const hash = crypto.createHash('sha256');
      
      if (file instanceof Blob) {
        const buffer = Buffer.from(await file.arrayBuffer());
        hash.update(buffer);
      } else {
        hash.update(file);
      }
      
      return hash.digest('hex');
    } catch (error) {
      logger.error('Failed to calculate file hash', { 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }
  
  /**
   * Validate file
   * @param file File data
   * @param filename Original filename
   * @param options Upload options
   */
  private validateFile(file: Blob | Buffer, filename: string, options: FileUploadOptions): void {
    // Validate file size
    const size = file instanceof Blob ? file.size : file.length;
    const maxSize = options.maxSizeBytes || fileConfig.maxSize;
    
    if (size > maxSize) {
      throw new Error(`File size exceeds maximum allowed size (${size} > ${maxSize})`);
    }
    
    // Validate MIME type if specified
    if (options.validateMimeType && options.validateMimeType.length > 0) {
      const mimeType = file instanceof Blob ? file.type : this.getMimeTypeFromFilename(filename);
      
      if (!options.validateMimeType.includes(mimeType)) {
        throw new Error(`File type ${mimeType} is not allowed`);
      }
    } else if (fileConfig.allowedTypes !== '*') {
      // Check against global allowed types
      const mimeType = file instanceof Blob ? file.type : this.getMimeTypeFromFilename(filename);
      const allowedTypes = Array.isArray(fileConfig.allowedTypes) ? fileConfig.allowedTypes : [];
      
      if (!allowedTypes.includes(mimeType)) {
        throw new Error(`File type ${mimeType} is not allowed`);
      }
    }
  }
  
  /**
   * Get MIME type from filename
   * @param filename Filename
   * @returns MIME type
   */
  private getMimeTypeFromFilename(filename: string): string {
    const extension = filename.split('.').pop()?.toLowerCase();
    
    // Simple MIME type mapping
    const mimeTypes: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'svg': 'image/svg+xml',
      'pdf': 'application/pdf',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ppt': 'application/vnd.ms-powerpoint',
      'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'txt': 'text/plain',
      'csv': 'text/csv',
      'html': 'text/html',
      'css': 'text/css',
      'js': 'application/javascript',
      'json': 'application/json',
      'xml': 'application/xml',
      'zip': 'application/zip',
      'tar': 'application/x-tar',
      'gz': 'application/gzip',
      'mp3': 'audio/mpeg',
      'mp4': 'video/mp4',
      'webm': 'video/webm',
      'ogg': 'audio/ogg',
      'wav': 'audio/wav',
    };
    
    return extension && mimeTypes[extension] 
      ? mimeTypes[extension] 
      : 'application/octet-stream';
  }

  /**
   * Get all file keys from cache
   * @returns Array of file IDs
   */
  public async getAllFileKeys(): Promise<string[]> {
    try {
      const keys = await this.cache.keys('file:*');
      
      // Filter out hash keys and extract file IDs
      return keys
        .filter(key => key.startsWith('file:') && !key.includes('hash:'))
        .map(key => key.replace('file:', ''));
    } catch (error) {
      logger.error('Failed to get all file keys', { 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      return [];
    }
  }

  /**
   * Get file metadata by ID
   * @param fileId File ID
   * @returns File metadata or null if not found
   */
  public async getFileMetadata(fileId: string): Promise<FileMetadata | null> {
    try {
      return await this.cache.get<FileMetadata>(`file:${fileId}`);
    } catch (error) {
      logger.error('Failed to get file metadata', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId
      });
      return null;
    }
  }

  /**
   * Check if a user has access to a file based on roles and permissions
   * @param fileId File ID
   * @param userId User ID
   * @param requiredPermission Permission required (read, write, delete)
   * @param tenantId Optional tenant ID
   * @returns Boolean indicating if user has access
   */
  public async checkFileAccess(
    fileId: string,
    userId: number,
    requiredPermission: string,
    tenantId?: number
  ): Promise<boolean> {
    try {
      // Get file metadata
      const metadata = await this.getFileMetadata(fileId);
      
      if (!metadata) {
        logger.warn('File not found when checking access', { fileId });
        return false;
      }
      
      // Check if user has admin permissions
      const isAdmin = await permissionService.userHasPermission(userId, 'files:admin', tenantId);
      if (isAdmin) {
        return true;
      }
      
      // Check if user has the specific permission required
      const hasPermission = await permissionService.userHasPermission(userId, requiredPermission, tenantId);
      if (!hasPermission) {
        return false;
      }
      
      // If file belongs to a tenant, check tenant access
      if (metadata.tenantId && tenantId) {
        // If tenants don't match and user doesn't have cross-tenant access
        if (metadata.tenantId !== String(tenantId) && 
            !(await permissionService.userHasPermission(userId, 'files:cross-tenant', tenantId))) {
          return false;
        }
      }
      
      // If file has a specific owner, check ownership or if user has access to other users' files
      if (metadata.userId && metadata.userId !== String(userId)) {
        const canAccessOthersFiles = await permissionService.userHasPermission(
          userId, 
          'files:access-others', 
          tenantId
        );
        
        if (!canAccessOthersFiles) {
          return false;
        }
      }
      
      // Check if file has specific access control tags
      if (metadata.tags && metadata.tags.length > 0) {
        // If file has restricted tag, check if user has permission for that tag
        const restrictedTags = metadata.tags.filter(tag => tag.startsWith('restricted:'));
        
        if (restrictedTags.length > 0) {
          // Check if user has permission for any of the restricted tags
          const tagPermissions = restrictedTags.map(tag => `files:access:${tag}`);
          const hasTagAccess = await permissionService.userHasAnyPermission(userId, tagPermissions, tenantId);
          
          if (!hasTagAccess) {
            return false;
          }
        }
      }
      
      // All checks passed
      return true;
    } catch (error) {
      logger.error('Error checking file access', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        fileId,
        userId,
        requiredPermission
      });
      return false;
    }
  }
}

// Export singleton instance
export const fileService = FileService.getInstance(); 