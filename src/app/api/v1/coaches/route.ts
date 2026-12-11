import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { getStationScopeIds, requireAuthenticatedUser, requireGlobalPermission } from "@/lib/session";
import { coachService } from "@/services/coach.service";
import { coachListQuerySchema, createCoachSchema, updateCoachSchema } from "@/validations/coach.schema";
import { objectIdSchema } from "@/validations/common.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = request.nextUrl.searchParams.get("id");
  const scope = await getStationScopeIds(user);

  if (id) {
    return apiSuccess(await coachService.getById(objectIdSchema.parse(id), scope));
  }

  const query = parseQuery(request, coachListQuerySchema);
  const result = await coachService.list(query, scope);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  // Coaches belong to the global rolling-stock fleet, not to one station.
  await requireGlobalPermission(PERMISSIONS.COACH_MANAGE);
  const input = await parseJsonBody(request, createCoachSchema);
  return apiCreated(await coachService.create(input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  await requireGlobalPermission(PERMISSIONS.COACH_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, updateCoachSchema);
  return apiSuccess(await coachService.update(id, input));
});

export const DELETE = withApiHandler(async (request: NextRequest) => {
  await requireGlobalPermission(PERMISSIONS.COACH_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await coachService.remove(id));
});
