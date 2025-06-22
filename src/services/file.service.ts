import { logger } from '../utils/observability';
import { cacheEvents, CacheEventType } from '../utils/cache';
import { getCache } from '../utils/cache';
import { fileConfig } from '../config/file';
import { nanoid } from 'nanoid';
import path from 'path';
import crypto from 'crypto';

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
  private baseStoragePath: string;
  private cache = getCache(fileConfig.cacheNamespace);
  
  private constructor() {
    // Use the file storage path from file config
    this.baseStoragePath = fileConfig.storagePath;
    
    // Ensure storage directory exists
    this.ensureStorageDirectory();
    
    logger.info('File service initialized', { storagePath: this.baseStoragePath });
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
   * Ensure storage directory exists
   */
  private async ensureStorageDirectory(): Promise<void> {
    try {
      // Check if directory exists
      const file = Bun.file(this.baseStoragePath);
      const exists = await file.exists();
      
      if (!exists) {
        // Create directory using Node's fs.mkdir
        await import('fs/promises').then(fs => 
          fs.mkdir(this.baseStoragePath, { recursive: true })
        );
        logger.info('Created storage directory', { path: this.baseStoragePath });
      }
    } catch (error) {
      logger.error('Failed to ensure storage directory exists', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        path: this.baseStoragePath
      });
    }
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
      
      // Determine file path
      const filePath = this.getFilePath(fileId);
      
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
        metadata: options.metadata
      };
      
      // Write file to disk
      await Bun.write(filePath, file);
      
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
      
      // Get file path
      const filePath = this.getFilePath(fileId);
      
      // Read file
      const file = Bun.file(filePath);
      const exists = await file.exists();
      
      if (!exists) {
        logger.warn('File not found on disk', { fileId, path: filePath });
        return null;
      }
      
      // Read file data
      const data = await file.arrayBuffer().then(buffer => new Blob([buffer], { type: metadata.mimeType }));
      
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
      
      // Get file path
      const filePath = this.getFilePath(fileId);
      
      // Delete file from disk using Node's fs.unlink
      try {
        await import('fs/promises').then(fs => 
          fs.unlink(filePath)
        );
      } catch (e) {
        logger.warn('Failed to delete file from disk', { 
          fileId, 
          path: filePath,
          error: e instanceof Error ? e.message : 'Unknown error'
        });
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
   * Find a file by hash
   * @param hash File hash
   * @returns File metadata if found
   */
  public async findFileByHash(hash: string): Promise<FileMetadata | null> {
    try {
      // Get file ID from hash
      const fileId = await this.cache.get<string>(`file:hash:${hash}`);
      
      if (!fileId) {
        return null;
      }
      
      // Get metadata from cache
      const metadata = await this.cache.get<FileMetadata>(`file:${fileId}`);
      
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
      // In a real-world scenario, you would use a database for this
      const results: FileMetadata[] = [];
      
      // For now, we'll return an empty array
      // In a real implementation, you would query your database
      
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
   * Get file path
   * @param fileId File ID
   * @returns Full file path
   */
  private getFilePath(fileId: string): string {
    return path.join(this.baseStoragePath, fileId);
  }
  
  /**
   * Calculate file hash
   * @param file File data
   * @returns SHA-256 hash
   */
  private async calculateHash(file: Blob | Buffer): Promise<string> {
    try {
      const data = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : file;
      const hash = crypto.createHash('sha256');
      hash.update(data);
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
    // Check file size
    const size = file instanceof Blob ? file.size : file.length;
    
    if (options.maxSizeBytes && size > options.maxSizeBytes) {
      throw new Error(`File size exceeds maximum allowed size (${options.maxSizeBytes} bytes)`);
    }
    
    // Check MIME type
    if (options.validateMimeType && options.validateMimeType.length > 0) {
      const mimeType = file instanceof Blob 
        ? file.type 
        : this.getMimeTypeFromFilename(filename);
      
      if (!options.validateMimeType.includes(mimeType)) {
        throw new Error(`Invalid file type: ${mimeType}. Allowed types: ${options.validateMimeType.join(', ')}`);
      }
    }
  }
  
  /**
   * Get MIME type from filename
   * @param filename Filename
   * @returns MIME type
   */
  private getMimeTypeFromFilename(filename: string): string {
    const extension = path.extname(filename).toLowerCase();
    
    // Basic MIME type mapping
    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.ppt': 'application/vnd.ms-powerpoint',
      '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      '.txt': 'text/plain',
      '.csv': 'text/csv',
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.xml': 'application/xml',
      '.zip': 'application/zip',
      '.mp3': 'audio/mpeg',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.avi': 'video/x-msvideo',
      '.mov': 'video/quicktime',
    };
    
    return mimeTypes[extension] || 'application/octet-stream';
  }
}

// Export singleton instance
export const fileService = FileService.getInstance(); 