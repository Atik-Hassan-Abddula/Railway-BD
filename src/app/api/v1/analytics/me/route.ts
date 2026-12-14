import type { NextRequest } from "next/server";
import { ROLES } from "@/config/roles.config";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { requireRole } from "@/lib/session";
import { analyticsService } from "@/services/analytics.service";
import { passengerAnalyticsQuerySchema } from "@/validations/analytics.schema";

/**
 * Read-only passenger analytics. Ownership comes exclusively from the
 * authenticated session user; the query schema has no user id field.
 */
export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireRole(ROLES.PASSENGER);
  const query = parseQuery(request, passengerAnalyticsQuerySchema);
  return apiSuccess(await analyticsService.getPassengerAnalytics(user, query));
});
