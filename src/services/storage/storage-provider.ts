/**
 * Storage provider interface for file storage abstraction
 */
export interface StorageProvider {
  /**
   * Store a file
   * @param fileId Unique file ID
   * @param data File data
   * @param metadata File metadata
   * @returns Success status
   */
  storeFile(
    fileId: string,
    data: Blob | Buffer,
    metadata: Record<string, any>,
  ): Promise<boolean>;

  /**
   * Retrieve a file
   * @param fileId Unique file ID
   * @returns File data or null if not found
   */
  retrieveFile(fileId: string): Promise<Blob | null>;

  /**
   * Delete a file
   * @param fileId Unique file ID
   * @returns Success status
   */
  deleteFile(fileId: string): Promise<boolean>;

  /**
   * Generate a presigned URL for direct file access
   * @param fileId Unique file ID
   * @param expiresInSeconds URL expiration time in seconds
   * @returns Presigned URL or null if not supported
   */
  getPresignedUrl?(
    fileId: string,
    expiresInSeconds?: number,
  ): Promise<string | null>;
}
