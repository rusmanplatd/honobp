import { z } from "zod";

// Schema definitions
export const publicKeyResponseSchema = z.object({
  success: z.boolean(),
  publicKey: z.string().optional(),
  message: z.string().optional(),
});

export const subscriptionSchema = z.object({
  subscription: z.object({
    endpoint: z.string(),
    expirationTime: z.number().nullable().optional(),
    keys: z.object({
      p256dh: z.string(),
      auth: z.string(),
    }),
  }),
});

export const subscriptionResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      Id: z.string(),
    })
    .optional(),
});

export const unsubscribeSchema = z.object({
  endpoint: z.string(),
});

export const testNotificationSchema = z.object({
  title: z.string().optional(),
  body: z.string().optional(),
  image: z.string().optional(),
  actions: z
    .array(
      z.object({
        action: z.string(),
        title: z.string(),
      }),
    )
    .optional(),
});

export const testNotificationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      success: z.number(),
      failure: z.number(),
    })
    .optional(),
});

export const vapidKeysResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      publicKey: z.string(),
      privateKey: z.string(),
    })
    .optional(),
});
