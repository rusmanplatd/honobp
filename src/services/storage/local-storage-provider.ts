import type { StorageProvider } from './storage-provider';
import path from 'path';
import { logger } from '../../utils/observability';

/**
 * Local file system storage provider
 */
export class LocalStorageProvider implements StorageProvider {
  private baseStoragePath: string;
  
  /**
   * Create a new local storage provider
   * @param baseStoragePath Base path for file storage
   */
  constructor(baseStoragePath: string) {
    this.baseStoragePath = baseStoragePath;
    this.ensureStorageDirectory();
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
   * Get file path for a file ID
   * @param fileId File ID
   * @returns File path
   */
  private getFilePath(fileId: string): string {
    return path.join(this.baseStoragePath, fileId);
  }
  
  /**
   * Store a file
   * @param fileId Unique file ID
   * @param data File data
   * @param metadata File metadata
   * @returns Success status
   */
  async storeFile(fileId: string, data: Blob | Buffer, metadata: Record<string, any>): Promise<boolean> {
    try {
      const filePath = this.getFilePath(fileId);
      await Bun.write(filePath, data);
      return true;
    } catch (error) {
      logger.error('Failed to store file locally', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId
      });
      return false;
    }
  }
  
  /**
   * Retrieve a file
   * @param fileId Unique file ID
   * @returns File data or null if not found
   */
  async retrieveFile(fileId: string): Promise<Blob | null> {
    try {
      const filePath = this.getFilePath(fileId);
      const file = Bun.file(filePath);
      const exists = await file.exists();
      
      if (!exists) {
        return null;
      }
      
      const arrayBuffer = await file.arrayBuffer();
      return new Blob([arrayBuffer]);
    } catch (error) {
      logger.error('Failed to retrieve file locally', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId
      });
      return null;
    }
  }
  
  /**
   * Delete a file
   * @param fileId Unique file ID
   * @returns Success status
   */
  async deleteFile(fileId: string): Promise<boolean> {
    try {
      const filePath = this.getFilePath(fileId);
      await import('fs/promises').then(fs => fs.unlink(filePath));
      return true;
    } catch (error) {
      logger.error('Failed to delete file locally', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId
      });
      return false;
    }
  }
} 