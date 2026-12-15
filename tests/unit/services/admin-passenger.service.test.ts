import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireGlobalPermission: vi.fn(),
  list: vi.fn(),
  getStats: vi.fn(),
  findPassengerById: vi.fn(),
  findAuthUserById: vi.fn(),
  findProfileByAuthUserId: vi.fn(),
  upsertProfileByAuthUserId: vi.fn(),
  countBookingsByUserId: vi.fn(),
  auditRecord: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireGlobalPermission: mocks.requireGlobalPermission,
}));

vi.mock("@/repositories/admin-passenger.repository", () => ({
  adminPassengerRepository: {
    list: mocks.list,
    getStats: mocks.getStats,
    findById: mocks.findPassengerById,
  },
}));

vi.mock("@/repositories/auth-user.repository", () => ({
  authUserRepository: {
    findById: mocks.findAuthUserById,
  },
}));

vi.mock("@/repositories/user.repository", () => ({
  userRepository: {
    findByAuthUserId: mocks.findProfileByAuthUserId,
    upsertByAuthUserId: mocks.upsertProfileByAuthUserId,
  },
}));

vi.mock("@/repositories/booking.repository", () => ({
  bookingRepository: {
    countByUserId: mocks.countBookingsByUserId,
  },
}));

vi.mock("@/services/audit-log.service", () => ({
  auditLogService: {
    record: mocks.auditRecord,
  },
}));

import { ROLES } from "@/config/roles.config";
import { adminPassengerService } from "@/services/admin-passenger.service";

const actor = { id: "admin-1", role: ROLES.ADMIN, email: "admin@test.com", name: "Admin", emailVerified: true };

describe("adminPassengerService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireGlobalPermission.mockResolvedValue(actor);
  });

  it("lists passengers with stats for authorized admin", async () => {
    mocks.list.mockResolvedValue({ items: [{ _id: "u1" }], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } });
    mocks.getStats.mockResolvedValue({ totalPassengers: 1, activePassengers: 1, inactivePassengers: 0, recentlyRegisteredPassengers: 1 });

    const result = await adminPassengerService.list({ page: 1, limit: 10 } as never);

    expect(mocks.requireGlobalPermission).toHaveBeenCalled();
    expect(result.items).toHaveLength(1);
    expect(result.stats.totalPassengers).toBe(1);
  });

  it("rejects status change for own account", async () => {
    await expect(adminPassengerService.updateStatus("admin-1", { isActive: false })).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("rejects status change for administrative account", async () => {
    mocks.findAuthUserById.mockResolvedValue({ _id: "su-1", role: ROLES.SUPER_ADMIN, email: "x@y.com" });

    await expect(adminPassengerService.updateStatus("su-1", { isActive: false })).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(mocks.upsertProfileByAuthUserId).not.toHaveBeenCalled();
  });

  it("deactivates an active passenger and records audit", async () => {
    mocks.findAuthUserById.mockResolvedValue({ _id: "p1", role: ROLES.PASSENGER, email: "p@test.com" });
    mocks.findProfileByAuthUserId.mockResolvedValue({ authUserId: "p1", isActive: true });
    mocks.upsertProfileByAuthUserId.mockResolvedValue({ authUserId: "p1", isActive: false });
    mocks.findPassengerById.mockResolvedValue({ _id: "p1", name: "P", email: "p@test.com", role: ROLES.PASSENGER, isActive: false });
    mocks.auditRecord.mockResolvedValue({});

    const result = await adminPassengerService.updateStatus("p1", { isActive: false, reason: "Requested" });

    expect(mocks.upsertProfileByAuthUserId).toHaveBeenCalledWith("p1", { isActive: false });
    expect(mocks.auditRecord).toHaveBeenCalledWith(expect.objectContaining({
      action: "PASSENGER_ACCOUNT_DEACTIVATED",
      entityId: "p1",
    }));
    expect(result.isActive).toBe(false);
  });

  it("rolls back status when audit recording fails", async () => {
    mocks.findAuthUserById.mockResolvedValue({ _id: "p1", role: ROLES.PASSENGER, email: "p@test.com" });
    mocks.findProfileByAuthUserId.mockResolvedValue({ authUserId: "p1", isActive: true });
    mocks.upsertProfileByAuthUserId.mockResolvedValue({});
    mocks.auditRecord.mockRejectedValue(new Error("audit down"));

    await expect(adminPassengerService.updateStatus("p1", { isActive: false })).rejects.toMatchObject({
      statusCode: 500,
    });

    // first call sets inactive, second call rolls back to active
    expect(mocks.upsertProfileByAuthUserId).toHaveBeenNthCalledWith(1, "p1", { isActive: false });
    expect(mocks.upsertProfileByAuthUserId).toHaveBeenNthCalledWith(2, "p1", { isActive: true });
  });
});
