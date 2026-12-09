import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { scheduleService } from "@/services/schedule.service";
import { createScheduleSchema, scheduleListQuerySchema } from "@/validations/schedule.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requireAuthenticatedUser();
  const query = parseQuery(request, scheduleListQuerySchema);
  const result = await scheduleService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.SCHEDULE_MANAGE);
  const input = await parseJsonBody(request, createScheduleSchema);
  return apiCreated(await scheduleService.create(input));
});
