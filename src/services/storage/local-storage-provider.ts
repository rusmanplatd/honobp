import type { StorageProvider } from "./storage-provider";
import path from "path";
import { logger } from "../../utils/observability";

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
        await import("fs/promises").then((fs) =>
          fs.mkdir(this.baseStoragePath, { recursive: true }),
        );
        logger.info("Created storage directory", {
          path: this.baseStoragePath,
        });
      }
    } catch (error) {
      logger.error("Failed to ensure storage directory exists", {
        error: error instanceof Error ? error.message : "Unknown error",
        path: this.baseStoragePath,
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
  async storeFile(
    fileId: string,
    data: Blob | Buffer,
    metadata: Record<string, any>,
  ): Promise<boolean> {
    try {
      const filePath = this.getFilePath(fileId);
      await Bun.write(filePath, data);
      return true;
    } catch (error) {
      logger.error("Failed to store file locally", {
        error: error instanceof Error ? error.message : "Unknown error",
        fileId,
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
      logger.error("Failed to retrieve file locally", {
        error: error instanceof Error ? error.message : "Unknown error",
        fileId,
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
      await import("fs/promises").then((fs) => fs.unlink(filePath));
      return true;
    } catch (error) {
      logger.error("Failed to delete file locally", {
        error: error instanceof Error ? error.message : "Unknown error",
        fileId,
      });
      return false;
    }
  }

  /**
   * Generate a URL for direct file access
   * This is a simplified implementation for local development
   * @param fileId Unique file ID
   * @param expiresInSeconds URL expiration time in seconds (not used for local storage)
   * @returns URL to access the file
   */
  async getPresignedUrl(
    fileId: string,
    expiresInSeconds = 3600,
  ): Promise<string | null> {
    try {
      const filePath = this.getFilePath(fileId);
      const file = Bun.file(filePath);
      const exists = await file.exists();

      if (!exists) {
        return null;
      }

      // In a real implementation with a web server, this would be a URL to a route
      // that serves the file. For local development, we'll return a file:// URL
      // or a relative URL to a file serving endpoint

      // Option 1: file:// URL (only works for local access)
      // return `file://${filePath}`;

      // Option 2: URL to a file serving endpoint (more realistic)
      return `/api/files/${fileId}?access_token=${this.generateTemporaryToken(fileId, expiresInSeconds)}`;
    } catch (error) {
      logger.error("Failed to generate URL for local file", {
        error: error instanceof Error ? error.message : "Unknown error",
        fileId,
      });
      return null;
    }
  }

  /**
   * Generate a temporary token for file access
   * This is a simplified implementation for demonstration purposes
   * In a real application, use a proper JWT or signed URL
   * @param fileId File ID
   * @param expiresInSeconds Expiration time in seconds
   * @returns Temporary access token
   */
  private generateTemporaryToken(
    fileId: string,
    expiresInSeconds: number,
  ): string {
    const expiration = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const payload = {
      fileId,
      exp: expiration,
    };

    // In a real implementation, sign this with a secret key
    // For demonstration, we'll use base64 encoding
    return Buffer.from(JSON.stringify(payload)).toString("base64");
  }
}
