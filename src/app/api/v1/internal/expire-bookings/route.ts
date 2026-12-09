import type { NextRequest } from "next/server";
import { getCronSecret } from "@/config/env";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { ForbiddenError, ServiceUnavailableError } from "@/lib/api-error";
import { verifyCronSecret } from "@/lib/cron-auth";
import { bookingService } from "@/services/booking.service";

/**
 * Internal scheduler endpoint. Never link this from client code.
 *
 * Authorization: `Authorization: Bearer <CRON_SECRET>` or
 * `x-cron-secret: <CRON_SECRET>`. If CRON_SECRET is not configured the
 * endpoint refuses to run (it never falls open).
 */
function assertAuthorized(request: NextRequest): void {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : null;
  const provided = bearer ?? request.headers.get("x-cron-secret");

  let expected: string;
  try {
    expected = getCronSecret();
  } catch {
    throw new ServiceUnavailableError("CRON_SECRET is not configured on the server");
  }

  if (!verifyCronSecret(provided, expected)) {
    throw new ForbiddenError("Invalid scheduler secret");
  }
}

async function runCleanup() {
  const bookings = await bookingService.expirePendingBookings();
  const releasedHolds = await bookingService.cleanupExpiredHolds();
  return { ...bookings, releasedHolds };
}

// GET is supported for hosting providers whose cron jobs issue GET requests.
// Both methods require the secret and are idempotent.
export const GET = withApiHandler(async (request: NextRequest) => {
  assertAuthorized(request);
  return apiSuccess(await runCleanup());
});

export const POST = GET;
