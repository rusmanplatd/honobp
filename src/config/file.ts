import { env } from './env';

/**
 * File storage configuration
 */
export const fileConfig = {
  /**
   * Storage path for files
   */
  storagePath: env.FILE_STORAGE_PATH,
  
  /**
   * Maximum file size in bytes
   */
  maxSize: parseInt(env.FILE_MAX_SIZE),
  
  /**
   * Allowed file types (comma-separated MIME types or '*' for all)
   */
  allowedTypes: env.FILE_ALLOWED_TYPES === '*' 
    ? '*' 
    : env.FILE_ALLOWED_TYPES.split(',').map(type => type.trim()),
  
  /**
   * Whether to deduplicate files by content hash
   */
  deduplicate: env.FILE_DEDUPLICATE,
  
  /**
   * Storage type ('local' or 's3')
   */
  storageType: env.FILE_STORAGE_TYPE,
  
  /**
   * S3 configuration (if using S3 storage)
   */
  s3: {
    bucket: env.FILE_S3_BUCKET,
    region: env.FILE_S3_REGION,
    accessKey: env.FILE_S3_ACCESS_KEY,
    secretKey: env.FILE_S3_SECRET_KEY,
    endpoint: env.FILE_S3_ENDPOINT,
  },
  
  /**
   * Default cache TTL for file metadata (1 day)
   */
  metadataCacheTtl: 86400,
  
  /**
   * Cache namespace for files
   */
  cacheNamespace: 'files',
  
  /**
   * Permissions
   */
  permissions: {
    upload: 'files:upload',
    read: 'files:read',
    delete: 'files:delete',
    manage: 'files:manage',
  },
  
  /**
   * Default file upload options
   */
  defaultUploadOptions: {
    deduplicateByHash: true,
    maxSizeBytes: parseInt(env.FILE_MAX_SIZE),
  },
};

export default fileConfig; 