import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireGlobalPermissionMock,
  requireRoleMock,
  getAdminAnalyticsMock,
  getPassengerAnalyticsMock,
} = vi.hoisted(() => ({
  requireGlobalPermissionMock: vi.fn(),
  requireRoleMock: vi.fn(),
  getAdminAnalyticsMock: vi.fn(),
  getPassengerAnalyticsMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireGlobalPermission: requireGlobalPermissionMock,
  requireRole: requireRoleMock,
}));

vi.mock("@/services/analytics.service", () => ({
  analyticsService: {
    getAdminAnalytics: getAdminAnalyticsMock,
    getPassengerAnalytics: getPassengerAnalyticsMock,
  },
}));

import { NextRequest } from "next/server";
import { ForbiddenError, UnauthorizedError } from "@/lib/api-error";
import { ROLES } from "@/config/roles.config";
import { GET as getAdminAnalyticsRoute } from "@/app/api/v1/analytics/admin/route";
import { GET as getPassengerAnalyticsRoute } from "@/app/api/v1/analytics/me/route";

const AS_OF = "2026-12-14T06:00:00.000Z";

function user(role: (typeof ROLES)[keyof typeof ROLES], id = "user-1") {
  return {
    id,
    email: `${id}@example.com`,
    name: "Analytics User",
    role,
    emailVerified: true,
  };
}

const admin = user(ROLES.ADMIN);
const superAdmin = user(ROLES.SUPER_ADMIN);
const passenger = user(ROLES.PASSENGER, "passenger-1");

const adminResult = {
  asOf: AS_OF,
  range: { from: "2026-12-01", to: "2026-12-10" },
  summary: { totalValidBookings: 12 },
  bookingStatusBreakdown: [],
  paymentStatusBreakdown: [],
  dailyBookingCreationSeries: [],
  dailyJourneySeries: [],
  dailyPaidRevenueSeries: [],
  trainBreakdown: [],
  routeBreakdown: [],
  refundSummary: { processedAmount: 0 },
  paymentReconciliation: { paidButUnappliedCount: 0 },
};

const passengerResult = {
  asOf: AS_OF,
  range: { from: "2026-12-01", to: "2026-12-10" },
  summary: { ownBookings: 2 },
  journeyHistory: { rows: [], hasMore: false },
};

beforeEach(() => {
  requireGlobalPermissionMock.mockReset();
  requireRoleMock.mockReset();
  getAdminAnalyticsMock.mockReset();
  getPassengerAnalyticsMock.mockReset();

  requireGlobalPermissionMock.mockResolvedValue(admin);
  requireRoleMock.mockResolvedValue(passenger);
  getAdminAnalyticsMock.mockResolvedValue(adminResult);
  getPassengerAnalyticsMock.mockResolvedValue(passengerResult);
});

describe("GET /api/v1/analytics/admin", () => {
  it.each([
    ["ADMIN", admin],
    ["SUPER_ADMIN", superAdmin],
  ])("allows an authenticated %s", async (_label, actor) => {
    requireGlobalPermissionMock.mockResolvedValue(actor);

    const response = await getAdminAnalyticsRoute(
      new NextRequest(
        "http://localhost/api/v1/analytics/admin?from=2026-12-01&to=2026-12-10&limit=5",
      ),
    );

    expect(response.status).toBe(200);
    expect(requireGlobalPermissionMock).toHaveBeenCalledWith("analytics:read:all");
    expect(getAdminAnalyticsMock).toHaveBeenCalledWith(actor, {
      from: "2026-12-01",
      to: "2026-12-10",
      limit: 5,
    });
    expect((await response.json()).data.summary.totalValidBookings).toBe(12);
  });

  it.each([
    ROLES.STATION_MANAGER,
    ROLES.PASSENGER,
    ROLES.TICKET_CHECKER,
  ])("denies %s", async (role) => {
    requireGlobalPermissionMock.mockRejectedValue(new ForbiddenError());

    const response = await getAdminAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/admin"),
    );

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN");
    expect(getAdminAnalyticsMock).not.toHaveBeenCalled();
    // The role never reaches the service.
    expect(role).toBeDefined();
  });

  it("rejects unauthenticated requests", async () => {
    requireGlobalPermissionMock.mockRejectedValue(new UnauthorizedError());

    const response = await getAdminAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/admin"),
    );

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
    expect(getAdminAnalyticsMock).not.toHaveBeenCalled();
  });

  it.each([
    "/api/v1/analytics/admin?from=2026-02-30",
    "/api/v1/analytics/admin?from=not-a-date",
    "/api/v1/analytics/admin?from=2026-12-01",
    "/api/v1/analytics/admin?to=2026-12-01",
    "/api/v1/analytics/admin?trainId=not-an-object-id",
    "/api/v1/analytics/admin?routeId=123",
  ])("rejects invalid input: %s", async (url) => {
    const response = await getAdminAnalyticsRoute(new NextRequest(`http://localhost${url}`));

    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
    expect(getAdminAnalyticsMock).not.toHaveBeenCalled();
  });

  it("rejects reversed and oversized date ranges before the service", async () => {
    const reversed = await getAdminAnalyticsRoute(
      new NextRequest(
        "http://localhost/api/v1/analytics/admin?from=2026-12-10&to=2026-12-01",
      ),
    );
    expect(reversed.status).toBe(422);

    const oversized = await getAdminAnalyticsRoute(
      new NextRequest(
        "http://localhost/api/v1/analytics/admin?from=2024-01-01&to=2026-01-01",
      ),
    );
    expect(oversized.status).toBe(422);
    expect(JSON.stringify((await oversized.json()).error.details)).toContain("366");
    expect(getAdminAnalyticsMock).not.toHaveBeenCalled();
  });

  it("rejects top-N limits above the maximum", async () => {
    const response = await getAdminAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/admin?limit=101"),
    );

    expect(response.status).toBe(422);
    expect(getAdminAnalyticsMock).not.toHaveBeenCalled();
  });

  it("returns a generic error instead of leaking service failures", async () => {
    getAdminAnalyticsMock.mockRejectedValue(
      new Error("MongoServerError: credentials for admin@db failed"),
    );

    const response = await getAdminAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/admin"),
    );
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error).toEqual({
      code: "INTERNAL_ERROR",
      message: "Something went wrong",
    });
    expect(JSON.stringify(body)).not.toContain("MongoServerError");
    expect(JSON.stringify(body)).not.toContain("credentials");
  });
});

describe("GET /api/v1/analytics/me", () => {
  it("allows a PASSENGER and strips attempted ownership overrides", async () => {
    const response = await getPassengerAnalyticsRoute(
      new NextRequest(
        "http://localhost/api/v1/analytics/me?userId=attacker&from=2026-12-01&to=2026-12-10&limit=5",
      ),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(requireRoleMock).toHaveBeenCalledWith(ROLES.PASSENGER);
    expect(getPassengerAnalyticsMock).toHaveBeenCalledWith(passenger, {
      from: "2026-12-01",
      to: "2026-12-10",
      limit: 5,
    });
    expect(JSON.stringify(body)).not.toContain("attacker");
    expect(body.data.summary.ownBookings).toBe(2);
  });

  it.each([
    ROLES.ADMIN,
    ROLES.SUPER_ADMIN,
    ROLES.STATION_MANAGER,
    ROLES.TICKET_CHECKER,
  ])("denies %s from the passenger endpoint", async () => {
    requireRoleMock.mockRejectedValue(new ForbiddenError());

    const response = await getPassengerAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/me"),
    );

    expect(response.status).toBe(403);
    expect(getPassengerAnalyticsMock).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    requireRoleMock.mockRejectedValue(new UnauthorizedError());

    const response = await getPassengerAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/me"),
    );

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHORIZED");
    expect(getPassengerAnalyticsMock).not.toHaveBeenCalled();
  });

  it("rejects invalid dates, one-sided ranges and oversized ranges", async () => {
    const invalid = await getPassengerAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/me?from=2026-99-99"),
    );
    expect(invalid.status).toBe(422);

    const oneSided = await getPassengerAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/me?to=2026-12-01"),
    );
    expect(oneSided.status).toBe(422);

    const oversized = await getPassengerAnalyticsRoute(
      new NextRequest(
        "http://localhost/api/v1/analytics/me?from=2024-01-01&to=2026-12-31",
      ),
    );
    expect(oversized.status).toBe(422);
    expect(JSON.stringify((await oversized.json()).error.details)).toContain("366");
    expect(getPassengerAnalyticsMock).not.toHaveBeenCalled();
  });

  it("rejects passenger limits above the history maximum", async () => {
    const response = await getPassengerAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/me?limit=101"),
    );

    expect(response.status).toBe(422);
    expect(getPassengerAnalyticsMock).not.toHaveBeenCalled();
  });

  it("returns a generic error instead of leaking service failures", async () => {
    getPassengerAnalyticsMock.mockRejectedValue(
      new Error("MongoServerError: payments collection unavailable"),
    );

    const response = await getPassengerAnalyticsRoute(
      new NextRequest("http://localhost/api/v1/analytics/me"),
    );
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error).toEqual({
      code: "INTERNAL_ERROR",
      message: "Something went wrong",
    });
    expect(JSON.stringify(body)).not.toContain("MongoServerError");
    expect(JSON.stringify(body)).not.toContain("payments collection");
  });
});
