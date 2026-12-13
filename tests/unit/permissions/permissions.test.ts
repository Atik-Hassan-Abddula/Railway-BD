import { describe, expect, it } from "vitest";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/config/permissions.config";
import { ROLES, ROLE_VALUES, type Role } from "@/config/roles.config";
import { hasAllPermissions, hasAnyPermission, hasPermission } from "@/lib/permissions";

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

describe("permission matrix integrity", () => {
  it("only contains known permission strings", () => {
    for (const role of ROLE_VALUES) {
      for (const permission of ROLE_PERMISSIONS[role]) {
        expect(ALL_PERMISSIONS).toContain(permission);
      }
    }
  });

  it("grants every permission to SUPER_ADMIN", () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(hasPermission(ROLES.SUPER_ADMIN, permission)).toBe(true);
    }
  });

  it("keeps SYSTEM_MANAGE exclusive to SUPER_ADMIN", () => {
    expect(hasPermission(ROLES.SUPER_ADMIN, PERMISSIONS.SYSTEM_MANAGE)).toBe(true);
    for (const role of [ROLES.PASSENGER, ROLES.STATION_MANAGER, ROLES.TICKET_CHECKER, ROLES.ADMIN]) {
      expect(hasPermission(role, PERMISSIONS.SYSTEM_MANAGE)).toBe(false);
    }
  });

  it("grants analytics only to ADMIN and SUPER_ADMIN", () => {
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.ANALYTICS_READ_ALL)).toBe(true);
    expect(hasPermission(ROLES.SUPER_ADMIN, PERMISSIONS.ANALYTICS_READ_ALL)).toBe(true);

    for (const role of [ROLES.PASSENGER, ROLES.STATION_MANAGER, ROLES.TICKET_CHECKER]) {
      expect(hasPermission(role, PERMISSIONS.ANALYTICS_READ_ALL)).toBe(false);
    }
  });
});

describe("PASSENGER permissions", () => {
  it("can create and read own bookings", () => {
    expect(hasPermission(ROLES.PASSENGER, PERMISSIONS.BOOKING_CREATE)).toBe(true);
    expect(hasPermission(ROLES.PASSENGER, PERMISSIONS.BOOKING_READ_SELF)).toBe(true);
  });

  it("cannot manage global resources", () => {
    for (const permission of [
      PERMISSIONS.TRAIN_MANAGE,
      PERMISSIONS.STATION_MANAGE,
      PERMISSIONS.SCHEDULE_MANAGE,
      PERMISSIONS.FARE_MANAGE,
      PERMISSIONS.INVENTORY_MANAGE,
      PERMISSIONS.USER_MANAGE,
      PERMISSIONS.BOOKING_MANAGE,
      PERMISSIONS.PAYMENT_MANAGE,
      PERMISSIONS.REFUND_MANAGE,
    ]) {
      expect(hasPermission(ROLES.PASSENGER, permission)).toBe(false);
    }
  });

  it("cannot read other users' bookings or manage refunds", () => {
    expect(hasPermission(ROLES.PASSENGER, PERMISSIONS.BOOKING_READ_ALL)).toBe(false);
    expect(hasPermission(ROLES.PASSENGER, PERMISSIONS.REFUND_MANAGE)).toBe(false);
  });
});

describe("STATION_MANAGER permissions", () => {
  it("can manage station operations but not global administration", () => {
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.STATION_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.SCHEDULE_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.BOOKING_READ_ALL)).toBe(true);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.BOOKING_CHECK)).toBe(true);

    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.USER_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.TRAIN_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.ROUTE_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.INVENTORY_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.FARE_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.SYSTEM_MANAGE)).toBe(false);
  });
});

describe("TICKET_CHECKER permissions", () => {
  it("can check bookings but cannot modify them or payments", () => {
    expect(hasPermission(ROLES.TICKET_CHECKER, PERMISSIONS.BOOKING_CHECK)).toBe(true);
    expect(hasPermission(ROLES.TICKET_CHECKER, PERMISSIONS.BOOKING_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.TICKET_CHECKER, PERMISSIONS.BOOKING_READ_ALL)).toBe(false);
    expect(hasPermission(ROLES.TICKET_CHECKER, PERMISSIONS.PAYMENT_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.TICKET_CHECKER, PERMISSIONS.REFUND_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.TICKET_CHECKER, PERMISSIONS.STATION_MANAGE)).toBe(false);
  });
});

describe("ADMIN permissions", () => {
  it("can administer global resources but not system settings", () => {
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.USER_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.TRAIN_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.ROUTE_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.INVENTORY_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.FARE_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.AUDIT_READ)).toBe(true);
    expect(hasPermission(ROLES.ADMIN, PERMISSIONS.SYSTEM_MANAGE)).toBe(false);
  });
});

describe("fail-closed behavior", () => {
  it("rejects missing roles", () => {
    expect(hasPermission(null, PERMISSIONS.STATION_READ)).toBe(false);
    expect(hasPermission(undefined, PERMISSIONS.STATION_READ)).toBe(false);
  });

  it("returns false for an unknown role string", () => {
    expect(hasPermission("HACKER" as Role, PERMISSIONS.STATION_READ)).toBe(false);
  });
});

describe("permission helpers", () => {
  it("hasAnyPermission matches at least one permission", () => {
    expect(
      hasAnyPermission(ROLES.PASSENGER, [PERMISSIONS.USER_MANAGE, PERMISSIONS.BOOKING_CREATE]),
    ).toBe(true);
    expect(
      hasAnyPermission(ROLES.PASSENGER, [PERMISSIONS.USER_MANAGE, PERMISSIONS.SYSTEM_MANAGE]),
    ).toBe(false);
  });

  it("hasAllPermissions requires every permission", () => {
    expect(
      hasAllPermissions(ROLES.ADMIN, [PERMISSIONS.USER_MANAGE, PERMISSIONS.FARE_MANAGE]),
    ).toBe(true);
    expect(
      hasAllPermissions(ROLES.ADMIN, [PERMISSIONS.USER_MANAGE, PERMISSIONS.SYSTEM_MANAGE]),
    ).toBe(false);
  });
});
