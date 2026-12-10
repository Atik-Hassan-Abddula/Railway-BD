import {
  ConflictError,
  ForbiddenError,
  InternalServerError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-error";
import { logger } from "@/lib/logger";
import {
  ASSIGNABLE_ROLES,
  DEFAULT_ROLE,
  ROLES,
  STATION_SCOPED_ROLES,
  isRole,
  type AssignableRole,
  type Role,
} from "@/config/roles.config";
import type { CurrentUser } from "@/lib/session";
import { authUserRepository } from "@/repositories/auth-user.repository";
import { stationRepository } from "@/repositories/station.repository";
import { userRepository } from "@/repositories/user.repository";
import { auditLogService } from "@/services/audit-log.service";
import type {
  AssignRoleInput,
  AssignStationsInput,
  UpdateProfileInput,
  UserListQuery,
} from "@/validations/user.schema";

export const userService = {
  async getProfile(authUserId: string) {
    return userRepository.findByAuthUserId(authUserId);
  },

  async updateProfile(authUserId: string, input: UpdateProfileInput) {
    return userRepository.upsertByAuthUserId(authUserId, input);
  },

  async listUsers(query: UserListQuery) {
    return userRepository.list(query);
  },

  async assignStations(authUserId: string, input: AssignStationsInput) {
    const uniqueIds = [...new Set(input.stationIds)];
    const stations = await stationRepository.findByIds(uniqueIds);
    if (stations.length !== uniqueIds.length) {
      throw new ValidationError("One or more stations do not exist");
    }
    return userRepository.assignStations(authUserId, uniqueIds);
  },

  /** Ensures a profile row exists without overwriting existing profile data. */
  async ensureProfile(authUserId: string) {
    return userRepository.createProfileIfMissing(authUserId);
  },

  /** Station-scoped access check used by managers/checkers. */
  async getAssignedStations(authUserId: string) {
    const profile = await userRepository.findByAuthUserId(authUserId);
    if (!profile?.stationIds?.length) return [];
    return stationRepository.findByIds(profile.stationIds.map(String));
  },

  /**
   * Administrative role assignment. Only a SUPER_ADMIN may call this (the
   * route enforces it too).
   *
   * SUPER_ADMIN can neither be assigned nor removed through this API:
   * creation stays bootstrap-only, and refusing every demotion structurally
   * prevents concurrent requests from removing all SUPER_ADMIN accounts.
   *
   * Without transactions the role update and its audit record are not atomic:
   * if the audit write fails the role change is rolled back, and a rollback
   * failure is reported as an error - never as success.
   */
  async assignRole(actor: CurrentUser, input: AssignRoleInput) {
    if (actor.role !== ROLES.SUPER_ADMIN) {
      throw new ForbiddenError("Only a SUPER_ADMIN can manage roles");
    }
    if (input.userId === actor.id) {
      throw new ForbiddenError("You cannot change your own role");
    }

    const requestedRole = input.role as Role;
    if (
      requestedRole === ROLES.SUPER_ADMIN ||
      !ASSIGNABLE_ROLES.includes(requestedRole as AssignableRole)
    ) {
      throw new ValidationError("This role cannot be assigned through the API");
    }

    const target = await authUserRepository.findById(input.userId);
    if (!target) throw new NotFoundError("User");

    const previousRole = isRole(target.role) ? target.role : DEFAULT_ROLE;

    // SUPER_ADMIN accounts are never demoted through the API. This is a
    // structural invariant, not a count check, so concurrent requests cannot
    // race past it and leave zero SUPER_ADMINs.
    if (previousRole === ROLES.SUPER_ADMIN) {
      throw new ConflictError("SUPER_ADMIN accounts cannot be demoted through this API");
    }

    if (input.role === ROLES.STATION_MANAGER && !input.stationIds?.length) {
      throw new ValidationError("At least one station is required for a STATION_MANAGER");
    }

    let nextStationIds: string[] | null = null;
    if (input.stationIds !== undefined) {
      const uniqueIds = [...new Set(input.stationIds)];
      if (uniqueIds.length > 0) {
        const stations = await stationRepository.findByIds(uniqueIds);
        if (stations.length !== uniqueIds.length) {
          throw new ValidationError("One or more stations do not exist");
        }
      }
      nextStationIds = uniqueIds;
    } else if (!STATION_SCOPED_ROLES.includes(input.role)) {
      // A non station-scoped role must not keep stale station assignments.
      nextStationIds = [];
    }

    const previousProfile =
      nextStationIds === null ? null : await userRepository.findByAuthUserId(input.userId);

    const updated = await authUserRepository.updateRole(input.userId, input.role);
    if (!updated) throw new NotFoundError("User");

    try {
      if (nextStationIds !== null) {
        await userRepository.assignStations(input.userId, nextStationIds);
      }

      await auditLogService.record({
        actorId: actor.id,
        actorRole: actor.role,
        action: "USER_ROLE_ASSIGNED",
        entityType: "USER",
        entityId: input.userId,
        metadata: {
          previousRole,
          newRole: input.role,
          ...(nextStationIds === null ? {} : { stationIds: nextStationIds }),
        },
      });
    } catch (error) {
      try {
        await authUserRepository.updateRole(input.userId, previousRole);
        if (nextStationIds !== null) {
          await userRepository.assignStations(
            input.userId,
            (previousProfile?.stationIds ?? []).map(String),
          );
        }
      } catch (rollbackError) {
        logger.error("Role change rollback failed", rollbackError, {
          actorId: actor.id,
          targetUserId: input.userId,
        });
        throw new InternalServerError(
          "Role change could not be completed safely. Please contact an administrator.",
        );
      }

      logger.error("Role change rolled back because it could not be audited", error, {
        actorId: actor.id,
        targetUserId: input.userId,
      });
      throw new InternalServerError("Role change could not be completed safely. Please retry.");
    }

    return {
      userId: input.userId,
      role: input.role,
      ...(nextStationIds === null ? {} : { stationIds: nextStationIds }),
    };
  },
};
