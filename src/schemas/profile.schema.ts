import { z } from "zod";

// Validation schemas
export const updateProfileSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  email: z.string().email().optional(),
  currentPassword: z.string().min(6).optional(),
  newPassword: z.string().min(6).optional(),
});

// OpenAPI schemas
export const userProfileSchema = z.object({
  Id: z.string(),
  name: z.string(),
  email: z.string().email(),
  tenantId: z.string().nullable(),
  externalId: z.string().nullable(),
  externalProvider: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const userProfileResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    user: userProfileSchema,
    roles: z.array(
      z.object({
        Id: z.string(),
        name: z.string(),
        description: z.string().nullable(),
      }),
    ),
    permissions: z.array(z.string()),
  }),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Define schemas
export const profileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  avatarUrl: z.string().url().optional(),
  title: z.string().max(100).optional(),
  bio: z.string().max(1000).optional(),
  phone: z.string().max(20).optional(),
  location: z.string().max(100).optional(),
  socialLinks: z.record(z.string().url()).optional(),
  skills: z.array(z.string()).optional(),
});

export const profileResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    Id: z.string(),
    name: z.string(),
    email: z.string().email(),
    avatarUrl: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    bio: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    socialLinks: z.record(z.string()).optional(),
    skills: z.array(z.string()).optional(),
  }),
});

export const changeAvatarSchema = z.object({
  avatarUrl: z.string().url(),
});
