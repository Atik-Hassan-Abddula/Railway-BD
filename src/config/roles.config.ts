/**
 * Application roles. The list is intentionally small and explicit.
 * New users always start as PASSENGER.
 */
export const ROLES = {
  PASSENGER: "PASSENGER",
  ADMIN: "ADMIN",
  STATION_MANAGER: "STATION_MANAGER",
  TICKET_CHECKER: "TICKET_CHECKER",
  SUPER_ADMIN: "SUPER_ADMIN",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_VALUES = Object.values(ROLES) as Role[];

export const DEFAULT_ROLE: Role = ROLES.PASSENGER;

/** Roles that may bypass station-level scoping. */
export const GLOBAL_ROLES: readonly Role[] = [ROLES.ADMIN, ROLES.SUPER_ADMIN];

export const ROLE_LABELS: Record<Role, string> = {
  PASSENGER: "Passenger",
  ADMIN: "Admin",
  STATION_MANAGER: "Station Manager",
  TICKET_CHECKER: "Ticket Checker",
  SUPER_ADMIN: "Super Admin",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLE_VALUES as string[]).includes(value);
}
