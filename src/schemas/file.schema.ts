import { z } from "zod";

// Validation schemas
export const uploadOptionsSchema = z.object({
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
  ttl: z.number().optional(),
  deduplicateByHash: z.boolean().optional(),
  maxSizeBytes: z.number().optional(),
  validateMimeType: z.array(z.string()).optional(),
  processImage: z.boolean().optional(),
  generateThumbnail: z.boolean().optional(),
  thumbnailSize: z
    .object({
      width: z.number(),
      height: z.number(),
    })
    .optional(),
  imageVariants: z
    .array(
      z.object({
        name: z.string(),
        options: z.object({
          resize: z
            .object({
              width: z.number().optional(),
              height: z.number().optional(),
              fit: z
                .enum(["cover", "contain", "fill", "inside", "outside"])
                .optional(),
            })
            .optional(),
          format: z.enum(["jpeg", "png", "webp", "avif"]).optional(),
          quality: z.number().optional(),
          blur: z.number().optional(),
          sharpen: z.number().optional(),
          grayscale: z.boolean().optional(),
          rotate: z.number().optional(),
        }),
      }),
    )
    .optional(),
});

export const fileIdSchema = z.object({
  id: z.string().min(1),
});

export const variantNameSchema = z.object({
  variant: z.string().min(1),
});

export const searchByTagsSchema = z.object({
  tags: z.array(z.string()).min(1),
});

export const presignedUrlSchema = z.object({
  expiresIn: z.number().optional(),
});

// Response schemas for OpenAPI documentation
export const fileMetadataSchema = z.object({
  id: z.string(),
  filename: z.string(),
  path: z.string(),
  size: z.number(),
  mimeType: z.string(),
  metadata: z.record(z.any()).optional(),
  createdAt: z.string(),
  width: z.number().optional(),
  height: z.number().optional(),
  thumbnailId: z.string().optional(),
  variants: z.record(z.string()).optional(),
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  error: z.string().optional(),
});

export const fileUploadResponseSchema = z.object({
  success: z.boolean(),
  file: fileMetadataSchema,
});

export const fileMetadataResponseSchema = z.object({
  success: z.boolean(),
  metadata: fileMetadataSchema,
});

export const fileSearchResponseSchema = z.object({
  success: z.boolean(),
  files: z.array(fileMetadataSchema),
});

export const fileListResponseSchema = z.object({
  success: z.boolean(),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  files: z.array(fileMetadataSchema),
});

export const presignedUrlResponseSchema = z.object({
  success: z.boolean(),
  url: z.string(),
  expiresIn: z.number(),
});

export const storageInfoResponseSchema = z.object({
  success: z.boolean(),
  storageType: z.string(),
  totalFiles: z.number(),
  totalSize: z.number(),
  bucket: z.string().optional(),
});
