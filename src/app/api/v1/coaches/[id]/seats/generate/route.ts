import { PERMISSIONS } from "@/config/permissions.config";
import { apiCreated, withApiHandler } from "@/lib/api-response";
import { requirePermission } from "@/lib/session";
import { seatService } from "@/services/seat.service";
import { objectIdSchema } from "@/validations/common.schema";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Generates the missing numbered seats (1..capacity) for a coach.
 *
 * ADMIN / SUPER_ADMIN have global access. STATION_MANAGER is limited to
 * coaches whose train serves an assigned station (enforced in the service).
 * Idempotent: existing seats are preserved and never overwritten.
 */
export const POST = withApiHandler<RouteContext>(async (_request, context) => {
  const user = await requirePermission(PERMISSIONS.SEAT_MANAGE);
  const { id } = await context.params;
  const coachId = objectIdSchema.parse(id);
  return apiCreated(await seatService.generateForCoach(user, coachId));
});
