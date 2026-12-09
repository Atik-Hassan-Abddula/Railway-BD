import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { seatService } from "@/services/seat.service";
import { createSeatSchema, seatListQuerySchema } from "@/validations/seat.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requireAuthenticatedUser();
  const query = parseQuery(request, seatListQuerySchema);
  const result = await seatService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.SEAT_MANAGE);
  const input = await parseJsonBody(request, createSeatSchema);
  return apiCreated(await seatService.create(input));
});
