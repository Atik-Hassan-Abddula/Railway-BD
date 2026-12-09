import type { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody, parseQuery } from "@/lib/request";
import { requirePermission } from "@/lib/session";
import { journeyInventoryService } from "@/services/journey-inventory.service";
import { objectIdSchema } from "@/validations/common.schema";
import {
  createJourneyInventorySchema,
  journeyInventoryListQuerySchema,
  updateJourneyInventorySchema,
} from "@/validations/journey-inventory.schema";

export const GET = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.INVENTORY_READ);
  const id = request.nextUrl.searchParams.get("id");

  if (id) {
    return apiSuccess(await journeyInventoryService.getById(objectIdSchema.parse(id)));
  }

  const query = parseQuery(request, journeyInventoryListQuerySchema);
  const result = await journeyInventoryService.list(query);
  return apiSuccess(result.items, { meta: result.meta });
});

export const POST = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
  const input = await parseJsonBody(request, createJourneyInventorySchema);
  return apiCreated(await journeyInventoryService.create(input));
});

export const PATCH = withApiHandler(async (request: NextRequest) => {
  await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
  const id = objectIdSchema.parse(request.nextUrl.searchParams.get("id"));
  const input = await parseJsonBody(request, updateJourneyInventorySchema);
  return apiSuccess(await journeyInventoryService.update(id, input));
});
