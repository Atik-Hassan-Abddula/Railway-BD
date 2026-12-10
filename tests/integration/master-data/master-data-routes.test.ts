import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireAuthenticatedUserMock,
  requirePermissionMock,
  requireGlobalPermissionMock,
  requireStationManagementAccessMock,
  getStationScopeIdsMock,
  assertStationScopeMock,
  getAssignedStationIdsMock,
} = vi.hoisted(() => ({
  requireAuthenticatedUserMock: vi.fn(),
  requirePermissionMock: vi.fn(),
  requireGlobalPermissionMock: vi.fn(),
  requireStationManagementAccessMock: vi.fn(),
  getStationScopeIdsMock: vi.fn(async () => null),
  assertStationScopeMock: vi.fn(),
  getAssignedStationIdsMock: vi.fn(async () => []),
}));

vi.mock("@/lib/session", () => ({
  requireAuthenticatedUser: requireAuthenticatedUserMock,
  requirePermission: requirePermissionMock,
  requireGlobalPermission: requireGlobalPermissionMock,
  requireStationManagementAccess: requireStationManagementAccessMock,
  getStationScopeIds: getStationScopeIdsMock,
  assertStationScope: assertStationScopeMock,
  getAssignedStationIds: getAssignedStationIdsMock,
}));

import { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { ROLES } from "@/config/roles.config";
import { ForbiddenError } from "@/lib/api-error";
import { hasPermission } from "@/lib/permissions";
import { updateCoachSchema } from "@/validations/coach.schema";
import { updateRouteSchema } from "@/validations/route.schema";
import { updateScheduleSchema } from "@/validations/schedule.schema";
import { updateSeatSchema } from "@/validations/seat.schema";
import { updateStationSchema } from "@/validations/station.schema";
import { updateTrainSchema } from "@/validations/train.schema";
import { DELETE as deleteCoach, PATCH as patchCoach } from "@/app/api/v1/coaches/route";
import { DELETE as deleteRoute, PATCH as patchRoute } from "@/app/api/v1/routes/route";
import { DELETE as deleteSchedule, PATCH as patchSchedule } from "@/app/api/v1/schedules/route";
import { DELETE as deleteSeat, PATCH as patchSeat } from "@/app/api/v1/seats/route";
import { DELETE as deleteStation, PATCH as patchStation } from "@/app/api/v1/stations/route";
import { DELETE as deleteTrain, PATCH as patchTrain } from "@/app/api/v1/trains/route";

const ID = "64b7f0c2a1b2c3d4e5f60718";

type Method = "PATCH" | "DELETE";
type Handler = (request: NextRequest) => Promise<Response>;

interface EndpointCase {
  name: string;
  handler: Handler;
  guard: ReturnType<typeof vi.fn>;
  guardArg: unknown;
  method: Method;
  path: string;
}

function makeRequest(method: Method, path: string, id: string): NextRequest {
  return new NextRequest(`http://localhost${path}?id=${id}`, {
    method,
    ...(method === "PATCH"
      ? { headers: { "content-type": "application/json" }, body: JSON.stringify({}) }
      : {}),
  });
}

const endpoints: EndpointCase[] = [
  { name: "PATCH /trains", handler: patchTrain, guard: requirePermissionMock, guardArg: PERMISSIONS.TRAIN_MANAGE, method: "PATCH", path: "/api/v1/trains" },
  { name: "DELETE /trains", handler: deleteTrain, guard: requirePermissionMock, guardArg: PERMISSIONS.TRAIN_MANAGE, method: "DELETE", path: "/api/v1/trains" },
  { name: "PATCH /stations", handler: patchStation, guard: requireStationManagementAccessMock, guardArg: ID, method: "PATCH", path: "/api/v1/stations" },
  { name: "DELETE /stations", handler: deleteStation, guard: requireStationManagementAccessMock, guardArg: ID, method: "DELETE", path: "/api/v1/stations" },
  { name: "PATCH /routes", handler: patchRoute, guard: requirePermissionMock, guardArg: PERMISSIONS.ROUTE_MANAGE, method: "PATCH", path: "/api/v1/routes" },
  { name: "DELETE /routes", handler: deleteRoute, guard: requirePermissionMock, guardArg: PERMISSIONS.ROUTE_MANAGE, method: "DELETE", path: "/api/v1/routes" },
  { name: "PATCH /schedules", handler: patchSchedule, guard: requirePermissionMock, guardArg: PERMISSIONS.SCHEDULE_MANAGE, method: "PATCH", path: "/api/v1/schedules" },
  { name: "DELETE /schedules", handler: deleteSchedule, guard: requirePermissionMock, guardArg: PERMISSIONS.SCHEDULE_MANAGE, method: "DELETE", path: "/api/v1/schedules" },
  { name: "PATCH /coaches", handler: patchCoach, guard: requireGlobalPermissionMock, guardArg: PERMISSIONS.COACH_MANAGE, method: "PATCH", path: "/api/v1/coaches" },
  { name: "DELETE /coaches", handler: deleteCoach, guard: requireGlobalPermissionMock, guardArg: PERMISSIONS.COACH_MANAGE, method: "DELETE", path: "/api/v1/coaches" },
  { name: "PATCH /seats", handler: patchSeat, guard: requireGlobalPermissionMock, guardArg: PERMISSIONS.SEAT_MANAGE, method: "PATCH", path: "/api/v1/seats" },
  { name: "DELETE /seats", handler: deleteSeat, guard: requireGlobalPermissionMock, guardArg: PERMISSIONS.SEAT_MANAGE, method: "DELETE", path: "/api/v1/seats" },
];

beforeEach(() => {
  requirePermissionMock.mockReset();
  requireGlobalPermissionMock.mockReset();
  requireStationManagementAccessMock.mockReset();
});

describe("master-data mutation authorization", () => {
  it.each(endpoints)("$name uses its expected guard", async ({ handler, guard, guardArg, method, path }) => {
    guard.mockRejectedValueOnce(new ForbiddenError());

    const response = await handler(makeRequest(method, path, ID));

    expect(response.status).toBe(403);
    expect(guard).toHaveBeenCalledWith(guardArg);
  });

  it.each(endpoints)("$name rejects an invalid id", async ({ handler, guard, method, path }) => {
    guard.mockResolvedValueOnce({
      id: "admin-1",
      email: "admin@example.com",
      name: "Admin",
      role: ROLES.ADMIN,
      emailVerified: true,
    });

    const response = await handler(makeRequest(method, path, "not-an-object-id"));

    expect(response.status).toBe(422);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("grants master-data management only to ADMIN and SUPER_ADMIN", () => {
    const managePermissions = [
      PERMISSIONS.TRAIN_MANAGE,
      PERMISSIONS.ROUTE_MANAGE,
      PERMISSIONS.SCHEDULE_MANAGE,
      PERMISSIONS.COACH_MANAGE,
      PERMISSIONS.SEAT_MANAGE,
      PERMISSIONS.STATION_MANAGE,
    ];

    for (const role of [ROLES.ADMIN, ROLES.SUPER_ADMIN]) {
      for (const permission of managePermissions) {
        expect(hasPermission(role, permission)).toBe(true);
      }
    }

    for (const role of [ROLES.PASSENGER, ROLES.TICKET_CHECKER]) {
      for (const permission of managePermissions) {
        expect(hasPermission(role, permission)).toBe(false);
      }
    }
  });

  it("keeps station managers out of global fleet management", () => {
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.TRAIN_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.ROUTE_MANAGE)).toBe(false);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.STATION_MANAGE)).toBe(true);
    expect(hasPermission(ROLES.STATION_MANAGER, PERMISSIONS.SCHEDULE_MANAGE)).toBe(true);
  });

  it("strips protected fields from every master-data update payload", () => {
    const schemas: { parse: (value: unknown) => unknown }[] = [
      updateTrainSchema,
      updateStationSchema,
      updateRouteSchema,
      updateScheduleSchema,
      updateCoachSchema,
      updateSeatSchema,
    ];

    for (const schema of schemas) {
      const parsed = schema.parse({
        _id: "hacked",
        createdAt: new Date(),
        updatedAt: new Date(),
      }) as Record<string, unknown>;

      expect(parsed).not.toHaveProperty("_id");
      expect(parsed).not.toHaveProperty("createdAt");
      expect(parsed).not.toHaveProperty("updatedAt");
    }
  });
});
