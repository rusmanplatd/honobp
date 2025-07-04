import type { Context } from "hono";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";

/**
 * Common error response schema for OpenAPI
 */
export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

/**
 * Format Zod validation error into a readable message
 */
export function formatZodError(error: z.ZodError): string {
  return error.errors
    .map((err) => {
      const path = err.path.join(".");
      return path ? `${path}: ${err.message}` : err.message;
    })
    .join(", ");
}

/**
 * Validates request data against a Zod schema
 *
 * @param c - Hono context
 * @param schema - Zod schema to validate against
 * @returns Object with success flag, validated data, and error
 */
export async function validateRequest<T extends z.ZodType>(
  c: Context,
  schema: T,
): Promise<{
  success: boolean;
  data: z.infer<T> | null;
  error: Error | z.ZodError | null;
}> {
  try {
    const contentType = c.req.header("content-type");
    let data: unknown;

    if (contentType?.includes("application/json")) {
      data = await c.req.json();
    } else if (contentType?.includes("multipart/form-data")) {
      const formData = await c.req.formData();
      data = Object.fromEntries(formData.entries());
    } else if (contentType?.includes("application/x-www-form-urlencoded")) {
      const formData = await c.req.formData();
      data = Object.fromEntries(formData.entries());
    } else if (c.req.method === "GET") {
      // For GET requests, use query parameters
      const url = new URL(c.req.url);
      data = Object.fromEntries(url.searchParams.entries());
    } else {
      // Default to JSON
      try {
        data = await c.req.json();
      } catch {
        data = {};
      }
    }

    const result = schema.safeParse(data);

    if (!result.success) {
      return {
        success: false,
        data: null,
        error: result.error,
      };
    }

    return {
      success: true,
      data: result.data,
      error: null,
    };
  } catch (error) {
    return {
      success: false,
      data: null,
      error: error instanceof Error ? error : new Error("Unknown error"),
    };
  }
}

/**
 * Validates request data against a Zod schema and throws an HTTPException if validation fails
 *
 * @param c - Hono context
 * @param schema - Zod schema to validate against
 * @returns Validated data
 * @throws HTTPException with 400 status if validation fails
 */
export async function validateRequestAndThrow<T extends z.ZodType>(
  c: Context,
  schema: T,
): Promise<z.infer<T>> {
  const { success, data, error } = await validateRequest(c, schema);

  if (!success || !data) {
    const errorMessage =
      error instanceof z.ZodError
        ? formatZodError(error)
        : error instanceof Error
          ? error.message
          : "Validation failed";

    throw new HTTPException(400, { message: errorMessage });
  }

  return data;
}

/**
 * Validates request parameters against a Zod schema
 *
 * @param c - Hono context
 * @param schema - Zod schema to validate against
 * @returns Validated parameters
 * @throws HTTPException with 400 status if validation fails
 */
export function validateParams<T extends z.ZodType>(
  c: Context,
  schema: T,
): z.infer<T> {
  const result = schema.safeParse(c.req.param());

  if (!result.success) {
    const errorMessage = formatZodError(result.error);
    throw new HTTPException(400, { message: errorMessage });
  }

  return result.data;
}

/**
 * Validates request query parameters against a Zod schema
 *
 * @param c - Hono context
 * @param schema - Zod schema to validate against
 * @returns Validated query parameters
 * @throws HTTPException with 400 status if validation fails
 */
export function validateQuery<T extends z.ZodType>(
  c: Context,
  schema: T,
): z.infer<T> {
  const query = Object.fromEntries(new URL(c.req.url).searchParams.entries());
  const result = schema.safeParse(query);

  if (!result.success) {
    const errorMessage = formatZodError(result.error);
    throw new HTTPException(400, { message: errorMessage });
  }

  return result.data;
}
