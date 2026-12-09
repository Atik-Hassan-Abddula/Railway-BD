import { NextResponse, type NextRequest } from "next/server";
import { withApiHandler } from "@/lib/api-response";
import { parsePaymentCallback } from "@/lib/request";
import { paymentService } from "@/services/payment.service";

/**
 * SSLCommerz IPN (server-to-server). Responds 200 so the gateway stops
 * retrying, but only after the transaction has been validated.
 */
export const POST = withApiHandler(async (request: NextRequest) => {
  const payload = await parsePaymentCallback(request);
  await paymentService.handleIpn(payload);
  return new NextResponse("IPN OK", { status: 200 });
});
