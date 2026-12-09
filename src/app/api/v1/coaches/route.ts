import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { getStationScopeIds, requireAuthenticatedUser, requireGlobalPermission } from "@/lib/session";
import { coachService } from "@/services/coach.service";
import { coachListQuerySchema, createCoachSchema } from "@/validations/coach.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, coachListQuerySchema);
  const scope = await getStationScopeIds(user);
  const result = await coachService.list(query, scope);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  // Coaches belong to the global rolling-stock fleet, not to one station.
  await requireGlobalPermission(PERMISSIONS.COACH_MANAGE);
  const input = await parseJsonBody(request, createCoachSchema);
  return apiCreated(await coachService.create(input));
});
