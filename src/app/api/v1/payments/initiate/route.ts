import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody } from "@/lib/request";
import { requireAuthenticatedUser } from "@/lib/session";
import { paymentService } from "@/services/payment.service";
import { initiatePaymentSchema } from "@/validations/payment.schema";

export const POST = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const input = await parseJsonBody(request, initiatePaymentSchema);
  return apiSuccess(await paymentService.initiate(user, input));
});
