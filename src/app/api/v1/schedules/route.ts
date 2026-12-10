import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { getStationScopeIds, requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { scheduleService } from "@/services/schedule.service";
import {
  createScheduleSchema,
  scheduleListQuerySchema,
  updateScheduleSchema,
} from "@/validations/schedule.schema";
import { objectIdSchema } from "@/validations/common.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, scheduleListQuerySchema);
  const scope = await getStationScopeIds(user);
  const result = await scheduleService.list(query, scope);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const user = await requirePermission(PERMISSIONS.SCHEDULE_MANAGE);
  const input = await parseJsonBody(request, createScheduleSchema);
  return apiCreated(await scheduleService.create(user, input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const user = await requirePermission(PERMISSIONS.SCHEDULE_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, updateScheduleSchema);
  return apiSuccess(await scheduleService.update(user, id, input));
});

export const DELETE = withApiHandler(async (request: NextRequest) => {
  const user = await requirePermission(PERMISSIONS.SCHEDULE_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await scheduleService.remove(user, id));
});
