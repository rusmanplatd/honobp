import type { Context } from "hono";
import * as fileService from "../services/file.service";
import type {
  FileUploadOptions,
  ImageProcessingOptions,
} from "../services/file.service";
import { validateRequestAndThrow } from "../utils/validator";
import { fileConfig } from "../config/file";
import {
  uploadOptionsSchema,
  fileIdSchema,
  variantNameSchema,
  searchByTagsSchema,
  presignedUrlSchema,
} from "../schemas/file.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  createdResponse,
  handleControllerError,
} from "../utils/responseUtils";
import * as permissionService from "../services/permission.service";

/**
 * Upload a file
 */
export async function uploadFile(c: Context): Promise<Response> {
  try {
    const formData = await c.req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return errorResponse(c, "No file provided", 400);
    }

    // Get upload options from form data
    const optionsData = formData.get("options");
    let options: FileUploadOptions = {};

    if (optionsData && typeof optionsData === "string") {
      try {
        const parsedOptions = JSON.parse(optionsData);
        // Validate options
        options = await validateRequestAndThrow(
          {
            ...c,
            req: { json: () => Promise.resolve(parsedOptions) },
          } as Context,
          uploadOptionsSchema,
        );
      } catch (e) {
        return errorResponse(c, "Invalid options format", 400);
      }
    }

    // Add user and tenant context if available
    const user = c.get("user");
    const tenant = c.get("tenant");

    if (user?.id) {
      options.userId = String(user.id);
    }

    if (tenant?.id) {
      options.tenantId = String(tenant.id);
    }

    // Upload file
    const metadata = await fileService.uploadFile(file, file.name, options);

    return createdResponse(c, { file: metadata });
  } catch (error) {
    return handleControllerError(c, error, "file upload");
  }
}

/**
 * Get a file by ID
 */
export async function getFile(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();

    // Validate ID
    if (!fileIdSchema.safeParse({ id }).success) {
      return errorResponse(c, "Invalid file ID", 400);
    }

    // Check if user has access to this specific file
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        "files:read",
        tenantId,
      );

      if (!hasAccess) {
        return errorResponse(c, "Access denied to this file", 403);
      }
    }

    // Get file
    const result = await fileService.getFile(id || "");

    if (!result) {
      return notFoundResponse(c, "File not found");
    }

    const { data, metadata } = result;

    // Return file as download or inline based on query param
    const disposition =
      c.req.query("inline") === "true" ? "inline" : "attachment";

    return new Response(data, {
      headers: {
        "Content-Type": metadata.mimeType,
        "Content-Disposition": `${disposition}; filename="${encodeURIComponent(metadata.originalName)}"`,
        "Content-Length": metadata.size.toString(),
        "Cache-Control": "max-age=3600",
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "file retrieval");
  }
}

/**
 * Get file metadata
 */
export async function getFileMetadata(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();

    // Validate ID
    if (!fileIdSchema.safeParse({ id }).success) {
      return errorResponse(c, "Invalid file ID", 400);
    }

    // Get file
    const result = await fileService.getFile(id || "");

    if (!result) {
      return notFoundResponse(c, "File not found");
    }

    // Return metadata only
    return successResponse(c, { metadata: result.metadata });
  } catch (error) {
    return handleControllerError(c, error, "file metadata retrieval");
  }
}

/**
 * Delete a file
 */
export async function deleteFile(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();

    // Validate ID
    if (!fileIdSchema.safeParse({ id }).success) {
      return errorResponse(c, "Invalid file ID", 400);
    }

    // Check if user has access to delete this specific file
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        "files:delete",
        tenantId,
      );

      if (!hasAccess) {
        return errorResponse(c, "Access denied to delete this file", 403);
      }
    }

    // Delete file
    const success = await fileService.deleteFile(id || "");

    if (!success) {
      return notFoundResponse(c, "File not found or could not be deleted");
    }

    return successResponse(c, { message: "File deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "file deletion");
  }
}

/**
 * Search files by tags
 */
export async function searchFilesByTags(c: Context): Promise<Response> {
  try {
    // Validate request body
    const { tags } = await validateRequestAndThrow(c, searchByTagsSchema);

    // Get user and tenant context for filtering
    const user = c.get("user");
    const tenant = c.get("tenant");

    const options: { userId?: string; tenantId?: string } = {};

    // Only filter by user if requested in query
    if (c.req.query("onlyMine") === "true" && user?.id) {
      options.userId = String(user.id);
    }

    // Always filter by tenant for security
    if (tenant?.id) {
      options.tenantId = String(tenant.id);
    }

    // Search files
    const files = await fileService.findFilesByTags(tags, options);

    return successResponse(c, {
      count: files.length,
      files,
    });
  } catch (error) {
    return handleControllerError(c, error, "file search");
  }
}

/**
 * Generate a presigned URL for direct file access
 */
export async function getPresignedUrl(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();

    // Validate ID
    if (!fileIdSchema.safeParse({ id }).success) {
      return errorResponse(c, "Invalid file ID", 400);
    }

    // Check if user has access to this file
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        "files:read",
        tenantId,
      );

      if (!hasAccess) {
        return errorResponse(c, "Access denied to this file", 403);
      }
    }

    // Get expiration time from request body
    const { expiresIn } = await validateRequestAndThrow(c, presignedUrlSchema);

    // Generate presigned URL
    const url = await fileService.getPresignedUrl(id || "", expiresIn);

    if (!url) {
      return errorResponse(
        c,
        "Failed to generate presigned URL or not supported by storage provider",
        400,
      );
    }

    return successResponse(c, {
      url,
      expiresIn: expiresIn || 3600,
    });
  } catch (error) {
    return handleControllerError(c, error, "presigned URL generation");
  }
}

/**
 * Get storage information and statistics
 */
export async function getStorageInfo(c: Context): Promise<Response> {
  try {
    // This would typically gather stats from the storage provider
    // For now, we'll just return basic configuration info

    // Check if user has admin access
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    if (user?.id) {
      const hasAccess = await fileService.checkFileAccess(
        "system", // Special ID for system-level operations
        user.id,
        "files:admin",
        tenantId,
      );

      if (!hasAccess) {
        return errorResponse(
          c,
          "Access denied. Admin privileges required.",
          403,
        );
      }
    }

    // Get all file keys to calculate stats
    const fileKeys = await fileService.getAllFileKeys();
    let totalSize = 0;
    let fileCount = 0;

    // Calculate stats
    for (const key of fileKeys) {
      const fileId = key.replace("file:", "");
      const metadata = await fileService.getFileMetadata(fileId);

      if (metadata) {
        totalSize += metadata.size;
        fileCount++;
      }
    }

    return successResponse(c, {
      storageType: fileConfig.storageType,
      fileCount,
      totalSize,
      averageSize: fileCount > 0 ? Math.round(totalSize / fileCount) : 0,
      config: {
        maxSize: fileConfig.maxSize,
        deduplicate: fileConfig.deduplicate,
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "storage info retrieval");
  }
}

/**
 * Get a file thumbnail
 */
export async function getFileThumbnail(c: Context): Promise<Response> {
  try {
    const { id } = c.req.param();

    // Validate ID
    if (!fileIdSchema.safeParse({ id }).success) {
      return errorResponse(c, "Invalid file ID", 400);
    }

    // Check if user has access to this specific file
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        "files:read",
        tenantId,
      );

      if (!hasAccess) {
        return errorResponse(c, "Access denied to this file", 403);
      }
    }

    // Get file thumbnail
    const result = await fileService.getFileThumbnail(id || "");

    if (!result) {
      return notFoundResponse(c, "Thumbnail not found");
    }

    const { data, metadata } = result;

    // Return thumbnail
    return new Response(data, {
      headers: {
        "Content-Type": metadata.mimeType,
        "Content-Disposition": `inline; filename="thumb_${encodeURIComponent(metadata.originalName)}"`,
        "Content-Length": metadata.size.toString(),
        "Cache-Control": "max-age=86400", // Cache thumbnails for 24 hours
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "thumbnail retrieval");
  }
}

/**
 * Get a file variant
 */
export async function getFileVariant(c: Context): Promise<Response> {
  try {
    const { id, variant } = c.req.param();

    // Validate ID and variant
    const idValid = fileIdSchema.safeParse({ id }).success;
    const variantValid = variantNameSchema.safeParse({ variant }).success;

    if (!idValid || !variantValid) {
      return errorResponse(c, "Invalid file ID or variant name", 400);
    }

    // Check if user has access to this specific file
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    if (user?.id && id) {
      const hasAccess = await fileService.checkFileAccess(
        id,
        user.id,
        "files:read",
        tenantId,
      );

      if (!hasAccess) {
        return errorResponse(c, "Access denied to this file", 403);
      }
    }

    // Get file variant
    const result = await fileService.getFileVariant(id || "", variant || "");

    if (!result) {
      return notFoundResponse(c, "Variant not found");
    }

    const { data, metadata } = result;

    // Return variant
    return new Response(data, {
      headers: {
        "Content-Type": metadata.mimeType,
        "Content-Disposition": `inline; filename="${variant}_${encodeURIComponent(metadata.originalName)}"`,
        "Content-Length": metadata.size.toString(),
        "Cache-Control": "max-age=86400", // Cache variants for 24 hours
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "variant retrieval");
  }
}

/**
 * List files for a user
 */
export async function getUserFiles(c: Context): Promise<Response> {
  try {
    // Get user and tenant context for filtering
    const user = c.get("user");
    const tenant = c.get("tenant");

    // Get pagination and sorting parameters
    const page = parseInt(c.req.query("page") || "1");
    const limit = parseInt(c.req.query("limit") || "20");
    const sortBy =
      (c.req.query("sortBy") as "createdAt" | "size" | "name") || "createdAt";
    const sortOrder = (c.req.query("sortOrder") as "asc" | "desc") || "desc";

    const options: {
      userId?: string;
      tenantId?: string;
      page: number;
      limit: number;
      sortBy: "createdAt" | "size" | "name";
      sortOrder: "asc" | "desc";
    } = {
      page,
      limit,
      sortBy,
      sortOrder,
    };

    // Only filter by user if requested in query or if no admin permission
    if (
      c.req.query("onlyMine") === "true" ||
      !(await permissionService.hasPermission(
        user.id,
        "files:admin",
        tenant?.id,
      ))
    ) {
      options.userId = String(user.id);
    }

    // Always filter by tenant for security
    if (tenant?.id) {
      options.tenantId = String(tenant.id);
    }

    // Get files
    const { files, total } = await fileService.getUserFiles(options);

    return successResponse(c, {
      page,
      limit,
      total,
      files,
    });
  } catch (error) {
    return handleControllerError(c, error, "file listing");
  }
}

// Export existing schemas for use in routes
export { uploadOptionsSchema, searchByTagsSchema, presignedUrlSchema };
