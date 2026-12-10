import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { requirePermission } from "@/lib/session";
import { auditLogService } from "@/services/audit-log.service";
import { auditLogListQuerySchema } from "@/validations/audit-log.schema";

/**
 * Read-only audit log. Records are append-only: no route updates or deletes
 * them. Access requires AUDIT_READ (ADMIN / SUPER_ADMIN).
 */
export const GET = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.AUDIT_READ);
  const query = parseQuery(request, auditLogListQuerySchema);
  const result = await auditLogService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});
