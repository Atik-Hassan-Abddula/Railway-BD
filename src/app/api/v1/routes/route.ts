import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { routeService } from "@/services/route.service";
import { createRouteSchema, routeListQuerySchema } from "@/validations/route.schema";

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
