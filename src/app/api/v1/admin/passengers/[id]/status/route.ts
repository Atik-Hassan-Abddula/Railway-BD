import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody } from "@/lib/request";
import { adminPassengerService } from "@/services/admin-passenger.service";
import { objectIdSchema } from "@/validations/common.schema";
import { passengerStatusSchema } from "@/validations/admin-passenger.schema";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const PATCH = withApiHandler<RouteContext>(async (request: NextRequest, context) => {
  const { id } = await context.params;
  const userId = objectIdSchema.parse(id);
  const input = await parseJsonBody(request, passengerStatusSchema);
  return apiSuccess(await adminPassengerService.updateStatus(userId, input));
});