import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requirePermission } from "@/lib/session";
import { fareRuleService } from "@/services/fare-rule.service";
import { objectIdSchema } from "@/validations/common.schema";
import {
  createFareRuleSchema,
  fareRuleListQuerySchema,
  updateFareRuleSchema,
} from "@/validations/fare-rule.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.FARE_READ);
  const id = request.nextUrl.searchParams.get("id");

  if (id) {
    return apiSuccess(await fareRuleService.getById(objectIdSchema.parse(id)));
  }

  const query = parseQuery(request, fareRuleListQuerySchema);
  const result = await fareRuleService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.FARE_MANAGE);
  const input = await parseJsonBody(request, createFareRuleSchema);
  return apiCreated(await fareRuleService.create(input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.FARE_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, updateFareRuleSchema);
  return apiSuccess(await fareRuleService.update(id, input));
});
