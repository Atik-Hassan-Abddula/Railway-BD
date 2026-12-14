import { beforeEach, describe, expect, it, vi } from "vitest";

const { bookingAggregateMock, paymentAggregateMock, refundAggregateMock } = vi.hoisted(
  () => ({
    bookingAggregateMock: vi.fn(),
    paymentAggregateMock: vi.fn(),
    refundAggregateMock: vi.fn(),
  }),
);

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/models/booking.model", () => ({
  BookingModel: { aggregate: bookingAggregateMock },
}));

vi.mock("@/models/payment.model", () => ({
  PaymentModel: { aggregate: paymentAggregateMock },
}));

vi.mock("@/models/refund.model", () => ({
  RefundModel: { aggregate: refundAggregateMock },
}));

import { analyticsRepository } from "@/repositories/analytics.repository";

const NOW = new Date("2030-01-15T06:00:00.000Z");
const RANGE = {
  from: new Date("2030-01-01T00:00:00+06:00"),
  to: new Date("2030-02-01T00:00:00+06:00"),
};

type TestStage = Record<string, unknown>;

function getPipeline(mock: ReturnType<typeof vi.fn>, call = 0): TestStage[] {
  return (mock.mock.calls[call]?.[0] ?? []) as TestStage[];
}

function getStage(
  pipeline: TestStage[],
  key: string,
): Record<string, unknown> | undefined {
  const found = pipeline.find((stage) => key in stage);
  return found?.[key] as Record<string, unknown> | undefined;
}

function getLookups(pipeline: TestStage[]): Record<string, unknown>[] {
  return pipeline
    .filter((stage) => "$lookup" in stage)
    .map((stage) => stage.$lookup as Record<string, unknown>);
}

function serialized(value: unknown): string {
  return JSON.stringify(value);
}

beforeEach(() => {
  bookingAggregateMock.mockReset();
  paymentAggregateMock.mockReset();
  refundAggregateMock.mockReset();
  bookingAggregateMock.mockResolvedValue([]);
  paymentAggregateMock.mockResolvedValue([]);
  refundAggregateMock.mockResolvedValue([]);
});

describe("booking creation validity", () => {
  it("excludes HOLDING/RECOVERING and treats a missing creationState as valid", async () => {
    await analyticsRepository.getBookingStatusBreakdown();

    const match = getStage(getPipeline(bookingAggregateMock), "$match");
    expect(match).toEqual({
      creationState: { $nin: ["HOLDING", "RECOVERING"] },
    });

    // $nin also matches documents where the field is absent.
    const filter = match?.creationState as { $nin: string[] };
    const included = (creationState?: string) =>
      creationState === undefined
        ? !filter.$nin.includes("COMPLETE")
        : !filter.$nin.includes(creationState);

    expect(included(undefined)).toBe(true);
    expect(included("COMPLETE")).toBe(true);
    expect(included("HOLDING")).toBe(false);
    expect(included("RECOVERING")).toBe(false);
  });

  it("counts CONFIRMED and COMPLETED in the admin confirmed metric", async () => {
    bookingAggregateMock
      .mockResolvedValueOnce([
        {
          totalValidBookings: 4,
          confirmedBookings: 2,
          travellerJourneys: 7,
          paymentReviewBookingCount: 1,
        },
      ])
      .mockResolvedValueOnce([{ pendingPaymentAmount: 900 }]);

    await analyticsRepository.getAdminSummary({ now: NOW });

    const group = getStage(getPipeline(bookingAggregateMock, 0), "$group");
    expect(serialized(group?.confirmedBookings)).toContain('"$in":["$status"');
    expect(serialized(group?.confirmedBookings)).toContain("CONFIRMED");
    expect(serialized(group?.confirmedBookings)).toContain("COMPLETED");
  });
});

describe("payment collection", () => {
  it("includes a PAID payment even when it was never applied", async () => {
    paymentAggregateMock.mockResolvedValueOnce([
      {
        grossPaidAmount: 900,
        paidPaymentCount: 1,
        paidButUnappliedCount: 1,
        paidButUnappliedAmount: 900,
        reviewRequiredCount: 0,
        reviewRequiredAmount: 0,
        capturedButNotPaidCount: 0,
        capturedButNotPaidAmount: 0,
        failedPaymentAttempts: 0,
      },
    ]);
    refundAggregateMock.mockResolvedValueOnce([]);
    bookingAggregateMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await analyticsRepository.getAdminSummary({ now: NOW });

    const pipeline = getPipeline(paymentAggregateMock);
    expect(serialized(getStage(pipeline, "$match"))).not.toContain("appliedAt");
    const group = getStage(pipeline, "$group");
    expect(serialized(group?.grossPaidAmount)).toContain(
      '"$eq":["$status","PAID"]',
    );
    expect(result.grossPaidAmount).toBe(900);
    expect(result.paymentReconciliation).toMatchObject({
      paidButUnappliedCount: 1,
      paidButUnappliedAmount: 900,
    });
  });

  it("keeps legacy PAID payments without paidAt in the UNKNOWN bucket", async () => {
    paymentAggregateMock.mockResolvedValueOnce([
      { dateKey: "UNKNOWN", paymentCount: 1, paidAmount: 500 },
    ]);

    const result = await analyticsRepository.getDailyPaidRevenueSeries({
      now: NOW,
      range: RANGE,
    });

    const pipeline = getPipeline(paymentAggregateMock);
    const match = getStage(pipeline, "$match");
    expect(serialized(match)).toContain('"paidAt":null');

    const group = getStage(pipeline, "$group");
    const dateToString = (group?._id as Record<string, unknown>)
      .$dateToString as Record<string, unknown>;
    expect(dateToString).toMatchObject({
      date: "$paidAt",
      timezone: "Asia/Dhaka",
      onNull: "UNKNOWN",
    });
    expect(result.points).toEqual([
      { dateKey: "UNKNOWN", paymentCount: 1, paidAmount: 500 },
    ]);
  });

  it("uses the Asia/Dhaka calendar day for booking creation and revenue", async () => {
    bookingAggregateMock.mockResolvedValueOnce([
      {
        dateKey: "2030-01-15",
        bookingCount: 2,
        travellerJourneys: 3,
        bookingAmount: 2500,
      },
    ]);
    paymentAggregateMock.mockResolvedValueOnce([
      { dateKey: "2030-01-15", paymentCount: 1, paidAmount: 1200 },
    ]);

    const bookings = await analyticsRepository.getDailyBookingCreationSeries({
      now: NOW,
      limit: 5,
      range: RANGE,
    });
    const bookingGroup = getStage(getPipeline(bookingAggregateMock), "$group");
    const bookingDate = (bookingGroup?._id as Record<string, unknown>)
      .$dateToString as Record<string, unknown>;
    expect(bookingDate).toMatchObject({
      date: "$createdAt",
      timezone: "Asia/Dhaka",
    });
    expect(bookings.points[0]).toEqual({
      dateKey: "2030-01-15",
      bookingCount: 2,
      travellerJourneys: 3,
      bookingAmount: 2500,
    });

    const revenue = await analyticsRepository.getDailyPaidRevenueSeries({
      now: NOW,
      limit: 5,
      range: RANGE,
    });
    const revenueGroup = getStage(getPipeline(paymentAggregateMock), "$group");
    const revenueDate = (revenueGroup?._id as Record<string, unknown>)
      .$dateToString as Record<string, unknown>;
    expect(revenueDate.date).toBe("$paidAt");
    expect(revenue.points[0].dateKey).toBe("2030-01-15");
  });

  it("groups the journey-date series by journeyDate, not booking status", async () => {
    bookingAggregateMock.mockResolvedValueOnce([
      {
        dateKey: "2030-01-20",
        bookingCount: 1,
        travellerJourneys: 2,
        bookingAmount: 1000,
      },
    ]);

    await analyticsRepository.getDailyJourneyDateSeries({
      now: NOW,
      range: RANGE,
    });

    const group = getStage(getPipeline(bookingAggregateMock), "$group");
    const dateToString = (group?._id as Record<string, unknown>)
      .$dateToString as Record<string, unknown>;
    expect(dateToString.date).toBe("$journeyDate");
    expect(serialized(getPipeline(bookingAggregateMock))).not.toContain(
      "COMPLETED",
    );
  });
});

describe("pending payments and reconciliation", () => {
  it("excludes a booking with a PAID payment even when booking.paymentStatus is stale", async () => {
    bookingAggregateMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ pendingPaymentAmount: 0 }]);
    paymentAggregateMock.mockResolvedValueOnce([]);
    refundAggregateMock.mockResolvedValueOnce([]);

    await analyticsRepository.getAdminSummary({ now: NOW });

    const pendingPipeline = getPipeline(bookingAggregateMock, 1);
    const match = getStage(pendingPipeline, "$match");
    expect(serialized(match)).toContain('"status":"PENDING"');
    expect(serialized(match)).toContain('"paymentStatus":{"$ne":"PAID"}');
    expect(serialized(match)).toContain('"expiresAt":{"$gt"');

    const lookup = getLookups(pendingPipeline)[0];
    expect(lookup).toMatchObject({ from: "payments", as: "paidPayments" });
    const lookupPipeline = lookup.pipeline as TestStage[];
    expect(serialized(lookupPipeline)).toContain('"$eq":["$status","PAID"]');
    expect(lookupPipeline).toContainEqual({ $limit: 1 });

    // Array membership keeps a booking unique even if several PAID rows existed.
    expect(pendingPipeline).toContainEqual({
      $match: { paidPayments: { $size: 0 } },
    });
    expect(pendingPipeline.some((stage) => "$unwind" in stage)).toBe(false);
  });

  it("counts PAYMENT_REVIEW bookings separately from payment rows", async () => {
    paymentAggregateMock.mockResolvedValueOnce([]);
    bookingAggregateMock.mockResolvedValueOnce([{ count: 2 }]);

    const result = await analyticsRepository.getPaymentReconciliation({ now: NOW });

    const reviewPipeline = getPipeline(bookingAggregateMock);
    expect(getStage(reviewPipeline, "$match")).toEqual({ status: "PAYMENT_REVIEW" });
    expect(result.paymentReviewBookingCount).toBe(2);
  });
});

describe("refunds", () => {
  it("keeps PROCESSED refunds separate from APPROVED liabilities", async () => {
    refundAggregateMock.mockResolvedValueOnce([
      {
        totalCount: 4,
        processedCount: 1,
        processedAmount: 150,
        approvedCount: 2,
        approvedLiabilityAmount: 400,
        pendingCount: 1,
        rejectedCount: 0,
        failedCount: 0,
      },
    ]);

    const result = await analyticsRepository.getRefundSummary({ now: NOW });
    const group = getStage(getPipeline(refundAggregateMock), "$group");

    expect(serialized(group?.processedAmount)).toContain(
      '"$eq":["$status","PROCESSED"]',
    );
    expect(serialized(group?.approvedLiabilityAmount)).toContain(
      '"$eq":["$status","APPROVED"]',
    );
    expect(result).toMatchObject({
      processedCount: 1,
      processedAmount: 150,
      approvedCount: 2,
      approvedLiabilityAmount: 400,
      pendingCount: 1,
    });
  });
});

describe("passenger ownership isolation", () => {
  it("filters bookings, payments and refunds by the authenticated user id", async () => {
    await analyticsRepository.getPassengerSummary("passenger-1", { now: NOW });

    const bookingSummary = getPipeline(bookingAggregateMock, 0);
    const pending = getPipeline(bookingAggregateMock, 1);
    const payments = getPipeline(paymentAggregateMock);
    const refunds = getPipeline(refundAggregateMock);

    expect(serialized(bookingSummary)).toContain('"userId":"passenger-1"');
    expect(serialized(payments)).toContain('"userId":"passenger-1"');
    expect(serialized(refunds)).toContain('"userId":"passenger-1"');
    expect(serialized(pending)).toContain('"userId":"passenger-1"');

    // Pending is scoped by bookings.userId, then any PAID capture excludes the
    // booking without ever returning another owner's payment document.
    const lookup = getLookups(pending)[0];
    expect(serialized(lookup.pipeline)).toContain('"$eq":["$status","PAID"]');
    expect(serialized(lookup.pipeline)).not.toContain('"$userId"');
  });

  it("returns own booking, payment and refund totals with approved liability kept separate", async () => {
    bookingAggregateMock
      .mockResolvedValueOnce([
        {
          totalValidBookings: 2,
          travellerJourneys: 3,
          bookingValue: 1800,
        },
      ])
      .mockResolvedValueOnce([{ pendingPaymentAmount: 400 }]);
    paymentAggregateMock.mockResolvedValueOnce([{ paidAmount: 1500 }]);
    refundAggregateMock.mockResolvedValueOnce([
      {
        processedCount: 1,
        processedAmount: 200,
        approvedCount: 1,
        approvedLiabilityAmount: 300,
      },
    ]);

    const result = await analyticsRepository.getPassengerSummary(
      "passenger-1",
      { now: NOW },
    );

    expect(result).toMatchObject({
      ownBookings: 2,
      ownTravellerJourneys: 3,
      ownBookingValue: 1800,
      ownPaidAmount: 1500,
      ownPendingPayment: 400,
      ownProcessedRefunds: 200,
      ownApprovedRefundLiability: 300,
      ownNetSpend: 1300,
      ownProcessedRefundCount: 1,
      ownApprovedRefundCount: 1,
    });
  });

  it("requires a server-provided owner id and never accepts an empty one", async () => {
    await expect(analyticsRepository.getPassengerSummary("")).rejects.toThrow(
      /authenticated user id/,
    );
    await expect(
      analyticsRepository.getPassengerJourneyHistory("   "),
    ).rejects.toThrow(/authenticated user id/);
  });

  it("projects only safe journey-history fields and never PII or gateway data", async () => {
    bookingAggregateMock.mockResolvedValueOnce([
      {
        _id: "booking-1",
        reference: "RB-2030-ABC",
        journeyDate: "2030-01-20T00:00:00.000Z",
        bookingStatus: "COMPLETED",
        paymentStatus: "PAID",
        travellerJourneys: 2,
        totalAmount: 1200,
        trainId: null,
        trainName: null,
        routeId: null,
        routeName: null,
        createdAt: "2030-01-01T00:00:00.000Z",
      },
    ]);

    const result = await analyticsRepository.getPassengerJourneyHistory(
      "passenger-1",
      { now: NOW },
    );

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      bookingId: "booking-1",
      journeyDateKey: "2030-01-20",
      // COMPLETED never decides history: the future journey date does.
      journeyClassification: "UPCOMING",
      trainName: null,
      routeName: null,
    });

    const projected = getStage(
      getPipeline(bookingAggregateMock),
      "$project",
    );
    expect(projected).toBeDefined();
    const pipelineText = serialized(getPipeline(bookingAggregateMock));
    for (const forbidden of [
      "contactName",
      "contactPhone",
      "contactEmail",
      "gatewayResponse",
      "valId",
      "bankTransactionId",
      "cardType",
      "notes",
      "lastApplyError",
    ]) {
      expect(pipelineText).not.toContain(forbidden);
    }
  });

  it("returns a bounded page and reports hasMore", async () => {
    bookingAggregateMock.mockResolvedValueOnce([
      { _id: "b1", journeyDate: "2030-01-20" },
      { _id: "b2", journeyDate: "2030-01-19" },
      { _id: "b3", journeyDate: "2030-01-18" },
    ]);

    const result = await analyticsRepository.getPassengerJourneyHistory(
      "passenger-1",
      { now: NOW, limit: 2 },
    );

    expect(result.rows).toHaveLength(2);
    expect(result.hasMore).toBe(true);
    const pipeline = getPipeline(bookingAggregateMock);
    expect(pipeline).toContainEqual({ $limit: 3 });
  });
});

describe("missing schedule and master data", () => {
  it("keeps a train row when the schedule or train is missing", async () => {
    bookingAggregateMock.mockResolvedValueOnce([
      {
        trainId: null,
        trainName: null,
        bookingCount: 2,
        travellerJourneys: 3,
        bookingAmount: 1500,
      },
    ]);

    const result = await analyticsRepository.getTrainBreakdown({ now: NOW });
    expect(result.rows[0]).toEqual({
      trainId: null,
      trainName: "Unknown train",
      bookingCount: 2,
      travellerJourneys: 3,
      bookingAmount: 1500,
    });

    const pipeline = getPipeline(bookingAggregateMock);
    expect(getStage(pipeline, "$project")).toMatchObject({ scheduleId: 1 });

    // The unknown row is appended outside the ranked top-N branch.
    const facet = getStage(pipeline, "$facet") as { ranked: TestStage[] };
    expect(facet.ranked).toContainEqual({ $limit: 10 });
    expect(pipeline).toContainEqual({
      $project: { rows: { $concatArrays: ["$ranked", "$unknown"] } },
    });

    const lookups = getLookups(pipeline);
    expect(lookups.map((lookup) => lookup.from)).toEqual([
      "schedules",
      "trains",
    ]);
    for (const lookup of lookups) {
      expect((lookup.pipeline as TestStage[]).some((stage) => "$limit" in stage)).toBe(
        true,
      );
    }
    const lookupUnwinds = pipeline
      .filter((item) => "$unwind" in item)
      .map((item) => item.$unwind)
      .filter(
        (value): value is Record<string, unknown> =>
          typeof value === "object" && value !== null && "path" in value,
      );
    expect(lookupUnwinds.map((value) => value.path)).toEqual([
      "$schedule",
      "$train",
    ]);
    for (const value of lookupUnwinds) {
      expect(value).toMatchObject({ preserveNullAndEmptyArrays: true });
    }
  });

  it("keeps a route row when the schedule or route is missing", async () => {
    bookingAggregateMock.mockResolvedValueOnce([
      {
        routeId: null,
        routeName: null,
        bookingCount: 1,
        travellerJourneys: 2,
        bookingAmount: 800,
      },
    ]);

    const result = await analyticsRepository.getRouteBreakdown({ now: NOW });
    expect(result.rows[0]).toEqual({
      routeId: null,
      routeName: "Unknown route",
      bookingCount: 1,
      travellerJourneys: 2,
      bookingAmount: 800,
    });

    const lookups = getLookups(getPipeline(bookingAggregateMock));
    expect(lookups.map((lookup) => lookup.from)).toEqual([
      "schedules",
      "routes",
    ]);
  });
});

describe("admin train/route scope", () => {
  const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60718";
  const ROUTE_ID = "64b7f0c2a1b2c3d4e5f60719";

  it("filters booking aggregates by the schedule's train/route", async () => {
    await analyticsRepository.getBookingStatusBreakdown({
      trainId: TRAIN_ID,
      routeId: ROUTE_ID,
    });

    const pipeline = getPipeline(bookingAggregateMock);
    const scopeLookup = getLookups(pipeline)[0];
    expect(scopeLookup).toMatchObject({
      from: "schedules",
      as: "__analyticsSchedule",
    });

    const serializedPipeline = serialized(pipeline);
    expect(serializedPipeline).toContain("__analyticsSchedule.trainId");
    expect(serializedPipeline).toContain("__analyticsSchedule.routeId");
  });

  it("filters payment aggregates through their booking and schedule", async () => {
    await analyticsRepository.getPaymentStatusBreakdown({ trainId: TRAIN_ID });

    const lookups = getLookups(getPipeline(paymentAggregateMock));
    expect(lookups.map((lookup) => lookup.from)).toEqual(["bookings", "schedules"]);
    expect(serialized(getPipeline(paymentAggregateMock))).toContain(
      "__analyticsSchedule.trainId",
    );
  });

  it("filters refund aggregates through their booking and schedule", async () => {
    await analyticsRepository.getRefundSummary({ routeId: ROUTE_ID });

    const lookups = getLookups(getPipeline(refundAggregateMock));
    expect(lookups.map((lookup) => lookup.from)).toEqual(["bookings", "schedules"]);
    expect(serialized(getPipeline(refundAggregateMock))).toContain(
      "__analyticsSchedule.routeId",
    );
  });

  it("does not add scope lookups when no scope is requested", async () => {
    await analyticsRepository.getBookingStatusBreakdown();

    expect(getLookups(getPipeline(bookingAggregateMock))).toEqual([]);
  });
});

describe("bounded result sets", () => {
  it("clamps series, top-N and history limits", async () => {
    await analyticsRepository.getDailyBookingCreationSeries({ limit: 10_000 });
    expect(getPipeline(bookingAggregateMock)).toContainEqual({ $limit: 366 });

    bookingAggregateMock.mockClear();
    await analyticsRepository.getTrainBreakdown({ limit: 10_000 });
    const facet = getStage(getPipeline(bookingAggregateMock), "$facet") as {
      ranked: TestStage[];
    };
    expect(facet.ranked).toContainEqual({ $limit: 100 });

    bookingAggregateMock.mockClear();
    await analyticsRepository.getPassengerJourneyHistory("passenger-1", {
      limit: 10_000,
    });
    expect(getPipeline(bookingAggregateMock)).toContainEqual({ $limit: 101 });
  });
});
