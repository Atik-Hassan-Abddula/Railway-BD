import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authFindByIdMock,
  authUpdateRoleMock,
  profileFindMock,
  assignStationsMock,
  stationsFindByIdsMock,
  auditRecordMock,
  loggerErrorMock,
  requireRoleMock,
} = vi.hoisted(() => ({
  authFindByIdMock: vi.fn(),
  authUpdateRoleMock: vi.fn(),
  profileFindMock: vi.fn(),
  assignStationsMock: vi.fn(),
  stationsFindByIdsMock: vi.fn(),
  auditRecordMock: vi.fn(),
  loggerErrorMock: vi.fn(),
  requireRoleMock: vi.fn(),
}));

vi.mock("@/repositories/auth-user.repository", () => ({
  authUserRepository: {
    findById: authFindByIdMock,
    updateRole: authUpdateRoleMock,
  },
}));

vi.mock("@/repositories/user.repository", () => ({
  userRepository: {
    findByAuthUserId: profileFindMock,
    assignStations: assignStationsMock,
  },
}));

vi.mock("@/repositories/station.repository", () => ({
  stationRepository: { findByIds: stationsFindByIdsMock },
}));

vi.mock("@/services/audit-log.service", () => ({
  auditLogService: { record: auditRecordMock },
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: loggerErrorMock, warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

vi.mock("@/lib/session", () => ({
  requireRole: requireRoleMock,
}));

import { NextRequest } from "next/server";
import { ROLES, type Role } from "@/config/roles.config";
import { ConflictError, ForbiddenError, InternalServerError, NotFoundError, ValidationError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { userService } from "@/services/user.service";
import { assignRoleSchema } from "@/validations/user.schema";
import { PATCH as assignRoleRoute } from "@/app/api/v1/users/role/route";

const SUPER_ID = "64b7f0c2a1b2c3d4e5f60718";
const TARGET_ID = "64b7f0c2a1b2c3d4e5f60719";
const STATION_A = "64b7f0c2a1b2c3d4e5f6071a";
const STATION_B = "64b7f0c2a1b2c3d4e5f6071b";

function makeActor(role: Role, id = SUPER_ID): CurrentUser {
  return { id, email: `${role.toLowerCase()}@example.com`, name: role, role, emailVerified: true };
}

beforeEach(() => {
  authFindByIdMock.mockResolvedValue({ email: "target@example.com", role: ROLES.PASSENGER });
  authUpdateRoleMock.mockResolvedValue({ email: "target@example.com" });
  profileFindMock.mockResolvedValue({ stationIds: ["64b7f0c2a1b2c3d4e5f6071c"] });
  assignStationsMock.mockResolvedValue({});
  stationsFindByIdsMock.mockImplementation(async (ids: string[]) =>
    ids.map((id) => ({ _id: id })),
  );
  auditRecordMock.mockResolvedValue({ _id: "audit-1" });
});

describe("role assignment authorization", () => {
  it.each([ROLES.PASSENGER, ROLES.ADMIN, ROLES.STATION_MANAGER, ROLES.TICKET_CHECKER])(
    "rejects role assignment by %s",
    async (role) => {
      await expect(
        userService.assignRole(makeActor(role), { userId: TARGET_ID, role: ROLES.ADMIN }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(authUpdateRoleMock).not.toHaveBeenCalled();
      expect(auditRecordMock).not.toHaveBeenCalled();
    },
  );

  it("rejects changing your own role even as SUPER_ADMIN", async () => {
    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN, TARGET_ID), {
        userId: TARGET_ID,
        role: ROLES.ADMIN,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(authUpdateRoleMock).not.toHaveBeenCalled();
  });
});

describe("role assignment rules", () => {
  it("lets a SUPER_ADMIN assign an allowed administrative role", async () => {
    const result = await userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
      userId: TARGET_ID,
      role: ROLES.ADMIN,
    });

    expect(result).toMatchObject({ userId: TARGET_ID, role: ROLES.ADMIN });
    expect(authUpdateRoleMock).toHaveBeenCalledWith(TARGET_ID, ROLES.ADMIN);
  });

  it("never assigns SUPER_ADMIN through the API", async () => {
    expect(
      assignRoleSchema.safeParse({ userId: TARGET_ID, role: "SUPER_ADMIN" }).success,
    ).toBe(false);

    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: "SUPER_ADMIN" as never,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(authUpdateRoleMock).not.toHaveBeenCalled();
  });

  it("rejects unknown roles at validation", () => {
    expect(assignRoleSchema.safeParse({ userId: TARGET_ID, role: "HACKER" }).success).toBe(
      false,
    );
  });

  it("rejects a target user that does not exist", async () => {
    authFindByIdMock.mockResolvedValue(null);
    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.ADMIN,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(authUpdateRoleMock).not.toHaveBeenCalled();
  });

  it("never demotes an existing SUPER_ADMIN through the API", async () => {
    authFindByIdMock.mockResolvedValue({ email: "super@example.com", role: ROLES.SUPER_ADMIN });

    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.ADMIN,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(authUpdateRoleMock).not.toHaveBeenCalled();
    expect(auditRecordMock).not.toHaveBeenCalled();
  });

  it("keeps the last SUPER_ADMIN protected even for an otherwise valid assignment", async () => {
    authFindByIdMock.mockResolvedValue({ email: "last@example.com", role: ROLES.SUPER_ADMIN });

    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.STATION_MANAGER,
        stationIds: [STATION_A],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    // The demotion is rejected before any station or role write.
    expect(stationsFindByIdsMock).not.toHaveBeenCalled();
    expect(authUpdateRoleMock).not.toHaveBeenCalled();
  });

  it("cannot remove all SUPER_ADMIN accounts with concurrent demotion attempts", async () => {
    // Two SUPER_ADMINs try to demote each other at the same time.
    authFindByIdMock.mockImplementation(async (id: string) => ({
      email: `${id}@example.com`,
      role: ROLES.SUPER_ADMIN,
    }));

    const results = await Promise.allSettled([
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN, SUPER_ID), {
        userId: TARGET_ID,
        role: ROLES.ADMIN,
      }),
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN, TARGET_ID), {
        userId: SUPER_ID,
        role: ROLES.ADMIN,
      }),
    ]);

    expect(results.map((result) => result.status)).toEqual(["rejected", "rejected"]);
    for (const result of results) {
      if (result.status === "rejected") {
        expect(result.reason).toBeInstanceOf(ConflictError);
      }
    }
    expect(authUpdateRoleMock).not.toHaveBeenCalled();
  });
});

describe("role assignment station handling", () => {
  it("requires and validates stations for a STATION_MANAGER", async () => {
    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.STATION_MANAGER,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.STATION_MANAGER,
        stationIds: [STATION_A, STATION_B],
      }),
    ).resolves.toMatchObject({ stationIds: [STATION_A, STATION_B] });

    expect(stationsFindByIdsMock).toHaveBeenCalledWith([STATION_A, STATION_B]);
    expect(assignStationsMock).toHaveBeenCalledWith(TARGET_ID, [STATION_A, STATION_B]);
  });

  it("lets a SUPER_ADMIN assign TICKET_CHECKER with stations", async () => {
    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.TICKET_CHECKER,
        stationIds: [STATION_A],
      }),
    ).resolves.toMatchObject({ role: ROLES.TICKET_CHECKER, stationIds: [STATION_A] });

    expect(assignStationsMock).toHaveBeenCalledWith(TARGET_ID, [STATION_A]);
  });

  it("deduplicates station ids", async () => {
    await userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
      userId: TARGET_ID,
      role: ROLES.STATION_MANAGER,
      stationIds: [STATION_A, STATION_A, STATION_B],
    });

    expect(stationsFindByIdsMock).toHaveBeenCalledWith([STATION_A, STATION_B]);
  });

  it("rejects station ids that do not exist", async () => {
    stationsFindByIdsMock.mockResolvedValue([{ _id: STATION_A }]);

    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.STATION_MANAGER,
        stationIds: [STATION_A, STATION_B],
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(authUpdateRoleMock).not.toHaveBeenCalled();
  });

  it("clears station assignments when moving to a non-station role", async () => {
    await userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
      userId: TARGET_ID,
      role: ROLES.PASSENGER,
    });

    expect(assignStationsMock).toHaveBeenCalledWith(TARGET_ID, []);
  });
});

describe("role assignment audit", () => {
  it("records the successful role change", async () => {
    await userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
      userId: TARGET_ID,
      role: ROLES.ADMIN,
    });

    expect(auditRecordMock).toHaveBeenCalledWith({
      actorId: SUPER_ID,
      actorRole: ROLES.SUPER_ADMIN,
      action: "USER_ROLE_ASSIGNED",
      entityType: "USER",
      entityId: TARGET_ID,
      metadata: {
        previousRole: ROLES.PASSENGER,
        newRole: ROLES.ADMIN,
        stationIds: [],
      },
    });
  });

  it("rolls the role change back and fails when the audit write fails", async () => {
    auditRecordMock.mockRejectedValue(new Error("audit storage down"));

    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.ADMIN,
      }),
    ).rejects.toBeInstanceOf(InternalServerError);

    expect(authUpdateRoleMock).toHaveBeenNthCalledWith(1, TARGET_ID, ROLES.ADMIN);
    expect(authUpdateRoleMock).toHaveBeenNthCalledWith(2, TARGET_ID, ROLES.PASSENGER);
    expect(loggerErrorMock).toHaveBeenCalled();
  });

  it("never reports success when both the audit write and the rollback fail", async () => {
    auditRecordMock.mockRejectedValue(new Error("audit storage down"));
    authUpdateRoleMock
      .mockResolvedValueOnce({ email: "target@example.com" })
      .mockRejectedValueOnce(new Error("database down"));

    await expect(
      userService.assignRole(makeActor(ROLES.SUPER_ADMIN), {
        userId: TARGET_ID,
        role: ROLES.ADMIN,
      }),
    ).rejects.toBeInstanceOf(InternalServerError);
  });
});

describe("role assignment route", () => {
  it("requires the SUPER_ADMIN role guard", async () => {
    requireRoleMock.mockResolvedValue(makeActor(ROLES.SUPER_ADMIN));

    const response = await assignRoleRoute(
      new NextRequest("http://localhost/api/v1/users/role", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: TARGET_ID, role: ROLES.ADMIN }),
      }),
    );

    expect(requireRoleMock).toHaveBeenCalledWith(ROLES.SUPER_ADMIN);
    expect(response.status).toBe(200);
  });

  it("rejects callers that fail the role guard", async () => {
    requireRoleMock.mockRejectedValue(new ForbiddenError());

    const response = await assignRoleRoute(
      new NextRequest("http://localhost/api/v1/users/role", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: TARGET_ID, role: ROLES.ADMIN }),
      }),
    );

    expect(response.status).toBe(403);
    expect(authUpdateRoleMock).not.toHaveBeenCalled();
  });
});
