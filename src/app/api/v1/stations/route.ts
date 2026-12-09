import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { getStationScopeIds, requireAuthenticatedUser, requireGlobalPermission } from "@/lib/session";
import { stationService } from "@/services/station.service";
import { createStationSchema, stationListQuerySchema } from "@/validations/station.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, stationListQuerySchema);
  const scope = await getStationScopeIds(user);
  const result = await stationService.list(query, scope);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  // Creating a station is a global operation - station managers are scoped
  // to stations they are assigned to and cannot create new ones.
  await requireGlobalPermission(PERMISSIONS.STATION_MANAGE);
  const input = await parseJsonBody(request, createStationSchema);
  return apiCreated(await stationService.create(input));
});
