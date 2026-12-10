import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { routeService } from "@/services/route.service";
import { createRouteSchema, routeListQuerySchema, updateRouteSchema } from "@/validations/route.schema";
import { objectIdSchema } from "@/validations/common.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requireAuthenticatedUser();
  const query = parseQuery(request, routeListQuerySchema);
  const result = await routeService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.ROUTE_MANAGE);
  const input = await parseJsonBody(request, createRouteSchema);
  return apiCreated(await routeService.create(input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.ROUTE_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, updateRouteSchema);
  return apiSuccess(await routeService.update(id, input));
});

export const DELETE = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.ROUTE_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await routeService.remove(id));
});
