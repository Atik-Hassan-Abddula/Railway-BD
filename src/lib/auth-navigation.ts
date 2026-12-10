import { DEFAULT_ROLE, ROLES, isRole, type Role } from "@/config/roles.config";

/** Minimal user shape the public UI needs from the Better Auth session. */
export interface SessionUser {
  name: string;
  email: string;
  role: Role;
}

export function normalizeSessionRole(value: unknown): Role {
  return isRole(value) ? value : DEFAULT_ROLE;
}

/**
 * Reads the session user defensively: the client is not typed with the
 * server's additional `role` field, so it is normalized at the boundary.
 */
export function toSessionUser(
  user: { name?: unknown; email?: unknown; role?: unknown } | null | undefined,
): SessionUser | null {
  if (!user) return null;

  return {
    name: typeof user.name === "string" ? user.name : "",
    email: typeof user.email === "string" ? user.email : "",
    role: normalizeSessionRole(user.role),
  };
}

/**
 * Landing page after authentication. Only the admin workspace exists as a
 * dashboard today, and passengers are not admitted to it.
 */
export function getPostLoginPath(role: Role | null | undefined): string {
  if (!role || role === ROLES.PASSENGER) return "/";
  return "/admin";
}

/** Mirrors the admin layout: every signed-in non-passenger role is admitted. */
export function canAccessAdminDashboard(role: Role | null | undefined): boolean {
  if (!role) return false;
  return role !== ROLES.PASSENGER;
}
