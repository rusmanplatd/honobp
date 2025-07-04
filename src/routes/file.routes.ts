import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import * as fileController from "../controllers/file.controller";
import { authMiddleware } from "../middlewares/auth";
import { permissionMiddleware } from "../middlewares/permission";
import { cacheMiddleware } from "../middlewares/cache";
import { fileConfig } from "../config/file";
import { z } from "zod";
import {
  // Import schemas from schema file
  fileMetadataSchema,
  successResponseSchema,
  errorResponseSchema,
  fileUploadResponseSchema,
  fileMetadataResponseSchema,
  fileSearchResponseSchema,
  fileListResponseSchema,
  presignedUrlResponseSchema,
  storageInfoResponseSchema,
  uploadOptionsSchema,
  searchByTagsSchema,
  presignedUrlSchema,
  fileIdSchema,
  variantNameSchema,
} from "../schemas/file.schema";

// Create router
const router = new OpenAPIHono();

// Apply middleware
router.use("*", authMiddleware());

// Apply permission middleware to specific routes
router.use("/", permissionMiddleware(fileConfig.permissions.upload));
router.use("/:id", permissionMiddleware(fileConfig.permissions.read));
router.use("/:id/metadata", permissionMiddleware(fileConfig.permissions.read));
router.use("/:id/thumbnail", permissionMiddleware(fileConfig.permissions.read));
router.use(
  "/:id/variant/:variant",
  permissionMiddleware(fileConfig.permissions.read),
);
router.use(
  "/:id/presigned-url",
  permissionMiddleware(fileConfig.permissions.read),
);
router.use("/search/tags", permissionMiddleware(fileConfig.permissions.read));
router.use("/list", permissionMiddleware(fileConfig.permissions.read));

// Apply cache middleware to specific routes
router.use(
  "/:id/metadata",
  cacheMiddleware({
    ttl: fileConfig.metadataCacheTtl,
    prefix: "file:metadata:",
  }),
);
router.use(
  "/:id/thumbnail",
  cacheMiddleware({
    ttl: fileConfig.metadataCacheTtl * 2,
    prefix: "file:thumbnail:",
  }),
);
router.use(
  "/:id/variant/:variant",
  cacheMiddleware({
    ttl: fileConfig.metadataCacheTtl * 2,
    prefix: "file:variant:",
  }),
);
router.use("/list", cacheMiddleware({ ttl: 60, prefix: "file:list:" }));

// Apply delete permission middleware
router.use("/:id", permissionMiddleware(fileConfig.permissions.delete));

// Get storage information - OpenAPI documented endpoint
router.openapi(
  createRoute({
    method: "get",
    path: "/info",
    tags: ["Files"],
    summary: "Get storage information",
    description: "Get information about the storage system",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Storage information",
        content: {
          "application/json": {
            schema: storageInfoResponseSchema,
          },
        },
      },
    },
  }),
  fileController.getStorageInfo,
);

// File upload - requires 'files:upload' permission
router.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Files"],
    summary: "Upload file",
    description: "Upload a new file to the storage system",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "multipart/form-data": {
            schema: z.object({
              file: z.any().describe("The file to upload"),
              tags: z
                .array(z.string())
                .optional()
                .describe("Tags for the file"),
              metadata: z
                .record(z.any())
                .optional()
                .describe("Additional metadata"),
              ttl: z.number().optional().describe("Time to live in seconds"),
              deduplicateByHash: z
                .boolean()
                .optional()
                .describe("Deduplicate by hash"),
              processImage: z.boolean().optional().describe("Process image"),
              generateThumbnail: z
                .boolean()
                .optional()
                .describe("Generate thumbnail"),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "File uploaded successfully",
        content: {
          "application/json": {
            schema: fileUploadResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.uploadFile,
);

// Get file - requires 'files:read' permission
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}",
    tags: ["Files"],
    summary: "Get file",
    description: "Download a file by its ID",
    security: [{ bearerAuth: [] }],
    request: {
      params: fileIdSchema,
    },
    responses: {
      200: {
        description: "File content",
        content: {
          "application/octet-stream": {
            schema: z.string().describe("File binary content"),
          },
        },
      },
      404: {
        description: "File not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.getFile,
);

// Get file metadata - requires 'files:read' permission
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}/metadata",
    tags: ["Files"],
    summary: "Get file metadata",
    description: "Get metadata information for a file",
    security: [{ bearerAuth: [] }],
    request: {
      params: fileIdSchema,
    },
    responses: {
      200: {
        description: "File metadata",
        content: {
          "application/json": {
            schema: fileMetadataResponseSchema,
          },
        },
      },
      404: {
        description: "File not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.getFileMetadata,
);

// Get file thumbnail - requires 'files:read' permission
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}/thumbnail",
    tags: ["Files"],
    summary: "Get file thumbnail",
    description: "Get a thumbnail image for a file",
    security: [{ bearerAuth: [] }],
    request: {
      params: fileIdSchema,
    },
    responses: {
      200: {
        description: "Thumbnail image",
        content: {
          "image/jpeg": {
            schema: z.string().describe("Thumbnail image binary content"),
          },
          "image/png": {
            schema: z.string().describe("Thumbnail image binary content"),
          },
          "image/webp": {
            schema: z.string().describe("Thumbnail image binary content"),
          },
        },
      },
      404: {
        description: "File or thumbnail not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.getFileThumbnail,
);

// Get file variant - requires 'files:read' permission
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}/variant/{variant}",
    tags: ["Files"],
    summary: "Get file variant",
    description: "Get a specific variant of a file (e.g., resized image)",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().min(1),
        variant: z.string().min(1),
      }),
    },
    responses: {
      200: {
        description: "File variant content",
        content: {
          "application/octet-stream": {
            schema: z.string().describe("File variant binary content"),
          },
        },
      },
      404: {
        description: "File or variant not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.getFileVariant,
);

// Get presigned URL for direct access (S3 only) - requires 'files:read' permission
router.openapi(
  createRoute({
    method: "post",
    path: "/{id}/presigned-url",
    tags: ["Files"],
    summary: "Get presigned URL",
    description: "Get a presigned URL for direct file access (S3 only)",
    security: [{ bearerAuth: [] }],
    request: {
      params: fileIdSchema,
      body: {
        content: {
          "application/json": {
            schema: presignedUrlSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Presigned URL generated",
        content: {
          "application/json": {
            schema: presignedUrlResponseSchema,
          },
        },
      },
      404: {
        description: "File not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.getPresignedUrl,
);

// Delete file - requires 'files:delete' permission
router.openapi(
  createRoute({
    method: "delete",
    path: "/{id}",
    tags: ["Files"],
    summary: "Delete file",
    description: "Delete a file from the storage system",
    security: [{ bearerAuth: [] }],
    request: {
      params: fileIdSchema,
    },
    responses: {
      200: {
        description: "File deleted successfully",
        content: {
          "application/json": {
            schema: successResponseSchema,
          },
        },
      },
      404: {
        description: "File not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.deleteFile,
);

// Search files by tags - requires 'files:read' permission
router.openapi(
  createRoute({
    method: "post",
    path: "/search/tags",
    tags: ["Files"],
    summary: "Search files by tags",
    description: "Search for files using tags",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: searchByTagsSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Search results",
        content: {
          "application/json": {
            schema: fileSearchResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid search parameters",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.searchFilesByTags,
);

// List user files - requires 'files:read' permission
router.openapi(
  createRoute({
    method: "get",
    path: "/list",
    tags: ["Files"],
    summary: "List user files",
    description: "Get a paginated list of files for the current user",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        page: z.string().regex(/^\d+$/).transform(Number).optional(),
        limit: z.string().regex(/^\d+$/).transform(Number).optional(),
        sortBy: z.string().optional(),
        sortOrder: z.enum(["asc", "desc"]).optional(),
        search: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: "List of user files",
        content: {
          "application/json": {
            schema: fileListResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  fileController.getUserFiles,
);

export default router;
