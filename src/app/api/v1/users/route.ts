import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { userService } from "@/services/user.service";
import { adminAssignStationsSchema, updateProfileSchema, userListQuerySchema } from "@/validations/user.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, userListQuerySchema);

  if (request.nextUrl.searchParams.get("all") === "true") {
    await requirePermission(PERMISSIONS.USER_MANAGE);
    return apiSuccess(await userService.listUsers(query));
  }

  return apiSuccess(await userService.ensureProfile(user.id));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const input = await parseJsonBody(request, updateProfileSchema);
  return apiSuccess(await userService.updateProfile(user.id, input));
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.USER_MANAGE);
  const { authUserId, stationIds } = await parseJsonBody(request, adminAssignStationsSchema);
  return apiCreated(await userService.assignStations(authUserId, { stationIds }));
});
