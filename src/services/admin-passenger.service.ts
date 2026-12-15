import { ForbiddenError, InternalServerError, NotFoundError } from "@/lib/api-error";
import { ROLES, isRole } from "@/config/roles.config";
import { PERMISSIONS } from "@/config/permissions.config";
import type { CurrentUser } from "@/lib/session";
import { requireGlobalPermission } from "@/lib/session";
import { adminPassengerRepository } from "@/repositories/admin-passenger.repository";
import { authUserRepository } from "@/repositories/auth-user.repository";
import { bookingRepository } from "@/repositories/booking.repository";
import { userRepository } from "@/repositories/user.repository";
import { auditLogService } from "@/services/audit-log.service";
import type {
  PassengerListQuery,
  PassengerStatusInput,
} from "@/validations/admin-passenger.schema";

async function requirePassengerManagementActor(): Promise<CurrentUser> {
  return requireGlobalPermission(PERMISSIONS.USER_MANAGE);
}

function assertPassengerRole(role: unknown) {
  const normalized = isRole(role) ? role : ROLES.PASSENGER;
  if (normalized !== ROLES.PASSENGER) {
    throw new ForbiddenError("Only passenger accounts can be managed here");
  }
}

export const adminPassengerService = {
  async list(query: PassengerListQuery) {
    await requirePassengerManagementActor();
    const [result, stats] = await Promise.all([
      adminPassengerRepository.list({
        page: query.page,
        limit: query.limit,
        search: query.search,
        status: query.status,
        registeredFrom: query.registeredFrom,
        registeredTo: query.registeredTo,
      }),
      adminPassengerRepository.getStats(),
    ]);

    return {
      ...result,
      stats,
    };
  },

  async getById(userId: string) {
    await requirePassengerManagementActor();

    const account = await adminPassengerRepository.findById(userId);
    if (!account) throw new NotFoundError("Passenger");

    assertPassengerRole(account.role);

    const bookingSummary = await bookingRepository
      .countByUserId(userId)
      .then((totalBookings) => ({ totalBookings }))
      .catch(() => null);

    return {
      ...account,
      bookingSummary,
    };
  },

  async updateStatus(userId: string, input: PassengerStatusInput) {
    const actor = await requirePassengerManagementActor();

    if (userId === actor.id) {
      throw new ForbiddenError("You cannot change your own account status");
    }

    const targetAuth = await authUserRepository.findById(userId);
    if (!targetAuth) throw new NotFoundError("Passenger");

    const targetRole = isRole(targetAuth.role) ? targetAuth.role : ROLES.PASSENGER;
    if (targetRole !== ROLES.PASSENGER) {
      throw new ForbiddenError("Administrative accounts cannot be managed here");
    }

    const existingProfile = await userRepository.findByAuthUserId(userId);
    const previousIsActive = existingProfile?.isActive !== false;
    const nextIsActive = input.isActive;

    if (previousIsActive === nextIsActive) {
      const account = await adminPassengerRepository.findById(userId);
      if (!account) throw new NotFoundError("Passenger");
      return account;
    }

    await userRepository.upsertByAuthUserId(userId, { isActive: nextIsActive });

    try {
      await auditLogService.record({
        actorId: actor.id,
        actorRole: actor.role,
        action: nextIsActive ? "PASSENGER_ACCOUNT_ACTIVATED" : "PASSENGER_ACCOUNT_DEACTIVATED",
        entityType: "USER",
        entityId: userId,
        metadata: {
          previousIsActive,
          nextIsActive,
          reason: input.reason ?? null,
        },
      });
    } catch {
      // Compensate to avoid an unaudited status change.
      try {
        await userRepository.upsertByAuthUserId(userId, { isActive: previousIsActive });
      } catch {
        throw new InternalServerError(
          "Account status could not be completed safely. Please contact an administrator.",
        );
      }
      throw new InternalServerError("Account status could not be completed safely. Please retry.");
    }

    const account = await adminPassengerRepository.findById(userId);
    if (!account) throw new NotFoundError("Passenger");
    return account;
  },
};
