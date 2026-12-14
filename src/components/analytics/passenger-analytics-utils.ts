import type { BadgeTone } from "@/components/ui/badge";
import { formatCount } from "@/components/analytics/analytics-utils";
import type {
  JourneyDateClassification,
  PassengerAnalyticsResult,
} from "@/types/analytics.types";

/** JSON transport shape: the API's `asOf` arrives as an ISO string. */
export type PassengerAnalyticsData = Omit<PassengerAnalyticsResult, "asOf"> & {
  asOf: string;
};

export const PASSENGER_ANALYTICS_PATH = "/api/v1/analytics/me";

/** The endpoint clamps history to 100 rows; request the full bounded page once. */
export const PASSENGER_HISTORY_LIMIT = 100;

/**
 * Analytics requests never carry an owner id. The API derives the passenger
 * from the authenticated session, so only the supported bounds are sent.
 */
export function buildPassengerAnalyticsPath(
  limit: number = PASSENGER_HISTORY_LIMIT,
): string {
  const normalized = Number.isFinite(limit)
    ? Math.min(PASSENGER_HISTORY_LIMIT, Math.max(1, Math.trunc(limit)))
    : PASSENGER_HISTORY_LIMIT;

  return `${PASSENGER_ANALYTICS_PATH}?limit=${normalized}`;
}

/** Reuses the existing ownership-checked booking details endpoint. */
export function bookingDetailsPath(bookingId: string): string {
  return `/api/v1/bookings?id=${encodeURIComponent(bookingId)}&details=true`;
}

export function passengerBookingPath(bookingId: string): string {
  return `/dashboard/bookings/${encodeURIComponent(bookingId)}`;
}

/**
 * A passenger with no valid bookings and no payment/refund activity has no
 * report to show. Refund-only or paid-only accounts still get the full cards.
 */
export function isPassengerAnalyticsEmpty(data: PassengerAnalyticsData): boolean {
  const { summary, journeyHistory } = data;

  return (
    summary.ownBookings === 0 &&
    summary.ownTravellerJourneys === 0 &&
    summary.ownBookingValue === 0 &&
    summary.ownPaidAmount === 0 &&
    summary.ownPendingPayment === 0 &&
    summary.ownProcessedRefunds === 0 &&
    summary.ownApprovedRefundLiability === 0 &&
    summary.ownProcessedRefundCount === 0 &&
    summary.ownApprovedRefundCount === 0 &&
    journeyHistory.rows.length === 0
  );
}

export const JOURNEY_CLASSIFICATION_LABELS: Record<
  JourneyDateClassification,
  string
> = {
  PAST: "Past",
  TODAY: "Today",
  UPCOMING: "Upcoming",
  UNKNOWN: "Date unknown",
};

export function journeyClassificationTone(
  classification: JourneyDateClassification,
): BadgeTone {
  switch (classification) {
    case "TODAY":
      return "green";
    case "UPCOMING":
      return "blue";
    case "UNKNOWN":
      return "amber";
    default:
      return "slate";
  }
}

export function journeyHistoryNote(rowCount: number, hasMore: boolean): string {
  if (hasMore) {
    return `Showing the latest ${formatCount(rowCount)} journeys. Older bookings remain available from your dashboard.`;
  }

  return `${formatCount(rowCount)} ${
    rowCount === 1 ? "journey" : "journeys"
  } in your history.`;
}
