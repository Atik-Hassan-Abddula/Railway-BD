import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parsePaymentCallback } from "@/lib/request";
import { paymentService } from "@/services/payment.service";

/**
 * SSLCommerz success callback.
 * TODO: redirect the browser to a frontend result page once it exists.
 * The payment is only marked PAID after server-side validation.
 */
export const POST = withApiHandler(async (request: NextRequest) => {
  const payload = await parsePaymentCallback(request);
  const payment = await paymentService.handleSuccess(payload);
  return apiSuccess({ paymentId: String(payment?._id), status: payment?.status });
});

export const GET = POST;
