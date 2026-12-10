import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireAuthenticatedUserMock,
  requirePermissionMock,
  requireGlobalPermissionMock,
  getStationScopeIdsMock,
} = vi.hoisted(() => ({
  requireAuthenticatedUserMock: vi.fn(),
  requirePermissionMock: vi.fn(),
  requireGlobalPermissionMock: vi.fn(),
  getStationScopeIdsMock: vi.fn(async () => null),
}));

vi.mock("@/lib/session", () => ({
  requireAuthenticatedUser: requireAuthenticatedUserMock,
  requirePermission: requirePermissionMock,
  requireGlobalPermission: requireGlobalPermissionMock,
  getStationScopeIds: getStationScopeIdsMock,
  assertStationScope: vi.fn(),
}));

import { NextRequest } from "next/server";
import { ForbiddenError, UnauthorizedError } from "@/lib/api-error";
import { GET as getUsers } from "@/app/api/v1/users/route";
import { GET as getTrains } from "@/app/api/v1/trains/route";
import { GET as getStations } from "@/app/api/v1/stations/route";
import { GET as getSchedules } from "@/app/api/v1/schedules/route";
import { GET as getCoaches } from "@/app/api/v1/coaches/route";
import { GET as getSeats } from "@/app/api/v1/seats/route";
import { GET as getBookings } from "@/app/api/v1/bookings/route";
import { GET as getPayments } from "@/app/api/v1/payments/route";
import { GET as getRefunds } from "@/app/api/v1/refunds/route";
import { GET as getNotifications } from "@/app/api/v1/notifications/route";

const passenger = {
  id: "user-1",
  email: "passenger@example.com",
  name: "Passenger",
  role: "PASSENGER",
  emailVerified: true,
};

const protectedGets = [
  ["/api/v1/users", getUsers],
  ["/api/v1/trains", getTrains],
  ["/api/v1/stations", getStations],
  ["/api/v1/schedules", getSchedules],
  ["/api/v1/coaches", getCoaches],
  ["/api/v1/seats", getSeats],
  ["/api/v1/bookings", getBookings],
  ["/api/v1/payments", getPayments],
  ["/api/v1/refunds", getRefunds],
  ["/api/v1/notifications", getNotifications],
] as const;

beforeEach(() => {
  requireAuthenticatedUserMock.mockRejectedValue(new UnauthorizedError());
  requirePermissionMock.mockRejectedValue(new UnauthorizedError());
  requireGlobalPermissionMock.mockRejectedValue(new UnauthorizedError());
});

describe("unauthenticated access", () => {
  it.each(protectedGets)("rejects GET %s with 401", async (path, handler) => {
    const response = await handler(new NextRequest(`http://localhost${path}`));
    expect(response.status).toBe(401);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("UNAUTHORIZED");
  });
});

describe("authenticated but unauthorized access", () => {
  beforeEach(() => {
    requireAuthenticatedUserMock.mockResolvedValue(passenger);
    requirePermissionMock.mockRejectedValue(new ForbiddenError());
  });

  it("rejects a passenger on the admin user list", async () => {
    const response = await getUsers(new NextRequest("http://localhost/api/v1/users?all=true"));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
  });

  it("rejects a passenger creating a train", async () => {
    const { POST: createTrain } = await import("@/app/api/v1/trains/route");
    const response = await createTrain(
      new NextRequest("http://localhost/api/v1/trains", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: "T1", name: "Test Train" }),
      }),
    );
    expect(response.status).toBe(403);
  });

  it("returns 422 for an invalid booking id instead of hitting the database", async () => {
    const response = await getBookings(
      new NextRequest("http://localhost/api/v1/bookings?id=not-an-object-id"),
    );
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 422 for an invalid payment initiation body", async () => {
    const { POST: initiatePayment } = await import("@/app/api/v1/payments/initiate/route");
    const response = await initiatePayment(
      new NextRequest("http://localhost/api/v1/payments/initiate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookingId: "nope" }),
      }),
    );
    expect(response.status).toBe(422);
  });
});
