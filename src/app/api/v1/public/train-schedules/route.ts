import type { NextRequest } from "next/server";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { publicSearchService } from "@/services/public-search.service";
import { publicTrainBoardQuerySchema } from "@/validations/public-search.schema";

/**
 * Anonymous all-trains board for one journey day. Optional station-pair and
 * train-name filters. No session or permission guard by design.
 */
export const GET = withApiHandler(async (request: NextRequest) => {
  const query = parseQuery(request, publicTrainBoardQuerySchema);
  const result = await publicSearchService.listTrainSchedules(query);
  return apiSuccess(result.items, { meta: result.meta });
});
