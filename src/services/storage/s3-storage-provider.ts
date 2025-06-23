import type { StorageProvider } from './storage-provider';
import { 
  S3Client, 
  PutObjectCommand, 
  GetObjectCommand, 
  DeleteObjectCommand,
  HeadObjectCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { logger } from '../../utils/observability';

/**
 * S3 storage provider configuration
 */
export interface S3StorageConfig {
  bucket: string;
  region: string;
  accessKey?: string;
  secretKey?: string;
  endpoint?: string;
}

/**
 * S3 storage provider for file storage
 */
export class S3StorageProvider implements StorageProvider {
  private client: S3Client;
  private bucket: string;
  
  /**
   * Create a new S3 storage provider
   * @param config S3 configuration
   */
  constructor(config: S3StorageConfig) {
    this.bucket = config.bucket;
    
    const clientConfig: any = {
      region: config.region,
    };
    
    // Add credentials if provided
    if (config.accessKey && config.secretKey) {
      clientConfig.credentials = {
        accessKeyId: config.accessKey,
        secretAccessKey: config.secretKey,
      };
    }
    
    // Add custom endpoint if provided (for MinIO, etc.)
    if (config.endpoint) {
      clientConfig.endpoint = config.endpoint;
    }
    
    this.client = new S3Client(clientConfig);
    
    logger.info('S3 storage provider initialized', { 
      bucket: this.bucket,
      region: config.region,
      endpoint: config.endpoint || 'default'
    });
  }
  
  /**
   * Store a file in S3
   * @param fileId Unique file ID
   * @param data File data
   * @param metadata File metadata
   * @returns Success status
   */
  async storeFile(fileId: string, data: Blob | Buffer, metadata: Record<string, any>): Promise<boolean> {
    try {
      // Convert data to buffer if it's a Blob
      const buffer = data instanceof Blob 
        ? Buffer.from(await data.arrayBuffer())
        : data;
      
      // Prepare metadata for S3
      const s3Metadata: Record<string, string> = {};
      
      // Convert metadata to string values for S3
      Object.entries(metadata).forEach(([key, value]) => {
        if (typeof value === 'string') {
          s3Metadata[key] = value;
        } else {
          s3Metadata[key] = JSON.stringify(value);
        }
      });
      
      // Upload to S3
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: fileId,
        Body: buffer,
        ContentType: metadata['mimeType'] || 'application/octet-stream',
        Metadata: s3Metadata,
      });
      
      await this.client.send(command);
      return true;
    } catch (error) {
      logger.error('Failed to store file in S3', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId,
        bucket: this.bucket
      });
      return false;
    }
  }
  
  /**
   * Retrieve a file from S3
   * @param fileId Unique file ID
   * @returns File data or null if not found
   */
  async retrieveFile(fileId: string): Promise<Blob | null> {
    try {
      // Check if object exists
      try {
        const headCommand = new HeadObjectCommand({
          Bucket: this.bucket,
          Key: fileId,
        });
        await this.client.send(headCommand);
      } catch (error) {
        // Object doesn't exist
        return null;
      }
      
      // Get object
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: fileId,
      });
      
      const response = await this.client.send(command);
      
      if (!response.Body) {
        return null;
      }
      
      // Convert to Blob
      const arrayBuffer = await response.Body.transformToByteArray();
      return new Blob([arrayBuffer], { 
        type: response.ContentType || 'application/octet-stream' 
      });
    } catch (error) {
      logger.error('Failed to retrieve file from S3', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId,
        bucket: this.bucket
      });
      return null;
    }
  }
  
  /**
   * Delete a file from S3
   * @param fileId Unique file ID
   * @returns Success status
   */
  async deleteFile(fileId: string): Promise<boolean> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: fileId,
      });
      
      await this.client.send(command);
      return true;
    } catch (error) {
      logger.error('Failed to delete file from S3', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId,
        bucket: this.bucket
      });
      return false;
    }
  }
  
  /**
   * Generate a presigned URL for direct file access
   * @param fileId Unique file ID
   * @param expiresInSeconds URL expiration time in seconds (default: 3600)
   * @returns Presigned URL or null if error
   */
  async getPresignedUrl(fileId: string, expiresInSeconds = 3600): Promise<string | null> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: fileId,
      });
      
      const url = await getSignedUrl(this.client, command, { 
        expiresIn: expiresInSeconds 
      });
      
      return url;
    } catch (error) {
      logger.error('Failed to generate presigned URL', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        fileId,
        bucket: this.bucket
      });
      return null;
    }
  }
} 