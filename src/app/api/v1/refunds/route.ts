import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { refundService } from "@/services/refund.service";
import { objectIdSchema } from "@/validations/common.schema";
import {
  processRefundSchema,
  refundListQuerySchema,
  requestRefundSchema,
} from "@/validations/refund.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, refundListQuerySchema);
  const result = await refundService.list(user, query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const input = await parseJsonBody(request, requestRefundSchema);
  return apiCreated(await refundService.request(user, input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const admin = await requirePermission(PERMISSIONS.REFUND_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, processRefundSchema);
  return apiSuccess(await refundService.process(admin, id, input));
});
