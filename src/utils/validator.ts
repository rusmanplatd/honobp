import type { Context } from 'hono';
import { z } from 'zod';

/**
 * Common error response schema for OpenAPI
 */
export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

/**
 * Validate request body against a Zod schema
 */
export async function validateRequest<T extends z.ZodType>(
  c: Context, 
  schema: T
): Promise<{
  success: boolean;
  data?: z.infer<T>;
  error?: z.ZodError | { message: string };
}> {
  try {
    const body = await c.req.json();
    const result = schema.safeParse(body);
    
    if (!result.success) {
      return {
        success: false,
        error: result.error,
      };
    }
    
    return {
      success: true,
      data: result.data,
    };
  } catch (error) {
    return {
      success: false,
      error: { message: 'Invalid JSON payload' },
    };
  }
} 