import { NextResponse, type NextRequest } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { ApiError, InternalServerError, isApiError, ValidationError } from "@/lib/api-error";
import { logger } from "@/lib/logger";
import type { ApiMeta, ApiResponse } from "@/types/api.types";

export function apiSuccess<T>(
  data: T,
  options: { status?: number; meta?: ApiMeta } = {},
): NextResponse<ApiResponse<T>> {
  return NextResponse.json(
    { success: true as const, data, ...(options.meta ? { meta: options.meta } : {}) },
    { status: options.status ?? 200 },
  );
}

export function apiCreated<T>(data: T, meta?: ApiMeta): NextResponse<ApiResponse<T>> {
  return apiSuccess(data, { status: 201, meta });
}

export function apiNoContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function apiError(error: ApiError): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    {
      success: false as const,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
    },
    { status: error.statusCode },
  );
}

function isMongoDuplicateKeyError(error: unknown): error is { code: number; keyValue?: Record<string, unknown> } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error;

  if (error instanceof ZodError) {
    return new ValidationError("Request validation failed", error.issues);
  }

  if (isMongoDuplicateKeyError(error)) {
    return new ApiError(409, "CONFLICT", "A record with the same unique value already exists", error.keyValue);
  }

  return new InternalServerError();
}

export function handleApiError(error: unknown): NextResponse<ApiResponse<never>> {
  const apiErr = toApiError(error);

  if (apiErr.statusCode >= 500) {
    logger.error("Unhandled API error", error);
  }

  return apiError(apiErr);
}

/**
 * Wraps a route handler with centralized error handling so route files stay
 * small and never need their own try/catch boilerplate.
 */
export function withApiHandler<Context = unknown>(
  handler: (request: NextRequest, context: Context) => Promise<Response>,
): (request: NextRequest, context?: Context) => Promise<Response> {
  return async (request, context) => {
    try {
      return await handler(request, context as Context);
    } catch (error) {
      // Let Next.js internal control-flow errors (redirect, notFound,
      // request-time APIs during prerender) propagate untouched.
      unstable_rethrow(error);
      return handleApiError(error);
    }
  };
}
