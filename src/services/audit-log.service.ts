import { auditLogRepository } from "@/repositories/audit-log.repository";
import type { AuditLogListQuery } from "@/validations/audit-log.schema";

/**
 * Keys whose values must never be persisted in an audit record.
 * Matches password/pass, secret, token, cookie, authorization, session,
 * credential, val_id, card and bank fields.
 */
const SENSITIVE_KEY = /pass(word)?|secret|token|cookie|authorization|session|credential|val_?id|card|bank/i;

const MAX_DEPTH = 3;
const MAX_ARRAY_ITEMS = 20;
const MAX_STRING_LENGTH = 200;

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}…`
      : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    if (depth >= MAX_DEPTH) return "[truncated]";
    return value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    // ObjectId and similar driver values have a string representation.
    if (typeof (value as { toHexString?: unknown }).toHexString === "function") {
      return String(value);
    }
    if (depth >= MAX_DEPTH) return "[truncated]";
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : sanitizeValue(item, depth + 1);
    }
    return result;
  }
  return "[unsupported]";
}

/** Strips sensitive keys and bounds the size of audit metadata. */
export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!metadata) return undefined;
  return sanitizeValue(metadata, 0) as Record<string, unknown>;
}

export interface RecordAuditInput {
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

export const auditLogService = {
  /** Persists one audit record. Throws when the record could not be stored. */
  async record(input: RecordAuditInput) {
    return auditLogRepository.create({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      metadata: sanitizeAuditMetadata(input.metadata),
    });
  },

  /** Paginated audit retrieval. Callers must enforce AUDIT_READ first. */
  async list(query: AuditLogListQuery) {
    return auditLogRepository.list(query);
  },
};
