import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { publicSearchService } from "@/services/public-search.service";
import { objectIdSchema } from "@/validations/common.schema";
import { publicSeatMapQuerySchema } from "@/validations/public-search.schema";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Anonymous departure details plus a per-seat occupancy map. Returns only
 * train/route/seat status data - never passenger or payment information.
 */
export const GET = withApiHandler<RouteContext>(async (request: NextRequest, context) => {
  const { id } = await context.params;
  const scheduleId = objectIdSchema.parse(id);
  const query = parseQuery(request, publicSeatMapQuerySchema);
  return apiSuccess(await publicSearchService.getTrainScheduleDetails(scheduleId, query));
});
