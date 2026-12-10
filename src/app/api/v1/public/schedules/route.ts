import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { publicSearchService } from "@/services/public-search.service";
import { publicScheduleSearchQuerySchema } from "@/validations/public-search.schema";

/**
 * Anonymous public train search for a station pair and Dhaka journey day.
 * Intentionally has no session or permission guard.
 */
export const GET = withApiHandler(async (request: NextRequest) => {
  const query = parseQuery(request, publicScheduleSearchQuerySchema);
  const result = await publicSearchService.searchSchedules(query);
  return apiSuccess(result.items, { meta: result.meta });
});
