import { logger } from "../utils/observability";
import { cacheEvents, CacheEventType } from "../utils/cache";
import { getCache } from "../utils/cache";
import { fileConfig } from "../config/file";
import { nanoid } from "nanoid";
import crypto from "crypto";
import { getStorageProvider } from "./storage/storage-factory";
import * as permissionService from "./permission.service";
import sharp from "sharp";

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
  width?: number;
  height?: number;
  thumbnailId?: string;
  variants?: Record<string, string>; // Map of variant name to file ID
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
  processImage?: boolean; // Whether to process image files
  generateThumbnail?: boolean; // Whether to generate thumbnail for image files
  thumbnailSize?: { width: number; height: number }; // Thumbnail dimensions
  imageVariants?: ImageVariant[]; // Image variants to generate
}

/**
 * Image processing options
 */
export interface ImageProcessingOptions {
  resize?: {
    width?: number;
    height?: number;
    fit?: "cover" | "contain" | "fill" | "inside" | "outside";
  };
  format?: "jpeg" | "png" | "webp" | "avif";
  quality?: number;
  blur?: number;
  sharpen?: number;
  grayscale?: boolean;
  rotate?: number;
}

/**
 * Image variant definition
 */
export interface ImageVariant {
  name: string;
  options: ImageProcessingOptions;
}

// Initialize cache and storage provider
const fileCache = getCache(fileConfig.cacheNamespace);
const storageProvider = getStorageProvider();

// Log initialization
logger.info("File service initialized", {
  storageType: fileConfig.storageType,
});

/**
 * Upload a file
 * @param file File data (Blob or Buffer)
 * @param filename Original filename
 * @param options Upload options
 * @returns File metadata
 */
export async function uploadFile(
  file: Blob | Buffer,
  filename: string,
  options: FileUploadOptions = {},
): Promise<FileMetadata> {
  try {
    // Validate file
    validateFile(file, filename, options);

    // Generate unique ID
    const fileId = nanoid();

    // Calculate file hash for deduplication
    const hash = await calculateHash(file);

    // Check for duplicate if enabled
    if (options.deduplicateByHash) {
      const existingFile = await findFileByHash(hash);
      if (existingFile) {
        logger.info("Found duplicate file by hash", {
          hash,
          originalFile: existingFile.id,
        });
        return existingFile;
      }
    }

    // Get file size and mime type
    const size = file instanceof Blob ? file.size : file.length;
    const mimeType =
      file instanceof Blob ? file.type : getMimeTypeFromFilename(filename);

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
      storageType: fileConfig.storageType,
    };

    // Process image if enabled and file is an image
    if (options.processImage && isImageFile(mimeType)) {
      try {
        const processedData = await processImage(file, {
          resize: { width: 1920, height: 1080, fit: "inside" }, // Default resize to HD
          quality: 80, // Default quality
        });

        // Update file with processed version
        file = processedData.data;

        // Update metadata with image dimensions
        metadata.width = processedData.info.width;
        metadata.height = processedData.info.height;
        metadata.size = processedData.data.length;

        // Generate thumbnail if enabled
        if (options.generateThumbnail) {
          const thumbnailSize = options.thumbnailSize || {
            width: 200,
            height: 200,
          };
          const thumbnail = await generateThumbnail(file, thumbnailSize);

          if (thumbnail) {
            // Store thumbnail
            const thumbnailId = `${fileId}_thumb`;
            const thumbnailSuccess = await storageProvider.storeFile(
              thumbnailId,
              thumbnail.data,
              {
                contentType: mimeType,
                originalName: `thumb_${filename}`,
                metadata: metadata,
              },
            );

            if (thumbnailSuccess) {
              metadata.thumbnailId = thumbnailId;
            }
          }
        }

        // Generate image variants if specified
        if (options.imageVariants && options.imageVariants.length > 0) {
          metadata.variants = {};

          for (const variant of options.imageVariants) {
            try {
              const variantData = await processImage(file, variant.options);
              const variantId = `${fileId}_${variant.name}`;

              // Store variant
              const variantSuccess = await storageProvider.storeFile(
                variantId,
                variantData.data,
                {
                  contentType:
                    variantData.info.format === "jpeg"
                      ? "image/jpeg"
                      : variantData.info.format === "png"
                        ? "image/png"
                        : variantData.info.format === "webp"
                          ? "image/webp"
                          : variantData.info.format === "avif"
                            ? "image/avif"
                            : mimeType,
                  originalName: `${variant.name}_${filename}`,
                  metadata: metadata,
                },
              );

              if (variantSuccess) {
                metadata.variants[variant.name] = variantId;
              }
            } catch (error) {
              logger.error("Failed to generate image variant", {
                error: error instanceof Error ? error.message : "Unknown error",
                variant: variant.name,
                fileId,
              });
            }
          }
        }
      } catch (error) {
        logger.warn("Failed to process image, storing original", {
          error: error instanceof Error ? error.message : "Unknown error",
          fileId,
        });
      }
    }

    // Store file using storage provider
    const success = await storageProvider.storeFile(fileId, file, {
      contentType: mimeType,
      metadata: metadata,
    });

    if (!success) {
      throw new Error("Failed to store file");
    }

    // Store metadata in cache
    await fileCache.set(`file:${fileId}`, metadata, options.ttl);

    // Store hash reference for deduplication
    await fileCache.set(`file:hash:${hash}`, fileId, options.ttl);

    // Emit event
    cacheEvents.emit(CacheEventType.SET, {
      key: `file:${fileId}`,
      prefix: "files",
      tags: options.tags,
    });

    logger.info("File uploaded successfully", {
      id: fileId,
      size,
      mimeType,
      tenantId: options.tenantId,
    });

    return metadata;
  } catch (error) {
    logger.error("Failed to upload file", {
      error: error instanceof Error ? error.message : "Unknown error",
      filename,
    });
    throw error;
  }
}

/**
 * Get a file by ID
 * @param fileId File ID
 * @returns File data and metadata
 */
export async function getFile(
  fileId: string,
): Promise<{ data: Blob; metadata: FileMetadata } | null> {
  try {
    // Get metadata from cache
    const metadata = await fileCache.get<FileMetadata>(`file:${fileId}`);

    if (!metadata) {
      logger.warn("File metadata not found", { fileId });
      return null;
    }

    // Retrieve file using storage provider
    const data = await storageProvider.retrieveFile(fileId);

    if (!data) {
      logger.warn("File not found in storage", { fileId });
      return null;
    }

    // Emit event
    cacheEvents.emit(CacheEventType.HIT, {
      key: `file:${fileId}`,
      prefix: "files",
    });

    return { data, metadata };
  } catch (error) {
    logger.error("Failed to get file", {
      error: error instanceof Error ? error.message : "Unknown error",
      fileId,
    });
    return null;
  }
}

/**
 * Delete a file
 * @param fileId File ID
 * @returns Success status
 */
export async function deleteFile(fileId: string): Promise<boolean> {
  try {
    // Get metadata from cache
    const metadata = await fileCache.get<FileMetadata>(`file:${fileId}`);

    if (!metadata) {
      logger.warn("File metadata not found for deletion", { fileId });
      return false;
    }

    // Delete file using storage provider
    const success = await storageProvider.deleteFile(fileId);

    if (!success) {
      logger.warn("Failed to delete file from storage", { fileId });
      return false;
    }

    // Delete metadata from cache
    await fileCache.del(`file:${fileId}`);

    // Delete hash reference
    if (metadata.hash) {
      await fileCache.del(`file:hash:${metadata.hash}`);
    }

    // Emit event
    cacheEvents.emit(CacheEventType.DELETE, {
      key: `file:${fileId}`,
      prefix: "files",
    });

    logger.info("File deleted successfully", { fileId });

    return true;
  } catch (error) {
    logger.error("Failed to delete file", {
      error: error instanceof Error ? error.message : "Unknown error",
      fileId,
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
export async function getPresignedUrl(
  fileId: string,
  expiresInSeconds = 3600,
): Promise<string | null> {
  try {
    // Check if storage provider supports presigned URLs
    if (!storageProvider.getPresignedUrl) {
      logger.warn("Storage provider does not support presigned URLs", {
        storageType: fileConfig.storageType,
      });
      return null;
    }

    // Get metadata to verify file exists
    const metadata = await fileCache.get<FileMetadata>(`file:${fileId}`);

    if (!metadata) {
      logger.warn("File metadata not found for presigned URL", { fileId });
      return null;
    }

    // Generate URL
    const url = await storageProvider.getPresignedUrl(fileId, expiresInSeconds);

    if (!url) {
      logger.warn("Failed to generate presigned URL", { fileId });
      return null;
    }

    return url;
  } catch (error) {
    logger.error("Failed to generate presigned URL", {
      error: error instanceof Error ? error.message : "Unknown error",
      fileId,
    });
    return null;
  }
}

/**
 * Find a file by its hash
 * @param hash File hash
 * @returns File metadata or null if not found
 */
export async function findFileByHash(
  hash: string,
): Promise<FileMetadata | null> {
  try {
    // Get file ID from hash
    const fileId = await fileCache.get<string>(`file:hash:${hash}`);

    if (!fileId) {
      return null;
    }

    // Get file metadata
    return await getFileMetadata(fileId);
  } catch (error) {
    logger.error("Failed to find file by hash", {
      error: error instanceof Error ? error.message : "Unknown error",
      hash,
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
export async function findFilesByTags(
  tags: string[],
  options: { tenantId?: string; userId?: string } = {},
): Promise<FileMetadata[]> {
  try {
    // Get all file keys
    const fileKeys = await getAllFileKeys();
    const results: FileMetadata[] = [];

    // Fetch metadata for each file
    for (const key of fileKeys) {
      const metadata = await fileCache.get<FileMetadata>(key);

      if (!metadata) continue;

      // Filter by tenant ID if provided
      if (options.tenantId && metadata.tenantId !== options.tenantId) {
        continue;
      }

      // Filter by user ID if provided
      if (options.userId && metadata.userId !== options.userId) {
        continue;
      }

      // Check if file has all the requested tags
      if (metadata.tags && tags.every((tag) => metadata.tags?.includes(tag))) {
        results.push(metadata);
      }
    }

    return results;
  } catch (error) {
    logger.error("Failed to find files by tags", {
      error: error instanceof Error ? error.message : "Unknown error",
      tags,
    });
    return [];
  }
}

/**
 * Calculate hash of a file
 * @param file File data
 * @returns SHA-256 hash
 */
async function calculateHash(file: Blob | Buffer): Promise<string> {
  try {
    const hash = crypto.createHash("sha256");

    if (file instanceof Buffer) {
      hash.update(file);
      return hash.digest("hex");
    } else {
      // Convert Blob to Buffer
      const buffer = Buffer.from(await (file as Blob).arrayBuffer());
      hash.update(buffer);
      return hash.digest("hex");
    }
  } catch (error) {
    logger.error("Failed to calculate file hash", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  }
}

/**
 * Validate a file before upload
 * @param file File data
 * @param filename Original filename
 * @param options Upload options
 */
function validateFile(
  file: Blob | Buffer,
  filename: string,
  options: FileUploadOptions,
): void {
  // Check file size
  const size = file instanceof Blob ? file.size : file.length;
  const maxSize = options.maxSizeBytes || fileConfig.maxSize;

  if (maxSize && size > maxSize) {
    throw new Error(
      `File size exceeds maximum allowed size of ${maxSize} bytes`,
    );
  }

  // Check mime type
  if (options.validateMimeType && options.validateMimeType.length > 0) {
    const mimeType =
      file instanceof Blob ? file.type : getMimeTypeFromFilename(filename);

    if (!options.validateMimeType.includes(mimeType)) {
      throw new Error(
        `Invalid file type. Allowed types: ${options.validateMimeType.join(", ")}`,
      );
    }
  }
}

/**
 * Get MIME type from filename
 * @param filename Original filename
 * @returns MIME type
 */
function getMimeTypeFromFilename(filename: string): string {
  const extension = filename.split(".").pop()?.toLowerCase() || "";

  // Common MIME types
  const mimeTypes: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    html: "text/html",
    css: "text/css",
    js: "application/javascript",
    json: "application/json",
    xml: "application/xml",
    zip: "application/zip",
    tar: "application/x-tar",
    gz: "application/gzip",
    mp3: "audio/mpeg",
    mp4: "video/mp4",
    webm: "video/webm",
    csv: "text/csv",
  };

  return mimeTypes[extension] || "application/octet-stream";
}

/**
 * Get all file keys from cache
 * @returns Array of file keys
 */
export async function getAllFileKeys(): Promise<string[]> {
  try {
    const keys = await fileCache.keys("file:*");

    // Filter out hash keys
    return keys.filter((key) => !key.startsWith("file:hash:"));
  } catch (error) {
    logger.error("Failed to get all file keys", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return [];
  }
}

/**
 * Get file metadata by ID
 * @param fileId File ID
 * @returns File metadata or null if not found
 */
export async function getFileMetadata(
  fileId: string,
): Promise<FileMetadata | null> {
  try {
    return await fileCache.get<FileMetadata>(`file:${fileId}`);
  } catch (error) {
    logger.error("Failed to get file metadata", {
      error: error instanceof Error ? error.message : "Unknown error",
      fileId,
    });
    return null;
  }
}

/**
 * Check if a user has access to a file
 * @param fileId File ID
 * @param userId User ID
 * @param requiredPermission Permission required
 * @param tenantId Tenant ID
 * @returns Whether user has access
 */
export async function checkFileAccess(
  fileId: string,
  userId: string,
  requiredPermission: string,
  tenantId?: string,
): Promise<boolean> {
  try {
    const metadata = await getFileMetadata(fileId);

    if (!metadata) {
      return false;
    }

    // If file belongs to user, grant access
    if (metadata.userId && metadata.userId === userId.toString()) {
      return true;
    }

    // Check tenant isolation
    if (
      tenantId &&
      metadata.tenantId &&
      metadata.tenantId !== tenantId.toString()
    ) {
      return false;
    }

    // Check permissions
    return permissionService.hasPermission(
      userId,
      requiredPermission,
      tenantId,
    );
  } catch (error) {
    logger.error("Failed to check file access", {
      error: error instanceof Error ? error.message : "Unknown error",
      fileId,
      userId,
    });
    return false;
  }
}

/**
 * Get a file thumbnail
 * @param fileId File ID
 * @returns Thumbnail data and metadata or null if not available
 */
export async function getFileThumbnail(
  fileId: string,
): Promise<{ data: Blob; metadata: FileMetadata } | null> {
  try {
    // Get metadata from cache
    const metadata = await fileCache.get<FileMetadata>(`file:${fileId}`);

    if (!metadata || !metadata.thumbnailId) {
      logger.warn("Thumbnail not found for file", { fileId });
      return null;
    }

    // Retrieve thumbnail using storage provider
    const data = await storageProvider.retrieveFile(metadata.thumbnailId);

    if (!data) {
      logger.warn("Thumbnail not found in storage", {
        fileId,
        thumbnailId: metadata.thumbnailId,
      });
      return null;
    }

    return { data, metadata };
  } catch (error) {
    logger.error("Failed to get file thumbnail", {
      error: error instanceof Error ? error.message : "Unknown error",
      fileId,
    });
    return null;
  }
}

/**
 * Get a specific image variant
 * @param fileId File ID
 * @param variantName Variant name
 * @returns Variant data and metadata or null if not available
 */
export async function getFileVariant(
  fileId: string,
  variantName: string,
): Promise<{ data: Blob; metadata: FileMetadata } | null> {
  try {
    // Get metadata from cache
    const metadata = await fileCache.get<FileMetadata>(`file:${fileId}`);

    if (!metadata || !metadata.variants || !metadata.variants[variantName]) {
      logger.warn("Variant not found for file", { fileId, variantName });
      return null;
    }

    // Retrieve variant using storage provider
    const variantId = metadata.variants[variantName];
    const data = await storageProvider.retrieveFile(variantId);

    if (!data) {
      logger.warn("Variant not found in storage", { fileId, variantId });
      return null;
    }

    return { data, metadata };
  } catch (error) {
    logger.error("Failed to get file variant", {
      error: error instanceof Error ? error.message : "Unknown error",
      fileId,
      variantName,
    });
    return null;
  }
}

/**
 * Process an image with specified options
 * @param file Image file (Blob or Buffer)
 * @param options Processing options
 * @returns Processed image buffer and info
 */
async function processImage(
  file: Blob | Buffer,
  options: ImageProcessingOptions,
): Promise<{ data: Buffer; info: sharp.OutputInfo }> {
  // Convert Blob to Buffer if needed
  const buffer =
    file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : file;

  // Create Sharp instance
  let image = sharp(buffer);

  // Apply transformations
  if (options.resize) {
    image = image.resize({
      width: options.resize.width,
      height: options.resize.height,
      fit: options.resize.fit || "cover",
    });
  }

  if (options.blur && options.blur > 0) {
    image = image.blur(options.blur);
  }

  if (options.sharpen && options.sharpen > 0) {
    image = image.sharpen();
  }

  if (options.grayscale) {
    image = image.grayscale();
  }

  if (options.rotate) {
    image = image.rotate(options.rotate);
  }

  // Set output format and quality
  const format = options.format || "jpeg";

  if (format === "jpeg") {
    image = image.jpeg({ quality: options.quality || 80 });
  } else if (format === "png") {
    image = image.png({ quality: options.quality || 80 });
  } else if (format === "webp") {
    image = image.webp({ quality: options.quality || 80 });
  } else if (format === "avif") {
    image = image.avif({ quality: options.quality || 80 });
  }

  // Process image
  const { data, info } = await image.toBuffer({ resolveWithObject: true });

  return { data, info };
}

/**
 * Generate a thumbnail for an image
 * @param file Image file (Blob or Buffer)
 * @param size Thumbnail dimensions
 * @returns Thumbnail buffer and info or null if failed
 */
async function generateThumbnail(
  file: Blob | Buffer,
  size: { width: number; height: number },
): Promise<{ data: Buffer; info: sharp.OutputInfo } | null> {
  try {
    return await processImage(file, {
      resize: {
        width: size.width,
        height: size.height,
        fit: "cover",
      },
      format: "jpeg",
      quality: 70,
    });
  } catch (error) {
    logger.error("Failed to generate thumbnail", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

/**
 * Check if a file is an image based on MIME type
 * @param mimeType File MIME type
 * @returns Whether the file is an image
 */
function isImageFile(mimeType: string): boolean {
  return mimeType.startsWith("image/");
}

/**
 * Get files for a user with pagination
 * @param options Filter and pagination options
 * @returns Array of file metadata and total count
 */
export async function getUserFiles(options: {
  userId?: string;
  tenantId?: string;
  page?: number;
  limit?: number;
  sortBy?: "createdAt" | "size" | "name";
  sortOrder?: "asc" | "desc";
}): Promise<{ files: FileMetadata[]; total: number }> {
  try {
    const {
      userId,
      tenantId,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = options;

    // Get all file keys from storage
    const allKeys = await getAllFileKeys();

    // Filter and retrieve metadata for each file
    const filesPromises = allKeys.map(async (key) => {
      // Extract file ID from key
      const fileId = key.replace("file:", "");
      return await getFileMetadata(fileId);
    });

    const filesWithMetadata = (await Promise.all(filesPromises)).filter(
      Boolean,
    ) as FileMetadata[];

    // Apply filters
    const filteredFiles = filesWithMetadata.filter((file) => {
      // Filter by userId if provided
      if (userId && file.userId !== userId) {
        return false;
      }

      // Filter by tenantId if provided
      if (tenantId && file.tenantId !== tenantId) {
        return false;
      }

      return true;
    });

    // Apply sorting
    const sortedFiles = [...filteredFiles].sort((a, b) => {
      if (sortBy === "createdAt") {
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        return sortOrder === "asc" ? dateA - dateB : dateB - dateA;
      }

      if (sortBy === "size") {
        return sortOrder === "asc" ? a.size - b.size : b.size - a.size;
      }

      if (sortBy === "name") {
        return sortOrder === "asc"
          ? a.originalName.localeCompare(b.originalName)
          : b.originalName.localeCompare(a.originalName);
      }

      return 0;
    });

    // Apply pagination
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedFiles = sortedFiles.slice(startIndex, endIndex);

    return {
      files: paginatedFiles,
      total: filteredFiles.length,
    };
  } catch (error) {
    logger.error("Failed to get user files", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId: options.userId,
    });
    return { files: [], total: 0 };
  }
}
