import type { StorageProvider } from './storage-provider';
import { LocalStorageProvider } from './local-storage-provider';
import { S3StorageProvider } from './s3-storage-provider';
import type { S3StorageConfig } from './s3-storage-provider';
import { fileConfig } from '../../config/file';
import { logger } from '../../utils/observability';

/**
 * Storage factory for creating and managing storage providers
 */
export class StorageFactory {
  private static instance: StorageFactory;
  private provider: StorageProvider;
  
  private constructor() {
    this.provider = this.createProvider();
    logger.info('Storage factory initialized', { 
      storageType: fileConfig.storageType 
    });
  }
  
  /**
   * Get singleton instance
   */
  public static getInstance(): StorageFactory {
    if (!StorageFactory.instance) {
      StorageFactory.instance = new StorageFactory();
    }
    return StorageFactory.instance;
  }
  
  /**
   * Get the current storage provider
   */
  public getProvider(): StorageProvider {
    return this.provider;
  }
  
  /**
   * Create a storage provider based on configuration
   */
  private createProvider(): StorageProvider {
    switch (fileConfig.storageType) {
      case 's3':
        if (!fileConfig.s3.bucket) {
          logger.error('S3 bucket not configured, falling back to local storage');
          return new LocalStorageProvider(fileConfig.storagePath);
        }
        
        const s3Config: S3StorageConfig = {
          bucket: fileConfig.s3.bucket,
          region: fileConfig.s3.region || 'us-east-1',
          accessKey: fileConfig.s3.accessKey,
          secretKey: fileConfig.s3.secretKey,
          endpoint: fileConfig.s3.endpoint,
        };
        
        return new S3StorageProvider(s3Config);
        
      case 'local':
      default:
        return new LocalStorageProvider(fileConfig.storagePath);
    }
  }
}

/**
 * Get the current storage provider
 */
export const getStorageProvider = (): StorageProvider => {
  return StorageFactory.getInstance().getProvider();
}; 