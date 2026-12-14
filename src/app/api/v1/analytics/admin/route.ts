import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { requireGlobalPermission } from "@/lib/session";
import { analyticsService } from "@/services/analytics.service";
import { adminAnalyticsQuerySchema } from "@/validations/analytics.schema";

/**
 * Read-only global analytics. `requireGlobalPermission` enforces both the
 * ANALYTICS_READ_ALL permission and a global role, so station-scoped roles are
 * denied even if they gain BOOKING_READ_ALL.
 */
export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireGlobalPermission(PERMISSIONS.ANALYTICS_READ_ALL);
  const query = parseQuery(request, adminAnalyticsQuerySchema);
  return apiSuccess(await analyticsService.getAdminAnalytics(user, query));
});
