import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionMock, findByAuthUserIdMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  findByAuthUserIdMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/auth", () => ({
  getAuth: vi.fn(async () => ({ api: { getSession: getSessionMock } })),
}));

vi.mock("@/repositories/user.repository", () => ({
  userRepository: { findByAuthUserId: findByAuthUserIdMock },
}));

import { ForbiddenError, UnauthorizedError } from "@/lib/api-error";
import {
  assertStationScope,
  getCurrentUser,
  getStationScopeIds,
  requireAuthenticatedUser,
  requireGlobalPermission,
  requirePermission,
  requireRole,
  requireStationAccess,
} from "@/lib/session";
import { PERMISSIONS } from "@/config/permissions.config";
import { ROLES } from "@/config/roles.config";

function mockSignedIn(role: string, id = "user-1") {
  getSessionMock.mockResolvedValue({
    user: { id, email: "user@example.com", name: "User", role, emailVerified: true },
    session: { id: "session-1" },
  });
}

beforeEach(() => {
  getSessionMock.mockReset();
  findByAuthUserIdMock.mockReset();
});

describe("getCurrentUser", () => {
  it("returns null without a session", async () => {
    getSessionMock.mockResolvedValue(null);
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it("returns the normalized signed-in user", async () => {
    mockSignedIn(ROLES.ADMIN);
    await expect(getCurrentUser()).resolves.toMatchObject({ id: "user-1", role: ROLES.ADMIN });
  });

  it("fails closed to PASSENGER for a missing or unknown role", async () => {
    mockSignedIn("HACKER");
    await expect(getCurrentUser()).resolves.toMatchObject({ role: ROLES.PASSENGER });

    getSessionMock.mockResolvedValue({
      user: { id: "user-2", email: "x@example.com", name: "X", emailVerified: false },
      session: {},
    });
    await expect(getCurrentUser()).resolves.toMatchObject({ role: ROLES.PASSENGER });
  });
});

describe("authentication guards", () => {
  it("rejects unauthenticated requests", async () => {
    getSessionMock.mockResolvedValue(null);
    await expect(requireAuthenticatedUser()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("allows an authenticated request", async () => {
    mockSignedIn(ROLES.PASSENGER);
    await expect(requireAuthenticatedUser()).resolves.toMatchObject({ id: "user-1" });
  });

  it("requireRole allows listed roles and rejects others", async () => {
    mockSignedIn(ROLES.ADMIN);
    await expect(requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)).resolves.toMatchObject({
      role: ROLES.ADMIN,
    });
    await expect(requireRole(ROLES.SUPER_ADMIN)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("requirePermission rejects a passenger trying an admin permission", async () => {
    mockSignedIn(ROLES.PASSENGER);
    await expect(requirePermission(PERMISSIONS.SYSTEM_MANAGE)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(requirePermission(PERMISSIONS.BOOKING_CREATE)).resolves.toMatchObject({
      role: ROLES.PASSENGER,
    });
  });

  it("requireGlobalPermission rejects a station manager even when they hold the permission", async () => {
    mockSignedIn(ROLES.STATION_MANAGER);
    await expect(requireGlobalPermission(PERMISSIONS.STATION_MANAGE)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("requireGlobalPermission allows an admin", async () => {
    mockSignedIn(ROLES.ADMIN);
    await expect(requireGlobalPermission(PERMISSIONS.STATION_MANAGE)).resolves.toMatchObject({
      role: ROLES.ADMIN,
    });
  });
});

describe("station scope", () => {
  it("returns null for non-station-scoped roles", async () => {
    for (const role of [ROLES.PASSENGER, ROLES.ADMIN, ROLES.SUPER_ADMIN]) {
      const scope = await getStationScopeIds({
        id: "user-1",
        email: "x@example.com",
        name: "X",
        role,
        emailVerified: true,
      });
      expect(scope).toBeNull();
    }
    expect(findByAuthUserIdMock).not.toHaveBeenCalled();
  });

  it("returns assigned station ids for station managers and ticket checkers", async () => {
    findByAuthUserIdMock.mockResolvedValue({ stationIds: ["station-1", "station-2"] });

    for (const role of [ROLES.STATION_MANAGER, ROLES.TICKET_CHECKER]) {
      const scope = await getStationScopeIds({
        id: "user-1",
        email: "x@example.com",
        name: "X",
        role,
        emailVerified: true,
      });
      expect(scope).toEqual(["station-1", "station-2"]);
    }
  });

  it("assertStationScope bypasses admins", async () => {
    await expect(
      assertStationScope(
        { id: "a", email: "a@x.com", name: "A", role: ROLES.ADMIN, emailVerified: true },
        [],
      ),
    ).resolves.toBeUndefined();
  });

  it("assertStationScope allows assigned station managers", async () => {
    findByAuthUserIdMock.mockResolvedValue({ stationIds: ["station-1"] });
    await expect(
      assertStationScope(
        {
          id: "user-1",
          email: "x@example.com",
          name: "X",
          role: ROLES.STATION_MANAGER,
          emailVerified: true,
        },
        ["station-2", "station-1"],
      ),
    ).resolves.toBeUndefined();
  });

  it("assertStationScope rejects unassigned station managers and passengers", async () => {
    findByAuthUserIdMock.mockResolvedValue({ stationIds: ["station-1"] });
    await expect(
      assertStationScope(
        {
          id: "user-1",
          email: "x@example.com",
          name: "X",
          role: ROLES.STATION_MANAGER,
          emailVerified: true,
        },
        ["station-9"],
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      assertStationScope(
        {
          id: "user-2",
          email: "p@example.com",
          name: "P",
          role: ROLES.PASSENGER,
          emailVerified: true,
        },
        ["station-1"],
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("requireStationAccess rejects unassigned stations", async () => {
    findByAuthUserIdMock.mockResolvedValue({ stationIds: ["station-1"] });
    mockSignedIn(ROLES.STATION_MANAGER);
    await expect(requireStationAccess("station-1")).resolves.toMatchObject({
      role: ROLES.STATION_MANAGER,
    });
    await expect(requireStationAccess("station-9")).rejects.toBeInstanceOf(ForbiddenError);
  });
});
