import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { adminPassengerService } from "@/services/admin-passenger.service";
import { passengerListQuerySchema } from "@/validations/admin-passenger.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  const query = parseQuery(request, passengerListQuerySchema);
  return apiSuccess(await adminPassengerService.list(query));
});
