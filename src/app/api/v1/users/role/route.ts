import type { NextRequest } from "next/server";
import { ROLES } from "@/config/roles.config";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody } from "@/lib/request";
import { requireRole } from "@/lib/session";
import { userService } from "@/services/user.service";
import { assignRoleSchema } from "@/validations/user.schema";

/**
 * Administrative role assignment.
 *
 * Restricted to SUPER_ADMIN: ADMIN and STATION_MANAGER can manage users but
 * can never assign roles. SUPER_ADMIN itself is rejected by the schema and is
 * provisioned only by the bootstrap CLI.
 */
export const PATCH = withApiHandler(async (request: NextRequest) => {
  const actor = await requireRole(ROLES.SUPER_ADMIN);
  const input = await parseJsonBody(request, assignRoleSchema);
  return apiSuccess(await userService.assignRole(actor, input));
});
