import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requireAuthenticatedUser, requirePermission } from "@/lib/session";
import { bookingService } from "@/services/booking.service";
import { objectIdSchema } from "@/validations/common.schema";
import {
  bookingListQuerySchema,
  cancelBookingSchema,
  createBookingSchema,
} from "@/validations/booking.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = request.nextUrl.searchParams.get("id");

  if (id) {
    return apiSuccess(await bookingService.getById(user, objectIdSchema.parse(id)));
  }

  const query = parseQuery(request, bookingListQuerySchema);
  const result = await bookingService.list(user, query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  const user = await requirePermission(PERMISSIONS.BOOKING_CREATE);
  const input = await parseJsonBody(request, createBookingSchema);
  return apiCreated(await bookingService.create(user, input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  const user = await requireAuthenticatedUser();
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, cancelBookingSchema);
  return apiSuccess(await bookingService.cancel(user, id, input));
});
