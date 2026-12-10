import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { AuditLogModel, type AuditLog } from "@/models/audit-log.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface AuditLogListParams {
  page: number;
  limit: number;
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
}

/**
 * Append-only audit storage. There is deliberately no update or delete
 * method: audit records may only be created and read.
 */
export const auditLogRepository = {
  async create(data: Partial<AuditLog>) {
    await connectToDatabase();
    return AuditLogModel.create(data);
  },

  async list(params: AuditLogListParams) {
    await connectToDatabase();
    const filter: QueryFilter<AuditLog> = {};
    if (params.actorId) filter.actorId = params.actorId;
    if (params.action) filter.action = params.action;
    if (params.entityType) filter.entityType = params.entityType;
    if (params.entityId) filter.entityId = params.entityId;

    const [items, total] = await Promise.all([
      AuditLogModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      AuditLogModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },
};
