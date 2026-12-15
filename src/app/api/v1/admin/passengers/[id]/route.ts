import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { adminPassengerService } from "@/services/admin-passenger.service";
import { objectIdSchema } from "@/validations/common.schema";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withApiHandler<RouteContext>(async (_request: NextRequest, context) => {
  const { id } = await context.params;
  const userId = objectIdSchema.parse(id);
  return apiSuccess(await adminPassengerService.getById(userId));
});