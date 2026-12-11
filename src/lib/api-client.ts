import type { ApiMeta, ApiResponse } from "@/types/api.types";

/**
 * Error raised for any non-success API response. It keeps the backend's
 * public code/message/details so the UI can show them verbatim - never a raw
 * driver or stack trace.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    message: string,
    options: { status: number; code: string; details?: unknown },
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
  }
}

export interface ApiResult<T> {
  data: T;
  meta?: ApiMeta;
}

const FALLBACK_MESSAGES: Record<number, string> = {
  400: "The request could not be processed.",
  401: "You need to sign in to continue.",
  403: "You do not have permission to perform this action.",
  404: "The requested resource was not found.",
  409: "The request conflicts with the current state.",
  422: "The submitted data is invalid.",
  429: "Too many requests. Please try again later.",
};

function fallbackMessage(status: number): string {
  return (
    FALLBACK_MESSAGES[status] ??
    (status >= 500 ? "Something went wrong on the server." : `Request failed (${status}).`)
  );
}

async function request<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiClientError(
      "Could not reach the server. Check your connection and try again.",
      { status: 0, code: "NETWORK_ERROR" },
    );
  }

  let body: ApiResponse<T> | null = null;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    body = null;
  }

  if (!response.ok || !body || body.success !== true) {
    const error = body && body.success === false ? body.error : undefined;
    throw new ApiClientError(error?.message || fallbackMessage(response.status), {
      status: response.status,
      code: error?.code ?? `HTTP_${response.status}`,
      details: error?.details,
    });
  }

  return { data: body.data, meta: body.meta };
}

/** Typed client for the existing `/api/v1` response envelope. */
export const apiClient = {
  get<T>(path: string) {
    return request<T>(path);
  },
  post<T>(
    path: string,
    body: unknown,
    init: Omit<RequestInit, "method" | "body"> = {},
  ) {
    return request<T>(path, { ...init, method: "POST", body: JSON.stringify(body) });
  },
  patch<T>(
    path: string,
    body: unknown,
    init: Omit<RequestInit, "method" | "body"> = {},
  ) {
    return request<T>(path, { ...init, method: "PATCH", body: JSON.stringify(body) });
  },
  delete<T>(path: string) {
    return request<T>(path, { method: "DELETE" });
  },
};
