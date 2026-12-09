import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { stationService } from "@/services/station.service";
import { createStationSchema, stationListQuerySchema } from "@/validations/station.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requireAuthenticatedUser();
  const query = parseQuery(request, stationListQuerySchema);
  const result = await stationService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.STATION_MANAGE);
  const input = await parseJsonBody(request, createStationSchema);
  return apiCreated(await stationService.create(input));
});
