import "server-only";
import { headers } from "next/headers";
import { PERMISSIONS, type Permission } from "@/config/permissions.config";
import { DEFAULT_ROLE, GLOBAL_ROLES, ROLES, isRole, type Role } from "@/config/roles.config";
import { ForbiddenError, UnauthorizedError } from "@/lib/api-error";
import { getAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { userRepository } from "@/repositories/user.repository";

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  emailVerified: boolean;
}

function normalizeRole(value: unknown): Role {
  return isRole(value) ? value : DEFAULT_ROLE;
}

/** Returns the signed-in user, or `null` when there is no valid session. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // Read request headers first: this marks the route as dynamic before any
  // database/env access, so `next build` never tries to connect to MongoDB.
  const requestHeaders = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session?.user) return null;

  const user = session.user as typeof session.user & { role?: unknown };

  // Application-level account status gate (defense in depth). Better Auth owns
  // sessions; deactivated app profiles are treated as signed out so they cannot
  // use protected passenger features.
  const profile = await userRepository.findByAuthUserId(user.id);
  if (profile?.isActive === false) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: normalizeRole(user.role),
    emailVerified: Boolean(user.emailVerified),
  };
}

export async function requireAuthenticatedUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function requireRole(...allowedRoles: Role[]): Promise<CurrentUser> {
  const user = await requireAuthenticatedUser();
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError("Your role does not allow this action");
  }
  return user;
}

export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireAuthenticatedUser();
  if (!hasPermission(user.role, permission)) {
    throw new ForbiddenError("You do not have permission to perform this action");
  }
  return user;
}

/** Station IDs assigned to a station-scoped user (from the app profile). */
export async function getAssignedStationIds(authUserId: string): Promise<string[]> {
  const profile = await userRepository.findByAuthUserId(authUserId);
  return (profile?.stationIds ?? []).map((stationId) => String(stationId));
}

/**
 * Station IDs a user is restricted to, or `null` when the user is not
 * station-scoped. Passengers keep the existing global read access;
 * station managers and ticket checkers only see their assigned stations.
 */
export async function getStationScopeIds(user: CurrentUser): Promise<string[] | null> {
  if (user.role !== ROLES.STATION_MANAGER && user.role !== ROLES.TICKET_CHECKER) {
    return null;
  }
  return getAssignedStationIds(user.id);
}

/**
 * Admin-only operations (creating stations, coaches, seats, ...) act on
 * global railway resources, so station-scoped roles are rejected even when
 * their permission matrix contains the matching permission.
 */
export async function requireGlobalPermission(permission: Permission): Promise<CurrentUser> {
  const user = await requirePermission(permission);
  if (!GLOBAL_ROLES.includes(user.role)) {
    throw new ForbiddenError("This action is limited to administrators");
  }
  return user;
}

/**
 * Ensures a non-global user is assigned to at least one station involved in
 * an operation. Admins and super admins bypass the check.
 */
export async function assertStationScope(
  user: CurrentUser,
  stationIds: string[],
): Promise<void> {
  if (GLOBAL_ROLES.includes(user.role)) return;

  if (user.role !== ROLES.STATION_MANAGER && user.role !== ROLES.TICKET_CHECKER) {
    throw new ForbiddenError("You are not allowed to manage railway operations");
  }

  const uniqueStationIds = [...new Set(stationIds)];
  if (uniqueStationIds.length === 0) {
    throw new ForbiddenError("This operation is not linked to a station");
  }

  const assignedStationIds = await getAssignedStationIds(user.id);
  const inScope = uniqueStationIds.some((stationId) => assignedStationIds.includes(stationId));
  if (!inScope) {
    throw new ForbiddenError("You are not assigned to any station involved in this operation");
  }
}

/**
 * Ensures the current user may act on a given station.
 * Admins and super admins are global; station managers and ticket checkers
 * must be assigned to the station in their profile.
 */
export async function requireStationAccess(stationId: string): Promise<CurrentUser> {
  const user = await requireAuthenticatedUser();

  if (GLOBAL_ROLES.includes(user.role)) return user;

  if (user.role !== ROLES.STATION_MANAGER && user.role !== ROLES.TICKET_CHECKER) {
    throw new ForbiddenError("You are not allowed to manage stations");
  }

  const stationIds = await getAssignedStationIds(user.id);
  if (!stationIds.includes(stationId)) {
    throw new ForbiddenError("You are not assigned to this station");
  }

  return user;
}

/** Convenience guard for endpoints that manage station-scoped resources. */
export async function requireStationManagementAccess(stationId: string): Promise<CurrentUser> {
  const user = await requireStationAccess(stationId);
  if (!GLOBAL_ROLES.includes(user.role) && !hasPermission(user.role, PERMISSIONS.STATION_MANAGE)) {
    throw new ForbiddenError("You do not have permission to manage this station");
  }
  return user;
}
