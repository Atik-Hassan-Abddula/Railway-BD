import { PERMISSIONS, type Permission } from "@/config/permissions.config";
import type { Role } from "@/config/roles.config";
import { hasPermission } from "@/lib/permissions";

export type AdminNavIcon = "dashboard" | "train" | "station" | "route";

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
    label: "Trains",
    href: "/admin/trains",
    permission: PERMISSIONS.TRAIN_MANAGE,
    icon: "train",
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
];

export function getVisibleNavItems(role: Role): AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter(
    (item) => item.permission === null || hasPermission(role, item.permission),
  );
}
