import { PERMISSIONS } from "@/config/permissions.config";
import { apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseQuery } from "@/lib/request";
import { requirePermission } from "@/lib/session";
import { journeyInventoryService } from "@/services/journey-inventory.service";
import { inventoryAvailabilityQuerySchema } from "@/validations/journey-inventory.schema";

/** Read-only seat summary for one schedule + journey date. */
export const GET = withApiHandler(async (request) => {
  await requirePermission(PERMISSIONS.INVENTORY_READ);
  const query = parseQuery(request, inventoryAvailabilityQuerySchema);
  return apiSuccess(await journeyInventoryService.getAvailability(query));
});
