import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { requireAuthenticatedUser } from "@/lib/session";
import { paymentService } from "@/services/payment.service";
import { paymentListQuerySchema } from "@/validations/payment.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const query = parseQuery(request, paymentListQuerySchema);
  const result = await paymentService.list(user, query);
  return apiSuccess(result.items, { meta: result.meta });
});
