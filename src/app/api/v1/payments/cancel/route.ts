import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parsePaymentCallback } from "@/lib/request";
import { paymentService } from "@/services/payment.service";

/** SSLCommerz cancellation callback. */
export const POST = withApiHandler(async (request: NextRequest) => {
  const payload = await parsePaymentCallback(request);
  const payment = await paymentService.handleCancel(payload);
  return apiSuccess({ paymentId: String(payment?._id), status: payment?.status });
});

export const GET = POST;
