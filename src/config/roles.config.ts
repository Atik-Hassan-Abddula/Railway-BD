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

/** Roles whose access is limited to their assigned stations. */
export const STATION_SCOPED_ROLES: readonly Role[] = [
  ROLES.STATION_MANAGER,
  ROLES.TICKET_CHECKER,
];

/**
 * Roles that may be assigned through the administrative API.
 * SUPER_ADMIN is intentionally excluded: it is provisioned only by the
 * one-time bootstrap CLI.
 */
export const ASSIGNABLE_ROLES = [
  ROLES.PASSENGER,
  ROLES.ADMIN,
  ROLES.STATION_MANAGER,
  ROLES.TICKET_CHECKER,
] as const;

export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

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
