import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { coachService } from "@/services/coach.service";
import { coachListQuerySchema, createCoachSchema } from "@/validations/coach.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requireAuthenticatedUser();
  const query = parseQuery(request, coachListQuerySchema);
  const result = await coachService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.COACH_MANAGE);
  const input = await parseJsonBody(request, createCoachSchema);
  return apiCreated(await coachService.create(input));
});
