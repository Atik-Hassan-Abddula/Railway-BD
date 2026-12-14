import type {
  BookingMetricSnapshot,
  JourneyDateClassification,
  PaymentMetricSnapshot,
  PaymentReconciliationIndicators,
  RefundMetricSnapshot,
} from "@/types/analytics.types";
import { isExpired, toDateKey, toJourneyDateKey } from "@/utils/date-time";

/** These two states mean a booking creation has not durably completed. */
const INCOMPLETE_CREATION_STATES: ReadonlySet<string> = new Set([
  "HOLDING",
  "RECOVERING",
]);

/**
 * Removes duplicate rows with the same database id. This keeps a joined or
 * paginated result from counting the same booking/payment/refund twice.
 */
function uniqueById<T>(items: readonly T[], getId: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const id = getId(item);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Missing legacy creationState means the creation completed. */
export function isValidBooking(
  booking: Pick<BookingMetricSnapshot, "creationState">,
): boolean {
  return !INCOMPLETE_CREATION_STATES.has(booking.creationState ?? "COMPLETE");
}

export function countValidBookings(
  bookings: readonly BookingMetricSnapshot[],
): number {
  return uniqueById(bookings, (booking) => booking.bookingId).filter(
    isValidBooking,
  ).length;
}

/**
 * A confirmed booking is a valid booking with status CONFIRMED or COMPLETED.
 * COMPLETED still never implies history: journey classification is based only
 * on the journey date.
 */
const CONFIRMED_BOOKING_STATUSES: ReadonlySet<string> = new Set([
  "CONFIRMED",
  "COMPLETED",
]);

/** Confirmed bookings must also have a durably completed creation. */
export function countConfirmedBookings(
  bookings: readonly BookingMetricSnapshot[],
): number {
  return uniqueById(bookings, (booking) => booking.bookingId).filter(
    (booking) =>
      isValidBooking(booking) && CONFIRMED_BOOKING_STATUSES.has(booking.status),
  ).length;
}

/**
 * Counts one traveller-journey per passenger on each valid booking. This is
 * deliberately not a count of unique people across bookings.
 */
export function countTravellerJourneys(
  bookings: readonly BookingMetricSnapshot[],
): number {
  return uniqueById(bookings, (booking) => booking.bookingId)
    .filter(isValidBooking)
    .reduce((total, booking) => total + (booking.passengerIds?.length ?? 0), 0);
}

/**
 * Captured money is the sum of payment amounts with status PAID. A missing
 * appliedAt does not remove a capture from this total.
 */
export function sumGrossCollected(
  payments: readonly PaymentMetricSnapshot[],
): number {
  return uniqueById(payments, (payment) => payment.paymentId)
    .filter((payment) => payment.status === "PAID")
    .reduce(
      (total, payment) =>
        total + (Number.isFinite(payment.amount) ? payment.amount : 0),
      0,
    );
}

/** Only PROCESSED refunds have left the business. APPROVED is still a liability. */
export function sumProcessedRefunds(
  refunds: readonly RefundMetricSnapshot[],
): number {
  return uniqueById(refunds, (refund) => refund.refundId)
    .filter((refund) => refund.status === "PROCESSED")
    .reduce(
      (total, refund) =>
        total + (Number.isFinite(refund.amount) ? refund.amount : 0),
      0,
    );
}

/** APPROVED refunds are an outstanding liability, never processed money. */
export function sumApprovedRefundLiability(
  refunds: readonly RefundMetricSnapshot[],
): number {
  return uniqueById(refunds, (refund) => refund.refundId)
    .filter((refund) => refund.status === "APPROVED")
    .reduce(
      (total, refund) =>
        total + (Number.isFinite(refund.amount) ? refund.amount : 0),
      0,
    );
}

/**
 * Net collected is captured money minus refunds that were actually processed.
 * It is intentionally not clamped, so mismatched data remains visible.
 */
export function calculateNetCollected(
  grossCollected: number,
  processedRefunds: number,
): number {
  const gross = Number.isFinite(grossCollected) ? grossCollected : 0;
  const refunded = Number.isFinite(processedRefunds) ? processedRefunds : 0;
  return gross - refunded;
}

/**
 * A booking can still be paid only when it is a valid PENDING booking, has not
 * already been marked PAID, has no captured PAID payment, and has not expired.
 * The anti-join matters because booking.paymentStatus can lag behind a capture.
 */
export function isPendingPaymentEligible(
  booking: BookingMetricSnapshot,
  paidBookingIds: ReadonlySet<string>,
  now: Date = new Date(),
): boolean {
  return (
    isValidBooking(booking) &&
    booking.status === "PENDING" &&
    booking.paymentStatus !== "PAID" &&
    !paidBookingIds.has(booking.bookingId) &&
    !isExpired(booking.expiresAt, now)
  );
}

export function sumPendingPaymentAmount(
  bookings: readonly BookingMetricSnapshot[],
  paidBookingIds: ReadonlySet<string>,
  now: Date = new Date(),
): number {
  return uniqueById(bookings, (booking) => booking.bookingId)
    .filter((booking) =>
      isPendingPaymentEligible(booking, paidBookingIds, now),
    )
    .reduce(
      (total, booking) =>
        total + (Number.isFinite(booking.totalAmount) ? booking.totalAmount : 0),
      0,
    );
}

/** Counts failed attempts, not unique people or failed amounts. */
export function countFailedPaymentAttempts(
  payments: readonly PaymentMetricSnapshot[],
): number {
  return uniqueById(payments, (payment) => payment.paymentId).filter(
    (payment) => payment.status === "FAILED",
  ).length;
}

/**
 * Compares Asia/Dhaka calendar days. Booking status, including COMPLETED, is
 * irrelevant here: a journey earlier than today is past and today is not.
 */
export function classifyJourneyDate(
  journeyDate: Date | string | null | undefined,
  now: Date = new Date(),
): JourneyDateClassification {
  const journeyKey = toJourneyDateKey(journeyDate);
  if (!journeyKey || Number.isNaN(now.getTime())) return "UNKNOWN";

  const todayKey = toDateKey(now);
  if (journeyKey < todayKey) return "PAST";
  if (journeyKey === todayKey) return "TODAY";
  return "UPCOMING";
}

/**
 * Pure reconciliation snapshot. The buckets overlap, so callers must present
 * them independently rather than summing them into a single total.
 */
export function computePaymentReconciliation(
  payments: readonly PaymentMetricSnapshot[],
  bookings: readonly BookingMetricSnapshot[] = [],
): PaymentReconciliationIndicators {
  const uniquePayments = uniqueById(payments, (payment) => payment.paymentId);
  const indicators: PaymentReconciliationIndicators = {
    paidButUnappliedCount: 0,
    paidButUnappliedAmount: 0,
    reviewRequiredCount: 0,
    reviewRequiredAmount: 0,
    capturedButNotPaidCount: 0,
    capturedButNotPaidAmount: 0,
    paymentReviewBookingCount: uniqueById(
      bookings,
      (booking) => booking.bookingId,
    ).filter((booking) => booking.status === "PAYMENT_REVIEW").length,
  };

  for (const payment of uniquePayments) {
    const amount = Number.isFinite(payment.amount) ? payment.amount : 0;

    if (payment.status === "PAID" && !payment.appliedAt) {
      indicators.paidButUnappliedCount += 1;
      indicators.paidButUnappliedAmount += amount;
    }

    if (payment.reviewRequired) {
      indicators.reviewRequiredCount += 1;
      indicators.reviewRequiredAmount += amount;
    }

    if (payment.capturedAt && payment.status !== "PAID") {
      indicators.capturedButNotPaidCount += 1;
      indicators.capturedButNotPaidAmount += amount;
    }
  }

  return indicators;
}
