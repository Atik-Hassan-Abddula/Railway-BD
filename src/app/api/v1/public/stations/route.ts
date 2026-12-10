import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { publicSearchService } from "@/services/public-search.service";
import { publicStationListQuerySchema } from "@/validations/public-search.schema";

/**
 * Anonymous public station catalogue.
 * Intentionally has no session or permission guard.
 */
export const GET = withApiHandler(async (request: NextRequest) => {
  const query = parseQuery(request, publicStationListQuerySchema);
  const result = await publicSearchService.listStations(query);
  return apiSuccess(result.items, { meta: result.meta });
});
