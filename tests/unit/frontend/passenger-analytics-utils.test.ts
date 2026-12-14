import { describe, expect, it } from "vitest";
import {
  PASSENGER_HISTORY_LIMIT,
  bookingDetailsPath,
  buildPassengerAnalyticsPath,
  isPassengerAnalyticsEmpty,
  journeyHistoryNote,
  passengerBookingPath,
} from "@/components/analytics/passenger-analytics-utils";
import type { PassengerAnalyticsData } from "@/components/analytics/passenger-analytics-utils";

const BOOKING_ID = "64b7f0c2a1b2c3d4e5f60718";

function emptyData(): PassengerAnalyticsData {
  return {
    asOf: "2026-12-14T10:05:00.000Z",
    summary: {
      ownBookings: 0,
      ownTravellerJourneys: 0,
      ownBookingValue: 0,
      ownPaidAmount: 0,
      ownPendingPayment: 0,
      ownProcessedRefunds: 0,
      ownApprovedRefundLiability: 0,
      ownNetSpend: 0,
      ownProcessedRefundCount: 0,
      ownApprovedRefundCount: 0,
    },
    journeyHistory: { rows: [], hasMore: false },
  };
}

describe("passenger analytics helpers", () => {
  it("builds the passenger analytics path without any user identifier", () => {
    expect(PASSENGER_HISTORY_LIMIT).toBe(100);
    expect(buildPassengerAnalyticsPath()).toBe("/api/v1/analytics/me?limit=100");
    expect(buildPassengerAnalyticsPath(20)).toBe("/api/v1/analytics/me?limit=20");
    expect(buildPassengerAnalyticsPath(999)).toBe("/api/v1/analytics/me?limit=100");
    expect(buildPassengerAnalyticsPath(0)).toBe("/api/v1/analytics/me?limit=1");
    expect(buildPassengerAnalyticsPath(Number.NaN)).toBe(
      "/api/v1/analytics/me?limit=100",
    );

    const path = buildPassengerAnalyticsPath();
    expect(path).not.toContain("userId");
    expect(path).not.toContain("user_id");
  });

  it("builds ownership-checked booking detail and dashboard links", () => {
    expect(bookingDetailsPath(BOOKING_ID)).toBe(
      `/api/v1/bookings?id=${BOOKING_ID}&details=true`,
    );
    expect(passengerBookingPath(BOOKING_ID)).toBe(
      `/dashboard/bookings/${BOOKING_ID}`,
    );
  });

  it("treats an account with no bookings, money, refunds, or history as empty", () => {
    expect(isPassengerAnalyticsEmpty(emptyData())).toBe(true);

    expect(
      isPassengerAnalyticsEmpty({
        ...emptyData(),
        summary: { ...emptyData().summary, ownPaidAmount: 450 },
      }),
    ).toBe(false);

    expect(
      isPassengerAnalyticsEmpty({
        ...emptyData(),
        summary: { ...emptyData().summary, ownProcessedRefundCount: 1 },
      }),
    ).toBe(false);

    expect(
      isPassengerAnalyticsEmpty({
        ...emptyData(),
        journeyHistory: {
          hasMore: false,
          rows: [
            {
              bookingId: BOOKING_ID,
              reference: "RB-1",
              journeyDate: "2026-01-01T00:00:00.000Z",
              journeyDateKey: "2026-01-01",
              journeyClassification: "PAST",
              bookingStatus: "CONFIRMED",
              paymentStatus: "PAID",
              travellerJourneys: 1,
              totalAmount: 450,
              trainId: null,
              trainName: null,
              routeId: null,
              routeName: null,
              createdAt: "2025-12-31T00:00:00.000Z",
            },
          ],
        },
      }),
    ).toBe(false);
  });

  it("describes bounded journey history clearly", () => {
    expect(journeyHistoryNote(1, false)).toBe("1 journey in your history.");
    expect(journeyHistoryNote(2, false)).toBe("2 journeys in your history.");
    expect(journeyHistoryNote(100, true)).toContain("latest 100 journeys");
    expect(journeyHistoryNote(100, true)).toContain("Older bookings");
  });
});
