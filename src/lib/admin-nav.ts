import { PERMISSIONS, type Permission } from "@/config/permissions.config";
import type { Role } from "@/config/roles.config";
import { hasPermission } from "@/lib/permissions";

export type AdminNavIcon =
  | "dashboard"
  | "analytics"
  | "users"
  | "train"
  | "coach"
  | "station"
  | "route"
  | "schedule"
  | "inventory";

export interface AdminNavItem {
  label: string;
  href: string;
  permission: Permission | null;
  icon: AdminNavIcon;
}

/**
 * Navigation is display-only: the backend guards remain the security
 * boundary. Items are filtered by the same permission matrix the API uses.
 */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { label: "Dashboard", href: "/admin", permission: null, icon: "dashboard" },
  {
    label: "Analytics",
    href: "/admin/analytics",
    permission: PERMISSIONS.ANALYTICS_READ_ALL,
    icon: "analytics",
  },
  {
    label: "Passenger Management",
    href: "/admin/passengers",
    permission: PERMISSIONS.USER_MANAGE,
    icon: "users",
  },
  {
    label: "Trains",
    href: "/admin/trains",
    permission: PERMISSIONS.TRAIN_MANAGE,
    icon: "train",
  },
  {
    label: "Coaches",
    href: "/admin/coaches",
    permission: PERMISSIONS.COACH_READ,
    icon: "coach",
  },
  {
    label: "Stations",
    href: "/admin/stations",
    permission: PERMISSIONS.STATION_MANAGE,
    icon: "station",
  },
  {
    label: "Routes",
    href: "/admin/routes",
    permission: PERMISSIONS.ROUTE_MANAGE,
    icon: "route",
  },
  {
    label: "Schedules",
    href: "/admin/schedules",
    permission: PERMISSIONS.SCHEDULE_MANAGE,
    icon: "schedule",
  },
  {
    label: "Inventory",
    href: "/admin/journey-inventory",
    permission: PERMISSIONS.INVENTORY_READ,
    icon: "inventory",
  },
];

export function getVisibleNavItems(role: Role): AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter(
    (item) => item.permission === null || hasPermission(role, item.permission),
  );
}
