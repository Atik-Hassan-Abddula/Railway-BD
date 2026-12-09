import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { getStationScopeIds, requireAuthenticatedUser, requireGlobalPermission } from "@/lib/session";
import { seatService } from "@/services/seat.service";
import { createSeatSchema, seatListQuerySchema } from "@/validations/seat.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, seatListQuerySchema);
  const scope = await getStationScopeIds(user);
  const result = await seatService.list(query, scope);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  // Seats belong to the global rolling-stock fleet, not to one station.
  await requireGlobalPermission(PERMISSIONS.SEAT_MANAGE);
  const input = await parseJsonBody(request, createSeatSchema);
  return apiCreated(await seatService.create(input));
});
