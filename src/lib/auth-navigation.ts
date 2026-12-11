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
 * Only same-origin absolute paths are accepted as a post-login destination.
 * Protocol-relative (`//evil`), external and auth-loop URLs are rejected.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value) return null;
  const candidate = value.trim();
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;
  if (/^\/(login|register)(\/|$|\?)/.test(candidate)) return null;

  try {
    const url = new URL(candidate, "http://railway.local");
    if (url.origin !== "http://railway.local") return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/** Dashboard destination for a role (display/navigation only). */
export function getDashboardPath(role: Role | null | undefined): string {
  if (role === ROLES.PASSENGER) return "/dashboard";
  if (role) return "/admin";
  return "/login";
}

/**
 * Landing page after authentication. A validated `next` path wins so a
 * passenger returns to the booking flow they started.
 */
export function getPostLoginPath(
  role: Role | null | undefined,
  nextPath?: string | null,
): string {
  const safe = safeNextPath(nextPath);
  if (safe) return safe;
  if (!role || role === ROLES.PASSENGER) return "/";
  return "/admin";
}

/** Mirrors the admin layout: every signed-in non-passenger role is admitted. */
export function canAccessAdminDashboard(role: Role | null | undefined): boolean {
  if (!role) return false;
  return role !== ROLES.PASSENGER;
}
