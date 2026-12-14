import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getAdminSummaryMock,
  getBookingStatusBreakdownMock,
  getPaymentStatusBreakdownMock,
  getDailyBookingCreationSeriesMock,
  getDailyJourneyDateSeriesMock,
  getDailyPaidRevenueSeriesMock,
  getTrainBreakdownMock,
  getRouteBreakdownMock,
  getRefundSummaryMock,
  getPassengerSummaryMock,
  getPassengerJourneyHistoryMock,
} = vi.hoisted(() => ({
  getAdminSummaryMock: vi.fn(),
  getBookingStatusBreakdownMock: vi.fn(),
  getPaymentStatusBreakdownMock: vi.fn(),
  getDailyBookingCreationSeriesMock: vi.fn(),
  getDailyJourneyDateSeriesMock: vi.fn(),
  getDailyPaidRevenueSeriesMock: vi.fn(),
  getTrainBreakdownMock: vi.fn(),
  getRouteBreakdownMock: vi.fn(),
  getRefundSummaryMock: vi.fn(),
  getPassengerSummaryMock: vi.fn(),
  getPassengerJourneyHistoryMock: vi.fn(),
}));

vi.mock("@/repositories/analytics.repository", () => ({
  analyticsRepository: {
    getAdminSummary: getAdminSummaryMock,
    getBookingStatusBreakdown: getBookingStatusBreakdownMock,
    getPaymentStatusBreakdown: getPaymentStatusBreakdownMock,
    getDailyBookingCreationSeries: getDailyBookingCreationSeriesMock,
    getDailyJourneyDateSeries: getDailyJourneyDateSeriesMock,
    getDailyPaidRevenueSeries: getDailyPaidRevenueSeriesMock,
    getTrainBreakdown: getTrainBreakdownMock,
    getRouteBreakdown: getRouteBreakdownMock,
    getRefundSummary: getRefundSummaryMock,
    getPassengerSummary: getPassengerSummaryMock,
    getPassengerJourneyHistory: getPassengerJourneyHistoryMock,
  },
}));

import { ROLES } from "@/config/roles.config";
import { ForbiddenError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { analyticsService } from "@/services/analytics.service";
import type {
  PassengerAnalyticsQuery,
} from "@/validations/analytics.schema";

const AS_OF = new Date("2026-12-14T06:00:00.000Z");
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60718";
const ROUTE_ID = "64b7f0c2a1b2c3d4e5f60719";

const RECONCILIATION = {
  paidButUnappliedCount: 1,
  paidButUnappliedAmount: 500,
  reviewRequiredCount: 2,
  reviewRequiredAmount: 800,
  capturedButNotPaidCount: 1,
  capturedButNotPaidAmount: 300,
  paymentReviewBookingCount: 2,
};

function user(role: CurrentUser["role"], id = "user-1"): CurrentUser {
  return {
    id,
    email: `${id}@example.com`,
    name: "Analytics User",
    role,
    emailVerified: true,
  };
}

function adminSummary(overrides: Record<string, unknown> = {}) {
  return {
    asOf: AS_OF,
    totalValidBookings: 12,
    confirmedBookings: 8,
    travellerJourneys: 18,
    grossPaidAmount: 5400,
    pendingPaymentAmount: 600,
    processedRefundAmount: 400,
    approvedRefundLiability: 150,
    netCollectedAmount: 5000,
    failedPaymentAttempts: 2,
    paymentReconciliation: RECONCILIATION,
    ...overrides,
  };
}

function passengerSummary(overrides: Record<string, unknown> = {}) {
  return {
    asOf: AS_OF,
    ownBookings: 2,
    ownTravellerJourneys: 3,
    ownBookingValue: 1800,
    ownPaidAmount: 1500,
    ownPendingPayment: 300,
    ownProcessedRefunds: 200,
    ownApprovedRefundLiability: 100,
    ownNetSpend: 1300,
    ownProcessedRefundCount: 1,
    ownApprovedRefundCount: 1,
    ...overrides,
  };
}

function journeyRow() {
  return {
    bookingId: "booking-1",
    reference: "RB-2026-ABC",
    journeyDate: "2026-12-20T00:00:00.000Z",
    journeyDateKey: "2026-12-20",
    journeyClassification: "UPCOMING" as const,
    bookingStatus: "CONFIRMED" as const,
    paymentStatus: "PAID" as const,
    travellerJourneys: 2,
    totalAmount: 1200,
    trainId: TRAIN_ID,
    trainName: "Test Train",
    routeId: ROUTE_ID,
    routeName: "Test Route",
    createdAt: "2026-12-01T00:00:00.000Z",
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AS_OF);

  for (const mock of [
    getAdminSummaryMock,
    getBookingStatusBreakdownMock,
    getPaymentStatusBreakdownMock,
    getDailyBookingCreationSeriesMock,
    getDailyJourneyDateSeriesMock,
    getDailyPaidRevenueSeriesMock,
    getTrainBreakdownMock,
    getRouteBreakdownMock,
    getRefundSummaryMock,
    getPassengerSummaryMock,
    getPassengerJourneyHistoryMock,
  ]) {
    mock.mockReset();
  }

  getAdminSummaryMock.mockResolvedValue(adminSummary());
  getBookingStatusBreakdownMock.mockResolvedValue({
    asOf: AS_OF,
    rows: [
      {
        status: "CONFIRMED",
        bookingCount: 8,
        travellerJourneys: 12,
        bookingAmount: 3600,
      },
    ],
  });
  getPaymentStatusBreakdownMock.mockResolvedValue({
    asOf: AS_OF,
    rows: [{ status: "PAID", paymentCount: 6, paymentAmount: 5400 }],
  });
  getDailyBookingCreationSeriesMock.mockResolvedValue({
    asOf: AS_OF,
    points: [
      { dateKey: "2026-12-10", bookingCount: 2, travellerJourneys: 3, bookingAmount: 900 },
    ],
  });
  getDailyJourneyDateSeriesMock.mockResolvedValue({
    asOf: AS_OF,
    points: [
      { dateKey: "2026-12-20", bookingCount: 1, travellerJourneys: 2, bookingAmount: 600 },
    ],
  });
  getDailyPaidRevenueSeriesMock.mockResolvedValue({
    asOf: AS_OF,
    points: [{ dateKey: "2026-12-10", paymentCount: 1, paidAmount: 500 }],
  });
  getTrainBreakdownMock.mockResolvedValue({
    asOf: AS_OF,
    rows: [
      {
        trainId: TRAIN_ID,
        trainName: "Test Train",
        bookingCount: 4,
        travellerJourneys: 6,
        bookingAmount: 1800,
      },
    ],
  });
  getRouteBreakdownMock.mockResolvedValue({
    asOf: AS_OF,
    rows: [
      {
        routeId: ROUTE_ID,
        routeName: "Test Route",
        bookingCount: 5,
        travellerJourneys: 8,
        bookingAmount: 2200,
      },
    ],
  });
  getRefundSummaryMock.mockResolvedValue({
    asOf: AS_OF,
    totalCount: 4,
    processedCount: 1,
    processedAmount: 400,
    approvedCount: 1,
    approvedLiabilityAmount: 150,
    pendingCount: 1,
    rejectedCount: 1,
    failedCount: 0,
  });
  getPassengerSummaryMock.mockResolvedValue(passengerSummary());
  getPassengerJourneyHistoryMock.mockResolvedValue({
    asOf: AS_OF,
    rows: [journeyRow()],
    hasMore: false,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("analyticsService.getAdminAnalytics access", () => {
  it.each([ROLES.ADMIN, ROLES.SUPER_ADMIN])("allows %s", async (role) => {
    const result = await analyticsService.getAdminAnalytics(user(role), {
      from: "2026-12-01",
      to: "2026-12-10",
    });

    expect(result.summary.totalValidBookings).toBe(12);
    expect(result.summary.confirmedBookings).toBe(8);
  });

  it.each([ROLES.STATION_MANAGER, ROLES.PASSENGER, ROLES.TICKET_CHECKER])(
    "denies %s even when they can read bookings",
    async (role) => {
      await expect(
        analyticsService.getAdminAnalytics(user(role), {}),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(getAdminSummaryMock).not.toHaveBeenCalled();
    },
  );
});

describe("analyticsService.getAdminAnalytics composition", () => {
  it("uses one server-derived asOf for every calculation and strips nested timestamps", async () => {
    const result = await analyticsService.getAdminAnalytics(user(ROLES.ADMIN), {
      from: "2026-12-01",
      to: "2026-12-10",
    });

    for (const mock of [
      getAdminSummaryMock,
      getBookingStatusBreakdownMock,
      getPaymentStatusBreakdownMock,
      getDailyBookingCreationSeriesMock,
      getDailyJourneyDateSeriesMock,
      getDailyPaidRevenueSeriesMock,
      getTrainBreakdownMock,
      getRouteBreakdownMock,
      getRefundSummaryMock,
    ]) {
      const options = mock.mock.calls[0]?.[0] as { now?: Date } | undefined;
      expect(options?.now?.getTime()).toBe(AS_OF.getTime());
    }

    expect(result.asOf.getTime()).toBe(AS_OF.getTime());
    expect(result.summary).not.toHaveProperty("asOf");
    expect(result.refundSummary).not.toHaveProperty("asOf");
    expect(result.paymentReconciliation).toEqual(RECONCILIATION);
  });

  it("normalizes inclusive date keys to Dhaka-midnight repository ranges", async () => {
    await analyticsService.getAdminAnalytics(user(ROLES.ADMIN), {
      from: "2026-12-01",
      to: "2026-12-10",
    });

    expect(getBookingStatusBreakdownMock).toHaveBeenCalledWith({
      now: expect.any(Date),
      range: {
        from: new Date("2026-12-01T00:00:00+06:00"),
        to: new Date("2026-12-11T00:00:00+06:00"),
      },
    });
  });

  it("does not impose an implicit date window when filters are omitted", async () => {
    const result = await analyticsService.getAdminAnalytics(user(ROLES.ADMIN), {});

    expect(result).not.toHaveProperty("range");
    const options = getBookingStatusBreakdownMock.mock.calls[0]?.[0] as {
      range?: unknown;
    };
    expect(options).not.toHaveProperty("range");
  });

  it("passes validated train/route scope and the bounded top-N limit", async () => {
    await analyticsService.getAdminAnalytics(user(ROLES.ADMIN), {
      from: "2026-12-01",
      to: "2026-12-10",
      trainId: TRAIN_ID,
      routeId: ROUTE_ID,
      limit: 7,
    });

    expect(getAdminSummaryMock).toHaveBeenCalledWith({
      now: expect.any(Date),
      range: {
        from: new Date("2026-12-01T00:00:00+06:00"),
        to: new Date("2026-12-11T00:00:00+06:00"),
      },
      trainId: TRAIN_ID,
      routeId: ROUTE_ID,
    });
    expect(getTrainBreakdownMock).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 7, trainId: TRAIN_ID, routeId: ROUTE_ID }),
    );
    expect(getRouteBreakdownMock).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 7, trainId: TRAIN_ID, routeId: ROUTE_ID }),
    );
  });

  it("clamps direct service limits to the repository maximum", async () => {
    await analyticsService.getAdminAnalytics(user(ROLES.ADMIN), { limit: 10_000 });
    expect(getTrainBreakdownMock.mock.calls[0]?.[0]).toMatchObject({ limit: 100 });

    await analyticsService.getAdminAnalytics(user(ROLES.ADMIN), { limit: 0 });
    expect(getTrainBreakdownMock.mock.calls[1]?.[0]).toMatchObject({ limit: 1 });
  });

  it("rejects invalid dates, reversed ranges and oversized ranges", async () => {
    const admin = user(ROLES.ADMIN);

    await expect(
      analyticsService.getAdminAnalytics(admin, { from: "2026-02-30" }),
    ).rejects.toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });

    await expect(
      analyticsService.getAdminAnalytics(admin, {
        from: "2026-12-10",
        to: "2026-12-01",
      }),
    ).rejects.toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });

    await expect(
      analyticsService.getAdminAnalytics(admin, {
        from: "2025-01-01",
        to: "2026-12-31",
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: "VALIDATION_ERROR",
      message: expect.stringContaining("366"),
    });

    await expect(
      analyticsService.getAdminAnalytics(admin, { from: "2026-12-01" }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: "VALIDATION_ERROR",
      message: expect.stringContaining("both"),
    });

    await expect(
      analyticsService.getAdminAnalytics(admin, { trainId: "not-an-object-id" }),
    ).rejects.toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });

    await expect(
      analyticsService.getAdminAnalytics(admin, { routeId: "123" }),
    ).rejects.toMatchObject({ statusCode: 422, code: "VALIDATION_ERROR" });

    expect(getAdminSummaryMock).not.toHaveBeenCalled();
  });

  it("returns only display-safe sections and repeated data structures", async () => {
    const result = await analyticsService.getAdminAnalytics(user(ROLES.ADMIN), {});

    expect(Object.keys(result).sort()).toEqual(
      [
        "asOf",
        "bookingStatusBreakdown",
        "dailyBookingCreationSeries",
        "dailyJourneySeries",
        "dailyPaidRevenueSeries",
        "paymentReconciliation",
        "paymentStatusBreakdown",
        "refundSummary",
        "routeBreakdown",
        "summary",
        "trainBreakdown",
      ].sort(),
    );
    expect(result.summary).not.toHaveProperty("paymentReconciliation");

    const serialized = JSON.stringify(result);
    for (const forbidden of [
      "contactPhone",
      "contactEmail",
      "contactName",
      "gatewayResponse",
      "bankTransactionId",
      "lastApplyError",
      "notes",
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("propagates repository failures for the centralized API error handler", async () => {
    getAdminSummaryMock.mockRejectedValue(new Error("database unavailable"));
    await expect(
      analyticsService.getAdminAnalytics(user(ROLES.ADMIN), {}),
    ).rejects.toThrow("database unavailable");
  });
});

describe("analyticsService.getPassengerAnalytics", () => {
  it("derives ownership from the session and ignores an injected userId", async () => {
    const passenger = user(ROLES.PASSENGER, "passenger-1");
    const unsafeQuery = {
      from: "2026-12-01",
      to: "2026-12-10",
      limit: 5,
      userId: "attacker",
    } as PassengerAnalyticsQuery & { userId: string };

    const result = await analyticsService.getPassengerAnalytics(
      passenger,
      unsafeQuery,
    );

    expect(getPassengerSummaryMock).toHaveBeenCalledWith("passenger-1", {
      now: expect.any(Date),
    });
    expect(getPassengerJourneyHistoryMock).toHaveBeenCalledWith(
      "passenger-1",
      expect.objectContaining({ limit: 5 }),
    );

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("attacker");
    expect(result.summary.ownBookings).toBe(2);
    expect(result.journeyHistory.rows).toHaveLength(1);
  });

  it("uses one asOf for the summary and history while stripping nested timestamps", async () => {
    const result = await analyticsService.getPassengerAnalytics(
      user(ROLES.PASSENGER, "passenger-1"),
      {},
    );

    expect(getPassengerSummaryMock.mock.calls[0]?.[1]).toMatchObject({
      now: AS_OF,
    });
    expect(getPassengerJourneyHistoryMock.mock.calls[0]?.[1]).toMatchObject({
      now: AS_OF,
    });
    expect(result.asOf.getTime()).toBe(AS_OF.getTime());
    expect(result.summary).not.toHaveProperty("asOf");
    expect(result).not.toHaveProperty("range");
  });

  it("returns bounded history metadata and clamps direct limits", async () => {
    const result = await analyticsService.getPassengerAnalytics(
      user(ROLES.PASSENGER, "passenger-1"),
      { limit: 10_000 },
    );

    expect(getPassengerJourneyHistoryMock.mock.calls[0]?.[1]).toMatchObject({
      limit: 100,
    });
    expect(result.journeyHistory).toEqual({
      rows: [journeyRow()],
      hasMore: false,
    });
  });

  it.each([ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.STATION_MANAGER, ROLES.TICKET_CHECKER])(
    "denies %s from passenger analytics",
    async (role) => {
      await expect(
        analyticsService.getPassengerAnalytics(user(role), {}),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPassengerSummaryMock).not.toHaveBeenCalled();
    },
  );

  it("rejects invalid and oversized passenger ranges", async () => {
    const passenger = user(ROLES.PASSENGER, "passenger-1");

    await expect(
      analyticsService.getPassengerAnalytics(passenger, { from: "not-a-date" }),
    ).rejects.toMatchObject({ statusCode: 422 });

    await expect(
      analyticsService.getPassengerAnalytics(passenger, {
        from: "2024-01-01",
        to: "2026-12-31",
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringContaining("366"),
    });
  });

  it("propagates passenger repository failures safely", async () => {
    getPassengerJourneyHistoryMock.mockRejectedValue(new Error("database down"));
    await expect(
      analyticsService.getPassengerAnalytics(
        user(ROLES.PASSENGER, "passenger-1"),
        {},
      ),
    ).rejects.toThrow("database down");
  });
});
