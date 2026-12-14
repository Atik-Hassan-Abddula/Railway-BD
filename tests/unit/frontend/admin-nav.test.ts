import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/config/permissions.config";
import { ROLES } from "@/config/roles.config";
import { ADMIN_NAV_ITEMS, getVisibleNavItems } from "@/lib/admin-nav";

describe("admin navigation analytics entry", () => {
  it("registers a single analytics item with its permission and icon", () => {
    const analyticsItems = ADMIN_NAV_ITEMS.filter(
      (item) => item.href === "/admin/analytics",
    );

    expect(analyticsItems).toHaveLength(1);
    expect(analyticsItems[0]).toMatchObject({
      label: "Analytics",
      permission: PERMISSIONS.ANALYTICS_READ_ALL,
      icon: "analytics",
    });
  });

  it("shows analytics to global roles and hides it from station roles", () => {
    const adminHrefs = getVisibleNavItems(ROLES.ADMIN).map((item) => item.href);
    const superAdminHrefs = getVisibleNavItems(ROLES.SUPER_ADMIN).map(
      (item) => item.href,
    );
    const stationManagerHrefs = getVisibleNavItems(ROLES.STATION_MANAGER).map(
      (item) => item.href,
    );
    const ticketCheckerHrefs = getVisibleNavItems(ROLES.TICKET_CHECKER).map(
      (item) => item.href,
    );

    expect(adminHrefs).toContain("/admin/analytics");
    expect(superAdminHrefs).toContain("/admin/analytics");
    expect(stationManagerHrefs).not.toContain("/admin/analytics");
    expect(ticketCheckerHrefs).not.toContain("/admin/analytics");
  });
});
