/**
 * Typed application errors. Services throw these; the API layer converts
 * them into consistent HTTP responses.
 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends ApiError {
  constructor(message = "Bad request", details?: unknown) {
    super(400, "BAD_REQUEST", message, details);
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = "Authentication required") {
    super(401, "UNAUTHORIZED", message);
  }
}

export class ForbiddenError extends ApiError {
  constructor(message = "You do not have permission to perform this action") {
    super(403, "FORBIDDEN", message);
  }
}

export class NotFoundError extends ApiError {
  constructor(resource = "Resource") {
    super(404, "NOT_FOUND", `${resource} not found`);
  }
}

export class ConflictError extends ApiError {
  constructor(message = "Resource already exists", details?: unknown) {
    super(409, "CONFLICT", message, details);
  }
}

export class ValidationError extends ApiError {
  constructor(message = "Validation failed", details?: unknown) {
    super(422, "VALIDATION_ERROR", message, details);
  }
}

export class TooManyRequestsError extends ApiError {
  constructor(message = "Too many requests") {
    super(429, "TOO_MANY_REQUESTS", message);
  }
}

export class InternalServerError extends ApiError {
  constructor(message = "Something went wrong", details?: unknown) {
    super(500, "INTERNAL_ERROR", message, details);
  }
}

export class NotImplementedError extends ApiError {
  constructor(message = "This feature is not implemented yet") {
    super(501, "NOT_IMPLEMENTED", message);
  }
}

export class ServiceUnavailableError extends ApiError {
  constructor(message = "Service is unavailable") {
    super(503, "SERVICE_UNAVAILABLE", message);
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
