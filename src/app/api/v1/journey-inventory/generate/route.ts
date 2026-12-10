import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, apiSuccess, withApiHandler } from "@/lib/api-response";
import { parseJsonBody } from "@/lib/request";
import { requirePermission } from "@/lib/session";
import { journeyInventoryService } from "@/services/journey-inventory.service";
import { generateJourneyInventorySchema } from "@/validations/journey-inventory.schema";

/**
 * Idempotently generates the departure inventory for one schedule + date.
 * Existing inventory is returned untouched (200); a new document is 201.
 */
export const POST = withApiHandler(async (request) => {
  await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
  const input = await parseJsonBody(request, generateJourneyInventorySchema);
  const result = await journeyInventoryService.generateForSchedule(input);
  return result.created ? apiCreated(result) : apiSuccess(result);
});
