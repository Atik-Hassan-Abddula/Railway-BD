import { ApiClientError } from "@/lib/api-client";

export type FieldErrors = Record<string, string>;

/**
 * Extracts per-field messages from the backend's Zod issue list (422
 * responses). Anything unexpected is ignored rather than rendered raw.
 */
export function getFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiClientError) || !Array.isArray(error.details)) return {};

  const result: FieldErrors = {};
  for (const issue of error.details) {
    if (!issue || typeof issue !== "object") continue;
    const { path, message } = issue as { path?: unknown; message?: unknown };
    if (typeof message !== "string") continue;
    const key = Array.isArray(path) && path.length > 0 ? String(path[0]) : "_form";
    if (!result[key]) result[key] = message;
  }
  return result;
}
