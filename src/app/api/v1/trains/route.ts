import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { trainService } from "@/services/train.service";
import { createTrainSchema, trainListQuerySchema, updateTrainSchema } from "@/validations/train.schema";
import { objectIdSchema } from "@/validations/common.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requireAuthenticatedUser();
  const query = parseQuery(request, trainListQuerySchema);
  const result = await trainService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.TRAIN_MANAGE);
  const input = await parseJsonBody(request, createTrainSchema);
  return apiCreated(await trainService.create(input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.TRAIN_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, updateTrainSchema);
  return apiSuccess(await trainService.update(id, input));
});

export const DELETE = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.TRAIN_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await trainService.remove(id));
});
