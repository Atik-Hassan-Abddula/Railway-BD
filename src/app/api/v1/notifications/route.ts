import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { requireAuthenticatedUser } from "@/lib/session";
import { notificationService } from "@/services/notification.service";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, paginationSchema);
  const result = await notificationService.listForUser(user.id, query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  return apiSuccess(await notificationService.markAsRead(user.id, id));
});
